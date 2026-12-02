// Common properties attached to every analytics event (Req 8.6). Pure and
// runtime-agnostic: no posthog-js, no posthog-node, no process.env reads.
// Callers pass the app env and (on the server) the identity headers.
import { EVENT_AREA } from "@/lib/analytics/events"
import type { EventName, FeatureArea } from "@/lib/analytics/events"
import type { ClientEnv } from "@/lib/env/schema"

export type AppEnv = ClientEnv["NEXT_PUBLIC_APP_ENV"]

/** Request header carrying `posthog.get_session_id()` from the browser. */
export const SESSION_ID_HEADER = "x-cantle-session-id"
/** Request header carrying `posthog.get_distinct_id()` from the browser. */
export const DISTINCT_ID_HEADER = "x-cantle-distinct-id"

export interface CommonContext {
  appEnv: AppEnv
  /** Server only. On the client posthog-js supplies it automatically. */
  sessionId?: string | null
  /** Server only. On the client posthog-js supplies it automatically. */
  distinctId?: string | null
}

export interface CommonProps {
  feature_area: FeatureArea
  app_env: AppEnv
  $session_id?: string
  distinct_id?: string
}

/**
 * Builds the properties every event carries. `feature_area` always comes from
 * `EVENT_AREA`, so call sites never pass it. Identity fields are included only
 * when present and non-empty.
 */
export function commonProps(event: EventName, ctx: CommonContext): CommonProps {
  const props: CommonProps = {
    feature_area: EVENT_AREA[event],
    app_env: ctx.appEnv,
  }
  if (ctx.sessionId) props.$session_id = ctx.sessionId
  if (ctx.distinctId) props.distinct_id = ctx.distinctId
  return props
}

/** Reads the `x-cantle-*` identity headers set by the client fetch helper. */
export function readIdentityHeaders(headers: Headers): {
  sessionId: string | null
  distinctId: string | null
} {
  return {
    sessionId: headers.get(SESSION_ID_HEADER) || null,
    distinctId: headers.get(DISTINCT_ID_HEADER) || null,
  }
}
