# Design Document: seeker-foundation

## Overview

This is the Day-1 foundation for Cantle. It adds AI context (steering, skills, AGENTS.md, roadmap, integration docs), pinned dependencies, quality tooling, a typed env module, PostHog analytics, CI, modules ported from Aeras, and a Kamino + Jupiter SDK compatibility spike. It ships no product UI. The only UI is a dev-only `/spike` page.

The work is organized so the planner/executor model can run it: every section maps to Task_Cards with disjoint file ownership, grouped into waves (see [Work Breakdown](#work-breakdown-waves-and-file-ownership)).

### Facts verified while designing

| Fact | Source checked |
|---|---|
| The git root is the workspace root `rwa-borrowing-solana/` (moved from `seeker/.git`, history kept: `a01e336` on `main`, remote `satyawaniaman/rwa-solana`). `.kiro/` is versioned alongside `seeker/`. The move is staged but not committed (T0 commits it). A root `.gitignore` exists; `seeker/.gitignore` still applies inside `seeker/`. | `rwa-borrowing-solana/.git`, `git status` |
| Next 16 renamed `middleware.ts` to `proxy.ts` (Node runtime only). Cantle doesn't need a proxy file: the PostHog ingest proxy uses `rewrites`. | `node_modules/next/dist/docs/01-app/02-guides/upgrading/version-16.md` §"middleware to proxy" |
| `skipTrailingSlashRedirect` still exists in Next 16 config. `instrumentation-client.ts` is a supported root file convention. | `next/dist/server/config-shared.d.ts`, `docs/.../file-conventions/instrumentation-client.md` |
| `@kamino-finance/klend-sdk@12.0.0` depends on `@solana/kit ^2.3.0` and `@solana/compat ^2.3.0`. It takes props objects (`KaminoAction.buildDepositAndBorrowTxns(props)`) with `referrer?: Option<Address>` and a required `currentLedgerInstant` from `getCurrentLedgerInstant(rpc)`. | npm registry and `dist/classes/actionTypes.d.ts`, `dist/utils/ledger.d.ts` |
| `@jup-ag/lend-read@0.0.14` depends on `@solana/kit ^5.0.0` and `@solana/web3.js ^1.98.0`. | npm registry |
| `@jup-ag/lend@0.3.0` depends only on web3.js v1 (`^1.98.4`) and anchor 0.31. `getOperateIx` is still exported from `@jup-ag/lend/borrow` and returns `{ ixs, addressLookupTableAccounts, nftId }`. `getCurrentPosition` now requires `market: "main" \| "ethena" \| "galaxy"`. `OperateParams` has no referral or referrer field. | `dist/borrow/index.d.mts`, `dist/shared/lend.BLUqQy0R.d.mts` |
| `@privy-io/react-auth@3.45.0` has an optional peer `@solana/kit >=3.0.3`. | npm registry |
| Local bun is `1.3.11`. | `bun --version` |
| Aeras has no `.github/`. Its `vercel.json` only pins `regions: ["fra1"]`. | Aeras repo |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[app/ pages] --> Prov[app/providers.tsx]
    Prov --> Privy[lib/privy/provider.tsx]
    Prov --> RQ[TanStack Query]
    Prov --> PH[posthog-js/react]
    UI --> Sign[lib/privy/sign.ts<br/>Signing_Path]
    Sign --> Wallet[lib/privy/wallet.ts<br/>external first, embedded fallback]
    Sign --> SC[lib/solana/send-confirm.ts]
    SC --> ConnC[lib/solana/connection.ts<br/>NEXT_PUBLIC_SOLANA_RPC_URL + meter]
    PH -->|/ingest/*| Rewrites[next.config rewrites]
  end
  subgraph Server[Next route handlers]
    Route[app/api/*/route.ts] --> Kam[lib/kamino/sdk.ts<br/>klend-sdk + kit v2 alias]
    Route --> Jup[lib/jupiter/borrow.ts<br/>@jup-ag/lend + web3.js]
    Kam --> ConnS[lib/solana/connection.server.ts<br/>SOLANA_RPC_URL + meter]
    Jup --> ConnS
    Route --> PHS[lib/analytics/server.ts]
  end
  Kam -->|base64 wire tx| UI
  Jup -->|base64 wire tx| UI
  Rewrites --> PostHog[(PostHog)]
  PHS --> PostHog
  ConnC --> Helius[(Helius RPC)]
  ConnS --> Helius
```

Key decisions:

- **Build on the server, sign on the client (default for the execution spec).** Server routes build unsigned transactions. This keeps the heavy SDKs out of the client bundle and the server Helius key private. The client resolves the wallet, checks the fee payer, signs, and broadcasts through `send-confirm`. The spike still proves client-side bundling (Req 11.2), so client-side builds stay available as a fallback.
- **One wire format.** Both protocols produce base64-encoded v0 wire transactions (`BuiltTransaction`). The Signing_Path only sees bytes.
- **Two kit majors, no global override.** The app uses `@solana/kit@5.5.1`, which satisfies lend-read `^5` and Privy `>=3.0.3`. klend-sdk keeps its nested kit 2.x. Kamino-side code imports kit through the alias `@solana/kit-v2` (`npm:@solana/kit@2.3.0`), and only inside `lib/kamino/sdk.ts`.

## Directory Layout

```
rwa-borrowing-solana/                      (git root; D1 resolved)
├── .git/
├── .gitignore                             .DS_Store, .env*, !.env.example, .kiro/tmp_*
├── .github/workflows/ci.yml
├── .kiro/
│   ├── settings/mcp.json
│   ├── specs/seeker-foundation/           requirements.md, design.md, tasks.md, .config.kiro
│   │   └── handoffs/<task-id>.md          one executor handoff report per task
│   ├── steering/
│   │   ├── product.md                     inclusion: always
│   │   ├── agent-workflow.md              inclusion: always
│   │   ├── tech.md                        inclusion: always
│   │   ├── solana-tx-rules.md             inclusion: always
│   │   ├── protocols.md                   inclusion: fileMatch  seeker/{lib/kamino,lib/jupiter,lib/borrow,lib/solana,scripts}/**
│   │   ├── analytics.md                   inclusion: fileMatch  seeker/{lib/analytics,app/api}/**
│   │   └── design.md                      inclusion: fileMatch  seeker/{components,app}/**/*.tsx
│   └── skills/
│       ├── plan-tasks/SKILL.md
│       ├── execute-task/SKILL.md
│       ├── add-xstock-or-market/SKILL.md
│       ├── write-live-check-script/SKILL.md
│       └── add-analytics-event/SKILL.md
└── seeker/                                (Vercel Root Directory)
    ├── AGENTS.md
    ├── CLAUDE.md                          contains only `@AGENTS.md`
    ├── .env.example
    ├── vercel.json
    ├── instrumentation-client.ts          posthog-js init (no-op without key)
    ├── next.config.ts                     /ingest rewrites + skipTrailingSlashRedirect
    ├── docs/
    │   ├── roadmap.md
    │   └── integrations/{kamino,jupiter-lend,privy,helius,posthog,vercel,compat-spike}.md
    ├── app/
    │   ├── layout.tsx                     wraps children in <Providers>
    │   ├── providers.tsx
    │   ├── (dev)/spike/page.tsx           server component: notFound() in production
    │   ├── (dev)/spike/spike-client.tsx   "use client": dynamic-imports both SDKs
    │   └── api/spike/build/route.ts       server: imports both SDKs
    ├── components/borrow-table.ts
    ├── lib/
    │   ├── env/{schema,client,server}.ts, schema.test.ts
    │   ├── analytics/{events,common,sanitize,rpc-meter,client,server}.ts, sanitize.test.ts, rpc-meter.test.ts
    │   ├── borrow/{limit,sort}.ts + .test.ts
    │   ├── decimal.ts, decimal.test.ts, format.ts
    │   ├── solana/{constants,compute-budget,tx-bytes,send-confirm,priority-fee,program-accounts,connection,connection.server,rpc}.ts
    │   │         compute-budget.test.ts, tx-bytes.test.ts, priority-fee.test.ts
    │   ├── jupiter/{xstocks,borrow}.ts, borrow.test.ts
    │   ├── kamino/{reserves,sdk}.ts
    │   ├── privy/{provider.tsx,wallet.ts,wallet-pick.ts,sign.ts}, wallet-pick.test.ts
    │   └── query/client.ts
    ├── scripts/
    │   ├── lib/check.mts
    │   ├── jupiter-vaults-check.mts
    │   ├── kamino-reserves-check.mts
    │   └── compat-spike-check.mts
    └── public/logos/{aaplx,tslax,nvdax,metax,googlx,mstrx,spyx,qqqx,hoodx,crclx}.png
```

Steering front-matter format (paths are relative to the workspace root):

```markdown
---
inclusion: fileMatch
fileMatchPattern: "seeker/{lib/kamino,lib/jupiter,lib/borrow,lib/solana,scripts}/**"
---
```

## Components and Interfaces

### 1. Dependencies and tooling (Req 6, 11.1)

Every version below is pinned exactly (no `^` or `~`). Versions marked ⚠ must be confirmed at install time. If a pin changes, record the new value in `docs/integrations/compat-spike.md`.

| Package | Version | Why / notes |
|---|---|---|
| `@privy-io/react-auth` | 3.45.0 | Auth, external and embedded Solana wallets |
| `@solana/kit` | 5.5.1 | App-level kit. Satisfies lend-read `^5` and Privy `>=3.0.3`. Latest is 8.3.0, but lend-read caps at 5.x. |
| `@solana/kit-v2` | `npm:@solana/kit@2.3.0` ⚠ | Alias used only by `lib/kamino/sdk.ts` so its types match klend-sdk's nested kit 2.x. Verify that bun resolves the alias and that `Address`/`TransactionSigner` brands line up with klend's copy. If they don't, cast at the boundary and record it. |
| `@solana/compat` | 5.5.1 | web3.js ↔ kit conversions on the kit-5 side |
| `@solana/web3.js` | 1.98.4 | Required by `@jup-ag/lend` (`^1.98.4`), and proven in Aeras. 1.99.0 exists but is not adopted. |
| `@kamino-finance/klend-sdk` | 12.0.0 | Kamino reads and tx building |
| `@jup-ag/lend-read` | 0.0.14 | Jupiter Lend on-chain reads |
| `@jup-ag/lend` | 0.3.0 | Jupiter Lend tx building (`/borrow` subpath) |
| `bn.js` | 5.2.5 | Required by both SDKs |
| `bs58` | 6.0.0 | Position NFT discovery filters |
| `decimal.js` | 10.6.0 | Shares the `Decimal` type with klend-sdk (APY/LTV fields) |
| `posthog-js` | 1.434.15 | Client analytics |
| `posthog-node` | 5.54.1 | Server analytics |
| `@tanstack/react-query` | 5.104.0 | Data fetching |
| `@tanstack/react-query-devtools` | 5.104.0 | Dev only (rendered when `APP_ENV=development`) |
| `zod` | 4.6.5 | Env schemas |
| `server-only` | 0.0.1 | Build-time guard for server env |
| `@solana-program/system`, `token`, `memo` | ⚠ conditional | Optional Privy peers. Install only if `next build` fails to resolve them, and pick the newest version whose peer range accepts kit 5. |
| `buffer` | 6.0.3 ⚠ conditional | Only if Turbopack doesn't polyfill `Buffer` for anchor/klend in the browser (spike check) |
| dev: `@types/bun` | 1.4.2 | `bun:test` types |
| dev: `@types/bn.js` | 5.2.0 | |
| dev: `fast-check` | 4.10.2 | Property tests under `bun test` |

Dropped from Aeras: `@solana/spl-token` (token program IDs move into `lib/solana/constants.ts`), viem, supabase, trustware, `@privy-io/node`, and vitest.

No `overrides` block by default. If the spike finds a runtime clash between hoisted `@solana/*` subpackages, the fix and the reason go in `compat-spike.md`.

`package.json` changes (all made by one task, T0):

```jsonc
{
  "packageManager": "bun@1.3.11",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint",
    "format": "prettier --write \"**/*.{ts,tsx,mts}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,mts}\"",
    "typecheck": "tsc --noEmit",
    "test": "bun test",
    "check:jupiter": "bun scripts/jupiter-vaults-check.mts",
    "check:kamino": "bun scripts/kamino-reserves-check.mts",
    "spike:check": "bun scripts/compat-spike-check.mts"
  }
}
```

The existing ESLint flat config and `.prettierrc` stay as they are (Req 6.4). Other changes: add `!.env.example` to `seeker/.gitignore` (the root `.gitignore` already has it), and add `.next`, `bun.lock`, and `public` to `.prettierignore`. bun loads `.env.local` automatically for scripts, so scripts need no dotenv.

### 2. Env module (Req 7)

```ts
// lib/env/schema.ts: pure, importable anywhere (tests, scripts)
import { z } from "zod"

