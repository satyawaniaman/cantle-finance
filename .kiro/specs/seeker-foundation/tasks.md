# Implementation Plan: seeker-foundation

## Overview

This plan builds the Day-1 foundation in TypeScript (Next.js 16, React 19, bun). It follows the design's Work Breakdown. Each top-level task is one design card (T0–T17), and each sub-task is sized to be handed to one Executor. The Task Dependency Graph at the end schedules the sub-tasks into waves. No two sub-tasks in the same wave write the same file, so Executors can run a whole wave in parallel. The Planner verifies at each checkpoint.

- Order: 1.0 runs alone in graph wave 0. It creates branch `foundation` and commits the staged git-root move, and no other executor starts until it is done. T0's remaining work (the only owner of `package.json` and `bun.lock`) then runs in graph wave 1 alongside all docs, steering, and skills work. None of those depend on it.
- Spike risk: 1.3 runs an SDK coexistence smoke check as soon as the install finishes (graph wave 2). The full compat spike (task 20) runs at the earliest wave its dependencies allow, and it ends with an explicit go / no-go decision for each SDK.
- Build first, test after: tests are written after the module they cover. The ported math tests (Req 10.2) and the tx serialization and priority-fee example tests are required. All property tests and the other example tests are optional (`*`).
- Done_Gate for each code sub-task: `bun run typecheck` and `bun run lint`. Sub-tasks tagged "(+test)" must also pass `bun test`. Run `bun run format` before handoff. For docs-only sub-tasks, the gate is the line limits plus Planner review.
- Git root (D1, resolved): the git root is the workspace root `rwa-borrowing-solana/`. It was moved from `seeker/.git` with history kept, and the restructure is staged but not yet committed (1.0 commits it). CI lives at `/.github/workflows/ci.yml` and runs in `seeker/`. Vercel's Root Directory is `seeker`.
- Other open decisions use the design defaults: build happens on the server and signing on the client, and the PostHog host defaults to US through env.
- Paths are relative to `seeker/` unless they start with `/` (workspace root) or `.kiro/`.

## Tasks

- [x] 1. T0: Git branch, dependencies, tooling, and CI (Card wave 0)
  - [x] 1.0 Create branch and commit the git-root move
    - Runs before anything else. No other executor starts until this sub-task's handoff is in.
    - From the workspace root, on `main`: `git checkout -b foundation`.
    - Commit exactly the already-staged restructure with message `chore: move git root to workspace folder`. Don't stage, edit, or add anything else first.
    - Verify `git status` is clean except ignored files. If unstaged or untracked changes remain, stop and file a blocker report instead of adding them.
    - This is the only commit an executor ever makes. Don't push.
    - Owned: git state only
    - _Requirements: 6.5_
  - [x] 1.1 Pin dependencies and add scripts in `package.json`, then run `bun install`
    - Add every package from design §1 at its exact version (no `^` or `~`), including the alias `"@solana/kit-v2": "npm:@solana/kit@2.3.0"`. Include the dev deps `@types/bun`, `@types/bn.js`, and `fast-check`. Set `"packageManager": "bun@1.3.11"`.
    - Add these scripts: `format`, `format:check`, `typecheck`, `test` (`bun test`), `check:jupiter`, `check:kamino`, and `spike:check`, exactly as in design §1.
    - Run `bun install` and commit `bun.lock`. Only edit `tsconfig.json` if `scripts/**/*.mts` or `bun:test` types don't typecheck.
    - Run `bun run format` once so the existing files pass `format:check`.
    - Leave the ESLint flat config and `.prettierrc` unchanged.
    - Owned: `package.json`, `bun.lock`, `tsconfig.json` (only if needed), and formatting-only changes to existing `.ts`/`.tsx` files
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 11.1_
  - [x] 1.2 Add the ignore files, Vercel config, and CI workflow
    - `seeker/.gitignore`: add `!.env.example` (the root `/.gitignore` already has it, so leave it alone). `.prettierignore`: add `.next`, `bun.lock`, and `public`.
    - `vercel.json` stays in `seeker/`: `{ "$schema": …, "regions": ["iad1"] }`
    - `/.github/workflows/ci.yml` at the workspace root: on pull requests and pushes to `main`, with a `paths` filter of `seeker/**` and `.github/workflows/ci.yml`. Set `defaults.run.working-directory: seeker`. Steps: checkout, `oven-sh/setup-bun@v2` (1.3.11), `actions/cache@v4` on `~/.bun/install/cache` keyed on `hashFiles('seeker/bun.lock')`, `bun install --frozen-lockfile`, then typecheck, lint, `format:check`, and `bun test`. Any failing step fails the check (design §11).
    - Owned: `.gitignore` (i.e. `seeker/.gitignore`), `.prettierignore`, `vercel.json`, `/.github/workflows/ci.yml`
    - _Requirements: 9.1, 9.2, 9.3_
  - [x] 1.3 Run the SDK coexistence smoke check (early spike signal)
    - Using `bun -e` (no files added to the repo), import `@kamino-finance/klend-sdk` (`KaminoMarket`, `KaminoAction`, `getCurrentLedgerInstant`), `@jup-ag/lend/borrow` (`getOperateIx` exists), `@jup-ag/lend-read`, and `@solana/kit-v2`.
    - Run `bun pm ls` and confirm which copies of `@solana/kit`, `@solana/compat`, and `@solana/web3.js` resolved.
    - Report the results in the handoff: pass or fail per SDK, resolved versions, and any errors. On failure, the Planner picks the design §9 fallback (server-only SDK or REST) before graph wave 4 starts. The final results go into `compat-spike.md` in 20.3.
    - Owned: none
    - _Requirements: 11.1, 11.6_

