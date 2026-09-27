<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Cantle

Domain: `cantlefinance.xyz`. The repo folder (`seeker/`) and spec IDs (`seeker-*`) keep their original names.

Cantle compares live Kamino and Jupiter Lend borrow terms for xStocks and lets a user borrow USDC against the protocol they pick. It's a comparison layer only: no auto move or refinance across protocols.

## Commands

- `bun run dev` — dev server
- `bun run build` — production build
- `bun run lint` — eslint
- `bun run format` / `bun run format:check` — prettier
- `bun run typecheck` — `tsc --noEmit`
- `bun test` — bun:test
- `bun run check:jupiter` / `bun run check:kamino` — live registry checks
- `bun run spike:check` — Kamino/Jupiter SDK compat spike

## Done_Gate

`bun run typecheck` and `bun run lint` must pass. `bun test` must also pass for any change touching tx build/sign/send or risk/decimal math. Run `bun run format` before finishing.

## Core rules

- No refinance: never move or refinance a user's position across protocols automatically. Every transaction is built for the protocol the user explicitly picked.
- Confirm sends by blockhash + `lastValidBlockHeight`, never bare-signature confirmation. Never cap `maxRetries`.
- Every transaction carries a priority fee (compute-budget price + limit ixs).
- On-chain amounts are bigint/BN. Floats are display only.
- Borrow sizing uses the operate oracle price, never the liquidation price.
- Rate basis: Jupiter nominal bps → APY via `Math.expm1(bps/1e4)`. Kamino `borrowApy` is already APY.
- `assertFeePayer` runs before any signature request.

See `../.kiro/steering/solana-tx-rules.md` for the full rules.

## Planner / Executor workflow

Work is planned by a Planner agent into Task_Cards and run by Executor agents in parallel waves with disjoint file ownership. See `../.kiro/steering/agent-workflow.md` for roles, the Task_Card format, Done_Gate, and handoff/blocker report formats.

### Git workflow

- Branch: `foundation`.
- Only the Planner commits, once per wave, after the full gate passes. Executors never commit, except the one branch-creation commit in T0.
- No push to `main`. No force push.
- Handoffs and blocker reports go to `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`, one file per task.

## More context

- Steering: `../.kiro/steering/` (product, tech, solana-tx-rules, agent-workflow, protocols, analytics, design)
- Skills: `../.kiro/skills/` (plan-tasks, execute-task, add-xstock-or-market, write-live-check-script, add-analytics-event)
- Roadmap: `docs/roadmap.md`
- Integration docs: `docs/integrations/`
