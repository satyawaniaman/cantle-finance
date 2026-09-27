## Checkpoint wave 2 (Planner)

- Scope: 1.3, 7.1, 8.1, 9.1, 10.1, 21.1 (plus Checkpoint A tick)

### Blocker 7.1 resolution

- Issue: `lib/borrow/limit.ts` uses bigint literals (TS2737) under `target: "ES2017"`.
- Fix: `seeker/tsconfig.json` `compilerOptions.target` "ES2017" → "ES2020". No other change.
- Note: the incremental cache `seeker/tsconfig.tsbuildinfo` kept reporting TS2737 after the change (a non-incremental `tsc --noEmit --incremental false` passed). Deleted the generated cache; the next `bun run typecheck` passed.

### Gate results (merged tree, `seeker/`)

- `bun run typecheck`: ✅
- `bun run lint`: ✅
- `bun run format:check`: ✅
- No wave-2 file changes were needed.

### Tasks ticked

1 (parent), 1.3, 6, 7.1, 8.1, 9.1, 10.1, 21.1. Parents 2–5 and 1.0–1.2, 2.x–5.x were already ticked.
