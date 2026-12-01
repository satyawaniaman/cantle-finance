// Shared market, position, and preview contracts (design §6.1). Pure types.
// Amounts are exact integers: atomic units, prices scaled 1e15
// (PRICE_SCALE in lib/borrow/limit.ts), LTVs and weights in bigint bps.
// Rates are normalised to one APY basis inside the adapters, so the UI never
// converts a rate. bigint never crosses JSON: see lib/markets/dto.ts.
import type { FeeConfig } from "@/lib/fees/types"
import type { Protocol } from "@/lib/jupiter/xstocks"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

export type MarketId = "kamino-xstocks" | "kamino-main" | "jupiter-lend"
export type AssetKind = "kamino-reserve" | "jupiter-vault" | "jupiter-earn"
export type AssetGroup =
  "xstocks" | "stables" | "main" | "lsts" | "earn" | "vaults"
export type LendAction = "deposit" | "withdraw" | "borrow" | "repay"
export type VenueLabel = "Kamino" | "Jupiter Lend"

export interface TokenRef {
  symbol: string
  name: string
  mint: string
  decimals: number
  tokenProgram: "token" | "token-2022"
  /** Public path or null (UI shows a monogram). */
  logo: string | null
}

/** One row of the Dashboard table. */
export interface AssetMarket {
  /** `${marketId}:${ref}`. Stable across reloads; used in URLs. */
  id: string
  marketId: MarketId
  venue: Protocol
  venueLabel: VenueLabel
  kind: AssetKind
  /** Kamino reserve address | Jupiter vault id ("77") | jlToken mint. */
  ref: string
  group: AssetGroup
  /** The asset you deposit (collateral for a Jupiter vault). */
  token: TokenRef
  /** The asset you borrow: the same mint for a Kamino reserve, USDC for a vault, null for Earn. */
  debtToken: TokenRef | null
  isXStock: boolean
  /** isKaminoOnly(ticker) for xStocks; false otherwise. */
  kaminoOnly: boolean
  /** USD per whole `token`, scaled 1e15. Operate price for Jupiter (sizing);
   *  reserve.getOracleMarketPrice() for Kamino (§9.5). 0n when !priceValid. */
  priceScaled: bigint
  /** Liquidation mark, scaled 1e15: oraclePriceLiquidate for Jupiter vaults
   *  (falls back to operate), the same oracle price for Kamino. */
  liquidationPriceScaled: bigint
  /** False for a Kamino reserve where !reserve.hasValidOraclePrice(): the row
   *  shows "Price updating", canDeposit and canBorrow are false. Always true for Jupiter. */
  priceValid: boolean
  debtPriceScaled: bigint | null
  totalDepositsAtomic: bigint
  /** In debtToken units. 0n for Earn. */
  totalBorrowsAtomic: bigint
  /** Display only. */
  depositsUsd: number
  borrowsUsd: number
  /** 0n when the asset cannot back a borrow. */
  maxLtvBps: bigint
  liquidationThresholdBps: bigint
  /** 10_000n = 1.00. Kamino borrowFactorPct × 100; Jupiter always 10_000n. */
  borrowFactorBps: bigint
  /** Decimal APY on one basis (0.0472 = 4.72%). */
  depositApy: number
  borrowApy: number | null
  canDeposit: boolean
  canBorrow: boolean
  /** null = no cap published. 0n = cap hit (UI dims the figure). */
  depositCapRemainingAtomic: bigint | null
  borrowCapRemainingAtomic: bigint | null
  /** Drawable now, in debtToken units (borrow); withdrawable now for Earn. */
  availableLiquidityAtomic: bigint
  minimumBorrowAtomic: bigint | null
  /** Cantle origination fee that applies to a borrow here; 0 when disabled for debtToken.mint. */
  cantleBorrowFeeBps: number
  /** Venue borrow fee in bps: Jupiter vault `borrowFee` (§9.4), Kamino
   *  `config.fees.originationFeeSf` converted to bps. 0 = no venue fee line. */
  venueBorrowFeeBps: number
}

