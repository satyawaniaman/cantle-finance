// The daily reconcile cron's plan (design §14.5). Pure. Phase 1 takes the
// top leaderboard wallets; phase 2 takes the wallets with the oldest
// `validated_at` outside phase 1 until their credited keys reach the budget.

export const PHASE1_WALLETS = 100
export const PHASE1_TIME_MS = 20_000
export const PHASE2_KEY_BUDGET = 1_000
export const RUN_TIME_MS = 50_000

export function planReconcileRun(input: {
  /** Leaderboard order. */
  top: readonly string[]
  /** By min(validated_at) asc, nulls first (the SQL orders them). */
  oldest: readonly { wallet: string; creditedKeys: number }[]
}): { phase1: string[]; phase2: string[] } {
  const phase1 = input.top.slice(0, PHASE1_WALLETS)
  const inPhase1 = new Set(phase1)
  const phase2: string[] = []
  let keys = 0
  for (const w of input.oldest) {
    if (inPhase1.has(w.wallet)) continue
    if (keys >= PHASE2_KEY_BUDGET) break
    phase2.push(w.wallet)
    keys += w.creditedKeys
  }
  return { phase1, phase2 }
}
