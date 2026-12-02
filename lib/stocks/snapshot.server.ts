import "server-only"

// Server snapshot of the launch stock registry: live Token-2022 share
// multipliers and pause flags, Jupiter price v3, Jupiter Token API liquidity,
// and Jupiter Data API fair-value/market metadata. One refresh performs
// batched reads for the whole executable registry and is cached for 30 s;
// request handlers never reimplement that fan-out.
import { PublicKey, type Connection } from "@solana/web3.js"

import { logWarn } from "@/lib/errors/redact"
import { fetchTokenLiquidity, fetchUsdPrices } from "@/lib/jupiter/api.server"
import { createTtlCache } from "@/lib/markets/cache.server"
import { getServerConnection } from "@/lib/solana/connection.server"
import type {
  StockAssetDetailDto,
  StockSnapshotSource,
  StockVariantDto,
} from "@/lib/stocks/dto"
import {
  adaptStockMarketData,
  type RwaDetailInput,
  type Stock24hInput,
  type VariantMarketData,
} from "@/lib/stocks/fair-value.server"
import { issuerById, minimalIssuer } from "@/lib/stocks/issuers"
import {
  fetchRwaCatalog,
  fetchRwaDetail,
  fetchStocks24h,
  type JupiterRwaAsset,
} from "@/lib/stocks/jupiter-data.server"
import { ASSETS, executableVariants, variantsFor } from "@/lib/stocks/registry"
import {
  effectiveMultiplier,
  pricePerRealShare,
  premiumBps,
  SHARE_SCALE,
  type MultiplierConfig,
} from "@/lib/stocks/shares"
import type { RealAsset, TokenVariant, VariantReason } from "@/lib/stocks/types"

export const STOCK_SNAPSHOT_TTL_MS = 30_000
const MAX_ACCOUNTS_PER_CALL = 100

// Token-2022 mint TLV layout (the same layout mintFeeBlockers parses):
// base mint 82 bytes, account type at 165, TLV entries from 166.
const BASE_MINT_LEN = 82
const ACCOUNT_TYPE_OFFSET = 165
const TLV_START = 166
const ACCOUNT_TYPE_MINT = 1
const EXT_UNINITIALIZED = 0
const EXT_SCALED_UI_AMOUNT_CONFIG = 25
const EXT_PAUSABLE_CONFIG = 26
const SCALED_UI_AMOUNT_CONFIG_LEN = 56

export interface StockMintShareState {
  /** Exact multiplier scaled 1e18, with a pending value applied when due. */
  multiplierScaled: bigint
  /** Decimal string form of `multiplierScaled` for JSON/DTO use. */
  multiplier: string
  paused: boolean
  /** The chain account/config could not be read or parsed. */
  missingData: boolean
  /** False only when no trustworthy multiplier exists at all. */
  usable: boolean
}

export interface StockMintShareStates {
  byMint: Map<string, StockMintShareState>
  degraded: boolean
}

/** Formats a bigint multiplier scaled 1e18 without rounding. */
export function formatMultiplierScaled(value: bigint): string {
  if (value < 0n) throw new Error("multiplier cannot be negative")
  const whole = value / SHARE_SCALE
  const remainder = value % SHARE_SCALE
  if (remainder === 0n) return whole.toString()
  const frac = remainder.toString().padStart(18, "0").replace(/0+$/, "")
  return frac === "" ? whole.toString() : `${whole}.${frac}`
}

function shareStateFromConfig(
  cfg: MultiplierConfig,
  nowSec: number,
  missingData: boolean
): StockMintShareState {
  const multiplierScaled = effectiveMultiplier(cfg, nowSec)
  return {
    multiplierScaled,
    multiplier: formatMultiplierScaled(multiplierScaled),
    paused: false,
    missingData,
    usable: true,
  }
}

function missingShareState(): StockMintShareState {
  return {
    multiplierScaled: SHARE_SCALE,
    multiplier: "1",
    paused: false,
    missingData: true,
    usable: false,
  }
}