- [x] 2. T1: Steering docs (Card wave 1, runs in graph wave 1)
  - [x] 2.1 Write the always-included steering docs
    - `.kiro/steering/product.md`, `agent-workflow.md`, `tech.md`, and `solana-tx-rules.md`, each with `inclusion: always` front matter
    - `agent-workflow.md`: the Planner and Executor roles and their limits, the Task_Card fields, wave rules (disjoint ownership, contracts land in an earlier wave, only T0 edits `package.json`), Executor read order, Done_Gate, handoff and blocker report formats, and the Planner verification step (design §13)
    - `agent-workflow.md` also covers:
      - Git workflow: branch `foundation`. Only the Planner commits, once per wave, after the full gate passes. Executors never commit (1.0 is the one exception). No push to `main`, no force push.
      - Handoff and blocker reports go to `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`, one file per task.
      - Only the Planner edits `tasks.md` checkboxes.
      - Shared working tree: executors in a wave share one tree, so fix only errors in owned files and list other failures in the handoff.
    - `product.md`: target user, comparison scope, the 2-week plan, non-goals, the no-refinance and user-picked-protocol rule, and the Launch_Tickers table with the "Kamino only" tag rule
    - `tech.md`: pinned versions, directory layout, naming and `@/` imports, TanStack Query conventions and key format, and the server-only vs client split
    - `solana-tx-rules.md`: blockhash plus `lastValidBlockHeight` confirmation, no capped `maxRetries`, a priority fee on every tx, bigint amounts, operate vs liquidate oracle price, rate-basis normalization, and `assertFeePayer`
    - Each doc stays under 150 lines.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.1, 2.2, 2.3, 2.4, 2.5, 2.9_
  - [x] 2.2 Write the fileMatch steering docs
    - `.kiro/steering/protocols.md`, `analytics.md`, and `design.md`, with the `fileMatchPattern` values from the design's Directory Layout (patterns are relative to the workspace root)
    - `protocols.md`: Kamino (market, USDC reserve, LUT, klend usage, kit-v2 boundary, referrer) and Jupiter Lend (lend-read vs lend, vaults API, vault registry, NFT discovery, `market: "main"`)
    - `analytics.md`: `object_action` snake_case names, the catalog-first rule, common properties, PII rules, and the no-per-call-events metering rule
    - `design.md`: zinc base-nova tokens, Geist, Geist Mono, Lora, and Merriweather fonts. Branding is deferred.
    - Each doc stays under 150 lines.
    - _Requirements: 2.6, 2.7, 2.8, 2.9_

