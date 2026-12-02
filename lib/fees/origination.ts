// Cantle origination fee on borrows (design §12.1, solana-tx-rules.md
// "Origination fee"). Pure bigint math.
//
// The debt is the full `borrowAtomic`; the user receives `borrowAtomic −
// fee`. Rounding is down, in the user's favour. A fee of 0n (tiny borrows,
// 0 bps, or disabled) adds no instruction and no preview line.
import type { FeeLine } from "@/lib/markets/types"

export const BPS_DENOMINATOR = 10_000n

/** Highest bps the fee math accepts; the env layer never passes more. */
const MAX_BPS = 100

function assertBps(bps: number): void {
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > MAX_BPS) {
    throw new RangeError(`bps must be an integer 0..${MAX_BPS}, got ${bps}`)
  }
}

/**
 * floor(borrowAtomic × bps / 10_000). 0n when bps is 0 or borrow ≤ 0.
 * @throws RangeError when bps is not a safe integer in 0..100.
 */
export function originationFeeAtomic(
  borrowAtomic: bigint,
  bps: number
): bigint {
  assertBps(bps)
  if (bps === 0 || borrowAtomic <= 0n) return 0n
  return (borrowAtomic * BigInt(bps)) / BPS_DENOMINATOR
}

/** The preview line, or null when the fee is 0n. */
export function originationFeeLine(args: {
  borrowAtomic: bigint
  bps: number
  mint: string
  decimals: number
  /** For callers' display; the line itself carries mint and decimals. */
  symbol: string
}): FeeLine | null {
  const fee = originationFeeAtomic(args.borrowAtomic, args.bps)
  if (fee === 0n) return null
  return {
    kind: "cantle_origination",
    label: "Cantle origination fee",
    amountAtomic: fee,
    mint: args.mint,
    decimals: args.decimals,
    bps: args.bps,
  }
}

/**
 * borrow − fee: what the user receives.
 * @throws RangeError when the fee is negative or larger than the borrow.
 */
export function netReceivedAtomic(
  borrowAtomic: bigint,
  feeAtomic: bigint
): bigint {
  if (feeAtomic < 0n || feeAtomic > borrowAtomic) {
    throw new RangeError("fee must be between 0 and the borrowed amount")
  }
  return borrowAtomic - feeAtomic
}
