// Health factor and liquidation price, in bigint (design §11.1, §11.2).
// Pure.
//
// Units: amounts atomic, prices USD × 1e15 (PRICE_SCALE), weights in bps
// (10_000n = 100%). A leg's USD value is `amount × price / 10^decimals`.
//
// Every leg counts. A function here never filters legs by registration:
// dropping a leg the user holds would overstate health. `toHealthLegs` is
// the only constructor the UI and routes use, and it maps a position's
// deposits and borrows one to one.
//
// Which price: health and liquidation price use each leg's liquidation
// price (`PositionLeg.liquidationPriceScaled`: Jupiter's
// `oraclePriceLiquidate`, Kamino's oracle price). Limits use the operate
// price through `toLimitLegs`, so no caller chooses a price.
//
// Rounding: collateral rounds down and debt rounds up, so health is never
// overstated.
import type { PositionLeg, VenuePosition } from "@/lib/markets/types"

const BPS = 10_000n

export interface HealthLeg {
  amountAtomic: bigint
  decimals: number
  priceScaled: bigint
  /** Deposits: liquidation threshold (health) or max LTV (limits). Borrows: borrow factor. */
  weightBps: bigint
  /** Optional: lets `liquidationPriceScaled` spot borrowing the asset you deposited. */
  mint?: string
}

type Legs = Pick<VenuePosition, "deposits" | "borrows">

function healthLeg(l: PositionLeg, priceScaled: bigint, weightBps: bigint) {
  return {
    amountAtomic: l.amountAtomic,
    decimals: l.token.decimals,
    priceScaled,
    weightBps,
    mint: l.token.mint,
  }
}

/** Health legs: liquidation price; deposits weighted by liquidation threshold, borrows by borrow factor. */
export function toHealthLegs(p: Legs): {
  deposits: HealthLeg[]
  borrows: HealthLeg[]
} {
  return {
    deposits: p.deposits.map((l) =>
      healthLeg(l, l.liquidationPriceScaled, l.weightBps)
    ),
    borrows: p.borrows.map((l) =>
      healthLeg(l, l.liquidationPriceScaled, l.weightBps)
    ),
  }
}

/** Limit legs: operate price; deposits weighted by max LTV, borrows by borrow factor. */
export function toLimitLegs(p: Legs): {
  deposits: HealthLeg[]
  borrows: HealthLeg[]
} {
  return {
    deposits: p.deposits.map((l) => healthLeg(l, l.priceScaled, l.maxLtvBps)),
    borrows: p.borrows.map((l) => healthLeg(l, l.priceScaled, l.weightBps)),
  }
}

function denominator(leg: HealthLeg): bigint {
  return 10n ** BigInt(leg.decimals) * BPS
}

function ceilDiv(n: bigint, d: bigint): bigint {
  return n <= 0n ? n / d : (n + d - 1n) / d
}

/** floor(amount × price × weight / (10^dec × 10^4)) for one leg. */
export function legCollateralScaled(leg: HealthLeg): bigint {
  return (leg.amountAtomic * leg.priceScaled * leg.weightBps) / denominator(leg)
}

/** ceil(amount × price × weight / (10^dec × 10^4)) for one leg. */
export function legDebtScaled(leg: HealthLeg): bigint {
  return ceilDiv(
    leg.amountAtomic * leg.priceScaled * leg.weightBps,
    denominator(leg)
  )
}

/** Σ deposits: amount × price × liqThreshold, floored per leg. */
export function weightedCollateralScaled(
  deposits: readonly HealthLeg[]
): bigint {
  let total = 0n
  for (const leg of deposits) total += legCollateralScaled(leg)
  return total
}

/** Σ borrows: amount × price × borrowFactor, ceiled per leg. */
export function weightedDebtScaled(borrows: readonly HealthLeg[]): bigint {
  let total = 0n
  for (const leg of borrows) total += legDebtScaled(leg)
  return total
}

/** floor(collateral × 10_000 / debt); null when debt is 0n. */
export function healthFactorBps(
  deposits: readonly HealthLeg[],
  borrows: readonly HealthLeg[]
): bigint | null {
  const debt = weightedDebtScaled(borrows)
  if (debt === 0n) return null
  return (weightedCollateralScaled(deposits) * BPS) / debt
}

/**
 * The lower of two health factors, where null means "no debt": both null →
 * null; exactly one null → the other (one source sees debt, so treat it as
 * debt); else the smaller.
 */
export function lowerHealth(a: bigint | null, b: bigint | null): bigint | null {
  if (a === null) return b
  if (b === null) return a
  return a < b ? a : b
}

/**
 * A Kamino position's health factor: `lowerHealth(ours, sdk)` when every leg
 * has a valid oracle price, else klend's `refreshedStats` figure alone
 * (design §9.5 "Invalid price").
 */
export function kaminoPositionHealth(
  ours: bigint | null,
  sdk: bigint | null,
  allPricesValid: boolean
): bigint | null {
  return allPricesValid ? lowerHealth(ours, sdk) : sdk
}

export type HealthBand = "safe" | "caution" | "at_risk" | "liquidatable"

/** ≥ 1.50 safe, 1.20–1.4999 caution, 1.00–1.1999 at risk, < 1.00 liquidatable. */
export function healthBand(hfBps: bigint): HealthBand {
  if (hfBps >= 15_000n) return "safe"
  if (hfBps >= 12_000n) return "caution"
  if (hfBps >= 10_000n) return "at_risk"
  return "liquidatable"
}

/**
 * The price of deposit `assetIndex` (USD × 1e15, in the legs' price basis)
 * at which the position becomes liquidatable, over all legs:
 *
 *   p* = ceil((weightedDebt − Σ_{k≠i} weightedCollateral_k) × 10^dec × 10^4 / (amount × lt))
 *
 * Ceiled, so it shows the earliest price at which liquidation can happen.
 * null when the amount or threshold is 0, there is no debt, the other
 * collateral alone covers the debt, or the asset is also borrowed (same
 * mint on both sides).
 */
export function liquidationPriceScaled(
  assetIndex: number,
  deposits: readonly HealthLeg[],
  borrows: readonly HealthLeg[]
): bigint | null {
  const leg = deposits[assetIndex]
  if (!leg || leg.amountAtomic === 0n || leg.weightBps === 0n) return null
  if (leg.mint && borrows.some((b) => b.mint === leg.mint)) return null
  const debt = weightedDebtScaled(borrows)
  if (debt === 0n) return null
  let others = 0n
  deposits.forEach((d, k) => {
    if (k !== assetIndex) others += legCollateralScaled(d)
  })
  const numerator = debt - others
  if (numerator <= 0n) return null
  return ceilDiv(numerator * denominator(leg), leg.amountAtomic * leg.weightBps)
}
