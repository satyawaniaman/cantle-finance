import "server-only"

// The adapter registry and the read helpers the API routes share (design
// §5, §7, §16.2). Every venue read is settled on its own: a rejected market
// lands in `degraded` and the others still answer (AC-5b.8).
import type { GeoPolicy } from "@/lib/compliance/geo"
import { logWarn } from "@/lib/errors/redact"
import { getFeeConfig } from "@/lib/fees/config.server"
import { softBase58 } from "@/lib/fees/env-parse"
import { KAMINO_MARKETS } from "@/lib/kamino/reserves"
import { marketsCache } from "@/lib/markets/cache.server"
import { MARKET_IDS } from "@/lib/markets/ids"
import { jupiterAdapter } from "@/lib/markets/jupiter-adapter.server"
import { kaminoAdapter } from "@/lib/markets/kamino-adapter.server"
import type {
  AdapterCtx,
  AssetMarket,
  LendingAdapter,
  MarketId,
  PoolSummary,
  PositionHints,
  VenuePosition,
} from "@/lib/markets/types"
import { getServerConnection } from "@/lib/solana/connection.server"

export interface MarketPositionsResult {
  positions: VenuePosition[]
  /** Jupiter only: vault id → the NFT id to reuse (0 = no position). */
  jupiterNftIds?: Record<string, number>
}

/** A LendingAdapter that can also read one of its markets' positions alone. */
export interface ServerLendingAdapter extends LendingAdapter {
  listMarketPositions(
    marketId: MarketId,
    owner: string,
    ctx: AdapterCtx,
    hints?: PositionHints
  ): Promise<MarketPositionsResult>
}

export const ADAPTERS: readonly ServerLendingAdapter[] = [
  kaminoAdapter,
  jupiterAdapter,
]

export function listAdapters(): readonly ServerLendingAdapter[] {
  return ADAPTERS
}

export function adapterFor(marketId: MarketId): ServerLendingAdapter {
  const adapter = ADAPTERS.find((a) => a.marketIds.includes(marketId))
  if (!adapter) throw new Error(`no adapter for ${marketId}`)
  return adapter
}

export const MARKET_LABELS: Record<MarketId, string> = {
  "kamino-xstocks": KAMINO_MARKETS["kamino-xstocks"].label,
  "kamino-main": KAMINO_MARKETS["kamino-main"].label,
  "jupiter-lend": "Jupiter Lend",
}

/**
 * The per-request adapter context: the treasury fee config, the Kamino
 * referrer (only when the treasury is enabled, design §10.2), and the
 * xStock restriction from the geo policy.
 */
export async function adapterCtx(
  route: string,
  geo: GeoPolicy,
  owner?: string
): Promise<AdapterCtx> {
  const fees = await getFeeConfig(getServerConnection())
  const referrer =
    fees.treasury === null
      ? null
      : (softBase58(
          process.env.NEXT_PUBLIC_KAMINO_REFERRER,
          "NEXT_PUBLIC_KAMINO_REFERRER"
        ) ?? null)
  return {
    ...(owner ? { owner } : {}),
    route,
    fees,
    referrer,
    xstockRestricted: geo === "xstock_restricted",
  }
}

/** One market's rows, from the 20 s cache or a fresh adapter read. */
export function getMarkets(
  marketId: MarketId,
  ctx: AdapterCtx
): Promise<AssetMarket[]> {
  return marketsCache.get(marketId, () =>
    adapterFor(marketId).listMarkets(marketId, ctx)
  )
}

export interface MarketsRead {
  byId: Map<MarketId, AssetMarket[]>
  degraded: MarketId[]
}

export async function readMarkets(
  ids: readonly MarketId[],
  ctx: AdapterCtx
): Promise<MarketsRead> {
  const settled = await Promise.allSettled(ids.map((id) => getMarkets(id, ctx)))
  const byId = new Map<MarketId, AssetMarket[]>()
  const degraded: MarketId[] = []
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") byId.set(ids[i], r.value)
    else {
      degraded.push(ids[i])
      logWarn("markets", `${ids[i]} read failed:`, r.reason)
    }
  })
  return { byId, degraded }
}

export interface PositionsRead {
  positions: VenuePosition[]
  degraded: MarketId[]
  jupiterNftIds: Record<string, number>
}

export async function readPositions(
  owner: string,
  ctx: AdapterCtx,
  hints?: PositionHints,
  ids: readonly MarketId[] = MARKET_IDS
): Promise<PositionsRead> {
  const settled = await Promise.allSettled(
    ids.map((id) => adapterFor(id).listMarketPositions(id, owner, ctx, hints))
  )
  const positions: VenuePosition[] = []
  const degraded: MarketId[] = []
  let jupiterNftIds: Record<string, number> = {}
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      positions.push(...r.value.positions)
      if (r.value.jupiterNftIds) jupiterNftIds = r.value.jupiterNftIds
    } else {
      degraded.push(ids[i])
      logWarn("positions", `${ids[i]} read failed:`, r.reason)
    }
  })
  return { positions, degraded, jupiterNftIds }
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

function equityOf(
  positions: readonly VenuePosition[] | null,
  match: (p: VenuePosition) => boolean
): number | null {
  if (positions === null) return null
  return sum(positions.filter(match).map((p) => p.netValueUsd))
}

/**
 * Pools page cards (design §7.2): one per Kamino market, one per Jupiter
 * vault and one per Earn token. TVL is display only: a Kamino market's
 * listed deposits minus borrows; a vault's collateral; an Earn token's
 * assets. `yourEquityUsd` is null without an owner.
 */
export function poolSummaries(
  byId: ReadonlyMap<MarketId, AssetMarket[]>,
  positions: readonly VenuePosition[] | null
): PoolSummary[] {
  const pools: PoolSummary[] = []
  for (const [marketId, rows] of byId) {
    if (marketId === "jupiter-lend") {
      for (const row of rows) {
        const vault = row.kind === "jupiter-vault"
        pools.push({
          marketId,
          label: vault
            ? `${row.token.symbol} / ${row.debtToken?.symbol ?? "USDC"} vault`
            : `Earn ${row.token.symbol}`,
          venue: "jupiter",
          kind: vault ? "vault" : "earn",
          ref: row.ref,
          assets: row.debtToken ? [row.token, row.debtToken] : [row.token],
          assetCount: row.debtToken ? 2 : 1,
          tvlUsd: row.depositsUsd,
          yourEquityUsd: equityOf(positions, (p) =>
            vault
              ? p.handle.startsWith(`vault:${row.ref}:`)
              : p.handle === `earn:${row.ref}`
          ),
        })
      }
      continue
    }
    pools.push({
      marketId,
      label: MARKET_LABELS[marketId],
      venue: "kamino",
      kind: "market",
      ref: KAMINO_MARKETS[marketId].address,
      assets: rows.slice(0, 4).map((r) => r.token),
      assetCount: rows.length,
      tvlUsd: sum(rows.map((r) => r.depositsUsd - r.borrowsUsd)),
      yourEquityUsd: equityOf(positions, (p) => p.marketId === marketId),
    })
  }
  return pools
}

/**
 * Cantle-wide TVL for the status footer: Σ pool TVL over every market that
 * reads. null when none does. Uses the same 20 s markets cache.
 */
export async function totalTvlUsd(): Promise<number | null> {
  const ctx = await adapterCtx("api/status", "allowed")
  const { byId } = await readMarkets(MARKET_IDS, ctx)
  if (byId.size === 0) return null
  return sum(poolSummaries(byId, null).map((p) => p.tvlUsd))
}
