import "server-only"

import { cgFetch } from "@/lib/coingecko/client"
import { premiumBps, representativePremiumBps } from "@/lib/coingecko/premium"
import { mapTickersToRwaIds } from "@/lib/coingecko/rwa"
import type {
  CgOhlcvCandleDto,
  CgOhlcvResponseDto,
  CgOhlcvTimeframe,
  CgOhlcvTokenMetaDto,
  CgPoolDto,
  CgPricesResponse,
  CgReferenceChartResponse,
  CgStockDetailResponse,
  CgStockDetailVariantDto,
  CgStockListItemDto,
  CgStockVariantDto,
  CgStocksResponse,
  CgTokenSafetyDto,
  CgTopHoldersSummaryDto,
} from "@/lib/coingecko/types"
import type {
  CgOhlcvResponse,
  CgPoolResource,
  CgRwaDetail,
  CgRwaListItem,
  CgRwaMarket,
  CgRwaMarketChartResponse,
  CgRwaTokenizedMarketData,
  CgSimplePriceResponse,
  CgTokenDataResponse,
  CgTokenInfoResponse,
  CgTopHoldersResponse,
} from "@/lib/coingecko/upstream"
import {
  chunks,
  mapLimited,
  numberOrNull,
  solanaAddressFromResourceId,
  stringOrNull,
  uniqueStrings,
} from "@/lib/coingecko/utils"
import { ASSETS, assetByTicker, variantsFor } from "@/lib/stocks/registry"
import type { RealAsset, TokenVariant } from "@/lib/stocks/types"

const RWA_LIST_REVALIDATE_SECONDS = 21_600
const RWA_MARKETS_REVALIDATE_SECONDS = 60
const RWA_DETAIL_REVALIDATE_SECONDS = 60
const PRICE_REVALIDATE_SECONDS = 30
const TOKEN_DATA_REVALIDATE_SECONDS = 60
const TOKEN_INFO_REVALIDATE_SECONDS = 300
const TOP_HOLDERS_REVALIDATE_SECONDS = 300
const REFERENCE_CHART_REVALIDATE_SECONDS = 300

const RWA_MARKETS_CHUNK_SIZE = 250
const SIMPLE_PRICE_CHUNK_SIZE = 100
const FETCH_CONCURRENCY = 3

interface SimplePriceRow {
  price: number | null
  change24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  marketCapUsd: number | null
  lastTradeTimestampMs: number | null
}

interface SimplePriceRows {
  byMint: Map<string, SimplePriceRow>
  missingMints: string[]
}

function pathPart(value: string): string {
  return encodeURIComponent(value)
}

export async function getCantleRwaMapping() {
  const rwaList = await cgFetch<CgRwaListItem[]>(
    "/rwas/list",
    {},
    { revalidate: RWA_LIST_REVALIDATE_SECONDS }
  )
  return mapTickersToRwaIds(ASSETS, rwaList)
}

async function fetchRwaMarkets(
  rwaIds: readonly string[]
): Promise<Map<string, CgRwaMarket>> {
  const ids = uniqueStrings(rwaIds).sort()
  if (ids.length === 0) return new Map()
  const responses = await mapLimited(
    chunks(ids, RWA_MARKETS_CHUNK_SIZE),
    FETCH_CONCURRENCY,
    (idsChunk) =>
      cgFetch<CgRwaMarket[]>(
        "/rwas/markets",
        {
          ids: idsChunk.join(","),
          include_non_tokenized: true,
          order: "id_asc",
          per_page: RWA_MARKETS_CHUNK_SIZE,
        },
        { revalidate: RWA_MARKETS_REVALIDATE_SECONDS }
      )
  )
  const out = new Map<string, CgRwaMarket>()
  for (const row of responses.flat()) out.set(row.id, row)
  return out
}

async function fetchRwaDetail(rwaId: string): Promise<CgRwaDetail> {
  return cgFetch<CgRwaDetail>(
    `/rwas/${pathPart(rwaId)}`,
    { tokens: true, tokenized_market_data: true },
    { revalidate: RWA_DETAIL_REVALIDATE_SECONDS }
  )
}

