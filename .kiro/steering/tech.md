---
inclusion: always
---

# Tech stack and structure

Next.js 16.5.0 (React 19.2.8), shadcn base-nova on Base UI, Tailwind 4, bun
1.3.11. TypeScript throughout, no semicolons, double quotes, es5 trailing
commas (Prettier + Tailwind plugin, unchanged config).

## Pinned versions (no `^`/`~`)

| Package | Version |
|---|---|
| `@privy-io/react-auth` | 3.45.0 |
| `@solana/kit` | 5.5.1 |
| `@solana/kit-v2` (alias `npm:@solana/kit`) | 2.3.0 |
| `@solana/compat` | 5.5.1 |
| `@solana/web3.js` | 1.98.4 |
| `@kamino-finance/klend-sdk` | 12.0.0 |
| `@jup-ag/lend-read` | 0.0.14 |
| `@jup-ag/lend` | 0.3.0 |
| `bn.js` | 5.2.5 |
| `bs58` | 6.0.0 |
| `decimal.js` | 10.6.0 |
| `posthog-js` | 1.434.15 |
| `posthog-node` | 5.54.1 |
| `@tanstack/react-query` | 5.108.4 |
| `@tanstack/react-query-devtools` | 5.108.4 |
| `zod` | 4.6.7 |
| `server-only` | 0.0.1 |
| `@neondatabase/serverless` | 1.1.0 |
| `@streamflow/staking` | 13.4.0 |
| `@streamflow/common` | 13.4.0 |

Security overrides in `package.json` pin transitive `cross-spawn`,
`follow-redirects`, `ws`, `decode-uri-component`, `stream-json`,
`source-map-js`, `zod`, and `@modelcontextprotocol/sdk` to patched same-major
versions. Remove an override only after the direct dependency chain requires
the fixed version itself.

`resend`, `next-themes`, and `motion` were removed with the waitlist and the
landing page; no import of them remains.

`@solana/kit-v2` is imported only by `lib/kamino/sdk.ts` and
`lib/solana/rpc.ts` (`createMeteredRpcV2`), so its types line up with
klend-sdk's nested kit 2.x. It is never used elsewhere.

Scripts that import a server-only module (directly or through
`lib/kamino/sdk.ts`) run with `bun --conditions=react-server`, which lets
`import "server-only"` resolve without throwing; plain `bun` throws. The
`package.json` script entries set the flag.

Adding a dependency is allowed for launch work. Pin it exactly (no `^`/`~`),
add it to this table in the same commit, and put the `package.json` and
`bun.lock` change in its own commit. `@streamflow/staking` (with
`@streamflow/common`) is used for $CANTLE staking. Swap uses plain `fetch` against Jupiter Metis, so it needs no
package. Don't upgrade klend-sdk (12 → 13) or `@jup-ag/lend` (0.3 → 0.4)
unless a needed feature requires it; if so, do it as an isolated commit with
tests or a simulation.

## Directory layout

Paths below are relative to the repository root. One app on one host
(`single-app.md`).

```
proxy.ts                www./app./waitlist. → apex 308 redirects, geo-block
app/layout.tsx          the one root layout: fonts, dark theme, providers
app/globals.css         the one token set (design.md)
app/(app)/              product routes: / (Dashboard), /swap,
                        /cantle ($CANTLE), /security
app/(marketing)/        content routes in the same shell: /docs, /blog,
                        /whitepaper, /about, /terms, /privacy, /risk,
                        /cookies (group name kept from the merge; it no
                        longer means a separate site or host)
app/(dev)/spike         dev-only SDK spike page
app/api/<domain>/       server routes: market reads, positions, tx builds
components/             shared UI (ui/ for shadcn primitives,
                        <feature>/ for feature components)
content/                blog posts, FAQ, product copy
hooks/                  shared React hooks
lib/<domain>/           borrow, solana, jupiter, kamino, privy, env,
                        analytics, query, http, points, swap, token,
                        compliance, fees — one domain per folder
scripts/                *.mts live-check, spike, migration (never run by
                        agents), and unsigned-tx ops scripts
docs/                   roadmap.md, product-vision.md, integrations/*.md,
                        token-launch-runbook.md
public/logos/           one PNG per Launch_Ticker, lowercase ticker filename
public/brand/           Cantle mark and brand files, kebab-case names
```

The exact route paths and new `lib/` domains are the planner's call; update
this tree when they land.

## Naming and imports

- kebab-case filenames.
- Hooks are `use-*.ts` and export a `use*` function.
- Server-only modules either import `server-only` as their first line or are
  named `*.server.ts` (e.g. `connection.server.ts`).
- Import via the `@/` alias (`@/lib/...`, `@/components/...`), never deep
  relative paths across domains.

## TanStack Query conventions

- One `QueryClient` per app, built by `makeQueryClient()` in
  `lib/query/client.ts` (`staleTime: 15_000`, `refetchOnWindowFocus: false`,
  `retry: 1`).
- Query key format: `[protocol, resource, ...params]`, e.g.
  `["kamino", "reserves", KAMINO_XSTOCKS_MARKET]`.

## Server-only vs client split

- Server routes (`app/api/*/route.ts`) build unsigned transactions using the
  heavy SDKs and the server Helius key (`lib/solana/connection.server.ts`,
  `lib/env/server.ts`). These modules import `server-only` and fail the build
  if pulled into a client bundle.
- Client code resolves the wallet, checks the fee payer, signs, and
  broadcasts through `lib/privy/sign.ts` (the Signing_Path) and
  `lib/solana/connection.ts` (browser Helius key).
- Both protocols produce the same wire format (base64 v0 tx), so the
  Signing_Path never branches on protocol. Swap (Jupiter Metis) and
  staking (Streamflow) transactions use the same wire format and the same
  Signing_Path.

## Environment variables (names only)

Never print, copy, or commit a value from any `.env*` file. New launch
variables, all parsed through `lib/env/`:

- Server: `CANTLE_TREASURY`, `CANTLE_MULTISIG` (display only),
  `CANTLE_BORROW_FEE_BPS` (default 10), `CANTLE_SWAP_FEE_BPS` (default 20),
  `CHAINALYSIS_API_KEY`, `JUPITER_API_KEY` (`x-api-key` for `api.jup.ag`),
  `CRON_SECRET` (bearer secret for the points reconcile cron).
- Client: `NEXT_PUBLIC_KAMINO_REFERRER`, `NEXT_PUBLIC_CANTLE_MINT`,
  `NEXT_PUBLIC_CANTLE_STAKE_POOL`.
- Retired: `NEXT_PUBLIC_APP_HOSTNAME`, `NEXT_PUBLIC_WAITLIST_HOSTNAME`,
  `RESEND_API_KEY`, `WAITLIST_EMAIL_FROM`, `WAITLIST_SESSION_SECRET`.

A missing optional variable disables its feature cleanly; it never breaks
the page or falls back to a placeholder address.
