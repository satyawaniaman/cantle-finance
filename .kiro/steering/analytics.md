---
inclusion: fileMatch
fileMatchPattern: "seeker/{lib/analytics,app/api}/**"
---

# Analytics conventions (PostHog)

## Catalog-first rule

Every event name and its properties are declared in `EventMap`
(`lib/analytics/events.ts`) before any call site uses it. Never call
`capture`/`captureServer` with a string literal that isn't a key of
`EventMap` — the generic parameter is there specifically to prevent that.
Adding a new event means: add the `EventMap` entry, add its `EVENT_AREA`
mapping, then call it. See `.kiro/skills/add-analytics-event/SKILL.md`.

## Naming

- Event names are `snake_case`, shaped `object_action`
  (`wallet_connected`, `tx_build_started`, `rpc_usage`). Not
  `verbObject` or camelCase.
- Properties are also `snake_case`.

## Common properties

Every event gets `feature_area` (from `EVENT_AREA`, so callers never pass it
manually), `app_env`, and identity (`$session_id` / `distinct_id`). On the
client posthog-js supplies session/distinct id automatically. On the server,
both come from the `x-seeker-session-id` / `x-seeker-distinct-id` request
headers, set by the client fetch helper from
`posthog.get_session_id()` / `posthog.get_distinct_id()`. This is implemented
once in `lib/analytics/common.ts` (`commonProps`) — don't reimplement it at
call sites.

## PII rules

`sanitizeProps` (`lib/analytics/sanitize.ts`) runs inside every capture path.
It:

- Drops any property key matching
  `/email|private|secret|seed|mnemonic|keypair/i`.
- Redacts any string value that looks like an email to `"[redacted]"`.
- Keeps base58 wallet addresses — they are not PII for this app's purposes.

Never bypass `capture`/`captureServer` to call posthog directly; that skips
sanitization.

## No-key no-op

Without `NEXT_PUBLIC_POSTHOG_KEY`, `capture`, `captureServer`, and
`posthog.init` are all no-ops. Don't guard call sites with an extra "if key
set" check — the analytics module already handles it.

## No per-call RPC events

Emitting one PostHog event per RPC call would cost more than the RPC itself.
RPC usage is counted in memory by `lib/analytics/rpc-meter.ts`
(`createRpcMeter`) and flushed as one aggregated `rpc_usage` event per
route/window:

- Client: every 60s and on `visibilitychange → hidden`, route =
  `location.pathname`.
- Server: once per request, inside `withServerMetrics`, route = the handler's
  route string.

Never call `capture("rpc_usage", …)` directly per RPC call — always go
through the meter's `drain()`.

## Revenue attribution

Every tx-flow event (`tx_build_started` through `tx_confirmed`/
`tx_failed`) carries `BorrowRevenueProps`, on every flow: lend (deposit,
withdraw, borrow, repay), swap, and stake. The props are `protocol`,
`ticker` (any asset symbol, not only an xStock), `market_id` (a market id,
`"swap"`, or `"staking"`), `action`, `usdc_amount` (display USD of the
primary amount), `usdc_amount_atomic` (exact string), and
`referrer_account` (nullable). Don't add a tx-flow event that omits these.