const url = z.url()
const base58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)

export const clientSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z.enum(["development", "preview", "production"]).default("development"),
  NEXT_PUBLIC_PRIVY_APP_ID: z.string().min(1),
  NEXT_PUBLIC_SOLANA_RPC_URL: url,                    // Helius browser key (domain-allowlisted)
  NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL: url.optional(),// GPA fallback only, see program-accounts
  NEXT_PUBLIC_POSTHOG_KEY: z.string().optional(),     // absent → analytics no-op
  NEXT_PUBLIC_POSTHOG_HOST: url.default("https://us.i.posthog.com"),
  NEXT_PUBLIC_KAMINO_REFERRER: base58.optional(),
  NEXT_PUBLIC_JUPITER_REFERRER: base58.optional(),    // reserved; unused until Jupiter supports it
})

export const serverSchema = z.object({
  SOLANA_RPC_URL: url,                                // Helius server key (not domain-restricted)
  PRIVY_APP_SECRET: z.string().optional(),            // reserved for server token verification (execution spec)
  SPIKE_WALLET_ADDRESS: base58.optional(),            // compat spike only
})

/** Throws `Invalid env: NAME (reason)` listing every failing variable by name. */
export function parseEnv<T extends z.ZodType>(schema: T, source: Record<string, string | undefined>, label: "client" | "server"): z.infer<T>
```

- `lib/env/client.ts` builds the source object from literal `process.env.NEXT_PUBLIC_*` reads, because Next only inlines literal accesses. It exports `clientEnv = parseEnv(clientSchema, {...}, "client")`. The schema only has `NEXT_PUBLIC_` keys (Req 7.1).
- `lib/env/server.ts` starts with `import "server-only"`, so a client import fails `next build` (Req 7.3). It exports `serverEnv`.
- Scripts and tests never import `server.ts`. They call `parseEnv(serverSchema, process.env, "server")` directly, which avoids the `server-only` throw outside the `react-server` condition.
- PostHog server capture reuses the public project key (`NEXT_PUBLIC_POSTHOG_KEY`). posthog-node needs no separate secret, so there's no `POSTHOG_API_KEY`.
- `.env.example` lists every variable above with an empty value and a one-line comment (Req 7.4).

### 3. Analytics (Req 8)

**`lib/analytics/events.ts`**: the typed catalog.

```ts
export type Protocol = "kamino" | "jupiter"
export type TxAction = "deposit_and_borrow" | "borrow" | "repay" | "withdraw"
export type FeatureArea = "auth" | "compare" | "borrow" | "positions" | "system"