async function fetchSimplePriceRows(
  mints: readonly string[],
  revalidate: number = PRICE_REVALIDATE_SECONDS
): Promise<SimplePriceRows> {
  const unique = uniqueStrings(mints)
  if (unique.length === 0) return { byMint: new Map(), missingMints: [] }
  const cacheOrdered = [...unique].sort()
  const responses = await mapLimited(
    chunks(cacheOrdered, SIMPLE_PRICE_CHUNK_SIZE),
    FETCH_CONCURRENCY,
    (mintChunk) =>
      cgFetch<CgSimplePriceResponse>(
        `/onchain/simple/networks/solana/token_price/${mintChunk.join(",")}`,
        {
          include_market_cap: true,
          include_24hr_vol: true,
          include_24hr_price_change: true,
          include_total_reserve_in_usd: true,
        },
        { revalidate }
      )
  )

  const tokenPrices: Record<string, unknown> = {}
  const marketCaps: Record<string, unknown> = {}
  const volumes: Record<string, unknown> = {}
  const changes: Record<string, unknown> = {}
  const reserves: Record<string, unknown> = {}
  const tradeTimes: Record<string, unknown> = {}
  for (const response of responses) {
    const attributes = response.data?.attributes
    Object.assign(tokenPrices, attributes?.token_prices ?? {})
    Object.assign(marketCaps, attributes?.market_cap_usd ?? {})
    Object.assign(volumes, attributes?.h24_volume_usd ?? {})
    Object.assign(changes, attributes?.h24_price_change_percentage ?? {})
    Object.assign(reserves, attributes?.total_reserve_in_usd ?? {})
    Object.assign(tradeTimes, attributes?.last_trade_timestamp ?? {})
  }

  const byMint = new Map<string, SimplePriceRow>()
  const missingMints: string[] = []
  for (const mint of unique) {
    if (!Object.prototype.hasOwnProperty.call(tokenPrices, mint)) {
      missingMints.push(mint)
      continue
    }
    const tradedAtSeconds = numberOrNull(tradeTimes[mint])
    byMint.set(mint, {
      price: numberOrNull(tokenPrices[mint]),
      change24h: numberOrNull(changes[mint]),
      liquidityUsd: numberOrNull(reserves[mint]),
      volume24hUsd: numberOrNull(volumes[mint]),
      marketCapUsd: numberOrNull(marketCaps[mint]),
      lastTradeTimestampMs:
        tradedAtSeconds === null ? null : tradedAtSeconds * 1000,
    })
  }
  return { byMint, missingMints }
}

function solanaVariants(ticker: string): TokenVariant[] {
  return variantsFor(ticker).filter((variant) => variant.chain === "solana")
}

function stockVariantDto(
  variant: TokenVariant,
  priceRow: SimplePriceRow | undefined,
  referencePrice: number | null
): CgStockVariantDto {
  const price = priceRow?.price ?? null
  return {
    issuer: variant.issuer,
    mint: variant.address,
    symbol: variant.symbol,
    price,
    change24h: priceRow?.change24h ?? null,
    liquidityUsd: priceRow?.liquidityUsd ?? null,
    premiumBps: premiumBps(price, referencePrice),
    lastTradeTimestampMs: priceRow?.lastTradeTimestampMs ?? null,
    status: variant.status,
    executable: variant.executable,
  }
}

function stockListItem(
  asset: RealAsset,
  variants: readonly TokenVariant[],
  rwaId: string | null,
  fallbackImage: string | null,
  marketData: CgRwaTokenizedMarketData | null | undefined,
  priceRows: SimplePriceRows
): CgStockListItemDto {
  const referencePrice = numberOrNull(marketData?.current_price)
  const rows = variants.map((variant) =>
    stockVariantDto(
      variant,
      priceRows.byMint.get(variant.address),
      referencePrice
    )
  )
  return {
    ticker: asset.ticker,
    name: asset.name,
    kind: asset.kind,
    logo: asset.logo || fallbackImage,
    rwaId,
    referencePrice,
    referencePriceAt: stringOrNull(marketData?.last_updated),
    referenceChange24hPct:
      numberOrNull(marketData?.price_change_percentage_24h) ??
      numberOrNull(marketData?.price_change_percentage_24h_in_currency),
    premiumBps: representativePremiumBps(rows, referencePrice),
    variants: rows,
  }
}

