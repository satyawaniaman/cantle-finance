// Display formatting for prices.
//
// Thousands are always grouped, so "4368.73" reads as "4,368.73" rather than a
// price a reader has to count digits on.
//
// Grouping is pinned to en-US rather than the viewer's locale. Every other
// figure in the app is written that way, and a locale that groups with periods
// would disagree with them on screen. It also keeps the server and client
// renders identical, which a locale-dependent string does not.

export function formatUsdPrice(price: number, subDollarDigits = 4): string {
  // Below a dollar the cents are not the interesting digits, so the caller
  // decides how many to keep.
  const digits = price >= 1 ? 2 : subDollarDigits
  return price.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

// Table figures (display only). Values from 1,000 up are compact ("19.9K",
// "4.36M") with three significant digits, as on Save's tables; smaller
// values keep enough decimals to stay readable.

const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
})

/** A token amount: "0", "0.2343", "118.88", "196K". */
export function formatTokenAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0"
  if (Math.abs(value) >= 1_000) return COMPACT.format(value)
  const digits = Math.abs(value) >= 1 ? 2 : 4
  return value.toLocaleString("en-US", { maximumFractionDigits: digits })
}

/** A USD figure: "$0.23", "$612.40", "$19.9M". */
export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value)) return "—"
  const sign = value < 0 ? "-" : ""
  const abs = Math.abs(value)
  if (abs >= 1_000) return `${sign}$${COMPACT.format(abs)}`
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** A decimal rate as a percentage: 0.0472 → "4.72%". */
export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return "—"
  return `${(rate * 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

/** Basis points as a ratio: 6500n → "0.65"; `trim` drops trailing zeros (10_000n → "1"). */
export function formatBpsRatio(bps: bigint, trim = false): string {
  const value = Number(bps) / 10_000
  return value.toLocaleString("en-US", {
    minimumFractionDigits: trim ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

/** A health factor in bps as "1.42"; very large values read "100+". */
export function formatHealthFactor(bps: bigint): string {
  if (bps >= 1_000_000n) return "100+"
  return formatBpsRatio(bps)
}
