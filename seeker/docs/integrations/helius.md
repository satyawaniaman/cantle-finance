# Helius integration

Helius is Cantle's Solana RPC provider. There is no separate `@helius` SDK
dependency — Cantle talks to Helius over plain JSON-RPC through `web3.js`
and both `@solana/kit` majors, wrapped for metering.

## Two keys, two env vars

| Env var                               | Side                                                 | Notes                                                                                                                                   |
| ------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SOLANA_RPC_URL`          | Client (browser)                                     | A **domain-allowlisted** Helius key. Restricted to the app's deployed domain(s) in the Helius dashboard, since it ships to the browser. |
| `SOLANA_RPC_URL`                      | Server (`lib/env/server.ts`, `import "server-only"`) | Not domain-restricted. Never exposed to the client bundle — a client import of `server.ts` fails the build.                             |
| `NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL` | Client, optional                                     | `getProgramAccounts` fallback only (see below). Normally unset, since the Helius primary already serves GPA.                            |

Never reuse the server key on the client, and never widen the client key's domain allowlist to `*`.

## Cost instrumentation (the rpc-meter)

Sending one PostHog event per RPC call would cost more than the RPC call itself. Instead, `lib/analytics/rpc-meter.ts` counts calls in memory and flushes one aggregated `rpc_usage` event per route per window:

- `createRpcMeter(surface: "client" | "server")` → `{ record(method, route), drain() }`.
- `methodsFromJsonRpcBody(body)` parses both single and batch JSON-RPC bodies.
- `meteredFetch(meter, route, inner?)` wraps `fetch` and is passed into `web3.js`'s `Connection` (`new Connection(url, { fetch: meteredFetch(...) })`).
- `lib/solana/rpc.ts` wraps the two kit-major transports the same way: `createMeteredRpcV5` (app-level kit 5, used by `lend-read` and Privy) and `createMeteredRpcV2` (the `@solana/kit-v2` alias, used only by `lib/kamino/sdk.ts`).
- `lib/solana/priority-fee.ts` calls Helius's `getPriorityFeeEstimate` through the same injected metered fetch.

Flush cadence: client every 60s and on `visibilitychange → hidden` (route = `location.pathname`); server once per request inside `withServerMetrics` (route = the handler's route string). This is at most about one `rpc_usage` event per minute per active tab, plus one per server invocation — never one event per call.

## Connections

- `lib/solana/connection.ts` (client): `getConnection()` — singleton `web3.js` `Connection` on `NEXT_PUBLIC_SOLANA_RPC_URL` with the client meter, plus `getClientMeter()`.
- `lib/solana/connection.server.ts` (`server-only`): `getServerConnection()` on `SOLANA_RPC_URL` with the server meter, plus `getServerMeter()`.

## GPA fallback

`lib/solana/program-accounts.ts` takes `fallbackUrl` as a parameter (the caller passes `NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL` or nothing). The Helius primary key normally serves `getProgramAccounts` fine, so the fallback URL is typically left unset — it exists for the rare case where the primary key's plan doesn't allow GPA.

## Confirmation and fees

See `solana-tx-rules.md` for the rules every Helius-routed transaction follows: confirm by blockhash + `lastValidBlockHeight` (never bare-signature), never cap `maxRetries`, and always attach a priority fee (`clampPriorityFee` floors/caps the Helius estimate against `MAX_PRIORITY_FEE_LAMPORTS`).
