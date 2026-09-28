# seeker-foundation status

Read this first when resuming in a new session.

## Done (branch `foundation`, pushed)

| Wave | Contents | Commit |
|---|---|---|
| 0 | Git root moved to workspace folder | `7ac13af` |
| 1 | Pinned deps, CI, steering, skills, AGENTS.md, roadmap, integration docs | `57cdef5` |
| 2 | Borrow math, Solana primitives, typed env, analytics catalog/meter | `fcb1964` |
| 3 | Registries + logos, send/confirm, priority fee, metered RPC, PostHog wiring, tests | `ef61ad3` |
| 4 | Jupiter + Kamino builders, Privy wallet pick, Signing_Path, server analytics, providers | `62985d5` |

Gate on `62985d5`: typecheck, lint, format:check pass; `bun test` 82 passed.

- SDK smoke check (handoff 1.3): GO for klend-sdk 12.0.0, @jup-ag/lend 0.3.0,
  lend-read 0.0.14, and the `@solana/kit-v2` alias.
- `lib/kamino/sdk.ts` is verified offline only; it hasn't been simulated
  against the live market yet.
- Off-plan changes: `eslint` pinned to 9.39.5 (10.x crashed), tsconfig
  `target` ES2020 (needed for bigint literals).
- Optional tests (7.3–7.6, 8.3–8.5, 9.2, 10.2, 12.4, 15.2, 17.2) were skipped
  on purpose.

## Remaining

- **Wave 5**, parallel executors:
  - 20.1: spike route + dev page
  - 20.2: `scripts/compat-spike-check.mts`
  - 21.2: `jupiter-vaults-check.mts` + `kamino-reserves-check.mts`

  Import the check helper as `"./lib/check.mjs"`.
- **Wave 6:**
  - 20.3: run the spike and record GO/NO-GO in `docs/integrations/compat-spike.md`
  - 22: final checkpoint, which adds `bun run build`
- The spike needs these in `seeker/.env.local`: `NEXT_PUBLIC_PRIVY_APP_ID`,
  `NEXT_PUBLIC_SOLANA_RPC_URL`, `SOLANA_RPC_URL`, `NEXT_PUBLIC_POSTHOG_KEY`,
  `SPIKE_WALLET_ADDRESS`. Never print their values.
- Spike items to check:
  - A split Kamino borrow (setup, then lending) can expire before the lending
    tx lands.
  - Whether the xStocks market needs `scopeRefreshConfig`.

## Decisions (user, latest)

- Waitlist storage: **Vercel Postgres (Neon)**, one table. Emails never go to PostHog.
- `app.cantlefinance.xyz`: **waitlist plus a read-only comparison table** once
  the read layer exists. Borrowing stays locked until the execution spec ships.
- Work runs from a fresh planner chat. `main` and `foundation` are both at the
  docs commit; keep working on `foundation` and fast-forward `main` when asked.
- Suggested order:
  1. Wave 5 and the marketing/app split spec, in parallel.
  2. Wave 6 (the spike) once keys are in `.env.local`.
  3. Vercel + domains (user), then the read-layer + comparison spec.

## Next spec: marketing / app split (not started)

- `cantlefinance.xyz` serves a `(marketing)` route group: landing page and blog.
- `app.cantlefinance.xyz` serves an `(app)` route group, waitlist only for now.
- Route by hostname in `proxy.ts` (Next 16's name for middleware). Its matcher
  must exclude `/ingest`.
- Waitlist emails go in a small DB table, never PostHog (no emails in analytics).
- The user owns `app/(marketing)/**`, `app/globals.css`, and the brand assets.
  Agents don't touch them.
- Deferred to the referrals/revenue spec: a small Cantle fee
  (`SEEKER_FEE_BPS`, applied on both protocols) and its analytics events.

## Working rules (short)

- The Planner dispatches, reviews handoffs, runs checkpoints, ticks
  `tasks.md`, and makes one commit per wave.
- Executors never commit. Each writes `handoffs/<task-id>.md`.
- Shell quirks:
  - git can hang. Run
    `(cd <root> && /usr/bin/git ...) > .kiro/tmp_x.txt 2>&1 < /dev/null` and
    read the file.
  - `bun test` may not exit on its own. Read the summary from its output.
  - For stale tsc errors, delete `seeker/tsconfig.tsbuildinfo`.