/** Revenue attribution, required on every borrow-flow tx event (Req 8.5). */
export interface BorrowRevenueProps {
  protocol: Protocol
  ticker: LaunchTicker            // from lib/jupiter/xstocks
  action: TxAction
  usdc_amount: number             // display USD, for PostHog sums
  usdc_amount_atomic: string      // exact
  referrer_account: string | null
}

export interface EventMap {
  // funnel (Req 8.3)
  wallet_connected:   { wallet_kind: "external" | "embedded"; wallet_client: string }
  ticker_selected:    { ticker: LaunchTicker; kamino_only: boolean }
  comparison_viewed:  { ticker: LaunchTicker; protocols_shown: Protocol[]; best_apy_protocol: Protocol | null }
  tx_build_started:   BorrowRevenueProps
  tx_built:           BorrowRevenueProps & { tx_count: number; bytes: number; duration_ms: number }
  tx_sign_requested:  BorrowRevenueProps & { tx_index: number }
  tx_signed:          BorrowRevenueProps & { tx_index: number }
  tx_confirmed:       BorrowRevenueProps & { tx_index: number; signature: string; duration_ms: number }
  tx_failed:          BorrowRevenueProps & { stage: "build" | "sign" | "send" | "confirm"; failure_kind: string; message: string }
  // cost attribution (Req 8.4)
  privy_login:        { login_method: string; is_new_user: boolean }   // MAU
  rpc_usage:          { surface: "client" | "server"; route: string; window_ms: number; total_calls: number; calls_by_method: Record<string, number> }
  server_fn_invoked:  { route: string; method: string; status: number; duration_ms: number }
  sdk_tx_built:       { protocol: Protocol; action: TxAction; surface: "client" | "server"; ix_count: number; tx_count: number; bytes: number; duration_ms: number }
}
export type EventName = keyof EventMap
export const EVENT_AREA: Record<EventName, FeatureArea>   // so callers never pass feature_area
```

**`lib/analytics/common.ts`**: `commonProps(event, ctx) → { feature_area, app_env, $session_id?, distinct_id? }` (Req 8.6). On the client, posthog-js supplies session and distinct id automatically. On the server, both come from request headers `x-seeker-session-id` and `x-seeker-distinct-id`, which the client fetch helper sets from `posthog.get_session_id()` and `posthog.get_distinct_id()`. The distinct id is the wallet address after `posthog.identify(address)`, or the Privy DID for embedded-only users.

**`lib/analytics/sanitize.ts`**: `sanitizeProps(props)` is applied by both capture functions. It drops any key matching `/email|private|secret|seed|mnemonic|keypair/i` and replaces any string value that looks like an email with `"[redacted]"` (Req 8.8). Base58 wallet addresses are allowed.

**`lib/analytics/client.ts`** (`"use client"`):

```ts
export function capture<E extends EventName>(event: E, props: EventMap[E]): void // no-op if !clientEnv.NEXT_PUBLIC_POSTHOG_KEY (Req 8.7)
export function identifyWallet(address: string, kind: "external" | "embedded"): void
```

**`lib/analytics/server.ts`** (`import "server-only"`):

```ts
export function captureServer<E extends EventName>(event: E, props: EventMap[E], req: Request): void  // queued; no-op without key
export function withServerMetrics(route: string, handler: (req: Request) => Promise<Response>): (req: Request) => Promise<Response>
// emits server_fn_invoked + drains the server rpc meter into one rpc_usage, then after(() => posthog.flush())
```

posthog-node client is a module singleton with `{ flushAt: 20, flushInterval: 0 }`. Flushing inside `after()` from `next/server` means the response isn't blocked. ⚠ Verify the `after` import path in Next 16 docs.

**Init and ingest proxy (Req 8.2).** `instrumentation-client.ts` calls `posthog.init(key, { api_host: "/ingest", ui_host: "https://us.posthog.com", person_profiles: "identified_only", autocapture: false, capture_pageview: true })` inside try/catch, and does nothing without a key. Autocapture is off to control event cost. `next.config.ts`:

```ts
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com"
const assets = host.replace(".i.posthog.com", "-assets.i.posthog.com")
const nextConfig: NextConfig = {
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${assets}/static/:path*` },
      { source: "/ingest/array/:path*",  destination: `${assets}/array/:path*` },
      { source: "/ingest/:path*",        destination: `${host}/:path*` },
    ]
  },
}
```

No `proxy.ts` is needed. If one is added later, its matcher must exclude `/ingest`.

**Helius cost instrumentation (`lib/analytics/rpc-meter.ts`).** Sending one event per RPC call would cost more than the RPC itself. Instead, calls are counted in memory and flushed as one aggregated `rpc_usage` event per window.

```ts
export interface RpcMeter {
  record(method: string, route: string): void
  drain(): Array<EventMap["rpc_usage"]>   // one entry per route; resets counts
}
export function createRpcMeter(surface: "client" | "server", now?: () => number): RpcMeter
export function methodsFromJsonRpcBody(body: unknown): string[]      // single + batch payloads
export function meteredFetch(meter: RpcMeter, route: () => string, inner?: typeof fetch): typeof fetch
```

- web3.js: `new Connection(url, { commitment: "confirmed", fetch: meteredFetch(meter, route) })`.
- kit 5 (lend-read, Privy) and kit 2 (klend): `lib/solana/rpc.ts` wraps `createDefaultRpcTransport({ url })` in a transport that calls `meter.record(payload.method, route())`, then builds the RPC with `createSolanaRpcFromTransport`. There are two factories, one per kit major.
- `priority-fee.ts` calls Helius `getPriorityFeeEstimate` through the injected metered fetch.
- Client flush: every 60 s and on `visibilitychange → hidden`. The route is `location.pathname`. That's at most about one event per minute per active tab.
- Server flush: once per invocation inside `withServerMetrics`. The route is the handler's route string.

### 4. Providers (Req 10.6)

```tsx
// app/providers.tsx  ("use client")
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(makeQueryClient)          // lib/query/client.ts
  return (
    <ThemeProvider>                                        {/* existing components/theme-provider */}
      <PostHogProvider client={posthog}>                   {/* posthog-js/react; client is inert without key */}
        <PrivyAuthProvider>                                {/* lib/privy/provider.tsx */}
          <QueryClientProvider client={queryClient}>
            {children}
            {clientEnv.NEXT_PUBLIC_APP_ENV === "development" && <ReactQueryDevtools />}
          </QueryClientProvider>
        </PrivyAuthProvider>
      </PostHogProvider>
    </ThemeProvider>
  )
}
```

`app/layout.tsx` swaps `<ThemeProvider>` for `<Providers>`. Fonts and classes stay as they are (Req 2.8).

`lib/query/client.ts`: `makeQueryClient()` sets `staleTime: 15_000`, `refetchOnWindowFocus: false`, and `retry: 1`. Query-key convention: `[protocol, resource, ...params]`, for example `["kamino", "reserves", KAMINO_XSTOCKS_MARKET]`. This is documented in `tech.md`.

### 5. Privy wallet resolution and Signing_Path (Req 10.6, 11.4)

**`lib/privy/provider.tsx`** is ported from Aeras with these changes:

```tsx
<PrivyProvider appId={clientEnv.NEXT_PUBLIC_PRIVY_APP_ID} config={{
  loginMethods: ["wallet", "email", "google"],
  appearance: {
    walletChainType: "solana-only",
    walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack", "wallet_connect"],
    landingHeader: "Sign in to Cantle",
  },
  externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },   // ⚠ verify export in 3.45
  embeddedWallets: {
    solana: { createOnLogin: "users-without-wallets" },  // email/social users get an embedded fallback
    ethereum: { createOnLogin: "off" },
  },
  solana: { rpcs: { "solana:mainnet": { rpc: createSolanaRpc(url), rpcSubscriptions: createSolanaRpcSubscriptions(url.replace(/^http/, "ws")) } } },
}}>
```

Removed from the Aeras version: the EVM chains, legal links, the access-token registrar, and `showWalletUIs: false`. Cantle keeps Privy's confirmation UI for embedded wallets.

**`lib/privy/wallet-pick.ts`**: a pure resolver with no Privy import, so bun can test it.

```ts
export type WalletKind = "external" | "embedded"
/** Privy lists wallets most-recently-connected first. Prefer the first external wallet, else the embedded one. */
export function pickActiveSolanaWallet<W extends { address: string }>(
  wallets: readonly W[], embeddedAddresses: ReadonlySet<string>,
): { wallet: W; kind: WalletKind } | null
```

**`lib/privy/wallet.ts`** (`"use client"`): `useActiveSolanaWallet(): { active: { wallet: ConnectedStandardSolanaWallet; address: string; kind: WalletKind } | null; ready: boolean }`. It reads embedded addresses from `user.linkedAccounts` (`walletClientType === "privy"`, `chainType === "solana"`), as the Aeras `lib/privy/solana.ts` does, then calls `pickActiveSolanaWallet` over `useWallets().wallets`.

**`lib/privy/sign.ts`**: the Signing_Path, the only code that signs.

```ts
export type TxInput = Uint8Array | string                // string = base64 wire tx
export interface SignableTx { transaction: TxInput; window?: ConfirmWindow }
export interface SignAndSendMeta { revenue?: BorrowRevenueProps }   // enables tx_* funnel events

/** Signs and broadcasts sequentially; resolves with one signature per tx. */
export function useSignAndSend(): (txs: SignableTx | SignableTx[], meta?: SignAndSendMeta) => Promise<string[]>
```

For each tx: `toTxBytes(input)`, then `assertFeePayer(bytes, active.address)`, which throws if the payer isn't the active wallet. Then `useSignTransaction().signTransaction({ transaction: bytes, wallet })` (from `@privy-io/react-auth/solana`), then `sendAndConfirm(getConnection(), signed, window)`. Along the way it emits `tx_sign_requested`, `tx_signed`, and `tx_confirmed`, or `tx_failed` with `failure_kind` taken from `SolanaSendError.kind` or `"user_rejected"`. Privy's `signAndSendTransaction` is never used, because broadcasting and confirmation must follow `solana-tx-rules.md`.

**`lib/solana/tx-bytes.ts`**: pure helpers shared by the signing path, the spike, and tests.

```ts
export function base64ToBytes(b64: string): Uint8Array
export function bytesToBase64(bytes: Uint8Array): string
export function toTxBytes(input: TxInput): Uint8Array
export interface WireTxInfo { version: 0 | "legacy"; feePayer: string; recentBlockhash: string; numRequiredSignatures: number; instructionCount: number; byteLength: number }
export function inspectWireTx(bytes: Uint8Array): WireTxInfo              // via web3.js VersionedTransaction.deserialize
export function assertFeePayer(bytes: Uint8Array, expected: string): void
export const MAX_TX_BYTES = 1232
```

### 6. Solana primitives

**`lib/solana/constants.ts`** (new; replaces Aeras `lib/jupiter/constants.ts` and the spl-token imports): `USDC_MINT`, `USDC_DECIMALS`, `TOKEN_PROGRAM_ID`, `TOKEN_2022_PROGRAM_ID`, `COMPUTE_BUDGET_PROGRAM_ID`, `SOLSCAN_TX_BASE`. All are base58 strings.

**`lib/solana/compute-budget.ts`**: version-agnostic instruction encoding. Every tx gets a priority fee (Req 2.4), and neither kit major needs `@solana-program/compute-budget`, whose latest release requires kit 8.

```ts
export function encodeSetComputeUnitPrice(microLamports: bigint): Uint8Array   // [3, u64 LE]
export function encodeSetComputeUnitLimit(units: number): Uint8Array            // [2, u32 LE]
export function decodeComputeBudgetIx(data: Uint8Array): { kind: "price"; microLamports: bigint } | { kind: "limit"; units: number }
export function web3ComputeBudgetIxs(p: { units: number; microLamports: bigint }): TransactionInstruction[]
export function kitComputeBudgetIxs(p: { units: number; microLamports: bigint }): Array<{ programAddress: string; accounts: []; data: Uint8Array }>
```

**`lib/solana/rpc.ts`**: `createMeteredRpcV5(url, meter, route)` (kit 5) and `createMeteredRpcV2(url, meter, route)` (kit-v2 alias, for klend). **`connection.ts`** (client): `getConnection()`, a singleton web3.js `Connection` on `NEXT_PUBLIC_SOLANA_RPC_URL` with the client meter. **`connection.server.ts`** (`server-only`): `getServerConnection()` on `SOLANA_RPC_URL` with the server meter, plus `getServerMeter()`.

### 7. Ported modules (Req 10)

| Source (Aeras) | Target (Cantle) | Changes |
|---|---|---|
| `lib/borrow/limit.ts` + test | `lib/borrow/limit.ts` + test | Logic unchanged. Test: `vitest` → `bun:test` (`import { describe, expect, it } from "bun:test"`). Prettier reformat (no semis). Add fast-check properties 1–3. |
| `lib/borrow/sort.ts` + test | same | Venue comment reduced to Kamino and Jupiter Lend. Test converted to bun. |
| `lib/decimal.ts` + test | same | Comment reference to `lib/trustware/amounts.ts` removed. Test converted, plus property 4. |
| `lib/format.ts` | same | Unchanged |
| `lib/solana/send-confirm.ts` | same | Logic unchanged. `BuiltTransaction` gains optional `protocol?: Protocol` and `label?: string`. Comments mentioning Trustware and KTX trimmed. |
| `lib/solana/priority-fee.ts` | same | Pure `clampPriorityFee(estimate, computeUnitLimit): number` extracted and tested. `heliusEstimate` takes an injected `fetch` (metered). Return type becomes `bigint` micro-lamports for `compute-budget.ts`. |
| `lib/solana/program-accounts.ts` | same | `fallbackUrl` becomes a parameter (the caller passes `clientEnv.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL` or nothing). Probe logic kept. Comment updated: the Helius primary serves GPA, so the fallback is normally unset. |
| `lib/jupiter/xstocks.ts` | same | Launch_Tickers only (10). Adds `protocols: readonly Protocol[]` and exports `type LaunchTicker`, `isKaminoOnly(x)`, `LAUNCH_TICKERS`. `category` limited to `"stocks" \| "indices"`. `coingeckoId` dropped. The `tokens/logos` import and `assetIdentity` fallback are removed (monogram fallback lives in UI). `logo: "/logos/<symbol-lowercase>.png"`. |
| `lib/jupiter/constants.ts` (partial) | `lib/solana/constants.ts` | USDC constants only |
| `lib/jupiter/borrow.ts` | `lib/jupiter/borrow.ts` | Keeps `XSTOCK_BORROW_VAULTS` (77–80), `parseLiveVault` with `Math.expm1(bps/1e4)`, `findExistingNftId`, `fetchPositionState`, and exchange-price reads (Req 10.4). Changes: storage key `seeker:borrow:<wallet>:<vaultId>` (Req 10.5). `@solana/spl-token` replaced by constants. `getCurrentPosition({ ..., market: "main" })` for the 0.3.0 API. `buildOperateTx` prepends `web3ComputeBudgetIxs` and returns `BuiltTransaction` with `lastValidBlockHeight`. `fetchLiveVaultStateViaProxy` removed (the read-layer spec defines the route). `getProgramAccountsWithFallback` receives the fallback URL. |
| `lib/kamino/reserves.ts` | same | Import `USDC_MINT` from `lib/solana/constants`. Keep the market, LUT, USDC reserve, and the 10 collateral reserves (exactly the Kamino Launch_Tickers). `KAMINO_ALLOWED_RESERVES` kept. |
| `components/borrow-table.ts` | same | Imports `XStock` from `lib/jupiter/xstocks` and `BorrowSortRow` from `lib/borrow/sort`. Aave and gold comment lines removed. Column constants kept. |
| `lib/privy/provider.tsx` | same | See §5 |
| `lib/privy/sign.ts` + `solana.ts` | `lib/privy/sign.ts`, `wallet.ts`, `wallet-pick.ts` | Embedded-only resolution replaced with external first and embedded fallback. Single `useSignAndSend`. |
| `lib/solana/balances.ts` (partial) | `lib/solana/connection.ts` | Only the `getConnection()` singleton pattern. Balances are deferred to the read-layer spec. |
| `scripts/kamino-first-position-check.mts` (pattern) | `scripts/lib/check.mts` | `check(label, ok, detail)`, failure counter, and `finish()` → `process.exit(failures ? 1 : 0)`. Env comes from bun's auto `.env.local`. |
| `public/logos/{apple,tesla,nvidia-eye,meta,google,strategy,spy,qqq,circle}.png`, `markets/HOOD.png` | `public/logos/<ticker>.png` | Copied and renamed per ticker. All 10 exist in Aeras. |

Excluded (Req 10.9): embedded-only wallet logic, access-token registrar, Supabase, Trustware, EVM/viem, perps, Rain, terminal/news, strategies/looping, and legal pages.

### 8. Kamino builder (`lib/kamino/sdk.ts`) (Req 11.3)

This is the only file that imports `@kamino-finance/klend-sdk` or `@solana/kit-v2`.

```ts
export interface KaminoBorrowArgs {
  owner: string                    // base58, fee payer
  collateral: KaminoCollateralReserve
  collateralAtomic: bigint         // 0n = borrow only
  borrowUsdcAtomic: bigint
  rpcUrl: string
  referrer?: string                // NEXT_PUBLIC_KAMINO_REFERRER
  priorityMicroLamports: bigint
}
export async function buildKaminoBorrow(args: KaminoBorrowArgs): Promise<BuiltTransaction[]>
```

Flow:

1. `rpc = createMeteredRpcV2(rpcUrl, …)`.
2. `market = await KaminoMarket.load(rpc, address(KAMINO_XSTOCKS_MARKET), DEFAULT_RECENT_SLOT_DURATION_MS)`.
3. `ledger = await getCurrentLedgerInstant(rpc)`.
4. `owner = createNoopSigner(address(args.owner))`.
5. Build the action: `KaminoAction.buildDepositAndBorrowTxns({ kaminoMarket, amount, reserveAddress, owner, obligation: new VanillaObligation(PROGRAM_ID), useV2Ixs: true, scopeRefreshConfig: undefined, includeAtaIxs: true, referrer: args.referrer ? some(address(args.referrer)) : none(), currentLedgerInstant: ledger, … })`. Use `buildBorrowTxns` when `collateralAtomic === 0n`. ⚠ Confirm the exact props interface for `buildDepositAndBorrowTxns` and the export names at install.
6. `ixs = [...kitComputeBudgetIxs, ...action.setupIxs, ...action.lendingIxs, ...action.cleanupIxs]`.
7. Build the message with kit v2: `createTransactionMessage({ version: 0 })`, set the fee payer and the blockhash lifetime from `getLatestBlockhash` (keep `lastValidBlockHeight`), append instructions, compress with the LUTs (`action.luts` plus `KAMINO_XSTOCKS_MARKET_LUT`, fetched via `fetchAddressesForLookupTables`), `compileTransaction`, then `getBase64EncodedWireTransaction`.
8. If the wire size is over `MAX_TX_BYTES`, split: setup ixs go in tx 1 and lending + cleanup in tx 2, each with its own compute-budget ixs. The spike records whether a first-time user needs 1 or 2 txs.

### 9. Compat spike (Req 11)

| Artifact | Purpose |
|---|---|
| `app/api/spike/build/route.ts` | `POST { protocol, owner, ticker, collateralAtomic, borrowUsdcAtomic }` → `{ txs: BuiltTransaction[], info: WireTxInfo[] }`. Imports both SDKs statically, which proves server bundling. Wrapped in `withServerMetrics`. Returns 404 when `APP_ENV === "production"`. |
| `app/(dev)/spike/page.tsx` + `spike-client.tsx` | Dev page. Buttons: "Build on server" (calls the route), "Build in browser" (`await import("@/lib/kamino/sdk")` / `@/lib/jupiter/borrow`, which proves client bundling), and "Sign & send via Signing_Path" (disabled unless a wallet is connected, with an explicit confirm). Displays `WireTxInfo` per tx. `page.tsx` calls `notFound()` in production. |
| `scripts/compat-spike-check.mts` | Headless path under bun. Builds both protocols for `SPIKE_WALLET_ADDRESS` (defaults to a known funded public wallet for bytes-only runs), then runs `inspectWireTx`, `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`), and prints the table for the doc. |
| `docs/integrations/compat-spike.md` | Resolved versions (`bun pm ls` for kit, compat, and web3 copies), overrides, bundle impact, per-SDK go/no-go, fallbacks |

