// Lending-facing xStock compatibility view. The committed multi-issuer stock
// registry is the only mint source; this module derives the legacy XSTOCKS
// rows from registry variants accepted by a lending venue, preserving the
// exports and shapes used by Kamino/Jupiter Lend code.

import { assetByTicker, VARIANTS } from "@/lib/stocks/registry"
import type { TokenVariant } from "@/lib/stocks/types"

export type Protocol = "kamino" | "jupiter"

export const LAUNCH_TICKERS = [
  "TSLAx",
  "SPYx",
  "QQQx",
  "NVDAx",
  "AAPLx",
  "GOOGLx",
  "METAx",
  "MSTRx",
  "HOODx",
  "CRCLx",
] as const

export type LaunchTicker = (typeof LAUNCH_TICKERS)[number]

export type XStockCategory = "stocks" | "indices"

export interface XStock {
  symbol: LaunchTicker
  name: string
  mint: string
  decimals: number
  // The SPL token program the mint lives under. The associated token account
  // is derived from it, so a wrong guess reads as a zero balance. Carried per
  // entry rather than assumed.
  tokenProgram: "token-2022" | "token"
  category: XStockCategory
  // Protocols that list this ticker as collateral. A ticker without "jupiter"
  // gets the "Kamino only" tag (see `isKaminoOnly`).
  protocols: readonly Protocol[]
  // Public path under /public.
  logo: string
}

const LAUNCH_ORDER = new Map<string, number>(
  LAUNCH_TICKERS.map((symbol, index) => [symbol, index])
)
const INDEX_TICKERS: ReadonlySet<string> = new Set(["SPYx", "QQQx"])

// Legacy display metadata only. Mints, decimals, token programs and venue
// support below always come from registry rows, never from this table.
const LEGACY_DISPLAY: Record<LaunchTicker, { name: string; logo: string }> = {
  TSLAx: { name: "Tesla", logo: "/logos/tslax.png" },
  SPYx: { name: "S&P 500", logo: "/logos/spyx.png" },
  QQQx: { name: "Nasdaq 100", logo: "/logos/qqqx.png" },
  NVDAx: { name: "NVIDIA", logo: "/logos/nvdax.png" },
  AAPLx: { name: "Apple", logo: "/logos/aaplx.png" },
  GOOGLx: { name: "Alphabet", logo: "/logos/googlx.png" },
  METAx: { name: "Meta", logo: "/logos/metax.png" },
  MSTRx: { name: "MicroStrategy", logo: "/logos/mstrx.png" },
  HOODx: { name: "Robinhood", logo: "/logos/hoodx.png" },
  CRCLx: { name: "Circle", logo: "/logos/crclx.png" },
}

function isLaunchSymbol(symbol: string): symbol is LaunchTicker {
  return LAUNCH_ORDER.has(symbol)
}

function compatibleRow(variant: TokenVariant): XStock | null {
  if (
    variant.issuer !== "xstocks" ||
    variant.chain !== "solana" ||
    variant.lending.length === 0 ||
    !isLaunchSymbol(variant.symbol) ||
    variant.tokenProgram === null
  ) {
    return null
  }
  const display = LEGACY_DISPLAY[variant.symbol]
  const asset = assetByTicker(variant.ticker)
  return {
    symbol: variant.symbol,
    name: display?.name ?? asset?.name ?? variant.symbol,
    mint: variant.address,
    decimals: variant.decimals,
    tokenProgram: variant.tokenProgram,
    category: INDEX_TICKERS.has(variant.symbol) ? "indices" : "stocks",
    protocols: [...variant.lending],
    logo: display?.logo ?? asset?.logo ?? "",
  }
}

/** The lending-accepted xStock variants, in the legacy launch order. */
export const XSTOCKS: readonly XStock[] = VARIANTS.map(compatibleRow)
  .filter((row): row is XStock => row !== null)
  .sort(
    (a, b) =>
      (LAUNCH_ORDER.get(a.symbol) ?? Number.MAX_SAFE_INTEGER) -
      (LAUNCH_ORDER.get(b.symbol) ?? Number.MAX_SAFE_INTEGER)
  )

// Display order and labels for grouping the catalog.
export const XSTOCK_CATEGORIES: readonly {
  id: XStockCategory
  label: string
}[] = [
  { id: "stocks", label: "Stocks" },
  { id: "indices", label: "Index funds" },
] as const

// The "Kamino only" tag rule: derived from `protocols`, never a second list.
export function isKaminoOnly(x: Pick<XStock, "protocols">): boolean {
  return !x.protocols.includes("jupiter")
}

export function xstockByMint(mint: string): XStock | undefined {
  return XSTOCKS.find((x) => x.mint === mint)
}

export function xstockBySymbol(symbol: string): XStock | undefined {
  return XSTOCKS.find((x) => x.symbol === symbol)
}
