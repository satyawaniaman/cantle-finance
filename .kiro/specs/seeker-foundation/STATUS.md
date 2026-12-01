# seeker-foundation status

Read this first when resuming in a new session.

## Done (branch `foundation`)

| Wave | Contents | Commit |
|---|---|---|
| 0 | Git root moved to workspace folder | `7ac13af` |
| 1 | Pinned deps, CI, steering, skills, AGENTS.md, roadmap, integration docs | `57cdef5` |
| 2 | Borrow math, Solana primitives, typed env, analytics catalog/meter | `fcb1964` |
| 3 | Registries + logos, send/confirm, priority fee, metered RPC, PostHog wiring, tests | `ef61ad3` |
| 4 | Jupiter + Kamino builders, Privy wallet pick, Signing_Path, server analytics, providers | `62985d5` |
| 5 | Spike route + dev page (20.1), compat-spike-check.mts (20.2), jupiter-vaults/kamino-reserves live checks (21.2) | `e22d274` |
| 6 | Compat spike run + GO/NO-GO (20.3), klend `serverExternalPackages` fallback, final gate (22) | see below |

**seeker-foundation is COMPLETE.** Every required task in `tasks.md` is
ticked; the only unticked boxes are the optional `*` property tests, skipped
on purpose.

Pushed through `b4d0d3b`. Everything from `e22d274` on is local only. Nobody
has asked for a push yet.

Gate on the current tree (re-verified 2026-09-29, after Wave 6): typecheck,
lint, and format:check pass, `bun test` 82 pass, **`bun run build` passes**,
`check:jupiter` 17/17, `check:kamino` 32/32. No registry drift.

- SDK smoke check (handoff 1.3): GO for klend-sdk 12.0.0, @jup-ag/lend 0.3.0,
  lend-read 0.0.14, and the `@solana/kit-v2` alias.
- `lib/kamino/sdk.ts` is now simulated against the live mainnet market (Wave
  6): every instruction up to `BorrowObligationLiquidityV2` resolved and
  succeeded. No longer offline-only.
- Off-plan changes: `eslint` pinned to 9.39.5 (10.x crashed), tsconfig
  `target` ES2020 (needed for bigint literals).
- Optional tests (7.3–7.6, 8.3–8.5, 9.2, 10.2, 12.4, 15.2, 17.2) were skipped
  on purpose.

## Env check (2026-09-29, key names only, never print values)

`seeker/.env.local` now exists — copied from `seeker/.env` in Wave 6, with
`SPIKE_WALLET_ADDRESS` and `NEXT_PUBLIC_APP_ENV` filled in. Both files are
gitignored and untracked, and Next loads `.env.local` ahead of `.env`
(`next build` confirmed: "Environments: .env.local, .env"). The client and
server env schemas both pass against it.

| Key | State |
|---|---|
| `NEXT_PUBLIC_PRIVY_APP_ID` | set |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | set (mainnet Helius) |
| `SOLANA_RPC_URL` | set (mainnet Helius) |
| `PRIVY_APP_SECRET` | set (reserved, unused) |
| `DATABASE_URL` + the rest of the Vercel Neon set | set (`*.neon.tech`, `sslmode=require`) |
| `SPIKE_WALLET_ADDRESS` | set in `.env.local` to a **public placeholder** (`9WzDXwBb…`). Holds no xStocks and has no Kamino obligation, so every spike simulation is "empty wallet" shaped. Replace it to measure deposit-and-borrow. |
| `NEXT_PUBLIC_POSTHOG_KEY` | empty. Optional; analytics no-op. |
| `NEXT_PUBLIC_APP_ENV` | `development` in `.env.local` |

⚠ `NEXT_PUBLIC_SOLANA_RPC_URL` and `SOLANA_RPC_URL` hold the same Helius key.
The public one ships in the browser bundle, so before any deploy the browser
URL needs its own domain-allowlisted key (`docs/integrations/helius.md`).

## Compat spike result (Wave 6): GO for both SDKs

Full writeup in `seeker/docs/integrations/compat-spike.md`; handoff in
`handoffs/20.3.md`. `bun run spike:check` → 15/15 passed.

Both protocols build **one** tx for a borrow-only draw — Kamino 626 bytes /
9 ix, Jupiter 730 / 5 — with the correct fee payer, CU limit+price ixs
confirmed on the wire, and both simulating down to a pure balance error
(`ObligationDepositsEmpty` 6020 / `LibraryMathError` 6000) after all account
resolution succeeded.

**One real failure, fixed with design.md §9 fallback 1.** klend-sdk's
`parseKeypairFile` does a bare `require('fs')`, which Turbopack couldn't
bundle (it failed on the App Route, the browser bundle, and SSR at once). Fix:
`serverExternalPackages: ["@kamino-finance/klend-sdk"]` in `next.config.ts`,
plus dropping the Kamino client-side build path from `/spike`. Turbopack was
enough; `--webpack` and the KTX REST fallback were never needed.

> **Standing constraint for every later spec:** klend-sdk and `@solana/kit-v2`
> must never be imported from a client component. Build Kamino txs in a route
> handler. Keep `serverExternalPackages` listing klend — removing it re-breaks
> `next build`.

Jupiter needed no fallback and bundles on both sides; the `buffer` polyfill
was not needed. No dependency `overrides` were needed either — app-level kit
5.5.1 coexists with klend's nested kit 2.3.0, and the `@solana/kit-v2` alias
needed no boundary casts.

## Remaining gaps (none blocking)