- [x] 3. T2: Skills (Card wave 1, runs in graph wave 1)
  - [x] 3.1 Write the planner and executor skills
    - `.kiro/skills/plan-tasks/SKILL.md`: the Task_Card template and a wave plus mermaid dependency-graph template
    - `.kiro/skills/execute-task/SKILL.md`: the six steps from design §13
    - Each has front matter (`name`, `description`), then "When to use", then numbered steps.
    - _Requirements: 1.10, 1.11, 4.4, 4.5_
  - [x] 3.2 Write the domain skills
    - `.kiro/skills/add-xstock-or-market/SKILL.md`, `write-live-check-script/SKILL.md`, and `add-analytics-event/SKILL.md`, with content from design §14
    - Same structure as 3.1
    - _Requirements: 4.1, 4.2, 4.3, 4.5_

- [x] 4. T3: AGENTS.md, CLAUDE.md, and roadmap (Card wave 1, runs in graph wave 1)
  - [x] 4.1 Rewrite `AGENTS.md` around the existing Next_Rule_Block and create `CLAUDE.md`
    - Keep the `<!-- BEGIN:nextjs-agent-rules -->` … `<!-- END:… -->` block byte for byte at the top. Check with `git diff`, which must show no changes inside the block.
    - Add: project one-liner, the commands (dev, build, lint, format, format:check, typecheck, test, check:*, spike:check), the Done_Gate, the no-refinance rule, the key tx rules, a planner/executor summary linking `../.kiro/steering/agent-workflow.md`, and links to the steering docs, skills, and `docs/roadmap.md`
    - Add the git workflow rules: branch `foundation`, only the Planner commits (once per wave, after the gate), executors never commit, no push to `main`, no force push. Also state the handoff location `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`.
    - Under 100 lines
    - Create `seeker/CLAUDE.md` containing only `@AGENTS.md`.
    - Owned: `AGENTS.md`, `CLAUDE.md`
    - _Requirements: 1.12, 3.1, 3.2, 3.3_
  - [x] 4.2 Write `docs/roadmap.md`
    - Specs 0–6 from design §15. Each gets a one-paragraph scope, its dependencies, and its day range.
    - _Requirements: 5.1, 5.2_

- [x] 5. T4: Integration docs (Card wave 1, runs in graph wave 1)
  - [x] 5.1 Write `docs/integrations/kamino.md` and `jupiter-lend.md`
    - Packages and pinned versions, market, reserve, LUT, vault addresses and API endpoints, pitfalls (kit-v2 boundary, `currentLedgerInstant`, `market: "main"`, expm1 rate basis, operate oracle price), and links to the Ported_Modules
    - Kamino referrer: how `referrer: some(address(...))` is set through klend-sdk, the first-init-only caveat, `ReferrerTokenState`, and the open ⚠ items
    - Jupiter referral: marked "not supported (open)", with the four sources checked from design §12
    - _Requirements: 5.3, 5.4, 5.5_
  - [x] 5.2 Write `docs/integrations/privy.md`, `helius.md`, `posthog.md`, and `vercel.md`
    - Packages, versions, endpoints, pitfalls, and module links for each
    - `helius.md`: the browser key (domain-allowlisted) vs the server key, and the rpc-meter approach
    - `posthog.md`: `/ingest` rewrites, the no-key no-op, and switching to EU through `NEXT_PUBLIC_POSTHOG_HOST`
    - `vercel.md`: Root Directory = `seeker` (Vercel reads `seeker/vercel.json` and `seeker/bun.lock` from there; optional Ignored Build Step when nothing under `seeker/` changed), the bun install command, the Production/Preview env matrix, and that `SPIKE_WALLET_ADDRESS` is never set in Production
    - _Requirements: 5.3, 9.4_

