export type CgIssuerId =
  | "xstocks"
  | "ondo"
  | "backpack"
  | "robinhood"
  | "coinbase"
  | "bstocks"
  | "shift"

export type CgAssetKind = "stock" | "etf" | "commodity" | "private"
export type CgVariantStatus = "verified" | "unverified" | "delisted"

export interface CgStockVariantDto {
  issuer: CgIssuerId
  mint: string
  symbol: string
  price: number | null
  change24h: number | null
  liquidityUsd: number | null
  premiumBps: number | null
  lastTradeTimestampMs: number | null
  status: CgVariantStatus
  executable: boolean
}

export interface CgStockListItemDto {
  ticker: string
  name: string
  kind: CgAssetKind
  logo: string | null
  rwaId: string | null
  referencePrice: number | null
  referencePriceAt: string | null
  referenceChange24hPct: number | null
  premiumBps: number | null
  variants: CgStockVariantDto[]
}

export interface CgStocksResponse {
  assets: CgStockListItemDto[]
  unmatchedTickers: string[]
  updatedAt: string
}

export interface CgPoolDto {
  address: string
  name: string | null
  dex: string | null
  baseTokenAddress: string | null
  quoteTokenAddress: string | null
  priceUsd: number | null
  reserveUsd: number | null
  volume24hUsd: number | null
  change24hPct: number | null
  createdAt: string | null
}

export interface CgTokenSafetyDto {
  name: string | null
  symbol: string | null
  imageUrl: string | null
  coingeckoCoinId: string | null
  gtScore: number | null
  gtVerified: boolean | null
  holdersCount: number | null
  top10HoldersPct: number | null
  holdersUpdatedAt: string | null
  mintAuthority: string | null
  freezeAuthority: string | null
  isHoneypot: string | null
}

export interface CgTopHolderDto {
  rank: number
  address: string
  label: string | null
  amount: number | null
  percentage: number | null
  valueUsd: number | null
  explorerUrl: string | null
}

export interface CgTopHoldersSummaryDto {
  top10Pct: number | null
  lastUpdatedAt: string | null
  holders: CgTopHolderDto[]
}

export interface CgStockDetailVariantDto extends CgStockVariantDto {
  coingeckoTokenId: string | null
  topPools: CgPoolDto[]
  tokenInfo: CgTokenSafetyDto | null
  topHolders: CgTopHoldersSummaryDto | null
}

export interface CgStockDetailDto extends Omit<CgStockListItemDto, "variants"> {
  variants: CgStockDetailVariantDto[]
}

export interface CgStockDetailResponse extends CgStockDetailDto {
  degraded: string[]
  updatedAt: string
}

export interface CgPriceDto {
  mint: string
  price: number | null
  change24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  marketCapUsd: number | null
  lastTradeTimestampMs: number | null
}

export interface CgPricesResponse {
  prices: Record<string, CgPriceDto>
  missingMints: string[]
  updatedAt: string
}

export interface CgReferenceChartPointDto {
  timestampMs: number
  price: number | null
  marketCap: number | null
  volume: number | null
}

export interface CgReferenceChartResponse {
  ticker: string
  rwaId: string
  days: string
  points: CgReferenceChartPointDto[]
  updatedAt: string
}

export type CgOhlcvTimeframe = "minute" | "hour" | "day" | "second"

export interface CgOhlcvCandleDto {
  timestampMs: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface CgOhlcvTokenMetaDto {
  name: string | null
  symbol: string | null
  coingeckoCoinId: string | null
  address: string | null
}

export interface CgOhlcvResponseDto {
  pool: string
  timeframe: CgOhlcvTimeframe
  limit: number
  candles: CgOhlcvCandleDto[]
  meta: {
    base: CgOhlcvTokenMetaDto | null
    quote: CgOhlcvTokenMetaDto | null
  }
  updatedAt: string
}

export interface CgWalletHoldingDto {
  mint: string
  tokenType: string
  name: string | null
  symbol: string | null
  decimals: number | null
  coingeckoCoinId: string | null
  imageUrl: string | null
  balanceRaw: string
  balance: string | null
  priceUsd: number | null
  valueUsd: number | null
  change24hPct: number | null
  liquidityUsd: number | null
}

export interface CgWalletPnlTokenDto {
  mint: string
  name: string | null
  symbol: string | null
  decimals: number | null
  imageUrl: string | null
  realizedPnlUsd: number | null
  unrealizedPnlUsd: number | null
  averageBuyPriceUsd: number | null
  averageSellPriceUsd: number | null
  totalBuyCount: number
  totalSellCount: number
  totalBuyTokenAmount: number | null
  totalSellTokenAmount: number | null
  totalBuyUsd: number | null
  totalSellUsd: number | null
}

export interface CgWalletResponse {
  address: string
  network: "solana"
  totalValueUsd: number | null
  totalHoldings: number
  balancesLastUpdatedAt: string | null
  balancesTruncated: boolean
  balances: CgWalletHoldingDto[]
  pnl: {
    totalRealizedPnlUsd: number | null
    totalUnrealizedPnlUsd: number | null
    totalTokens: number
    truncated: boolean
    tokens: CgWalletPnlTokenDto[]
  }
  updatedAt: string
}