export async function buildCgStocksList(): Promise<CgStocksResponse> {
  const mapping = await getCantleRwaMapping()
  const variants = ASSETS.flatMap((asset) => solanaVariants(asset.ticker))
  const [markets, priceRows] = await Promise.all([
    fetchRwaMarkets(
      mapping.entries
        .map((entry) => entry.rwaId)
        .filter((id): id is string => id !== null)
    ),
    fetchSimplePriceRows(variants.map((variant) => variant.address)),
  ])

  const assets = ASSETS.map((asset) => {
    const rwaId = mapping.byTicker[asset.ticker] ?? null
    const market = rwaId ? markets.get(rwaId) : undefined
    return stockListItem(
      asset,
      solanaVariants(asset.ticker),
      rwaId,
      market?.image ?? null,
      market?.tokenized_market_data,
      priceRows
    )
  })

  return {
    assets,
    unmatchedTickers: mapping.unmatchedTickers,
    updatedAt: new Date().toISOString(),
  }
}

function fetchTokenData(mint: string): Promise<CgTokenDataResponse> {
  return cgFetch<CgTokenDataResponse>(
    `/onchain/networks/solana/tokens/${pathPart(mint)}`,
    { include: "top_pools" },
    { revalidate: TOKEN_DATA_REVALIDATE_SECONDS }
  )
}

function fetchTokenInfo(mint: string): Promise<CgTokenInfoResponse> {
  return cgFetch<CgTokenInfoResponse>(
    `/onchain/networks/solana/tokens/${pathPart(mint)}/info`,
    {},
    { revalidate: TOKEN_INFO_REVALIDATE_SECONDS }
  )
}

function fetchTopHolders(mint: string): Promise<CgTopHoldersResponse> {
  return cgFetch<CgTopHoldersResponse>(
    `/onchain/networks/solana/tokens/${pathPart(mint)}/top_holders`,
    { holders: 10 },
    { revalidate: TOP_HOLDERS_REVALIDATE_SECONDS }
  )
}

function poolDto(resource: CgPoolResource, mint: string): CgPoolDto | null {
  const attributes = resource.attributes
  const address =
    stringOrNull(attributes?.address) ??
    solanaAddressFromResourceId(resource.id)
  if (!address) return null
  const baseTokenAddress = solanaAddressFromResourceId(
    resource.relationships?.base_token?.data?.id
  )
  const quoteTokenAddress = solanaAddressFromResourceId(
    resource.relationships?.quote_token?.data?.id
  )
  const directionalPrice =
    baseTokenAddress === mint
      ? numberOrNull(attributes?.base_token_price_usd)
      : quoteTokenAddress === mint
        ? numberOrNull(attributes?.quote_token_price_usd)
        : null
  return {
    address,
    name: stringOrNull(attributes?.name),
    dex: stringOrNull(resource.relationships?.dex?.data?.id),
    baseTokenAddress,
    quoteTokenAddress,
    priceUsd:
      numberOrNull(attributes?.token_price_usd) ??
      directionalPrice ??
      numberOrNull(attributes?.base_token_price_usd),
    reserveUsd: numberOrNull(attributes?.reserve_in_usd),
    volume24hUsd: numberOrNull(attributes?.volume_usd?.h24),
    change24hPct: numberOrNull(attributes?.price_change_percentage?.h24),
    createdAt: stringOrNull(attributes?.pool_created_at),
  }
}

function tokenSafetyDto(
  response: CgTokenInfoResponse
): CgTokenSafetyDto | null {
  const attributes = response.data?.attributes
  if (!attributes) return null
  return {
    name: stringOrNull(attributes.name),
    symbol: stringOrNull(attributes.symbol),
    imageUrl: stringOrNull(attributes.image_url),
    coingeckoCoinId: stringOrNull(attributes.coingecko_coin_id),
    gtScore: numberOrNull(attributes.gt_score),
    gtVerified:
      typeof attributes.gt_verified === "boolean"
        ? attributes.gt_verified
        : null,
    holdersCount: numberOrNull(attributes.holders?.count),
    top10HoldersPct: numberOrNull(
      attributes.holders?.distribution_percentage?.top_10
    ),
    holdersUpdatedAt: stringOrNull(attributes.holders?.last_updated),
    mintAuthority: stringOrNull(attributes.mint_authority),
    freezeAuthority: stringOrNull(attributes.freeze_authority),
    isHoneypot: stringOrNull(attributes.is_honeypot),
  }
}