- [x] 6. Checkpoint A: deps and docs
  - Planner confirms the 1.0 commit is on `foundation`, then reviews the graph wave 1 handoffs: steering is under 150 lines, `AGENTS.md` is under 100, `CLAUDE.md` contains only `@AGENTS.md`, the Next_Rule_Block is unchanged, and `bun install --frozen-lockfile` passes. Rerun typecheck and lint. Ensure all tests pass, ask the user if questions arise.
  - Planner commits the wave on branch `foundation` after the gate passes, then ticks the checkboxes.

- [ ] 7. T5: Math port (Card wave 1)
  - [x] 7.1 Port `lib/decimal.ts`, `lib/format.ts`, `lib/borrow/limit.ts`, and `lib/borrow/sort.ts` from Aeras
    - Keep the logic unchanged. Trim the venue and Trustware comments, and reformat to the Prettier config (design §7).
    - _Requirements: 10.1, 10.9_
  - [x] 7.2 Convert the Aeras tests for limit, sort, and decimal to `bun:test` (+test)
    - `lib/borrow/limit.test.ts`, `lib/borrow/sort.test.ts`, `lib/decimal.test.ts`, importing `describe`, `expect`, and `it` from `bun:test`. All must pass.
    - _Requirements: 10.2_
  - [ ]* 7.3 Write property test for scaled parsing
    - **Property 1: Scaled parsing is exact and truncating** (in `lib/borrow/limit.test.ts`)
    - **Validates: Requirements 10.2**
  - [ ]* 7.4 Write property test for the borrow limit floor
    - **Property 2: Borrow limit is the floor of the exact product** (in `lib/borrow/limit.test.ts`)
    - **Validates: Requirements 10.2**
  - [ ]* 7.5 Write property test for available-to-borrow caps
    - **Property 3: Available-to-borrow respects every cap** (in `lib/borrow/limit.test.ts`)
    - **Validates: Requirements 10.2**
  - [ ]* 7.6 Write property test for number-to-atomic conversion
    - **Property 4: Number-to-atomic conversion never uses exponent notation and never rounds up** (in `lib/decimal.test.ts`)
    - **Validates: Requirements 10.2**

- [ ] 8. T6: Solana primitives (Card wave 1)
  - [x] 8.1 Implement `lib/solana/constants.ts`, `compute-budget.ts`, and `tx-bytes.ts`
    - Constants: USDC mint and decimals, the token, token-2022, and compute-budget program IDs, and the Solscan base. All base58 strings. No `@solana/spl-token`.
    - `compute-budget.ts`: encode and decode for `[3, u64 LE]` and `[2, u32 LE]`, plus `web3ComputeBudgetIxs` and `kitComputeBudgetIxs`
    - `tx-bytes.ts`: base64 helpers, `toTxBytes`, `inspectWireTx`, `assertFeePayer`, and `MAX_TX_BYTES = 1232`. Export `type TxInput` from here. `lib/privy/sign.ts` re-exports it.
    - _Requirements: 2.4, 11.3, 11.4_
  - [x] 8.2 Write example tests for tx-bytes and compute-budget (+test)
    - `lib/solana/tx-bytes.test.ts`: `assertFeePayer` passes and throws on a known web3.js v0 tx, and `inspectWireTx` returns the right fields
    - `lib/solana/compute-budget.test.ts`: encoded bytes equal web3.js `ComputeBudgetProgram` data for sample values
    - _Requirements: 2.4, 11.4_
  - [ ]* 8.3 Write property test for tx input round-trip
    - **Property 6: Transaction input normalization round-trips** (in `lib/solana/tx-bytes.test.ts`)
    - **Validates: Requirements 11.3, 11.4**
  - [ ]* 8.4 Write property test for cross-builder wire format
    - **Property 7: Both builders' wire format is readable by the one Signing_Path** (in `lib/solana/tx-bytes.test.ts`). The test may import `@solana/kit-v2`.
    - **Validates: Requirements 11.3, 11.4**
  - [ ]* 8.5 Write property test for compute-budget encoding
    - **Property 8: Compute-budget encoding round-trips and matches web3.js**, encode/decode clause (in `lib/solana/compute-budget.test.ts`)
    - **Validates: Requirements 2.4, 11.3**

