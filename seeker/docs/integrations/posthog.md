# PostHog integration

## Packages (Pinned_Versions)

| Package        | Version  | Side                                                       |
| -------------- | -------- | ---------------------------------------------------------- |
| `posthog-js`   | 1.434.15 | Client                                                     |
| `posthog-node` | 5.54.1   | Server (`lib/analytics/server.ts`, `import "server-only"`) |

## No key → no-op

Without `NEXT_PUBLIC_POSTHOG_KEY` set, `capture`, `captureServer`, and `posthog.init` are all no-ops — they never throw. Call sites never need an extra "if key set" guard; the analytics module already handles it (Req 8.7).

## Init and the `/ingest` proxy (Req 8.2)

`instrumentation-client.ts` initializes posthog-js inside a try/catch, and does nothing without a key:

```ts
posthog.init(key, {
  api_host: "/ingest",
  ui_host: "https://us.posthog.com",
  person_profiles: "identified_only",
  autocapture: false, // off to control event cost
  capture_pageview: true,
})
```

Client traffic is routed through the Cantle_App's own domain (`cantlefinance.xyz` in production) via `next.config.ts` rewrites, rather than calling `us.i.posthog.com` directly from the browser:

```ts
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com"
const assets = host.replace(".i.posthog.com", "-assets.i.posthog.com")
// rewrites: /ingest/static/:path* -> assets, /ingest/array/:path* -> assets, /ingest/:path* -> host
```

`proxy.ts` exists (Next 16 renamed `middleware.ts` to `proxy.ts`), but it's there for the old-host redirects and the geo-block, not for PostHog. Its `matcher` excludes `/ingest`, so the rewrites above are unaffected — ingest traffic never reaches the Proxy. Any change to that matcher must keep the `/ingest` exclusion.

## Region: US by default, EU is a one-var switch

`NEXT_PUBLIC_POSTHOG_HOST` defaults to `https://us.i.posthog.com`. Switching the whole app to the EU region is just changing this one env var (which also drives the `-assets` rewrite target above) — no code change. (Open Decision D3 in design.md: US is the assumed default.)

## Event catalog and conventions

The typed catalog lives in `lib/analytics/events.ts` (`EventMap`, `EVENT_AREA`). Naming, the catalog-first rule, common properties, PII rules, and the RPC-metering rule are all documented in `.kiro/steering/analytics.md` — this doc doesn't repeat them; see that file for the authoritative rules agents follow when adding events.

## Server capture and flushing

`lib/analytics/server.ts` holds a module-singleton posthog-node client, configured `{ flushAt: 20, flushInterval: 0 }`. `withServerMetrics(route, handler)` wraps a route handler: it emits `server_fn_invoked`, drains `getServerMeter()` into one `rpc_usage` event, then flushes inside Next's `after()` so the flush doesn't block the response. Reuses the public `NEXT_PUBLIC_POSTHOG_KEY` — there's no separate server-only PostHog API key.

⚠ The `after()` import path for Next 16.3.4 should be re-verified against the Next docs at implementation time (design §3 flags this too).

## Identity

`identifyWallet(address, kind)` calls `posthog.identify(address)` once a wallet connects. The distinct id becomes the wallet address (or the Privy DID for embedded-only users before any wallet is resolved). On the server, `captureServer` reads identity from the `x-seeker-session-id` / `x-seeker-distinct-id` request headers, which the client fetch helper sets from `posthog.get_session_id()` / `posthog.get_distinct_id()`.
