// Server preview helpers shared by the lend adapters (design §11.4, §12.4).
// Pure: bigint math over position legs and the simulation result.
import {
  healthFactorBps,
  liquidationPriceScaled,
  toHealthLegs,
} from "@/lib/borrow/health"
import type { FeeLine, LendAction, PositionLeg } from "@/lib/markets/types"

/** Base fee per signature, lamports. */
export const LAMPORTS_PER_SIGNATURE = 5_000n

/** 5000 × signatures + price × cuLimit / 10^6, lamports, for one tx. */
export function networkFeeLamports(
  priorityMicroLamports: bigint,
  computeUnitLimit: number,
  signatures = 1
): bigint {
  return (
    LAMPORTS_PER_SIGNATURE * BigInt(signatures) +
    (priorityMicroLamports * BigInt(computeUnitLimit)) / 1_000_000n
  )
}

/**
 * Rent the first tx takes from the owner: max(0, −Δlamports − networkFee −
 * SOL spent as the asset). null when the simulation gave no balance.
 */
export function rentLamports(
  ownerLamportsDelta: bigint | null,
  firstTxNetworkFee: bigint,
  solSpentAsAsset: bigint
): bigint | null {
  if (ownerLamportsDelta === null) return null
  const rent = -ownerLamportsDelta - firstTxNetworkFee - solSpentAsAsset
  return rent > 0n ? rent : 0n
}

export function rentLabel(args: {
  /** False when only the first tx of a split was simulated. */
  complete: boolean
  /** The setup creates a Kamino referral account the user pays for. */
  referralAccount: boolean
  /** false: rent is not refunded (a new Jupiter position); null: no note. */
  refundable: boolean | null
}): string {
  if (!args.complete) return "Account rent (setup only)"
  if (args.referralAccount) {
    return "Account rent (includes a Kamino referral account)"
  }
  if (args.refundable === null) return "Account rent"
  return args.refundable
    ? "Account rent (refunded when closed)"
    : "Account rent (not refunded)"
}

/** Lines in §12.4 order: Cantle fee, venue fee, network fee, rent. */
export function previewLines(args: {
  origination: FeeLine | null
  venueFee: FeeLine | null
  networkFeeLamports: bigint
  rent: { lamports: bigint; label: string } | null
}): FeeLine[] {
  const lines: FeeLine[] = []
  if (args.origination) lines.push(args.origination)
  if (args.venueFee) lines.push(args.venueFee)
  lines.push({
    kind: "priority",
    label: "Network fee",
    amountAtomic: args.networkFeeLamports,
    mint: null,
    decimals: 9,
    bps: null,
  })
  if (args.rent && args.rent.lamports > 0n) {
    lines.push({
      kind: "rent",
      label: args.rent.label,
      amountAtomic: args.rent.lamports,
      mint: null,
      decimals: 9,
      bps: null,
    })
  }
  return lines
}

/** The venue's own borrow fee line (added to debt), or null at 0. */
export function venueFeeLine(args: {
  venue: "Kamino" | "Jupiter Lend"
  amountAtomic: bigint
  bps: number
  mint: string
  decimals: number
}): FeeLine | null {
  if (args.amountAtomic <= 0n) return null
  return {
    kind: "venue",
    label: `${args.venue} borrow fee (added to debt)`,
    amountAtomic: args.amountAtomic,
    mint: args.mint,
    decimals: args.decimals,
    bps: args.bps,
  }
}

export interface LegChange {
  action: LendAction
  /** The leg the change applies to; its amount is ignored for a new leg. */
  template: PositionLeg
  amountAtomic: bigint
  /** Full withdraw / full repay. */
  max: boolean
}

function applyOne(
  legs: readonly PositionLeg[],
  change: LegChange,
  sign: 1n | -1n
): PositionLeg[] {
  const i = legs.findIndex((l) => l.assetId === change.template.assetId)
  const current = i >= 0 ? legs[i].amountAtomic : 0n
  let next = change.max && sign < 0n ? 0n : current + sign * change.amountAtomic
  if (next < 0n) next = 0n
  const updated = {
    ...(i >= 0 ? legs[i] : change.template),
    amountAtomic: next,
  }
  const out = [...legs]
  if (i >= 0) out[i] = updated
  else out.push(updated)
  return out.filter((l) => l.amountAtomic > 0n)
}

/** The position's legs after the action's legs (every other leg kept). */
export function legsAfter(
  deposits: readonly PositionLeg[],
  borrows: readonly PositionLeg[],
  changes: readonly LegChange[]
): { deposits: PositionLeg[]; borrows: PositionLeg[] } {
  let d = [...deposits]
  let b = [...borrows]
  for (const c of changes) {
    if (c.action === "deposit") d = applyOne(d, c, 1n)
    else if (c.action === "withdraw") d = applyOne(d, c, -1n)
    else if (c.action === "borrow") b = applyOne(b, c, 1n)
    else b = applyOne(b, c, -1n)
  }
  return { deposits: d, borrows: b }
}

/** Our HF of a set of legs (liquidation price, every leg). */
export function oursHealth(legs: {
  deposits: readonly PositionLeg[]
  borrows: readonly PositionLeg[]
}): bigint | null {
  const h = toHealthLegs({
    deposits: [...legs.deposits],
    borrows: [...legs.borrows],
  })
  return healthFactorBps(h.deposits, h.borrows)
}

/**
 * Liquidation price after the action, for the collateral the action touches
 * (else the first deposit). null when it has none (§11.2).
 */
export function liquidationAfter(
  legs: { deposits: readonly PositionLeg[]; borrows: readonly PositionLeg[] },
  assetId: string | null
): { priceScaled: bigint | null; assetId: string | null } {
  const index =
    assetId === null
      ? -1
      : legs.deposits.findIndex((l) => l.assetId === assetId)
  const i = index >= 0 ? index : legs.deposits.length > 0 ? 0 : -1
  if (i < 0) return { priceScaled: null, assetId: null }
  const h = toHealthLegs({
    deposits: [...legs.deposits],
    borrows: [...legs.borrows],
  })
  return {
    priceScaled: liquidationPriceScaled(i, h.deposits, h.borrows),
    assetId: legs.deposits[i].assetId,
  }
}