- [ ] 9. T7: Env module (Card wave 1)
  - [x] 9.1 Implement `lib/env/schema.ts`, `client.ts`, `server.ts`, and `.env.example`
    - Zod schemas and `parseEnv` as in design §2. The error names every failing key.
    - `client.ts` uses literal `process.env.NEXT_PUBLIC_*` reads. `server.ts` starts with `import "server-only"`. There are separate browser and server Helius URLs.
    - `.env.example`: every variable with an empty value and a one-line comment
    - Owned: `lib/env/*`, `.env.example`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [ ]* 9.2 Write unit tests for the env schema
    - `lib/env/schema.test.ts`: each missing or malformed required key appears in the error, and every client schema key starts with `NEXT_PUBLIC_`
    - _Requirements: 7.1, 7.2_

- [ ] 10. T8: Analytics core (Card wave 1)
  - [x] 10.1 Implement `lib/analytics/events.ts`, `sanitize.ts`, and `rpc-meter.ts`
    - `events.ts`: `EventMap` (funnel, cost, and revenue events), `BorrowRevenueProps`, and `EVENT_AREA`, as in design §3. Declare `Protocol` and `LaunchTicker` locally as string unions for now (18.1 re-points them).
    - `sanitize.ts`: drop PII keys and redact email-looking values
    - `rpc-meter.ts`: `createRpcMeter`, `methodsFromJsonRpcBody` (single and batch), and `meteredFetch`
    - _Requirements: 8.1, 8.3, 8.4, 8.5, 8.8_
  - [ ]* 10.2 Write unit tests for sanitize and rpc-meter
    - `lib/analytics/sanitize.test.ts`: email and private-key stripping, and base58 addresses kept
    - `lib/analytics/rpc-meter.test.ts`: batch body parsing, per-route totals, and drain resets
    - _Requirements: 8.4, 8.8_

- [x] 11. T9: Registries and borrow table (Card wave 2)
  - [x] 11.1 Port `lib/jupiter/xstocks.ts`, `lib/kamino/reserves.ts`, `components/borrow-table.ts`, and `public/logos/*`
    - xstocks: the 10 Launch_Tickers with `protocols`, `LAUNCH_TICKERS`, `isKaminoOnly`, and `type LaunchTicker`/`Protocol` (Data Models)
    - reserves: market, LUT, USDC reserve, the 10 collateral reserves, and `KAMINO_ALLOWED_RESERVES`, importing `USDC_MINT` from `lib/solana/constants`
    - borrow-table: imports repointed, Aave and gold lines removed
    - Logos: copy and rename the 10 Aeras files to `public/logos/<ticker-lowercase>.png` (mapping in design §7)
    - _Requirements: 10.1, 10.3, 10.9_

- [x] 12. T10: Solana I/O (Card wave 2)
  - [x] 12.1 Port `lib/solana/send-confirm.ts`, `priority-fee.ts`, and `program-accounts.ts`
    - send-confirm: logic unchanged. `BuiltTransaction` gains `protocol?` and `label?`.
    - priority-fee: extract pure `clampPriorityFee`, inject `fetch`, and return bigint micro-lamports
    - program-accounts: `fallbackUrl` becomes a parameter
    - _Requirements: 2.4, 10.1, 10.9_
  - [x] 12.2 Implement `lib/solana/rpc.ts`, `connection.ts`, and `connection.server.ts`
    - `createMeteredRpcV5` (kit 5) and `createMeteredRpcV2` (the `@solana/kit-v2` alias). This is the one allowed kit-v2 import outside `lib/kamino/sdk.ts`.
    - `connection.ts`: `getConnection()` singleton on `NEXT_PUBLIC_SOLANA_RPC_URL` with the client meter, plus `getClientMeter()`. It never imports analytics/client. The flush is wired in 17.1.
    - `connection.server.ts`: `server-only`, with `getServerConnection()` and `getServerMeter()`
    - _Requirements: 7.5, 8.4_
  - [x] 12.3 Write priority-fee clamp example tests (+test)
    - `lib/solana/priority-fee.test.ts`: floor, cap, and zero or missing estimate cases for `clampPriorityFee`
    - _Requirements: 2.4_
  - [ ]* 12.4 Write property test for the priority-fee clamp
    - **Property 8: Compute-budget encoding round-trips and matches web3.js**, clamp clause `clampPriorityFee(e, l)·l ≤ MAX·10^6` (in `lib/solana/priority-fee.test.ts`)
    - **Validates: Requirements 2.4**