/** Parses ScaledUiAmount and Pausable Token-2022 mint extensions. */
export function parseMintShareState(
  data: Uint8Array,
  nowSec: number
): StockMintShareState {
  // A plain mint has no ScaledUiAmount extension, so raw tokens are shares
  // with multiplier exactly 1. This is the Shift/simple-mint case, not a
  // substitute for a malformed extended mint.
  if (data.length === BASE_MINT_LEN) {
    return shareStateFromConfig({ multiplier: 1 }, nowSec, false)
  }
  if (
    data.length < TLV_START ||
    data[ACCOUNT_TYPE_OFFSET] !== ACCOUNT_TYPE_MINT
  ) {
    return missingShareState()
  }

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let scaled: {
    multiplier: number
    newMultiplier: number
    newMultiplierEffectiveTimestamp: bigint
  } | null = null
  let paused = false
  let malformed = false
  let offset = TLV_START

  while (offset + 4 <= data.length) {
    const type = view.getUint16(offset, true)
    const length = view.getUint16(offset + 2, true)
    if (type === EXT_UNINITIALIZED && length === 0) break
    const start = offset + 4
    const end = start + length
    if (end > data.length) {
      malformed = true
      break
    }
    const value = data.subarray(start, end)
    const values = new DataView(value.buffer, value.byteOffset, value.length)

    if (type === EXT_SCALED_UI_AMOUNT_CONFIG) {
      if (length < SCALED_UI_AMOUNT_CONFIG_LEN) {
        malformed = true
        break
      }
      scaled = {
        multiplier: values.getFloat64(32, true),
        newMultiplierEffectiveTimestamp: values.getBigUint64(40, true),
        newMultiplier: values.getFloat64(48, true),
      }
    }
    if (type === EXT_PAUSABLE_CONFIG) {
      if (length < 33) {
        malformed = true
        break
      }
      paused = value[32] !== 0
    }
    offset = end
  }

  if (malformed) return missingShareState()
  try {
    const state = scaled
      ? shareStateFromConfig(scaled, nowSec, false)
      : shareStateFromConfig({ multiplier: 1 }, nowSec, false)
    return { ...state, paused }
  } catch {
    return { ...missingShareState(), paused }
  }
}

/**
 * Batched chain read for stock mint share state. Chunks are the RPC maximum
 * of 100 keys; one failed chunk degrades only that chunk's mints, and every
 * mint still gets an explicit missing state rather than being silently dropped.
 */
export async function readStockMintShareStates(
  mints: readonly string[],
  connection: Connection = getServerConnection(),
  nowSec: number = Math.floor(Date.now() / 1000)
): Promise<StockMintShareStates> {
  const unique = [...new Set(mints)]
  const byMint = new Map<string, StockMintShareState>()
  let degraded = false

  for (let i = 0; i < unique.length; i += MAX_ACCOUNTS_PER_CALL) {
    const chunk = unique.slice(i, i + MAX_ACCOUNTS_PER_CALL)
    try {
      const infos = await connection.getMultipleAccountsInfo(
        chunk.map((mint) => new PublicKey(mint)),
        "confirmed"
      )
      chunk.forEach((mint, index) => {
        const info = infos[index]
        byMint.set(
          mint,
          info
            ? parseMintShareState(new Uint8Array(info.data), nowSec)
            : missingShareState()
        )
      })
    } catch (err) {
      degraded = true
      logWarn("stocks", "mint share-state batch read failed:", err)
      for (const mint of chunk) byMint.set(mint, missingShareState())
    }
  }
  return { byMint, degraded }
}

