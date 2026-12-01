import "server-only"

// Server capture path (Req 8.4, 8.6, 8.7, 8.8). Every call runs sanitizeProps,
// attaches commonProps, and is a no-op without NEXT_PUBLIC_POSTHOG_KEY. Never
// throws: analytics must not break a route. Identity comes from the
// `x-seeker-*` headers the browser fetch helper sets (`analyticsHeaders`).
//
// posthog-node runs with `flushInterval: 0`, so nothing is sent on a timer.
// Events are flushed once per request inside `after()` from `next/server`,
// which runs after the response is sent (and keeps a serverless invocation
// alive until the flush settles). Outside a request scope `after` throws; we
// then flush in the background, best-effort.
import { after } from "next/server"
import { PostHog } from "posthog-node"

import { commonProps, readIdentityHeaders } from "@/lib/analytics/common"
import type { AppEnv } from "@/lib/analytics/common"
import type { EventMap, EventName } from "@/lib/analytics/events"
import { sanitizeProps } from "@/lib/analytics/sanitize"
import { clientSchema, parseEnv } from "@/lib/env/schema"
import { logWarn } from "@/lib/errors/redact"
import {
  getServerMeter,
  setServerRpcRoute,
} from "@/lib/solana/connection.server"

/** distinct_id used when the request carries no browser identity header. */
const SERVER_DISTINCT_ID = "server"

interface AnalyticsEnv {
  appEnv: AppEnv
  key: string | undefined
  host: string
}

// Only the PostHog vars and app env, read literally so a missing Privy or RPC
// var can't take server analytics down with it.
const analyticsSchema = clientSchema.pick({
  NEXT_PUBLIC_APP_ENV: true,
  NEXT_PUBLIC_POSTHOG_KEY: true,
  NEXT_PUBLIC_POSTHOG_HOST: true,
})

let env: AnalyticsEnv | null | undefined
let client: PostHog | null | undefined

function analyticsEnv(): AnalyticsEnv | null {
  if (env !== undefined) return env
  try {
    const parsed = parseEnv(
      analyticsSchema,
      {
        NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
        NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
        NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      },
      "client"
    )
    env = {
      appEnv: parsed.NEXT_PUBLIC_APP_ENV,
      key: parsed.NEXT_PUBLIC_POSTHOG_KEY,
      host: parsed.NEXT_PUBLIC_POSTHOG_HOST,
    }
  } catch (error) {
    logWarn("analytics", "server analytics disabled:", error)
    env = null
  }
  return env
}

/** The posthog-node singleton, or null without a key (analytics no-op). */
function getClient(): PostHog | null {
  if (client !== undefined) return client
  const e = analyticsEnv()
  try {
    client = e?.key
      ? new PostHog(e.key, { host: e.host, flushAt: 20, flushInterval: 0 })
      : null
  } catch (error) {
    logWarn("analytics", "posthog-node init failed:", error)
    client = null
  }
  return client
}

async function safeFlush(ph: PostHog): Promise<void> {
  try {
    await ph.flush()
  } catch (error) {
    logWarn("analytics", "posthog flush failed:", error)
  }
}

// One scheduled flush per request, however many events it captured.
const flushScheduled = new WeakSet<Request>()

function scheduleFlush(ph: PostHog, req: Request): void {
  if (flushScheduled.has(req)) return
  flushScheduled.add(req)
  try {
    after(() => safeFlush(ph))
  } catch {
    // Not inside a request scope (tests, scripts): flush in the background.
    void safeFlush(ph)
  }
}

function enqueue<E extends EventName>(
  ph: PostHog,
  appEnv: AppEnv,
  event: E,
  props: EventMap[E],
  req: Request
): void {
  const { sessionId, distinctId } = readIdentityHeaders(req.headers)
  // Common props last so callers can't override feature_area or app_env.
  const merged = {
    ...props,
    ...commonProps(event, { appEnv, sessionId, distinctId }),
  }
  ph.capture({
    distinctId: distinctId ?? SERVER_DISTINCT_ID,
    event,
    properties: sanitizeProps(merged),
  })
}

/**
 * Queues a catalog event from a route handler. `feature_area`, `app_env`, and
 * the request's session/distinct id are added here. The queue is flushed in
 * `after()`. No-op without a key; never throws.
 */
export function captureServer<E extends EventName>(
  event: E,
  props: EventMap[E],
  req: Request
): void {
  try {
    const ph = getClient()
    const e = analyticsEnv()
    if (!ph || !e) return
    enqueue(ph, e.appEnv, event, props, req)
    scheduleFlush(ph, req)
  } catch {
    // Swallowed on purpose: analytics never breaks a route.
  }
}

/**
 * Wraps a route handler: attributes server RPC calls to `route`, emits one
 * `server_fn_invoked` (status 500 if the handler throws, then rethrows), drains
 * the server RPC meter into aggregated `rpc_usage` events, and flushes once in
 * `after()`.
 */
export function withServerMetrics(
  route: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    setServerRpcRoute(route)
    const started = performance.now()
    let status = 500
    try {
      const res = await handler(req)
      status = res.status
      return res
    } finally {
      recordInvocation(route, req, status, performance.now() - started)
    }
  }
}

function recordInvocation(
  route: string,
  req: Request,
  status: number,
  durationMs: number
): void {
  try {
    // Drain even without a key, so counts never pile up across invocations.
    const usage = getServerMeter().drain()
    captureServer(
      "server_fn_invoked",
      {
        route,
        method: req.method,
        status,
        duration_ms: Math.round(durationMs),
      },
      req
    )
    for (const props of usage) captureServer("rpc_usage", props, req)
  } catch {
    // Swallowed on purpose: analytics never breaks a route.
  }
}