- [x] 13. T11: Analytics runtime and ingest proxy (Card wave 2)
  - [x] 13.1 Implement `lib/analytics/common.ts` and `client.ts`
    - `commonProps` (feature_area, app_env, session and distinct id). `capture` and `identifyWallet` run `sanitizeProps` and do nothing without `NEXT_PUBLIC_POSTHOG_KEY`.
    - _Requirements: 8.1, 8.6, 8.7, 8.8_
  - [x] 13.2 Implement `lib/analytics/server.ts`
    - `server-only`. Contains the posthog-node singleton and `captureServer`, which reads the `x-seeker-*` headers.
    - `withServerMetrics` emits `server_fn_invoked`, drains `getServerMeter()` into `rpc_usage`, and flushes in `after()`. Verify the Next 16 `after` import.
    - _Requirements: 8.1, 8.4, 8.6, 8.7, 8.8_
  - [x] 13.3 Implement `instrumentation-client.ts` and the `next.config.ts` rewrites
    - `posthog.init` with `api_host: "/ingest"`, autocapture off, wrapped in try/catch, and skipped without a key
    - Add the three `/ingest` rewrites and `skipTrailingSlashRedirect: true`. No `proxy.ts`.
    - _Requirements: 8.2, 8.7_

- [x] 14. Checkpoint B: primitives and runtime
  - Planner reviews the graph wave 2–3 handoffs and reruns typecheck, lint, format:check, and `bun test`. Confirm the 1.3 smoke result. If an SDK failed, re-card 15.1 or 16.1 onto its fallback before graph wave 4. Ensure all tests pass, ask the user if questions arise.
  - Planner commits each wave on branch `foundation` after the gate passes (one commit per wave), then ticks the checkboxes.

- [x] 15. T12: Jupiter Lend port (Card wave 3)
  - [x] 15.1 Port `lib/jupiter/borrow.ts`
    - Keep `XSTOCK_BORROW_VAULTS` (77–80), `parseLiveVault` with `Math.expm1(bps/1e4)`, `findExistingNftId`, `fetchPositionState`, and the exchange-price reads.
    - Storage key becomes `seeker:borrow:<wallet>:<vaultId>`. Call `getCurrentPosition({ …, market: "main" })`.
    - `buildOperateTx` prepends `web3ComputeBudgetIxs` and returns `BuiltTransaction` with `lastValidBlockHeight`.
    - Remove `fetchLiveVaultStateViaProxy`. Replace spl-token with constants.
    - _Requirements: 2.5, 10.1, 10.4, 10.5, 10.9, 11.3_
  - [ ]* 15.2 Write tests for the Jupiter port
    - **Property 5: Jupiter rate normalization is continuous compounding** (in `lib/jupiter/borrow.test.ts`)
    - Example: the storage key starts with `seeker:`
    - **Validates: Requirements 2.5, 10.4, 10.5**

- [x] 16. T13: Kamino builder (Card wave 3)
  - [x] 16.1 Implement `lib/kamino/sdk.ts` (`buildKaminoBorrow`)
    - Follow the flow in design §8: metered kit-v2 RPC, `KaminoMarket.load`, `getCurrentLedgerInstant`, noop signer, `buildDepositAndBorrowTxns` or `buildBorrowTxns` with `referrer`, compute-budget ixs first, a v0 message compressed with LUTs, and base64 wire output that keeps `lastValidBlockHeight`
    - If the tx is over 1232 bytes, split into setup and lending txs. If it's still too large, throw `TxTooLargeError`.
    - Confirm the ⚠ props and export names against the installed typings.
    - _Requirements: 5.5, 11.3_

