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

⚠ **As of 2026-10-06 both env vars hold the same key.** That is fine for local
development and must be fixed before the first public deploy — the browser one
ships inside the JS bundle, so shipping the server key there hands anyone who
views source a key with no restrictions on it. The procedure is below.

## Before deploy: restrict the browser key

### What's actually at risk

Scope this correctly before spending effort on it. A Helius API key is an
RPC/credits credential, not a signing credential. A leaked key cannot sign a
transaction, move funds, or touch a wallet — Cantle's signing happens in the
user's wallet via the Signing_Path, and Helius never sees a private key. The
entire blast radius of a leaked key is **credit consumption**: someone else
spending your RPC quota, which is a billing problem.
([Helius: securing your key](https://www.helius.dev/docs/waas/securing-your-key))

That's worth knowing because it tells you this is a cost control, not an
incident waiting to happen.

### The keys to create

In the Helius dashboard: the **RPCs** section → select a key → **Access
Control**. Two rule types are available there, Allowed Domains and Allowed
IPs/CIDRs.
([Helius: protect your keys](https://www.helius.dev/docs/rpc/protect-your-keys))

Create three keys, not one:

| Key | Set as | Access Control |
|---|---|---|
| `cantle-browser-prod` | `NEXT_PUBLIC_SOLANA_RPC_URL`, Production | Allowed Domains: `cantlefinance.xyz` (the `www.`, `app.`, and `waitlist.` hosts redirect to it) |
| `cantle-browser-preview` | `NEXT_PUBLIC_SOLANA_RPC_URL`, Preview + local `.env.local` | Allowed Domains: your preview domain, plus `localhost` |
| `cantle-server` | `SOLANA_RPC_URL`, both environments | No domain rule — see below |

**Three, because of the preview problem.** Adding `localhost` or a
`*.vercel.app` wildcard to the production key widens production to anything
served from those origins. Helius's own checklist calls for separate keys per
environment. Whether wildcard domains are accepted at all is worth confirming
in the dashboard; if they aren't, give previews a stable alias domain rather
than reaching for a wildcard.

**The server key gets no domain rule** and that's correct, not an oversight: a
server-to-server request carries no `Origin` header, so a domain rule would
reject every call. The non-forgeable alternative is an IP/CIDR rule — but
standard Vercel serverless egress IPs aren't static, so **don't plan on
IP-locking the server key** unless you're on a plan with dedicated egress.
Keep it server-side instead, which `lib/env/server.ts` already enforces at
build time via `server-only`.

### Know what a domain rule does and doesn't buy you

An `Origin` header is set by the browser but is trivially forged by anything
that isn't a browser. Helius says so plainly in their own comparison. So a
domain-restricted key stops casual reuse of a key scraped from your bundle; it
does not stop a determined party with curl.

The two boundaries that actually hold are: no key in the browser at all, or a
server key behind an IP rule. Given the Vercel IP caveat, Cantle's realistic
posture is: domain-restrict the browser key, keep the volume on the server,
and watch the credit graph.

Cantle's architecture already helps here. Because the app builds transactions
on the server, the heavy SDK reads use the server key. The browser only does
wallet balance reads, broadcast and confirmation, and Privy's subscriptions.

### The Secure RPC URL option, and the trap in our code

Helius also offers key-less **Secure RPC URLs** — masked endpoints with no
`api-key` in them, IP rate-limited to 5 RPS, meant to be safe in a frontend
(paid plans). Tempting, since there'd be no key in the bundle to leak.

**Do not just swap it in.** `lib/privy/provider.tsx` derives the WebSocket URL
from the HTTP one:

```ts
rpcSubscriptions: createSolanaRpcSubscriptions(rpcUrl.replace(/^http/, "ws"))
```

That is correct for a keyed URL, because Helius's documented WebSocket form is
the keyed HTTP form with the scheme swapped
(`wss://mainnet.helius-rpc.com/?api-key=…`). A Secure RPC URL has a different
shape (`https://<id>-fast-mainnet.helius-rpc.com`) and Helius does not document
a `wss://` equivalent for it. Blind string replacement would produce a URL that
may not serve subscriptions — and a failing subscription is quiet: you simply
stop getting updates, with no error to notice.

The 5 RPS ceiling is also worth measuring before adopting it, because
`sendAndConfirm` polls during confirmation and a single user mid-borrow may
approach it.

So if you want Secure RPC URLs: verify the WebSocket endpoint with Helius
first, then change `provider.tsx` to take an explicit WS URL (a new
`NEXT_PUBLIC_SOLANA_WS_URL`) instead of deriving it. Until then, the
domain-restricted keyed URL is the path the code already supports.

### Verifying it worked

After setting Allowed Domains on the browser key, a request with no `Origin`
should be refused:

```bash
curl -s -X POST "$BROWSER_RPC_URL" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'
```

Before the rule it returns `{"result":"ok"}`; after it, an authorization
error. That's the check that proves the rule is live. Then load the deployed
app on `cantlefinance.xyz` and confirm balances still read.

Keep the server key untested this way on purpose: it should keep working from
a terminal, because it has no domain rule.

### Checklist

- [ ] Browser key restricted to the production hostname
- [ ] Separate preview/local key; production's allowlist never contains `localhost`
- [ ] Server key is a **different** key, set only as `SOLANA_RPC_URL`, never `NEXT_PUBLIC_*`
- [ ] `curl` with no `Origin` is refused by the browser key
- [ ] The apex loads and reads balances; `www.`, `app.`, `waitlist.` redirect to it
- [ ] Both keys set in Vercel for Production and Preview separately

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