Bundle impact: Next 16 `next build` no longer prints per-route sizes. Measure by comparing total `.next/static/chunks` bytes before and after the SDK imports, plus the `/spike` client chunk sizes. ⚠ Use `next experimental-analyze` instead if this Next version provides it.

**Go/no-go per SDK.** GO only if all of these hold:

1. It installs under `bun install --frozen-lockfile`.
2. `bun run build` passes with the SDK imported by both the server route and the client component. Try Turbopack, the default, first. If only `--webpack` works, record that.
3. The builder returns ≥1 tx that `inspectWireTx` parses, with `feePayer === owner`, `byteLength ≤ 1232`, and a compute-unit-price ix present.
4. Simulation shows only program-level errors caused by balances (for example insufficient funds or collateral). Account-resolution or deserialization errors mean no-go.
5. The bytes pass through `useSignAndSend` up to the wallet prompt. A signed broadcast is an optional manual step with a small amount on a funded wallet.

**Fallbacks (Req 11.6):**

- Kamino: first try a server-only klend-sdk (`serverExternalPackages: ["@kamino-finance/klend-sdk"]`, no client import). If that fails, use the Kamino KTX REST API that Aeras used (it returns a compiled tx; the Signing_Path already accepts foreign-built bytes with no `window`). ⚠ Confirm the KTX endpoint URL and record it.
- Jupiter: server-only `@jup-ag/lend`. If that fails, use the Jupiter Lend REST API described at `developers.jup.ag/docs/lend/api-vs-sdk`.
- A missing `Buffer` in the browser is fixed with the `buffer` polyfill imported in `instrumentation-client.ts`.