- [x] 17. T14: Privy wallets, Signing_Path, and providers (Card wave 3)
  - [x] 17.1 Implement `lib/privy/{provider.tsx,wallet-pick.ts,wallet.ts,sign.ts}`, `lib/query/client.ts`, `app/providers.tsx`, and update `app/layout.tsx`
    - provider: the config from design §5 (external wallets first, embedded wallet for users without one, solana-only, no EVM). Verify the `toSolanaWalletConnectors` export.
    - `pickActiveSolanaWallet` (pure) and the `useActiveSolanaWallet` hook
    - `useSignAndSend`: runs `toTxBytes`, `assertFeePayer`, Privy `signTransaction`, then `sendAndConfirm`, and emits the `tx_*` events. Never use `signAndSendTransaction`.
    - `makeQueryClient`. `Providers` wraps Theme, PostHog, Privy, and Query (plus devtools in development). It also runs one effect that drains `getClientMeter()` into `capture("rpc_usage", …)` every 60 s and on `visibilitychange → hidden`, using `location.pathname` as the route. `layout.tsx` swaps in `<Providers>` and keeps fonts and classes unchanged.
    - _Requirements: 2.8, 10.1, 10.6, 10.9, 11.4_
  - [ ]* 17.2 Write unit tests for wallet-pick
    - `lib/privy/wallet-pick.test.ts`: none, embedded only, external only, and both (external wins)
    - _Requirements: 10.6_

- [x] 18. T15: Re-point analytics event types (Card wave 3)
  - [x] 18.1 Update `lib/analytics/events.ts` to import `LaunchTicker` and `Protocol` from `lib/jupiter/xstocks`
    - Remove the local unions. The `EventMap` shape stays the same.
    - _Requirements: 8.3, 8.5_

- [x] 19. Checkpoint C: builders and Signing_Path
  - Planner reviews the graph wave 4 handoffs and reruns typecheck, lint, format:check, and `bun test`. Ensure all tests pass, ask the user if questions arise.
  - Planner commits the wave on branch `foundation` after the gate passes, then ticks the checkboxes.

- [ ] 20. T16: Compat spike, the key risk (Card wave 4)
  - [ ] 20.1 Implement the spike route and dev page
    - `app/api/spike/build/route.ts`: statically imports both builders, wrapped in `withServerMetrics`. Returns `{ txs, info }`, `502 { error, protocol }` on a build failure, and 404 in production.
    - `app/(dev)/spike/page.tsx` calls `notFound()` in production. `spike-client.tsx` has three buttons: "Build on server", "Build in browser" (dynamic imports of both SDKs), and "Sign & send via Signing_Path" (enabled only with a connected wallet, with an explicit confirm). It shows `WireTxInfo` for each tx.
    - _Requirements: 11.2, 11.4_
  - [ ] 20.2 Implement `scripts/compat-spike-check.mts`
    - Build both protocols for `SPIKE_WALLET_ADDRESS` using `parseEnv(serverSchema, process.env, "server")` and never `lib/env/server.ts`. Run `inspectWireTx` and `simulateTransaction` (`sigVerify: false`, `replaceRecentBlockhash: true`), print the results table, and exit non-zero when a go criterion fails. Use `scripts/lib/check.mts`.
    - _Requirements: 11.3_
  - [ ] 20.3 Run the spike, record go / no-go, and apply fallbacks
    - Run `bun run build` (Turbopack first, then `--webpack` only if needed) and `bun run spike:check`. Confirm that importing `lib/env/server.ts` from a client module fails the build.
    - Measure bundle impact by comparing `.next/static/chunks` bytes before and after, plus the `/spike` chunk sizes.
    - For each SDK, score the 5 go criteria in design §9 and record GO or NO-GO in `docs/integrations/compat-spike.md`, along with the resolved versions (`bun pm ls`), any overrides, the bundle impact, whether Kamino needs 1 or 2 txs, and the fallback chosen.
    - On NO-GO, apply the design fallback: server-only (`serverExternalPackages`, or drop the client import), then the KTX or Jupiter REST API, then the `buffer` polyfill in `instrumentation-client.ts`. Document the failure.
    - Update the version tables in `docs/integrations/*.md` with the resolved pins.
    - Owned in this wave: `docs/integrations/*.md`, plus `next.config.ts`, `instrumentation-client.ts`, `lib/kamino/sdk.ts`, and the spike files only when a fallback requires changes
    - _Requirements: 7.3, 11.2, 11.5, 11.6_

