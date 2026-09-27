---
inclusion: always
---

# Tech stack and structure

Next.js 16.3.4 (React 19.2.8), shadcn base-nova on Base UI, Tailwind 4, bun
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
| `@tanstack/react-query` | 5.104.0 |
| `zod` | 4.6.5 |
| `server-only` | 0.0.1 |

`@solana/kit-v2` is used only inside `lib/kamino/sdk.ts`, so its types line up
with klend-sdk's nested kit 2.x. It is never used elsewhere.

## Directory layout

Paths below are relative to `seeker/`.

```
app/                    routes, layout, providers, dev-only (dev)/spike
components/             shared UI (ui/ for shadcn primitives)
hooks/                  shared React hooks
lib/<domain>/           borrow, solana, jupiter, kamino, privy, env,
                        analytics, query — one domain per folder
scripts/                *.mts live-check and spike scripts
docs/                   roadmap.md, integrations/*.md
public/logos/           one PNG per Launch_Ticker, lowercase ticker filename
```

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
  Signing_Path never branches on protocol.