### 10. Live check scripts (Req 10.7, 10.8)

- `scripts/jupiter-vaults-check.mts`: fetches `https://api.jup.ag/lend/v1/borrow/vaults`. For each `XSTOCK_BORROW_VAULTS` entry it asserts that the id exists, the supply mint matches `collateralMint`, the borrow mint is `USDC_MINT`, and the vault state address matches (if the API exposes it). For every Launch_Ticker whose `protocols` includes `"jupiter"`, it asserts a registry entry exists. xStock/USDC vaults in the API but not in the registry produce a warning only.
- `scripts/kamino-reserves-check.mts`: fetches `https://api.kamino.finance/kamino-market/{KAMINO_XSTOCKS_MARKET}/reserves/metrics`. It asserts the USDC reserve `97zoyw…` is present, each `KAMINO_XSTOCK_COLLATERALS` reserve is present with a matching mint, and every Launch_Ticker has a Kamino reserve.
- Both print every mismatch and exit 1 on any failure.

### 11. CI and hosting (Req 9)

Root `.github/workflows/ci.yml` (the git root is the workspace root). All `run` steps execute in `seeker/`:

```yaml
name: CI
on:
  pull_request:
    paths: ["seeker/**", ".github/workflows/ci.yml"]
  push:
    branches: [main]
    paths: ["seeker/**", ".github/workflows/ci.yml"]
defaults:
  run:
    working-directory: seeker
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: 1.3.11
      - uses: actions/cache@v4
        with:
          path: ~/.bun/install/cache
          key: bun-${{ runner.os }}-${{ hashFiles('seeker/bun.lock') }}
      - run: bun install --frozen-lockfile
      - run: bun run typecheck
      - run: bun run lint
      - run: bun run format:check
      - run: bun test
```

