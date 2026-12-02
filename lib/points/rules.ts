// Points rules (design §14.4). Pure bigint. Swap points settle at claim;
// deposit, borrow and stake points vest for 7 days and settle against the
// wallet's live position. Exits reduce pending rows newest first, then the
// credited amount at the key's average credited rate (rounded against the
// user). Referrers get 10% of every activity row, mirrored in status.
import { effectiveLive, type LiveLeg } from "@/lib/points/net"

export const POINTS_PER_USD = { deposit: 1n, borrow: 2n, stake: 1n } as const
export const SWAP_POINTS_PER_10_USD = 1n
export const SWAP_DAILY_CAP = 1_000n
export const VESTING_SECONDS = 7n * 24n * 3600n
export const REFERRAL_SHARE_BPS = 1_000n

const MICRO = 1_000_000n

/** floor(amount × price / 10^dec / 10^9): price × 1e15 → USD × 1e6. */
export function legUsdMicro(
  amountAtomic: bigint,
  decimals: number,
  priceScaled: bigint
): bigint {
  if (amountAtomic <= 0n || priceScaled <= 0n) return 0n
  return (amountAtomic * priceScaled) / 10n ** BigInt(decimals) / 10n ** 9n
}

export function pendingPoints(
  kind: "deposit" | "borrow" | "stake",
  usdMicro: bigint
): bigint {
  return (POINTS_PER_USD[kind] * usdMicro) / MICRO
}

/** min(usd / 10, max(0, cap − last 24 h)). */
export function swapPoints(
  usdMicro: bigint,
  swapPointsLast24h: bigint
): bigint {
  const raw = (usdMicro * SWAP_POINTS_PER_10_USD) / (10n * MICRO)
  const room = SWAP_DAILY_CAP - swapPointsLast24h
  const left = room > 0n ? room : 0n
  return raw < left ? raw : left
}

/** 10%, truncated toward zero (negative in, negative out). */
export function referralPoints(activity: bigint): bigint {
  return (activity * REFERRAL_SHARE_BPS) / 10_000n
}

export interface KeyState {
  creditedAtomic: bigint
  creditedPoints: bigint
}

export interface PendingRow {
  id: bigint
  amountAtomic: bigint
  points: bigint
  /** Unix seconds. */
  unlockAt: number
}

function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b
}

/** Points that leave with `atomic` of credited amount (ceil, against the user). */
function debitPoints(state: KeyState, atomic: bigint): bigint {
  if (state.creditedAtomic <= 0n || atomic <= 0n) return 0n
  if (atomic >= state.creditedAtomic) return state.creditedPoints
  const p = ceilDiv(state.creditedPoints * atomic, state.creditedAtomic)
  return p > state.creditedPoints ? state.creditedPoints : p
}

export interface PendingUpdate {
  id: bigint
  amountAtomic: bigint
  points: bigint
  status: "pending" | "void"
}

/** Exit of `amount` on a key: reduce pending newest-first, then credited. */
export function applyExit(
  state: KeyState,
  pending: readonly PendingRow[],
  amount: bigint
): {
  pendingUpdates: PendingUpdate[]
  debit: { atomic: bigint; points: bigint } | null
  next: KeyState
} {
  let left = amount
  const pendingUpdates: PendingUpdate[] = []
  const newestFirst = [...pending].sort(
    (a, b) => b.unlockAt - a.unlockAt || Number(b.id - a.id)
  )
  for (const row of newestFirst) {
    if (left <= 0n) break
    const take = left < row.amountAtomic ? left : row.amountAtomic
    const remaining = row.amountAtomic - take
    left -= take
    pendingUpdates.push({
      id: row.id,
      amountAtomic: remaining,
      points:
        remaining === 0n ? 0n : (row.points * remaining) / row.amountAtomic,
      status: remaining === 0n ? "void" : "pending",
    })
  }
  if (left <= 0n || state.creditedAtomic === 0n) {
    return { pendingUpdates, debit: null, next: state }
  }
  const atomic = left < state.creditedAtomic ? left : state.creditedAtomic
  const points = debitPoints(state, atomic)
  return {
    pendingUpdates,
    debit: { atomic, points },
    next: {
      creditedAtomic: state.creditedAtomic - atomic,
      creditedPoints: state.creditedPoints - points,
    },
  }
}

export interface SettledRow {
  id: bigint
  settledAtomic: bigint
  points: bigint
  status: "settled" | "void"
}

export interface SettleResult {
  reconcile: { atomic: bigint; points: bigint } | null
  settled: SettledRow[]
  next: KeyState
}

/** Settlement of one key against its effective live amount. */
export function settleKey(
  state: KeyState,
  due: readonly PendingRow[],
  liveAtomic: bigint
): SettleResult {
  let next = state
  let reconcile: SettleResult["reconcile"] = null
  if (liveAtomic < state.creditedAtomic) {
    const atomic = state.creditedAtomic - liveAtomic
    const points = debitPoints(state, atomic)
    reconcile = { atomic, points }
    next = {
      creditedAtomic: liveAtomic,
      creditedPoints: state.creditedPoints - points,
    }
  }
  let available = liveAtomic - next.creditedAtomic
  const settled: SettledRow[] = []
  const oldestFirst = [...due].sort(
    (a, b) => a.unlockAt - b.unlockAt || Number(a.id - b.id)
  )
  for (const row of oldestFirst) {
    const s =
      available <= 0n
        ? 0n
        : available < row.amountAtomic
          ? available
          : row.amountAtomic
    const points = s === 0n ? 0n : (row.points * s) / row.amountAtomic
    settled.push({
      id: row.id,
      settledAtomic: s,
      points,
      status: s > 0n ? "settled" : "void",
    })
    available -= s
    next = {
      creditedAtomic: next.creditedAtomic + s,
      creditedPoints: next.creditedPoints + points,
    }
  }
  return { reconcile, settled, next }
}

/**
 * The wallet-level core of settleWallet (§14.5 steps 3–4): effective live
 * amounts over all legs, then settleKey for every key with credited > 0 or
 * a due row. Throws MissingPriceError (from `effectiveLive`) when netting
 * needs a price it lacks; the caller skips the wallet.
 */
export function settleWalletPure(
  keys: ReadonlyMap<string, { state: KeyState; due: readonly PendingRow[] }>,
  legs: readonly LiveLeg[]
): Map<string, SettleResult> {
  const effective = effectiveLive(legs)
  const out = new Map<string, SettleResult>()
  for (const [key, { state, due }] of keys) {
    if (state.creditedAtomic <= 0n && due.length === 0) continue
    out.set(key, settleKey(state, due, effective.get(key) ?? 0n))
  }
  return out
}
