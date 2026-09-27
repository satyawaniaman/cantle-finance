"use client"

// Browser capture path. Every call runs sanitizeProps, attaches commonProps,
// and is a no-op without NEXT_PUBLIC_POSTHOG_KEY (Req 8.7). Never throws:
// analytics must not break a user flow. posthog.init lives in
// instrumentation-client.ts.
import posthog from "posthog-js"

import {
  commonProps,
  DISTINCT_ID_HEADER,
  SESSION_ID_HEADER,
} from "@/lib/analytics/common"
import type { EventMap, EventName } from "@/lib/analytics/events"
import { sanitizeProps } from "@/lib/analytics/sanitize"
import { clientEnv } from "@/lib/env/client"

function enabled(): boolean {
  return Boolean(clientEnv.NEXT_PUBLIC_POSTHOG_KEY)
}

/** Captures a catalog event. `feature_area` and `app_env` are added here. */
export function capture<E extends EventName>(
  event: E,
  props: EventMap[E]
): void {
  if (!enabled()) return
  try {
    // Common props last so callers can't override feature_area or app_env.
    const merged = {
      ...props,
      ...commonProps(event, { appEnv: clientEnv.NEXT_PUBLIC_APP_ENV }),
    }
    posthog.capture(event, sanitizeProps(merged))
  } catch {
    // Swallowed on purpose: analytics never breaks the app.
  }
}

/** Identifies the person by wallet address (base58 is not PII here). */
export function identifyWallet(
  address: string,
  kind: "external" | "embedded"
): void {
  if (!enabled()) return
  try {
    posthog.identify(address, sanitizeProps({ wallet_kind: kind }))
  } catch {
    // Swallowed on purpose: analytics never breaks the app.
  }
}

/**
 * Identity headers for client → server fetches, so server events join the
 * browser session. Returns `{}` without a key, before init, or on any error.
 */
export function analyticsHeaders(): Record<string, string> {
  if (!enabled()) return {}
  try {
    if (!posthog.__loaded) return {}
    const headers: Record<string, string> = {}
    const sessionId = posthog.get_session_id()
    const distinctId = posthog.get_distinct_id()
    if (sessionId) headers[SESSION_ID_HEADER] = sessionId
    if (distinctId) headers[DISTINCT_ID_HEADER] = distinctId
    return headers
  } catch {
    return {}
  }
}
