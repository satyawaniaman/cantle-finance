<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Cantle

Domain: `cantlefinance.xyz`, one app on one host. The application now lives at the repository root; legacy spec IDs (`seeker-*`) keep their original names.

Cantle is a non-custodial Solana lending app modelled on Save (save.finance), with Project 0-style transaction previews. Users lend and borrow on Kamino (xStocks and Main markets) and Jupiter Lend, swap through Jupiter, earn points, and stake $CANTLE through Streamflow. Cantle writes no smart contracts. The user always picks the venue, and Cantle never moves or refinances a position across protocols automatically.

## Commands

- `bun run dev` — dev server
- `bun run build` — production build
- `bun run lint` — eslint
- `bun run format` / `bun run format:check` — prettier
- `bun run typecheck` — `tsc --noEmit`
- `bun test` — bun:test
- `bun run check:jupiter` / `bun run check:kamino` — live registry checks
- `bun run spike:check` — Kamino/Jupiter SDK compat spike
- `bun run migrate:*` — database migrations. ⚠ They write to the database `DATABASE_URL` points at, which may be production. Agents never run them; the user does.

## Done_Gate

`bun run typecheck` and `bun run lint` must pass. `bun test` must also pass for any change touching tx build/sign/send, fee math, or risk/decimal math. Run `bun run format` before finishing. Before a release, `bun run build` must pass too.

## Core rules

- User picks the protocol. Never move or refinance a user's position across protocols automatically.
- Confirm sends by blockhash + `lastValidBlockHeight`, never bare-signature confirmation. Never cap `maxRetries`.
- Every transaction carries a priority fee (compute-budget price + limit ixs).
- On-chain amounts are bigint/BN. Floats are display only.
- Borrow sizing uses the operate oracle price, never the liquidation price.
- Rate basis: Jupiter nominal bps → APY via `Math.expm1(bps/1e4)`. Kamino `borrowApy` is already APY.
- `assertFeePayer` runs before any signature request. Only `lib/privy/sign.ts` signs.
- Revenue fees (Kamino referrer, origination fee on borrows, swap platform fee) are disabled when `CANTLE_TREASURY` is unset and are shown as separate lines in every preview. No Jupiter Ultra.
- Sanctions screening and geo rules run server-side before any transaction is built.

See `.kiro/steering/solana-tx-rules.md` for the full rules.

## Ownership and safety

There are no user-owned paths: any file in the app may change (`.kiro/steering/single-app.md`). The limits that remain:

- Never print, copy, or commit a value from a `.env*` file. Names only.
- Never run a migration or write database rows. Never send email.
- Never sign or broadcast a real transaction. Never create a token, pool, multisig, or staking pool. Ops scripts only build unsigned transactions.
- Keep `components/marketing/company.ts` (mock entity) marked TODO for the user.

## Planner / Executor workflow

Work is planned into Task_Cards and run in waves with disjoint file ownership. See `.kiro/steering/agent-workflow.md` for roles, the Task_Card format, Done_Gate, and handoff/blocker report formats.

### Git workflow

**Long Tail hackathon mode (until 16 Dec 2026), overrides the list below:** work
from `.kiro/specs/long-tail/`. One Task_Card per branch `lt/<card-id>` off
`main`; push that branch and open a PR to `main`. Never push to `main`
directly, never force-push, never merge your own PR. `foundation` is frozen.

- Branch: `foundation`, in the existing worktree. No new branches or worktrees.
- Commit per logical unit with a conventional message; `package.json`/`bun.lock` changes go in their own commit.
- Never commit `.agents/`, `reference/`, `.agents/`, or `skills-lock.json`.
- Never push, never force-push, never rewrite history. Merging into `main` locally only when the user asks.
- Handoffs and blocker reports go to `.kiro/specs/<spec-id>/handoffs/<task-id>.md`, one file per task.

## More context

- Steering: `.kiro/steering/` (product, single-app, tech, solana-tx-rules, agent-workflow, protocols, analytics, design)
- Skills: `.kiro/skills/` (plan-tasks, execute-task, add-xstock-or-market, write-live-check-script, add-analytics-event)
- Roadmap: `docs/roadmap.md`; public claims: `docs/product-vision.md`
- Integration docs: `docs/integrations/`

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