- **No bytes have reached a real wallet prompt** (go criterion 5). Needs a
  browser with a connected wallet on `/spike`. The last substantive spike gap.
- Kamino **deposit-and-borrow** tx count/size unmeasured — needs a wallet
  holding an xStock. The split path in `lib/kamino/sdk.ts` has never
  triggered, so the open question "a split borrow can expire before the
  lending tx lands" is still untested.
- `scopeRefreshConfig` confirmed **unnecessary** for the USDC borrow reserve
  (`RefreshReserve` returned a live price with it `undefined`); still unknown
  for the xStock collateral reserves.
- The `lib/env/server.ts` client-import guard wasn't re-verified in Wave 6
  (it would mean deliberately breaking the build; skipped per the fast-track
  instruction). `server-only` is still imported at the top of that file.
- Worth a small card: add `import "server-only"` to `lib/kamino/sdk.ts` so the
  new server-only constraint is a build error rather than a convention.

## Decisions (user, latest)

- Waitlist storage: **Vercel Postgres (Neon via the Marketplace)**, one
  table. Emails never go to PostHog.
- `app.cantlefinance.xyz`: **waitlist plus a read-only comparison table** once
  the read layer exists. Borrowing stays locked until the execution spec ships.
- Agents never touch `app/(marketing)/**`, `app/globals.css`, or brand
  assets (`.kiro/steering/marketing-app-split.md`, always included).
- Keep working on `foundation`, including later specs. Fast-forward `main`
  when asked.
- **Fast-track mode (user, this session):** skip blockers, minimize testing,
  get a first version shipped. Wave 6 was run under this rule — see the two
  deliberate skips in `handoffs/20.3.md`.
- Suggested order:
  1. Wave 5 and the marketing/app split spec (both done).
  2. Wave 6, the spike (done — GO for both SDKs).
  3. The marketing/app split waves (both done — see below).
  4. **Next:** two user-side steps, then the read layer.
     - Run `migrate:waitlist` against an approved database (the last blocker
       for a working waitlist).
     - Vercel project + the three domains + split the two Helius keys
       (`docs/integrations/vercel.md` covers all of it).
     - Then the read-layer + comparison spec, which fills the app host's
       read-only comparison table.

## Next spec: cantle-marketing-app-split — ✅ COMPLETE (both waves)

Shipped in `c93e31e` (wave 0) and `9c32b90` (wave 1). Every card ticked except
the optional `3.3*` proxy test, skipped per fast-track. Gate green including
`bun run build`; all 9 runtime curl checks passed against a dev server with
`DATABASE_URL=` empty. Details in
`.kiro/specs/cantle-marketing-app-split/handoffs/checkpoint-final.md`.

**The one thing left before a public waitlist works:** `waitlist_signups`
doesn't exist yet. `bun run migrate:waitlist` was deliberately NOT run,
because `DATABASE_URL` points at a live Neon database that may be production,
and the steering rule requires the user's go-ahead for any write. Until it
runs, a real signup hits the 500 path. Recommended: make a Neon dev branch,
point `.env.local` at it, migrate there first
(`docs/integrations/vercel.md` has the procedure).

Everything else about the split is verified working: hostname routing (app
host `/` → the waitlist page with no URL change), the 307 from the marketing
host, `/ingest` and `/api` correctly excluded from the Proxy, and the route's
400/200/500 paths including the honeypot. No email ever reaches a log line or
PostHog — confirmed by grepping the dev log.

### Original plan notes (kept for reference)

`.kiro/specs/cantle-marketing-app-split/` (requirements, design, tasks).
Two waves:

- Wave 0: env + `@neondatabase/serverless` 1.1.0 + `migrate:waitlist`, the
  waitlist contract, `proxy.ts`, and docs.
- Wave 1: the db client, route, and event; the `/waitlist` page and form; an
  optional Proxy test.

The guardrails landed with the spec: the always-included steering doc,
AGENTS.md "User-owned files", `.prettierignore` for `app/(marketing)/`, and
per-spec handoff paths. The spec's ids 1.1/3.1 would otherwise have
overwritten foundation handoffs.

Fixes over the first draft:

- `DATABASE_URL` is now read in `lib/env/server.ts`. Without it,
  `serverEnv.DATABASE_URL` would always have been `undefined`.
- The vercel.md work now has a card.
- `waitlist_joined` fires on new rows only, under a new `"waitlist"` area.
- The route has a honeypot, JSON-only requests, and a 254-character cap.
- Marketing-host App_Paths redirect (307) to the app host.
- Runtime checks run with `DATABASE_URL=` empty, so none can write.
- DB writes wait for the user's approval.

Deferred to the referrals/revenue spec: a small Cantle fee
(`SEEKER_FEE_BPS`, applied on both protocols) and its analytics events.

## Working rules (short)

- The Planner dispatches, reviews handoffs, runs checkpoints, ticks
  `tasks.md`, and makes one commit per wave.
- Executors never commit. Each writes `.kiro/specs/<spec-id>/handoffs/<task-id>.md`.
- Shell quirks:
  - git and bun commands can hang or show stale output in the agent shell.
    Redirect to a file and read it:
    `(cd <root> && /usr/bin/git ...) > .kiro/tmp_x.txt 2>&1 < /dev/null`.
    `.kiro/tmp_*` is gitignored.
  - `bun test` may not exit on its own. Run it as a background process and
    read the summary.
  - For stale tsc errors, delete `seeker/tsconfig.tsbuildinfo`.
