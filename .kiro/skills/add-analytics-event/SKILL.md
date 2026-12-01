---
name: add-analytics-event
description: Add a new PostHog event to the Event_Catalog and call it correctly, following the catalog-first and PII rules in analytics.md.
---

# Add an analytics event

## When to use

Use this whenever a new user action, cost signal, or revenue signal in
Cantle needs to be tracked in PostHog — before writing any `capture(...)` or
`captureServer(...)` call.

## Steps

1. **Add the `EventMap` entry** in `lib/analytics/events.ts`. Name it
   `snake_case`, shaped `object_action` (e.g. `position_viewed`, not
   `viewPosition`). Define its properties as a typed interface — reuse
   `BorrowRevenueProps` for any borrow-flow tx event.
2. **Add the `EVENT_AREA` mapping** for the new event name, to one of the
   existing `FeatureArea` values (`"auth" | "compare" | "borrow" |
   "positions" | "system" | "waitlist"`). This is what supplies `feature_area`
   automatically — never pass it manually at the call site.
3. **Call it through the typed wrapper:**
   - Client component: `capture("your_event", props)` from
     `lib/analytics/client.ts`.
   - Server route/handler: `captureServer("your_event", props, req)` from
     `lib/analytics/server.ts`, or let `withServerMetrics` emit
     `server_fn_invoked` for you if the event is just "this route ran".
   Never call posthog-js/posthog-node directly — that skips
   `sanitizeProps` and `commonProps`.
4. **Check the PII rules** in `analytics.md` before adding any property:
   no emails, private keys, seeds, or mnemonics in props. If a property
   might contain one, drop it or hash it before it reaches `capture`.
5. **Note which dashboard/funnel consumes it** in the same PR/handoff:
   funnel step, cost-attribution rollup, or revenue metric. If it's none of
   these, reconsider whether the event is worth adding — Cantle only tracks
   events that feed a real analysis this app needs (funnel, cost, or
   revenue), not general telemetry.