export interface PositionLeg {
  /** `${marketId}:${reserve | vault | jlToken}`; present for unregistered reserves too. */
  assetId: string
  /** false = a reserve of the market that is not in Cantle's registry (read-only, §9.5). */
  registered: boolean
  token: TokenRef
  amountAtomic: bigint
  /** Operate price (limits). */
  priceScaled: bigint
  /** Liquidation price (health factor, liquidation price). */
  liquidationPriceScaled: bigint
  /** Same rule as AssetMarket.priceValid. A position with any invalid leg takes
   *  its health factor from klend's refreshedStats alone (§9.5). */
  priceValid: boolean
  /** Deposits: liquidation threshold bps. Borrows: borrow factor bps. */
  weightBps: bigint
  /** Deposits: max LTV bps (for limits). Borrows: 0n. */
  maxLtvBps: bigint
}

export interface VenuePosition {
  /** `${marketId}:${handle}` */
  id: string
  marketId: MarketId
  venue: Protocol
  venueLabel: VenueLabel
  /** Obligation address | `vault:77:nft:1234` | `earn:<jlToken mint>` */
  handle: string
  deposits: PositionLeg[]
  borrows: PositionLeg[]
  /** null when there is no debt. Kamino: lowerHealth(ours, refreshedStats), or
   *  refreshedStats alone when a leg has priceValid false (§9.5). */
  healthFactorBps: bigint | null
  /** True when any leg has registered: false. */
  hasUnregisteredLegs: boolean
  netValueUsd: number
  /** True for an xStock position seen by an xStock-restricted visitor: read-only. */
  restricted: boolean
}

export interface ActionLeg {
  action: LendAction
  assetId: string
  amountAtomic: bigint
  /** Use the venue's "max" sentinel (full repay / full withdraw). */
  max: boolean
}

export interface BuildRequest {
  owner: string
  marketId: MarketId
  primary: ActionLeg
  /** Only deposit→borrow or repay→withdraw pairs (§7.3). */
  secondary?: ActionLeg
}

export type FeeLineKind =
  "cantle_origination" | "cantle_swap" | "venue" | "priority" | "rent"

export interface FeeLine {
  kind: FeeLineKind
  label: string
  amountAtomic: bigint
  /** null = lamports (SOL). */
  mint: string | null
  decimals: number
  bps: number | null
}

export interface SimulationResult {
  ok: boolean
  unitsConsumed: number | null
  /** First failing program log line, ≤ 300 chars. */
  error: string | null
  /** False when txs[0] was not the only tx and later txs were not simulated. */
  complete: boolean
}

export interface TxPreview {
  lines: FeeLine[]
  healthBeforeBps: bigint | null
  healthAfterBps: bigint | null
  liquidationPriceAfterScaled: bigint | null
  /** Asset id the liquidation price refers to. */
  liquidationPriceAssetId: string | null
  borrowApyBefore: number | null
  borrowApyAfter: number | null
  /** Borrow minus Cantle fee, debt-token atomic. null when not a borrow. */
  netReceivedAtomic: bigint | null
  simulation: SimulationResult
  /** Serialized byte length of each built transaction, in order. */
  txBytes: number[]
}

export interface BuildResult {
  txs: BuiltTransaction[]
  preview: TxPreview
  /** Jupiter vault builds that open a position (positionId 0): the new NFT id, stored by the client before signing. */
  jupiterNftId?: number
}

export interface AdapterCtx {
  owner?: string
  route: string
  /** From lib/fees/types.ts (pure); built by getFeeConfig() on the server. */
  fees: FeeConfig
  /** NEXT_PUBLIC_KAMINO_REFERRER, already null when fees.treasury is null (§10.2). */
  referrer: string | null
  xstockRestricted: boolean
}

export interface PositionHints {
  /** Jupiter position NFT ids the client remembered (positionNftStorageKey). */
  jupiterNftIds?: Record<number, number>
}

export interface LendingAdapter {
  readonly venue: Protocol
  readonly marketIds: readonly MarketId[]
  listMarkets(marketId: MarketId, ctx: AdapterCtx): Promise<AssetMarket[]>
  listPositions(
    owner: string,
    ctx: AdapterCtx,
    hints?: PositionHints
  ): Promise<VenuePosition[]>
  build(req: BuildRequest, ctx: AdapterCtx): Promise<BuildResult>
}

/** One card on the Pools page (design §7.2). No bigint, so it is its own DTO. */
export interface PoolSummary {
  marketId: MarketId
  label: string
  venue: Protocol
  kind: "market" | "vault" | "earn"
  ref: string | null
  /** Up to 4. */
  assets: TokenRef[]
  assetCount: number
  tvlUsd: number
  yourEquityUsd: number | null
}
