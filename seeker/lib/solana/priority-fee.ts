import type { Connection } from "@solana/web3.js"

// Priority fee resolution, in micro-lamports per compute unit.
//
// A transaction sent at a compute unit price of zero sits behind every
// fee-paying transaction in the leader's queue. On a quiet slot that still
// lands; during any congestion window it is dropped, and the user sees a
// confirmation timeout on a borrow that never existed.
//
// getRecentPrioritizationFees is not a usable source on its own. Sampled on an
// uncongested slot it returns 150 zeros, so a naive median or p75 of the raw
// samples prices us right back at zero. Helius exposes a dedicated estimator
// that stays meaningful when the raw samples are flat -- the same slot that
// produced 150 zeros returned medium 9394 / high 180000 micro-lamports through
// it. Use the estimator when the RPC serves it and fall back to a percentile of
// the raw samples, then clamp either way (`clampPriorityFee`).

// Never bid below this, even if every source says zero. At a 400k unit limit
// this is 4000 lamports, roughly $0.0006, which is worth paying to not be at
// the back of the queue.
export const FLOOR_MICRO_LAMPORTS_PER_CU = 10_000

// Never spend more than this on priority, whatever the estimator says. Helius
// will happily quote an `unsafeMax` in the tens of billions; a runaway bid on a
// routine borrow is a worse outcome than a retry.
export const MAX_PRIORITY_FEE_LAMPORTS = 2_000_000 // 0.002 SOL

const MICRO_LAMPORTS_PER_LAMPORT = 1_000_000n
const ESTIMATE_TIMEOUT_MS = 3000

/**
 * Clamp a raw fee estimate (micro-lamports per CU) into the price to bid.
 *
 * - A missing, NaN, zero, or negative estimate bids the floor.
 * - The bid is never below `FLOOR_MICRO_LAMPORTS_PER_CU`...
 * - ...and never above `floor(MAX_PRIORITY_FEE_LAMPORTS · 10^6 / limit)`, so
 *   `result · computeUnitLimit ≤ MAX_PRIORITY_FEE_LAMPORTS · 10^6` always
 *   holds. The cap wins over the floor if the two conflict.
 *
 * Solana charges the priority fee on the REQUESTED limit, not on units
 * consumed, so the limit is part of the price.
 *
 * @throws RangeError if `computeUnitLimit` is not a positive integer.
 */
export function clampPriorityFee(
  estimate: number | null | undefined,
  computeUnitLimit: number
): bigint {
  if (!Number.isSafeInteger(computeUnitLimit) || computeUnitLimit <= 0) {
    throw new RangeError(
      `computeUnitLimit must be a positive integer, got ${computeUnitLimit}`
    )
  }
  const ceiling =
    (BigInt(MAX_PRIORITY_FEE_LAMPORTS) * MICRO_LAMPORTS_PER_LAMPORT) /
    BigInt(computeUnitLimit)

  let raw: bigint
  if (estimate == null || Number.isNaN(estimate) || estimate <= 0) {
    raw = 0n
  } else if (!Number.isFinite(estimate)) {
    raw = ceiling
  } else {
    raw = BigInt(Math.floor(estimate))
  }

  const floor = BigInt(FLOOR_MICRO_LAMPORTS_PER_CU)
  const bid = raw > floor ? raw : floor
  return bid < ceiling ? bid : ceiling
}

interface HeliusFeeLevels {
  min: number
  low: number
  medium: number
  high: number
  veryHigh: number
  unsafeMax: number
}

/**
 * Helius's `getPriorityFeeEstimate`. Returns null for any RPC that does not
 * serve the method, which is the signal to fall back. `fetchImpl` is injected
 * so callers pass the metered fetch (`meteredFetch` from
 * `lib/analytics/rpc-meter.ts`) and this call is counted like any other RPC.
 */
export async function heliusEstimate(
  endpoint: string,
  accountKeys: string[],
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<number | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), ESTIMATE_TIMEOUT_MS)
  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "priority-fee",
        method: "getPriorityFeeEstimate",
        params: [
          { accountKeys, options: { includeAllPriorityFeeLevels: true } },
        ],
      }),
    })
    if (!res.ok) return null
    const payload = (await res.json()) as {
      result?: { priorityFeeLevels?: HeliusFeeLevels }
      error?: unknown
    }
    const levels = payload.result?.priorityFeeLevels
    if (!levels || typeof levels.high !== "number") return null
    // `high` rather than `medium`: a borrow that has to be re-signed costs the
    // user more in friction than the few thousand lamports of difference.
    return Math.round(levels.high)
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

// p75 of the non-zero recent samples for the accounts this transaction writes.
async function recentFeesEstimate(
  connection: Connection,
  accountKeys: string[]
): Promise<number> {
  try {
    const { PublicKey } = await import("@solana/web3.js")
    const samples = await connection.getRecentPrioritizationFees({
      lockedWritableAccounts: accountKeys
        .slice(0, 128)
        .map((k) => new PublicKey(k)),
    })
    const nonZero = samples
      .map((s) => s.prioritizationFee)
      .filter((f) => f > 0)
      .sort((a, b) => a - b)
    if (nonZero.length === 0) return 0
    return nonZero[Math.floor(nonZero.length * 0.75)] ?? 0
  } catch {
    return 0
  }
}

/**
 * Resolve the compute unit price to bid, in micro-lamports per CU, ready for
 * `web3ComputeBudgetIxs` / `kitComputeBudgetIxs`. Helius estimate first, then
 * the p75 of recent samples, then `clampPriorityFee`.
 */
export async function resolvePriorityFee(
  connection: Connection,
  {
    accountKeys,
    computeUnitLimit,
    fetch: fetchImpl = globalThis.fetch,
  }: {
    accountKeys: string[]
    computeUnitLimit: number
    /** Metered fetch for the Helius estimator. Defaults to global fetch. */
    fetch?: typeof fetch
  }
): Promise<bigint> {
  const estimate =
    (await heliusEstimate(connection.rpcEndpoint, accountKeys, fetchImpl)) ??
    (await recentFeesEstimate(connection, accountKeys))
  return clampPriorityFee(estimate, computeUnitLimit)
}