- [ ] 21. T17: Live check scripts (Card wave 4)
  - [x] 21.1 Implement the `scripts/lib/check.mts` helper
    - `check(label, ok, detail)`, a failure counter, and `finish()`, which calls `process.exit(failures ? 1 : 0)`
    - _Requirements: 10.8_
  - [ ] 21.2 Implement `scripts/jupiter-vaults-check.mts` and `scripts/kamino-reserves-check.mts`
    - The assertions in design §10: registry vs Jupiter_Vaults_API, Kamino_Market reserves vs Launch_Tickers, and every mismatch printed with exit 1
    - Run `check:jupiter` and `check:kamino` and put the output in the handoff. The Planner re-cards any registry fix.
    - _Requirements: 10.7, 10.8_

- [ ] 22. Final checkpoint: full gate
  - On the merged tree, run `bun run typecheck`, `bun run lint`, `bun run format:check`, `bun test`, and `bun run build`. All must pass. Confirm `compat-spike.md` has a go / no-go for each SDK. Ensure all tests pass, ask the user if questions arise.
  - Planner commits the final waves on branch `foundation` after the gate passes (one commit per wave), then ticks the checkboxes. No push to `main`.
  - _Requirements: 6.5, 9.1_

## Notes

- Tasks marked `*` are optional and can be skipped for speed. They are still scheduled in the graph.
- Card waves follow the design's Work Breakdown. The graph below is the leaf-level schedule. Graph wave 0 holds only 1.0 (branch plus the git-root commit), and every other sub-task waits for it. Docs (T1–T4) have no other dependencies, so they run in graph wave 1 alongside the rest of T0. `scripts/lib/check.mts` (21.1) is pulled forward so the spike script can use it. `lib/analytics/server.ts` (13.2) runs one wave after `connection.server.ts` because it consumes `getServerMeter()`.
- The property tests for one file (for example P1–P3 in `limit.test.ts`) are split across waves so no two sub-tasks in a wave write the same file.
- The earliest spike signal is the 1.3 smoke check (graph wave 2). The full spike (20.x) runs in graph waves 5–6, the earliest point once both builders and the Signing_Path exist.
- Executors stop and file a blocker report if a sub-task needs a file it doesn't own or a contract change.
- Git rules: work happens on branch `foundation`. Executors never commit (except 1.0), never edit `tasks.md`, and write handoffs to `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`. The Planner commits once per wave after the full gate passes and ticks the checkboxes. Nobody pushes to `main` or force-pushes.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.0"] },
    { "id": 1, "tasks": ["1.1", "1.2", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2"] },
    { "id": 2, "tasks": ["1.3", "7.1", "8.1", "9.1", "10.1", "21.1"] },
    { "id": 3, "tasks": ["7.2", "8.2", "9.2", "10.2", "11.1", "12.1", "12.2", "13.1", "13.3"] },
    { "id": 4, "tasks": ["7.3", "7.6", "8.3", "8.5", "12.3", "13.2", "15.1", "16.1", "17.1", "18.1"] },
    { "id": 5, "tasks": ["7.4", "8.4", "12.4", "15.2", "17.2", "20.1", "20.2", "21.2"] },
    { "id": 6, "tasks": ["7.5", "20.3"] }
  ]
}
```
