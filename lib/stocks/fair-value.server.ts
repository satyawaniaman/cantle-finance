// Jupiter Data API → stock fair-value/market-data adapter. Pure: callers pass
// already-fetched rows, tests pass recorded fixtures, and Wave 2 composes the
// result with registry and chain data. Stale or missing display numbers are
// null plus a machine-readable reason.
import type { VariantReason } from "@/lib/stocks/types"

export const STOCK_MARKET_DATA_STALE_MS = 15 * 60 * 1000

export interface RwaVariantInput {
  mint: string
  issuer?: string | null
  price?: number | null
  liquidity?: number | null
  executionKind?: string | null
  tradingStatus?: string | null
  redemption?: {
    supported?: boolean | null
    method?: string | null
  } | null
}

export interface RwaDetailInput {
  symbol?: string | null
  price?: number | null
  priceChange24h?: number | null
  updatedAt?: string | null
  variants?: readonly RwaVariantInput[] | null
  marketSession?: {
    state?: string | null
  } | null
}

export interface Stock24hInput {
  id: string
  usdPrice?: number | null
  liquidity?: number | null
  updatedAt?: string | null
  scaledUiConfig?: {
    multiplier?: number | null
    newMultiplier?: number | null
    newMultiplierEffectiveAt?: string | null
    usdPricePrescaled?: number | null
  } | null
}

export type ExecutionKind = "pool" | "rfq"

export interface VariantMarketData {
  mint: string
  issuer: string | null
  executionKind: ExecutionKind | null
  tradingStatus: string | null
  redemption: {
    supported: boolean | null
    method: string | null
  } | null
  /** Fresh stocks/24h per-token price; null when missing or stale. */
  priceUsdPerToken: number | null
  /** Fresh stocks/24h liquidity; null when missing or stale. */
  depthUsd: number | null
  observedAt: string | null
  /** Secondary rwas values retained for the four coverage gaps; not display
   * prices when the primary row is missing or stale. */
  fallbackPriceUsdPerToken: number | null
  fallbackDepthUsd: number | null
  scaledUi: {
    multiplier: number | null
    newMultiplier: number | null
    newMultiplierEffectiveAt: string | null
    usdPricePrescaled: number | null
  } | null
  reasons: readonly VariantReason[]
}

export interface StockMarketData {
  ticker: string
  fairValueUsd: number | null
  fairValueAt: string | null
  marketSession: "regular" | "extended" | "closed" | null
  change24hPct: number | null
  variants: readonly VariantMarketData[]
  reasons: readonly VariantReason[]
}

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function timestampMs(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : null
}

function isFresh(iso: string | null | undefined, nowMs: number): boolean {
  const ms = timestampMs(iso)
  if (ms == null) return false
  return nowMs - ms >= 0 && nowMs - ms <= STOCK_MARKET_DATA_STALE_MS
}

function pushReason(reasons: VariantReason[], reason: VariantReason): void {
  if (!reasons.includes(reason)) reasons.push(reason)
}

export function normalizeMarketSession(
  state: string | null | undefined
): "regular" | "extended" | "closed" | null {
  if (!state) return null
  const normalized = state.toLowerCase()
  if (normalized === "open" || normalized === "regular") return "regular"
  if (
    normalized === "pre" ||
    normalized === "post" ||
    normalized === "pre-market" ||
    normalized === "after-hours" ||
    normalized === "extended"
  ) {
    return "extended"
  }
  if (normalized === "closed") return "closed"
  return null
}

function normalizeExecutionKind(
  value: string | null | undefined
): ExecutionKind | null {
  return value === "pool" || value === "rfq" ? value : null
}

/** Indexes the per-mint stocks/24h sweep by mint. Later rows win; the launch
 * registry check is responsible for surfacing duplicates. */
export function indexStocks24h(
  rows: readonly Stock24hInput[]
): Map<string, Stock24hInput> {
  const byMint = new Map<string, Stock24hInput>()
  for (const row of rows) byMint.set(row.id, row)
  return byMint
}

export function adaptVariantMarketData(
  variant: RwaVariantInput,
  stock: Stock24hInput | undefined,
  now: Date | number = Date.now()
): VariantMarketData {
  const nowMs = typeof now === "number" ? now : now.getTime()
  const reasons: VariantReason[] = []
  const fallbackPrice = finite(variant.price) ? variant.price : null
  const fallbackDepth = finite(variant.liquidity) ? variant.liquidity : null

  let price: number | null = null
  let depth: number | null = null
  let observedAt: string | null = null

  if (!stock) {
    pushReason(reasons, "missing_data")
  } else if (!stock.updatedAt || timestampMs(stock.updatedAt) == null) {
    pushReason(reasons, "missing_data")
  } else if (!isFresh(stock.updatedAt, nowMs)) {
    pushReason(reasons, "stale_price")
  } else {
    observedAt = stock.updatedAt
    if (finite(stock.usdPrice)) price = stock.usdPrice
    else pushReason(reasons, "missing_data")
    if (finite(stock.liquidity)) depth = stock.liquidity
  }

  return {
    mint: variant.mint,
    issuer: variant.issuer ?? null,
    executionKind: normalizeExecutionKind(variant.executionKind),
    tradingStatus: variant.tradingStatus ?? null,
    redemption: variant.redemption
      ? {
          supported: variant.redemption.supported ?? null,
          method: variant.redemption.method ?? null,
        }
      : null,
    priceUsdPerToken: price,
    depthUsd: depth,
    observedAt,
    fallbackPriceUsdPerToken: fallbackPrice,
    fallbackDepthUsd: fallbackDepth,
    scaledUi: stock?.scaledUiConfig
      ? {
          multiplier: stock.scaledUiConfig.multiplier ?? null,
          newMultiplier: stock.scaledUiConfig.newMultiplier ?? null,
          newMultiplierEffectiveAt:
            stock.scaledUiConfig.newMultiplierEffectiveAt ?? null,
          usdPricePrescaled: stock.scaledUiConfig.usdPricePrescaled ?? null,
        }
      : null,
    reasons,
  }
}

/** Normalizes one `/v1/rwas/{ticker}` detail plus the per-mint stocks/24h
 * sweep. `now` is injectable so recorded fixtures stay deterministic. */
export function adaptStockMarketData(
  detail: RwaDetailInput,
  stocks24h: readonly Stock24hInput[],
  now: Date | number = Date.now()
): StockMarketData {
  const nowMs = typeof now === "number" ? now : now.getTime()
  const reasons: VariantReason[] = []
  let fairValueUsd: number | null = null
  let fairValueAt: string | null = null

  if (!detail.updatedAt || timestampMs(detail.updatedAt) == null) {
    pushReason(reasons, "missing_data")
  } else if (!isFresh(detail.updatedAt, nowMs)) {
    pushReason(reasons, "stale_price")
  } else if (!finite(detail.price)) {
    pushReason(reasons, "missing_data")
  } else {
    fairValueUsd = detail.price
    fairValueAt = detail.updatedAt
  }

  const byMint = indexStocks24h(stocks24h)
  return {
    ticker: detail.symbol ?? "",
    fairValueUsd,
    fairValueAt,
    marketSession: normalizeMarketSession(detail.marketSession?.state),
    change24hPct: finite(detail.priceChange24h) ? detail.priceChange24h : null,
    variants: (detail.variants ?? []).map((variant) =>
      adaptVariantMarketData(variant, byMint.get(variant.mint), nowMs)
    ),
    reasons,
  }
}