function topHoldersSummary(
  response: CgTopHoldersResponse
): CgTopHoldersSummaryDto | null {
  const attributes = response.data?.attributes
  if (!attributes) return null
  const rows = attributes.holders ?? []
  const percentages = rows
    .slice(0, 10)
    .map((holder) => numberOrNull(holder.percentage) ?? 0)
  const top10Pct = rows.length
    ? Number(percentages.reduce((total, value) => total + value, 0).toFixed(6))
    : null
  return {
    top10Pct,
    lastUpdatedAt: stringOrNull(attributes.last_updated_at),
    holders: rows.slice(0, 5).flatMap((holder, index) => {
      if (!holder.address) return []
      return [
        {
          rank: holder.rank ?? index + 1,
          address: holder.address,
          label: holder.label ?? null,
          amount: numberOrNull(holder.amount),
          percentage: numberOrNull(holder.percentage),
          valueUsd: numberOrNull(holder.value),
          explorerUrl: stringOrNull(holder.explorer_url),
        },
      ]
    }),
  }
}

interface VariantEnrichment {
  topPools: CgPoolDto[]
  tokenInfo: CgTokenSafetyDto | null
  topHolders: CgTopHoldersSummaryDto | null
  failures: string[]
}

async function enrichVariant(
  variant: TokenVariant
): Promise<VariantEnrichment> {
  const [tokenData, tokenInfo, topHolders] = await Promise.allSettled([
    fetchTokenData(variant.address),
    fetchTokenInfo(variant.address),
    fetchTopHolders(variant.address),
  ])
  const failures: string[] = []

  if (tokenData.status === "rejected")
    failures.push(`token_data:${variant.address}`)
  if (tokenInfo.status === "rejected")
    failures.push(`token_info:${variant.address}`)
  if (topHolders.status === "rejected") {
    failures.push(`top_holders:${variant.address}`)
  }

  return {
    topPools:
      tokenData.status === "fulfilled"
        ? (tokenData.value.included ?? []).flatMap((resource) => {
            const dto = poolDto(resource, variant.address)
            return dto ? [dto] : []
          })
        : [],
    tokenInfo:
      tokenInfo.status === "fulfilled" ? tokenSafetyDto(tokenInfo.value) : null,
    topHolders:
      topHolders.status === "fulfilled"
        ? topHoldersSummary(topHolders.value)
        : null,
    failures,
  }
}

export async function buildCgStockDetail(
  ticker: string
): Promise<CgStockDetailResponse | null> {
  const asset = assetByTicker(ticker)
  if (!asset) return null
  const variants = solanaVariants(asset.ticker)
  const mapping = await getCantleRwaMapping()
  const rwaId = mapping.byTicker[asset.ticker] ?? null
  const [rwaDetail, priceRows] = await Promise.all([
    rwaId ? fetchRwaDetail(rwaId) : Promise.resolve(null),
    fetchSimplePriceRows(variants.map((variant) => variant.address)),
  ])

  const tokenIdByMint = new Map<string, string>()
  for (const token of rwaDetail?.tokens ?? []) {
    const mint = token.platforms?.solana
    if (mint) tokenIdByMint.set(mint, token.id)
  }

  const base = stockListItem(
    asset,
    variants,
    rwaId,
    rwaDetail?.image?.large ?? rwaDetail?.image?.small ?? null,
    rwaDetail?.tokenized_market_data,
    priceRows
  )
  const baseByMint = new Map(base.variants.map((row) => [row.mint, row]))
  const enrichedResults = await mapLimited(variants, 2, async (variant) => ({
    variant,
    enrichment: await enrichVariant(variant),
  }))
  const enriched: CgStockDetailVariantDto[] = enrichedResults.map(
    ({ variant, enrichment }) => {
      const baseRow = baseByMint.get(variant.address)
      return {
        ...(baseRow ??
          stockVariantDto(variant, undefined, base.referencePrice)),
        coingeckoTokenId:
          tokenIdByMint.get(variant.address) ??
          enrichment.tokenInfo?.coingeckoCoinId ??
          null,
        topPools: enrichment.topPools,
        tokenInfo: enrichment.tokenInfo,
        topHolders: enrichment.topHolders,
      }
    }
  )
  const enrichmentFailures = enrichedResults.flatMap(
    ({ enrichment }) => enrichment.failures
  )
  const assetBase = {
    ticker: base.ticker,
    name: base.name,
    kind: base.kind,
    logo: base.logo,
    rwaId: base.rwaId,
    referencePrice: base.referencePrice,
    referencePriceAt: base.referencePriceAt,
    referenceChange24hPct: base.referenceChange24hPct,
    premiumBps: base.premiumBps,
  }

  return {
    ...assetBase,
    variants: enriched,
    degraded: [...(rwaId ? [] : ["rwa_unmatched"]), ...enrichmentFailures],
    updatedAt: new Date().toISOString(),
  }
}