Any failed step fails the job, which reports a failed check on the PR (Req 9.2). The `paths` filter skips docs-only `.kiro/` changes but always runs for `seeker/**`. Don't mark this check as required in branch protection while the filter is on, or PRs that skip it will hang as pending. `next build` isn't in CI because it needs real env. Vercel preview builds cover it.

`seeker/vercel.json` (stays in `seeker/`, next to the app): `{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["iad1"] }`. `iad1` is a default near PostHog US and Helius, and can be changed.

`docs/integrations/vercel.md` documents:

- Project Root Directory: `seeker` (Req 9.4). Vercel reads `seeker/vercel.json` and `seeker/bun.lock` from there. Optionally set "Ignored Build Step" to skip builds when nothing under `seeker/` changed.
- Framework preset and the bun install command.
- An env matrix:
  - Production and Preview: `NEXT_PUBLIC_APP_ENV` (`production` / `preview`), Privy app id, the Helius browser URL with that domain allowlisted, `SOLANA_RPC_URL`, the PostHog key and host, and the Kamino referrer.
  - Preview may use a separate PostHog project.
  - `SPIKE_WALLET_ADDRESS` is never set in Production.

### 12. Referrer research (Req 5.4, 5.5)

- **Kamino:** supported. Pass `referrer: some(address(REFERRER))` in `Build*TxnsProps`. It takes effect when the user's `UserMetadata` is first initialized (the setup ixs of their first action), and a user can't change it afterwards. For fees to accrue, the referrer needs a `ReferrerTokenState` per reserve, and klend-sdk exposes `buildWithdrawReferrerFeeTxns` for claiming. ⚠ Confirm the ReferrerTokenState init helper name and whether referrer fees apply in the xStocks market.
- **Jupiter Lend:** no referrer or referral parameter in `@jup-ag/lend@0.3.0` (`OperateParams`, `getOperateIx`). Jupiter's referral program docs cover Swap, Trigger, Ultra, and the Offerbook product, not Lend vault borrows. Status: **not supported (open)**. Sources checked: the 0.3.0 typings, `developers.jup.ag/docs/lend`, `hub.jup.ag/docs/tool-kits/referral-program`, and `docs.jup.ag/user-docs/earn/offerbook/affiliate-and-referrals`. Action: ask the Jupiter team. `NEXT_PUBLIC_JUPITER_REFERRER` stays reserved.

### 13. Agent workflow (content of `agent-workflow.md` and the plan/execute skills) (Req 1)

**Roles.** Model tiers are examples, not requirements.

| | Planner (for example Opus 5.5, one window) | Executor (for example Sonnet 5, several parallel windows) |
|---|---|---|
| Decides | Scope split, waves, file ownership, shared types, signatures, module boundaries, acceptance checks, merges | How to implement inside owned files, private helpers, test cases |
| Must not | Implement Task_Cards while executors are active on the same wave | Edit files it doesn't own, change a contract, add dependencies, reorder waves |

**Task_Card template** (in `.kiro/skills/plan-tasks/SKILL.md`):

```markdown
### T<id>: <title>        Wave: <n>        Depends on: T<a>, T<b> | none
Goal: <one sentence outcome>
Owned files (create/edit only these):
- seeker/lib/…
Read first:
- seeker/AGENTS.md, .kiro/steering/<relevant>.md, <design.md section>, <existing files>
Consumes (contracts): `<signature>` from `<file>` (T<x>)
Produces (contracts): `<exact exported signatures/types>`
Acceptance checks:
- [ ] <observable check>
- [ ] Done_Gate: typecheck, lint[, bun test <files>]
```

**Wave rules.**

- No file is owned by two cards in the same wave (Req 1.3).
- Shared types and signatures are produced in an earlier wave than any card that consumes them (Req 1.4).
- Only T0 edits `package.json` or `bun.lock`.
- The planner draws a dependency graph (mermaid) per plan.

**Git workflow.**

