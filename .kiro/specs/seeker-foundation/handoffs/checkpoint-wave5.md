## Checkpoint: Wave 5

Reviewed handoffs 20.1, 20.2, 21.2 — all clean, no deviations that need a
re-card, no blockers.

- 20.1 (spike route + dev page): static imports of both SDKs in the route
  (proves server bundling), dynamic imports in `spike-client.tsx` (proves
  client bundling), `notFound()` gate in production, sign & send disabled
  without a wallet. Matches design.md §9 exactly.
- 20.2 (`compat-spike-check.mts`): builds Kamino + Jupiter for
  `SPIKE_WALLET_ADDRESS`, inspects, simulates, prints a table, exits via
  `finish()`. Two known limitations documented in its own Open Questions
  (ix-level decode, automatic balance-vs-deserialization classification) —
  both are inherent to `inspectWireTx`'s scope, not fixable within this
  card's owned files. Not run against a live wallet (no `.env.local`); its
  graceful-failure paths were verified instead.
- 21.2 (live check scripts): ran for real against both live APIs.
  `check:jupiter` 17/17, `check:kamino` 32/32, zero mismatches. No re-card
  needed.

Reran the full gate on the merged tree: `bun run typecheck` ✅, `bun run
lint` ✅, `bun run format:check` ✅, `bun test` ✅ (82 pass, same as before —
wave 5 added no test files). Committed as `e22d274` on `foundation`. Ticked
20.1, 20.2, 21.2 in `tasks.md`.

Stopping before Wave 6 (20.3, 22) per the user's explicit instruction this
session: `seeker/.env.local` does not exist, so the spike can't actually run
against a live wallet yet. See STATUS.md's "Remaining" section for the exact
keys needed.

### Re-verified 2026-09-29 (next planner session)

The user re-sent the Wave 5 instruction after an interrupted session. Wave 5
was already committed (`e22d274`, ticks in `a4153b0`), so nothing was
re-dispatched. On the unchanged tree: `bun run typecheck` ✅, `bun run lint`
✅, `bun run format:check` ✅, `bun test` ✅ (82 pass), `check:jupiter` 17/17,
`check:kamino` 32/32. Parent task 21 ticked, since 21.1 and 21.2 are both
done.