export async function buildCgPrices(
  mints: readonly string[]
): Promise<CgPricesResponse> {
  const rows = await fetchSimplePriceRows(mints)
  const prices: CgPricesResponse["prices"] = {}
  for (const [mint, row] of rows.byMint) {
    prices[mint] = { mint, ...row }
  }
  return {
    prices,
    missingMints: rows.missingMints,
    updatedAt: new Date().toISOString(),
  }
}

export async function buildCgReferenceChart(
  ticker: string,
  days: string
): Promise<CgReferenceChartResponse | null> {
  const asset = assetByTicker(ticker)
  if (!asset) return null
  const mapping = await getCantleRwaMapping()
  const rwaId = mapping.byTicker[asset.ticker] ?? null
  if (!rwaId) return null
  const chart = await cgFetch<CgRwaMarketChartResponse>(
    `/rwas/${pathPart(rwaId)}/market_chart`,
    { days },
    { revalidate: REFERENCE_CHART_REVALIDATE_SECONDS }
  )
  const prices = chart.tokenized_prices ?? []
  const marketCapByTimestamp = new Map(chart.tokenized_market_caps ?? [])
  const volumeByTimestamp = new Map(chart.tokenized_total_volumes ?? [])
  return {
    ticker: asset.ticker,
    rwaId,
    days,
    points: prices.flatMap(([timestampMs, price]) => {
      if (!Number.isFinite(timestampMs)) return []
      return [
        {
          timestampMs,
          price: Number.isFinite(price) ? price : null,
          marketCap: marketCapByTimestamp.get(timestampMs) ?? null,
          volume: volumeByTimestamp.get(timestampMs) ?? null,
        },
      ]
    }),
    updatedAt: new Date().toISOString(),
  }
}

function ohlcvRevalidateSeconds(timeframe: CgOhlcvTimeframe): number {
  if (timeframe === "day") return 1800
  if (timeframe === "hour") return 300
  return 30
}

function ohlcvTokenMeta(
  value:
    | {
        name?: string
        symbol?: string
        coingecko_coin_id?: string | null
        address?: string
      }
    | undefined
): CgOhlcvTokenMetaDto | null {
  if (!value) return null
  return {
    name: stringOrNull(value.name),
    symbol: stringOrNull(value.symbol),
    coingeckoCoinId: stringOrNull(value.coingecko_coin_id),
    address: stringOrNull(value.address),
  }
}

export async function buildCgOhlcv(
  pool: string,
  timeframe: CgOhlcvTimeframe,
  limit: number
): Promise<CgOhlcvResponseDto> {
  const response = await cgFetch<CgOhlcvResponse>(
    `/onchain/networks/solana/pools/${pathPart(pool)}/ohlcv/${timeframe}`,
    { limit },
    { revalidate: ohlcvRevalidateSeconds(timeframe) }
  )
  const candles: CgOhlcvCandleDto[] = (
    response.data?.attributes?.ohlcv_list ?? []
  ).flatMap((row) => {
    const [timestamp, open, high, low, close, volume] = row
    if (
      ![timestamp, open, high, low, close, volume].every((value) =>
        Number.isFinite(value)
      )
    ) {
      return []
    }
    return [
      {
        timestampMs: timestamp * 1000,
        open,
        high,
        low,
        close,
        volume,
      },
    ]
  })
  return {
    pool,
    timeframe,
    limit,
    candles,
    meta: {
      base: ohlcvTokenMeta(response.meta?.base),
      quote: ohlcvTokenMeta(response.meta?.quote),
    },
    updatedAt: new Date().toISOString(),
  }
}