- The user doesn't create the branch. T0 starts by creating branch `foundation` from `main` and making the first commit, `chore: move git root to workspace folder`, containing exactly the already-staged restructure. It makes no other change before that commit.
- After that, only the planner commits: one commit per wave, at the checkpoint, after the full gate passes. Executors never commit (T0's restructure commit is the one exception).
- Agents never push to `main` and never force-push.
- Only the planner edits `tasks.md` checkboxes.

**Executor read order (Req 1.5):** `seeker/AGENTS.md`, then the always-included steering, then the steering matched for its files, then the Task_Card, then the card's read-first files.

**Done_Gate (Req 1.6):** `bun run typecheck` and `bun run lint` pass. `bun test` must also pass when the card touches tx build/sign/send, risk, or decimal math. Executors run `bun run format` before handoff, and CI also runs `format:check`. Executors in a wave share one working tree, so typecheck or lint may show errors from other executors' in-progress files. Fix only errors in owned files. A gate failure only blocks the handoff if it originates in the card's owned files. Failures from other files go in the report. The planner runs the full gate at the checkpoint.

**Handoff report (Req 1.7):** written to `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`, one file per task, so parallel executors never write the same file. Blocker reports go in the same file.

```markdown
## Handoff T<id>
- Files changed: <list>
- Done_Gate: typecheck ✅/❌ · lint ✅/❌ · test ✅/❌/n.a. (<n> passed)
- Deviations from card: none | <what and why>
- Open questions: none | <list>
```

**Blocker report (Req 1.8):** filed when the work needs an unowned file or a contract change. The executor stops instead of expanding scope.

```markdown
## Blocker T<id>
- Needed: <file or contract change>
- Why: <evidence>
- Proposed resolution: <smallest change + owner>
- State: <what is done, what is untouched>
```

**Planner verification (Req 1.9):** after each wave, the planner reviews every handoff file, resolves blockers (re-card or amend a contract in a follow-up wave), reruns the full Done_Gate plus `format:check` on the merged tree, then ticks the `tasks.md` checkboxes and makes the wave's single commit on `foundation` before starting the next wave.

`execute-task/SKILL.md` steps (Req 1.11): (1) read in the order above, (2) restate the goal and owned files, (3) implement within owned files, (4) write or port tests if gated, (5) run `bun run format` and the Done_Gate, (6) write the handoff report (or a blocker report) to `handoffs/<task-id>.md`. Don't commit and don't edit `tasks.md`.

### 14. Other steering and skill content

- `product.md`: the target user (an xStock holder who wants USDC liquidity), the comparison scope (max LTV, borrow APY, liquidation threshold, available liquidity), the 2-week plan, non-goals (no auto move/refinance, no mobile at launch), and the Launch_Tickers table. The "Kamino only" tag shows when a ticker's `protocols` lacks `"jupiter"`. It states the rule "every tx is built for the protocol the user picked".
- `tech.md`: the pinned versions table, directory layout, naming (kebab-case files, `use-*.ts` hooks, `*.server.ts` or `server-only` for server modules), `@/` imports, TanStack Query conventions, and the client/server split.
- `solana-tx-rules.md`:
  - Confirm with blockhash plus `lastValidBlockHeight` via `sendAndConfirm`. Never use bare-signature confirmation.
  - Don't cap `maxRetries`.
  - Every tx gets `compute-budget` price and limit ixs, using `resolvePriorityFee` with its floor and cap.
  - Use bigint or BN for on-chain amounts. Floats are for display only.
  - Size Jupiter borrows with `oraclePriceOperate`, never the liquidation price.
  - Rate basis: Jupiter nominal bps → `Math.expm1(bps/1e4)`. Kamino `borrowApy` is already an APY.
  - `assertFeePayer` runs before signing.
- `protocols.md`: Kamino (market, USDC reserve, LUT, klend usage, kit-v2 boundary, referrer) and Jupiter Lend (lend-read for reads, lend for txs, the vaults API, the vault registry, NFT discovery, `market: "main"`).
- `analytics.md`: `snake_case` `object_action` names, catalog-first rule, common props, PII rules, and the metering rule (no per-call events).
- `design.md`: keep the zinc base-nova tokens and the Geist, Geist Mono, Lora, and Merriweather fonts. Branding is deferred.
- `add-xstock-or-market`: add the xstocks entry with `protocols`, the Kamino reserve and/or Jupiter vault entries, the logo at `public/logos/<ticker>.png`, the tag rule, then run `check:kamino` and `check:jupiter`.
- `write-live-check-script`: the `scripts/<name>-check.mts` pattern with `scripts/lib/check.mts`, a live fetch, shape and value assertions, and a non-zero exit code.
- `add-analytics-event`: add an `EventMap` entry and an `EVENT_AREA` mapping, call `capture` or `captureServer`, and note which funnel or cost dashboard uses it.

Every `SKILL.md` has front matter (`name`, `description`), then "When to use", then numbered steps (Req 4.5). Steering docs stay under 150 lines each. `AGENTS.md` stays under 100 lines, keeps the Next_Rule_Block at the top byte for byte, and links to `../.kiro/steering/*`, `../.kiro/skills/*`, and `docs/roadmap.md`. These relative links resolve on GitHub now that `.kiro/` is in the repo. It also states the git workflow rules from §13. `seeker/CLAUDE.md` contains only `@AGENTS.md`, because Claude Code reads `CLAUDE.md` while Cursor and Codex read `AGENTS.md`.

### 15. Roadmap (`docs/roadmap.md`) (Req 5.1, 5.2)

| # | Spec | Days | Depends on | Scope (one line; the doc expands each to a paragraph) |
|---|---|---|---|---|
| 0 | seeker-foundation | 1 | none | This spec |
| 1 | seeker-read-layer-compare | 1–5 | 0 | Server read routes for Kamino reserve metrics and Jupiter vaults, normalized `BorrowTerms` (APY basis), ticker picker, comparison table using `borrow-table`/`sort`, wallet balances |
| 2 | seeker-execution | 6–10 | 0, 1 | Server build routes (Kamino, Jupiter) from the spike, borrow form with limit math, Signing_Path wiring, funnel events, first-position rent preflight |
| 3 | seeker-positions-health | 11–13 | 2 | Obligation and position-NFT discovery, health factor from live params, position cards, repay/withdraw links to the originating protocol |
| 4 | seeker-referrals-revenue | 12–14 | 2 | Kamino referrer init and fee tracking, revenue dashboard in PostHog, Jupiter status follow-up |
| 5 | seeker-alerts | after beta | 3 | Health-factor alerts (email/push), scheduled checks |
| 6 | seeker-mobile | after beta | 1–3 | Mobile wallet adapter / Solana Seeker device support |

Day 14 is polish and beta. Specs 3 and 4 overlap on days 12–13.

## Data Models

```ts
// lib/jupiter/xstocks.ts
export type Protocol = "kamino" | "jupiter"   // re-exported by analytics/events
export type LaunchTicker = "TSLAx" | "SPYx" | "QQQx" | "NVDAx" | "AAPLx" | "GOOGLx" | "METAx" | "MSTRx" | "HOODx" | "CRCLx"
export interface XStock {
  symbol: LaunchTicker; name: string; mint: string; decimals: number
  tokenProgram: "token-2022" | "token"; category: "stocks" | "indices"
  protocols: readonly Protocol[]; logo: string
}

// lib/solana/send-confirm.ts (extended)
export interface ConfirmWindow { blockhash: string; lastValidBlockHeight: number }
export interface BuiltTransaction extends ConfirmWindow {
  transaction: string            // base64 v0 wire tx, unsigned
  protocol?: Protocol
  label?: string                 // e.g. "setup", "borrow"
}
```

The other contracts are defined inline above: `EventMap`, env schemas, `RpcMeter`, `WireTxInfo`, `SignableTx`, and `KaminoBorrowArgs`.

## Error Handling

| Situation | Behavior |
|---|---|
| Missing or malformed env | `parseEnv` throws `Invalid env: NAME (reason)` for every failing key when the module is imported. Vercel builds fail fast. |
| Server env imported by client | `server-only` fails `next build` |
| PostHog key absent | `capture`, `captureServer`, and init are no-ops. No throw. |
| PostHog network failure | posthog-js/node swallow errors. `after()` flush errors are caught and logged. |
| Wallet not ready | `useSignAndSend` throws `"Connect a wallet to continue."` |
| Fee payer ≠ active wallet | `assertFeePayer` throws before any wallet prompt |
| User rejects the signature | `tx_failed { stage: "sign", failure_kind: "user_rejected" }`, and the error is rethrown |
| Send/confirm failures | `SolanaSendError.kind`: `rejected`, `failed`, `expired`, or `unknown`, with the existing user-facing messages |
| SDK build failure | Route returns `502 { error, protocol }`. `tx_failed { stage: "build" }`. |
| Tx over 1232 bytes | Kamino builder splits it. If it's still too large, it throws `TxTooLargeError` (recorded by the spike). |
| Live check mismatch | Prints every mismatch and exits 1 |
| Spike in production | Page `notFound()`, route 404 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system: a formal statement about what the system should do. Properties are the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Scope is deliberately small: ported risk and decimal math, rate normalization, and tx serialization. Everything else is covered by example tests, typecheck, live checks, or the spike.

### Property 1: Scaled parsing is exact and truncating

For any non-negative decimal string `w.f` (digits only) and any scale `s` in 0–18, `parseScaled("w.f", s)` equals `BigInt(w) * 10^s + BigInt((f + "0".repeat(s)).slice(0, s))`. Malformed strings (signs, exponents, empty, whitespace inside) throw.

**Validates: Requirements 10.2**

### Property 2: Borrow limit is the floor of the exact product

For any collateral `{ atomic ≥ 0, decimals 0–12, priceScaled ≥ 0, ltvBps 0–10000 }` and borrow decimals 0–12, let `N = atomic·price·ltv·10^bd` and `D = 10^decimals·10^15·10^4`. Then `borrowLimitAtomic` returns `L` with `L·D ≤ N < (L+1)·D`. `totalBorrowLimitAtomic` equals the sum of the per-pool limits.

**Validates: Requirements 10.2**

### Property 3: Available-to-borrow respects every cap

For any pools, debt, optional liquidity, and optional minimum, `availableToBorrowAtomic` returns `A` where:

- `0 ≤ A`
- `A ≤ max(0, limit − debt)`
- `A ≤ liquidity` when liquidity is given
- `A = 0` or `A ≥ minimum` when a minimum is given

**Validates: Requirements 10.2**

### Property 4: Number-to-atomic conversion never uses exponent notation and never rounds up

For any finite number `x` (including values below 1e-6 and at or above 1e21) and decimals 0–18:

- `toPlainDecimalString(x)` contains no `e`/`E`, and `Number(toPlainDecimalString(x)) === x`.
- For `x ≥ 0`, `numberToAtomicString(x, d)` matches `^\d+$`.
- `BigInt(numberToAtomicString(x, d))` equals the digits of `toPlainDecimalString(x)` truncated at `d` fractional places.

**Validates: Requirements 10.2**

### Property 5: Jupiter rate normalization is continuous compounding

For any nominal `borrowRate` bps value in 0–100000, `parseLiveVault({ …, borrowRate }).borrowRateAnnual === Math.expm1(bps / 10_000)`, and it is `≥ bps / 10_000`. For any payload without `collateralFactor` or `liquidationThreshold`, the registry values for that vault id are used.

**Validates: Requirements 2.5, 10.4**

### Property 6: Transaction input normalization round-trips

For any byte array `b`, `base64ToBytes(bytesToBase64(b))` equals `b`, and `toTxBytes` is identity on `Uint8Array` input and equivalent to `base64ToBytes` on string input. So the Signing_Path receives the same bytes whichever form a builder returns.

**Validates: Requirements 11.3, 11.4**

### Property 7: Both builders' wire format is readable by the one Signing_Path

For any randomly generated fee payer, blockhash, and 1–5 instructions (random program ids, account metas, and data under the size limit):

- A v0 message compiled with kit v2 (`compileTransaction` → `getBase64EncodedWireTransaction`) and one compiled with web3.js (`TransactionMessage.compileToV0Message` → `VersionedTransaction.serialize`) both parse with `inspectWireTx`.
- The parse returns the same fee payer, blockhash, and instruction count that were input.
- `assertFeePayer` passes for the true payer and throws for any other address.

**Validates: Requirements 11.3, 11.4**

### Property 8: Compute-budget encoding round-trips and matches web3.js

For any `microLamports` in [0, 2^64) and `units` in [0, 1_400_000], `decodeComputeBudgetIx(encodeSetComputeUnitPrice(m))` returns `m`, and the same holds for limits. The bytes equal the `data` of `ComputeBudgetProgram.setComputeUnitPrice` and `setComputeUnitLimit` from web3.js. Also, `clampPriorityFee(estimate, limit) · limit ≤ MAX_PRIORITY_FEE_LAMPORTS · 10^6` for any estimate ≥ 0 and limit ≥ 1.

**Validates: Requirements 2.4, 11.3**

## Testing Strategy

Cantle builds first, not test-first. Tests land in the same Task_Card as the module, after the implementation. All tests use `bun test` (no vitest). Property tests use `fast-check` with `numRuns ≥ 100` and are tagged `// Feature: seeker-foundation, Property N: <title>`.

| File | Kind | Covers |
|---|---|---|
| `lib/borrow/limit.test.ts` | ported examples + P1–P3 | Req 10.2 |
| `lib/borrow/sort.test.ts` | ported examples | Req 10.2 |
| `lib/decimal.test.ts` | ported examples + P4 | Req 10.2 |
| `lib/jupiter/borrow.test.ts` | P5 + example: storage key starts with `seeker:` | Req 10.4, 10.5 |
| `lib/solana/tx-bytes.test.ts` | P6, P7 | Req 11.3, 11.4 |
| `lib/solana/compute-budget.test.ts`, `priority-fee.test.ts` | P8 | Req 2.4 |
| `lib/env/schema.test.ts` | examples: each missing required key is named, client keys all `NEXT_PUBLIC_` | Req 7.1, 7.2 |
| `lib/analytics/sanitize.test.ts`, `rpc-meter.test.ts` | examples: email/private-key stripping, batch body parsing, drain resets and totals | Req 8.4, 8.8 |
| `lib/privy/wallet-pick.test.ts` | examples: none, embedded only, external only, both | Req 10.6 |

Not unit-tested: SDK builders and RPC I/O (covered by `spike:check`, the live checks, and the `/spike` page), docs (planner review checklist and line counts), and CI (the first PR run).

## Work Breakdown (waves and file ownership)

Paths are relative to `seeker/` unless they start with `.kiro/` or `/` (the `/` prefix means the workspace root). The tasks phase expands each row into a Task_Card.

| Wave | Card | Owned files | Consumes |
|---|---|---|---|
| 0 | T0 deps & tooling | First: create branch `foundation` and commit the staged restructure (§13 git workflow). Then: `package.json`, `bun.lock`, `.gitignore`, `.prettierignore`, `vercel.json`, `/.github/workflows/ci.yml` | none |
| 1 | T1 steering | `.kiro/steering/*.md` (7) | design §13–14 |
| 1 | T2 skills | `.kiro/skills/*/SKILL.md` (5) | design §13–14 |
| 1 | T3 AGENTS + roadmap | `AGENTS.md`, `CLAUDE.md`, `docs/roadmap.md` | design §13, §15 |
| 1 | T4 integration docs | `docs/integrations/{kamino,jupiter-lend,privy,helius,posthog,vercel}.md` | design §1, §11, §12 |
| 1 | T5 math port | `lib/decimal.ts`, `lib/format.ts`, `lib/borrow/{limit,sort}.ts` + tests | T0 |
| 1 | T6 solana primitives | `lib/solana/{constants,compute-budget,tx-bytes}.ts` + tests | T0 |
| 1 | T7 env | `lib/env/*`, `.env.example` | T0 |
| 1 | T8 analytics core | `lib/analytics/{events,sanitize,rpc-meter}.ts` + tests | T0 (`LaunchTicker`/`Protocol` declared locally in `events.ts` as string unions; T9 re-points them) |
| 2 | T9 registries | `lib/jupiter/xstocks.ts`, `lib/kamino/reserves.ts`, `components/borrow-table.ts`, `public/logos/*` | T5, T6 |
| 2 | T10 solana I/O | `lib/solana/{send-confirm,priority-fee,program-accounts,rpc,connection,connection.server}.ts`, `priority-fee.test.ts` | T6, T7, T8 |
| 2 | T11 analytics runtime | `lib/analytics/{common,client,server}.ts`, `instrumentation-client.ts`, `next.config.ts` | T7, T8 |
| 3 | T12 jupiter port | `lib/jupiter/borrow.ts` + test | T5, T6, T10 |
| 3 | T13 kamino builder | `lib/kamino/sdk.ts` | T6, T9, T10 |
| 3 | T14 privy + providers | `lib/privy/*`, `lib/query/client.ts`, `app/providers.tsx`, `app/layout.tsx` | T6, T7, T10, T11 |
| 3 | T15 events re-point | `lib/analytics/events.ts` (import `LaunchTicker`/`Protocol` from xstocks) | T9 |
| 4 | T16 compat spike | `app/(dev)/spike/*`, `app/api/spike/build/route.ts`, `scripts/compat-spike-check.mts`, `docs/integrations/compat-spike.md` | T11–T14 |
| 4 | T17 live checks | `scripts/lib/check.mts`, `scripts/{jupiter-vaults,kamino-reserves}-check.mts` | T9, T12 |
| 5 | Planner verify | Reruns the full gate plus `bun run build`, `check:*`, `spike:check`. Updates T4 docs with the resolved versions. | all |

## Open Decisions (for review)

- **D1: Git root. RESOLVED:** the git root is the workspace root `rwa-borrowing-solana/`. `.kiro/` is versioned, CI lives at the root `.github/workflows/ci.yml` with `working-directory: seeker`, and the Vercel Root Directory is `seeker`. T0 commits the staged move on branch `foundation`.
- **D2: Build location.** Build on the server and sign on the client is the recommended default for the execution spec. The spike measures both.
- **D3: PostHog region.** US (`us.i.posthog.com`) is assumed. EU only changes `NEXT_PUBLIC_POSTHOG_HOST` and `ui_host`.
