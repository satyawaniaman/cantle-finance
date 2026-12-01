// Real-share math for Token-2022 ScaledUiAmount stock mints. Pure.
//
// Multipliers and shares are exact bigints scaled by SHARE_SCALE (1e18).
// Division always floors, so a conversion never overstates the shares a wallet
// holds or a route returns.

import { toPlainDecimalString } from "@/lib/decimal"

export const SHARE_SCALE = 1_000_000_000_000_000_000n
const MAX_MULTIPLIER = 1_000_000n

/** Canonical multiplier config: strings preferred, numbers tolerated from chain/API reads. */
export interface MultiplierConfig {
  multiplier: string | number
  newMultiplier?: string | number | null
  newMultiplierEffectiveTimestamp?: bigint | number | null
}

function multiplierInputToString(value: string | number): string {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("multiplier is not finite")
    return toPlainDecimalString(value)
  }
  return value.trim()
}

/** Parses a decimal multiplier into a bigint scaled 1e18. Extra precision floors. */
export function parseMultiplier(s: string | number): bigint {
  const input = multiplierInputToString(s)
  if (!/^\d+(?:\.\d+)?$/.test(input)) {
    throw new Error(`invalid multiplier: ${input || "<empty>"}`)
  }

  const [whole, frac = ""] = input.split(".")
  const wholeBig = BigInt(whole)
  if (wholeBig > MAX_MULTIPLIER) throw new Error("multiplier exceeds 1e6")
  if (wholeBig === MAX_MULTIPLIER && /[1-9]/.test(frac)) {
    throw new Error("multiplier exceeds 1e6")
  }

  const frac18 = (frac + "0".repeat(18)).slice(0, 18)
  return wholeBig * SHARE_SCALE + BigInt(frac18 || "0")
}

/** The effective multiplier at `nowSec`: the pending value once its timestamp passes. */
export function effectiveMultiplier(
  cfg: MultiplierConfig,
  nowSec: bigint | number
): bigint {
  const now = typeof nowSec === "bigint" ? nowSec : BigInt(Math.trunc(nowSec))
  const effectiveAt = cfg.newMultiplierEffectiveTimestamp
  if (cfg.newMultiplier == null || effectiveAt == null) {
    return parseMultiplier(cfg.multiplier)
  }
  const effectiveAtBig =
    typeof effectiveAt === "bigint"
      ? effectiveAt
      : BigInt(Math.trunc(effectiveAt))
  return now >= effectiveAtBig
    ? parseMultiplier(cfg.newMultiplier)
    : parseMultiplier(cfg.multiplier)
}

/** Atomic token amount → real shares scaled 1e18, floored. */
export function atomicToShares(
  atomic: bigint,
  decimals: number,
  mult: bigint
): bigint {
  if (atomic < 0n) throw new Error("atomic amount cannot be negative")
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    throw new Error("decimals must be an integer between 0 and 255")
  }
  if (mult < 0n) throw new Error("multiplier cannot be negative")
  return (atomic * mult) / 10n ** BigInt(decimals)
}

function formatWholeWithCommas(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

/** Display real shares scaled 1e18, truncated to `maxDecimals` (never rounded up). */
export function formatShares(sharesScaled: bigint, maxDecimals = 4): string {
  if (sharesScaled < 0n) throw new Error("shares cannot be negative")
  if (!Number.isInteger(maxDecimals) || maxDecimals < 0) {
    throw new Error("maxDecimals must be a non-negative integer")
  }

  const whole = sharesScaled / SHARE_SCALE
  const remainder = sharesScaled % SHARE_SCALE
  const decimals = Math.min(maxDecimals, 18)
  if (remainder === 0n || decimals === 0) return formatWholeWithCommas(whole)

  const frac = remainder
    .toString()
    .padStart(18, "0")
    .slice(0, decimals)
    .replace(/0+$/, "")
  if (frac === "") return formatWholeWithCommas(whole)
  return `${formatWholeWithCommas(whole)}.${frac}`
}

/** Stable descending sort by real shares out; ties keep input order. */
export function rankBySharesOut<T extends { sharesOut: bigint }>(
  quotes: readonly T[]
): T[] {
  return quotes
    .map((quote, index) => ({ quote, index }))
    .sort((a, b) => {
      if (a.quote.sharesOut === b.quote.sharesOut) return a.index - b.index
      return a.quote.sharesOut > b.quote.sharesOut ? -1 : 1
    })
    .map(({ quote }) => quote)
}

/** Display price of one real share: token price divided by the live multiplier. */
export function pricePerRealShare(
  priceUsd: number | null,
  mult: bigint
): number | null {
  if (priceUsd == null || !Number.isFinite(priceUsd) || mult <= 0n) return null
  return priceUsd / (Number(mult) / Number(SHARE_SCALE))
}

/** Premium of a per-real-share token price vs fair value, in basis points. */
export function premiumBps(
  perShare: number | null,
  fair: number | null
): number | null {
  if (
    perShare == null ||
    fair == null ||
    !Number.isFinite(perShare) ||
    !Number.isFinite(fair) ||
    fair <= 0
  ) {
    return null
  }
  return ((perShare - fair) / fair) * 10_000
}