function pushReason(reasons: VariantReason[], reason: VariantReason): void {
  if (!reasons.includes(reason)) reasons.push(reason)
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function issuerDisclosure(issuerId: TokenVariant["issuer"]) {
  const issuer = issuerById(issuerId) ?? minimalIssuer(issuerId)
  const eligibility = issuer.facts.find((fact) => fact.key === "eligibility")
  return {
    id: issuer.id,
    name: issuer.name,
    short: issuer.short,
    docs: issuer.docs,
    eligibility: eligibility
      ? {
          text: eligibility.text,
          source: eligibility.source,
          checkedAt: eligibility.checkedAt,
        }
      : null,
    blockedCountries: [...issuer.blockedCountries],
  }
}

function fallbackShareState(
  market: VariantMarketData | undefined,
  nowSec: number
): StockMintShareState | null {
  const scaled = market?.scaledUi
  if (!scaled || finiteOrNull(scaled.multiplier) === null) return null
  const effectiveAtMs = scaled.newMultiplierEffectiveAt
    ? Date.parse(scaled.newMultiplierEffectiveAt)
    : Number.NaN
  try {
    return shareStateFromConfig(
      {
        multiplier: finiteOrNull(scaled.multiplier) ?? 1,
        newMultiplier: finiteOrNull(scaled.newMultiplier),
        newMultiplierEffectiveTimestamp: Number.isFinite(effectiveAtMs)
          ? Math.floor(effectiveAtMs / 1000)
          : null,
      },
      nowSec,
      true
    )
  } catch {
    return null
  }
}

interface SnapshotContext {
  nowMs: number
  nowSec: number
  nowIso: string
  mintStates: Map<string, StockMintShareState>
  prices: Map<string, number | null>
  liquidity: Map<string, number | null>
  stocks24h: readonly Stock24hInput[]
}

function buildVariantSnapshot(
  variant: TokenVariant,
  market: VariantMarketData | undefined,
  ctx: SnapshotContext
): StockVariantDto {
  const chainState = variant.executable
    ? (ctx.mintStates.get(variant.address) ?? missingShareState())
    : missingShareState()
  const shareState =
    chainState.usable || !variant.executable
      ? chainState
      : (fallbackShareState(market, ctx.nowSec) ?? chainState)
  const multiplierUsable = variant.executable ? shareState.usable : false

  // Price v3 is a fresh spot read made during this snapshot. Fresh stocks/24h
  // market data is the secondary source; stale stocks/24h data itself stays
  // null, and rwas fallback prices remain separately labelled fallback data.
  const v3Price = variant.executable
    ? finiteOrNull(ctx.prices.get(variant.address))
    : null
  const marketPrice = finiteOrNull(market?.priceUsdPerToken)
  const price = v3Price ?? marketPrice
  const perShare = multiplierUsable
    ? pricePerRealShare(price, shareState.multiplierScaled)
    : null
  const depth =
    finiteOrNull(ctx.liquidity.get(variant.address)) ??
    finiteOrNull(market?.depthUsd)

  const reasons: VariantReason[] = [...variant.reasons]
  if (variant.executable) {
    for (const reason of market?.reasons ?? []) pushReason(reasons, reason)
    if (shareState.missingData) pushReason(reasons, "missing_data")
    if (shareState.paused) pushReason(reasons, "paused")
    if (price === null && !reasons.includes("stale_price")) {
      pushReason(reasons, "missing_data")
    }
  }

  return {
    variantId: variant.id,
    ticker: variant.ticker,
    issuer: variant.issuer,
    chain: variant.chain,
    address: variant.address,
    symbol: variant.symbol,
    decimals: variant.decimals,
    tokenProgram: variant.tokenProgram,
    status: variant.status,
    executable: variant.executable,
    lending: [...variant.lending],
    multiplier: shareState.multiplier,
    priceUsdPerToken: price,
    pricePerRealShareUsd: perShare,
    premiumBps: null, // replaced once the asset fair value is known
    depthUsd: depth,
    observedAt: market?.observedAt ?? ctx.nowIso,
    reasons,
    executionKind: market?.executionKind ?? null,
    tradingStatus: market?.tradingStatus ?? null,
    redemption: market?.redemption ?? null,
    fallbackPriceUsdPerToken: finiteOrNull(market?.fallbackPriceUsdPerToken),
    fallbackDepthUsd: finiteOrNull(market?.fallbackDepthUsd),
    proof: { ...variant.proof },
    issuerDisclosure: issuerDisclosure(variant.issuer),
  }
}

function coverageRows(variants: readonly TokenVariant[]) {
  const counts = new Map<string, number>()
  for (const variant of variants) {
    counts.set(variant.issuer, (counts.get(variant.issuer) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([issuer, count]) => ({
      issuer: issuer as TokenVariant["issuer"],
      count,
    }))
}

function buildAssetSnapshot(
  asset: RealAsset,
  catalogRow: JupiterRwaAsset | undefined,
  ctx: SnapshotContext
): StockAssetDetailDto {
  const detailInput: RwaDetailInput = catalogRow ?? {
    symbol: asset.ticker,
    updatedAt: null,
    variants: [],
  }
  const marketData = adaptStockMarketData(detailInput, ctx.stocks24h, ctx.nowMs)
  const marketByMint = new Map(
    marketData.variants.map((row) => [row.mint, row])
  )
  const registryVariants = variantsFor(asset.ticker)
  const variants = registryVariants.map((variant) =>
    buildVariantSnapshot(variant, marketByMint.get(variant.address), ctx)
  )

  const withPremium = variants.map((variant) => ({
    ...variant,
    premiumBps: premiumBps(
      variant.pricePerRealShareUsd,
      marketData.fairValueUsd
    ),
  }))

  return {
    ticker: asset.ticker,
    name: asset.name,
    kind: asset.kind,
    isin: asset.isin,
    logo: asset.logo,
    links: { ...asset.links },
    coverage: coverageRows(registryVariants),
    variantCount: registryVariants.length,
    executableVariantCount: registryVariants.filter((v) => v.executable).length,
    fairValueUsd: marketData.fairValueUsd,
    fairValueAt: marketData.fairValueAt,
    marketSession: marketData.marketSession,
    change24hPct: marketData.change24hPct,
    spark7d: (catalogRow?.sparkline ?? []).filter((value) =>
      Number.isFinite(value)
    ),
    reasons: [...marketData.reasons],
    updatedAt: ctx.nowIso,
    variants: withPremium,
  }
}

export interface StockSnapshots {
  assets: readonly StockAssetDetailDto[]
  degraded: readonly StockSnapshotSource[]
  updatedAt: string
}

async function catchSource<T>(
  source: StockSnapshotSource,
  degraded: Set<StockSnapshotSource>,
  fallback: T,
  load: () => Promise<T>
): Promise<T> {
  try {
    return await load()
  } catch (err) {
    degraded.add(source)
    logWarn("stocks", `${source} snapshot source failed:`, err)
    return fallback
  }
}

async function loadStockSnapshots(): Promise<StockSnapshots> {
  const nowMs = Date.now()
  const nowSec = Math.floor(nowMs / 1000)
  const nowIso = new Date(nowMs).toISOString()
  const executable = executableVariants()
  const mints = executable.map((variant) => variant.address)
  const degraded = new Set<StockSnapshotSource>()

  const [shareStates, catalogRows, stocks24h, prices, liquidity] =
    await Promise.all([
      readStockMintShareStates(mints, getServerConnection(), nowSec),
      catchSource("rwas", degraded, [] as JupiterRwaAsset[], fetchRwaCatalog),
      catchSource("stocks24h", degraded, [] as Stock24hInput[], fetchStocks24h),
      catchSource("price", degraded, new Map<string, number | null>(), () =>
        fetchUsdPrices(mints)
      ),
      catchSource("liquidity", degraded, new Map<string, number | null>(), () =>
        fetchTokenLiquidity(mints)
      ),
    ])
  if (shareStates.degraded) degraded.add("chain")

  const ctx: SnapshotContext = {
    nowMs,
    nowSec,
    nowIso,
    mintStates: shareStates.byMint,
    prices,
    liquidity,
    stocks24h,
  }
  const catalogByTicker = new Map(
    catalogRows.map((row) => [(row.symbol ?? "").toUpperCase(), row])
  )
  const assets = ASSETS.map((asset) =>
    buildAssetSnapshot(asset, catalogByTicker.get(asset.ticker), ctx)
  )

  return {
    assets,
    degraded: [...degraded],
    updatedAt: nowIso,
  }
}

const snapshotCache = createTtlCache<string, StockSnapshots>(
  STOCK_SNAPSHOT_TTL_MS
)

/** Full launch-catalog snapshot, cached for 30 s per server instance. */
export function readStockSnapshots(): Promise<StockSnapshots> {
  return snapshotCache.get("all", loadStockSnapshots)
}

function mergeAssetReasons(
  current: readonly VariantReason[],
  detail: readonly VariantReason[]
): VariantReason[] {
  const out = [...current]
  for (const reason of detail) pushReason(out, reason)
  return out
}

/**
 * One asset snapshot. The 30 s catalog snapshot supplies every variant; one
 * cached `/v1/rwas/{ticker}` read refines fair value and market session. A
 * detail-source failure degrades to the catalog row rather than inventing data.
 */
export async function readStockAssetSnapshot(ticker: string): Promise<{
  asset: StockAssetDetailDto
  degraded: readonly StockSnapshotSource[]
  updatedAt: string
} | null> {
  const normalized = ticker.toUpperCase()
  const snapshots = await readStockSnapshots()
  const base = snapshots.assets.find((asset) => asset.ticker === normalized)
  if (!base) return null

  try {
    const detail = await fetchRwaDetail(normalized)
    const detailMarket = adaptStockMarketData(
      { ...detail, variants: [] },
      [],
      Date.now()
    )
    const spark7d = (detail.sparkline ?? []).filter((value) =>
      Number.isFinite(value)
    )
    return {
      asset: {
        ...base,
        fairValueUsd: detailMarket.fairValueUsd,
        fairValueAt: detailMarket.fairValueAt,
        marketSession: detailMarket.marketSession,
        change24hPct: detailMarket.change24hPct,
        spark7d: spark7d.length > 0 ? spark7d : base.spark7d,
        reasons: mergeAssetReasons(base.reasons, detailMarket.reasons),
      },
      degraded: snapshots.degraded,
      updatedAt: snapshots.updatedAt,
    }
  } catch (err) {
    logWarn("stocks", `rwas detail read failed for ${normalized}:`, err)
    const degraded = new Set(snapshots.degraded)
    degraded.add("rwas")
    return {
      asset: base,
      degraded: [...degraded],
      updatedAt: snapshots.updatedAt,
    }
  }
}
