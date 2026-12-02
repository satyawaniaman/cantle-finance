import "server-only"

// Kamino reads and builders. The only module that imports
// `@kamino-finance/klend-sdk`, and (besides `lib/solana/rpc.ts`) the only one
// that imports `@solana/kit-v2`, whose kit 2.3.0 types line up with klend's
// nested kit. Every export uses plain types (string, bigint, number), never
// klend or kit types, so callers import neither package.
//
// Reads (design §9.5): one `KaminoMarket.load` per market, cached per
// instance for 20 s, with the ledger instant taken once per load and used
// for every rate call of that snapshot. Prices are the oracle prices the
// load fetched (`getOracleMarketPrice`), converted once by
// `oraclePriceToScaled`. Obligations are loaded through the same market
// object their legs are priced from, so Cantle's health factor and klend's
// `refreshedStats` see one snapshot.
//
// Builders (design §10.1, §10.2, addendum M1/L1/L2): `buildKaminoAction`
// loads the market fresh, reads the ledger instant, refuses to build when a
// touched reserve has no valid oracle price, resolves the referrer from the
// owner's `UserMetadata`, builds one klend action for a noop signer on the
// owner, then compiles `[CU limit, CU price] + setup + lending + Cantle fee +
// cleanup` into unsigned base64 v0 wire transactions compressed with the
// market LUT, splitting setup from lending when one tx does not fit.

import {
  calculateAPYFromAPR,
  DEFAULT_RECENT_SLOT_DURATION_MS,
  Fraction,
  getCurrentLedgerInstant,
  getMedianSlotDurationInMsFromLastEpochs,
  initReferrerTokenState,
  KaminoAction,
  KaminoMarket,
  KaminoObligation,
  Obligation,
  PROGRAM_ID,
  referrerTokenStatePda,
  U64_MAX,
  userMetadataPda,
  VanillaObligation,
  type KaminoReserve,
  type Position,
} from "@kamino-finance/klend-sdk"
import {
  AccountRole,
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compressTransactionMessageUsingAddressLookupTables,
  createNoopSigner,
  createTransactionMessage,
  fetchAddressesForLookupTables,
  getBase64EncodedWireTransaction,
  none,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  some,
  type Address,
  type AddressesByLookupTableAddress,
  type Instruction,
  type Option,
} from "@solana/kit-v2"

import { createRpcMeter, type RpcMeter } from "@/lib/analytics/rpc-meter"
import { logWarn } from "@/lib/errors/redact"
import type { NeutralIx } from "@/lib/fees/transfer"
import { PriceUnavailableError } from "@/lib/kamino/errors"
import { oraclePriceToScaled } from "@/lib/kamino/price"
import {
  KAMINO_ALLOWED_RESERVES,
  KAMINO_INCLUDE_RESERVE_REWARDS_APY,
  KAMINO_MARKETS,
  KAMINO_USDC_BORROW,
  kaminoReserveEntry,
  type KaminoCollateralReserve,
  type KaminoMarketKey,
} from "@/lib/kamino/reserves"
import type { LendAction } from "@/lib/markets/types"
import { kitComputeBudgetIxs } from "@/lib/solana/compute-budget"
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/constants"
import { createMeteredRpcV2 } from "@/lib/solana/rpc"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { base64ToBytes, MAX_TX_BYTES } from "@/lib/solana/tx-bytes"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

export { PriceUnavailableError } from "@/lib/kamino/errors"
export { TxTooLargeError } from "@/lib/solana/tx-too-large"

/**
 * Compute-unit limit used when the caller doesn't pass one. Matches klend's
 * own default `extraComputeBudget` (1_000_000), which we disable so the
 * builder emits exactly one limit ix and one price ix.
 */
export const KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT = 1_000_000

const DEFAULT_ROUTE = "lib/kamino/sdk"

export interface KaminoBorrowArgs {
  /** Base58 wallet address. Fee payer and obligation owner. */
  owner: string
  collateral: KaminoCollateralReserve
  /** Collateral to deposit, atomic units. `0n` = borrow only. */
  collateralAtomic: bigint
  /** USDC to borrow, atomic units (6 decimals). Must be > 0. */
  borrowUsdcAtomic: bigint
  rpcUrl: string
  /** NEXT_PUBLIC_KAMINO_REFERRER. Only applies on the user's first action. */
  referrer?: string
  priorityMicroLamports: bigint
  /** Defaults to KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT. */
  computeUnitLimit?: number
  /** RPC meter to record calls on. A throwaway meter is used if omitted. */
  meter?: RpcMeter
  /** Route the calls are recorded under. Defaults to "lib/kamino/sdk". */
  route?: string
}

/**
 * The spike's xStocks USDC borrow (optionally with a collateral deposit), as
 * a thin wrapper over `buildKaminoAction` with a fixed priority price and no
 * Cantle fee. Kept so `scripts/compat-spike-check.mts` and the dev-only
 * spike route keep their call shape.
 */
export async function buildKaminoBorrow(
  args: KaminoBorrowArgs
): Promise<BuiltTransaction[]> {
  const { collateral, collateralAtomic, borrowUsdcAtomic } = args
  if (borrowUsdcAtomic <= 0n) {
    throw new RangeError("borrowUsdcAtomic must be greater than 0")
  }
  if (collateralAtomic < 0n) {
    throw new RangeError("collateralAtomic must not be negative")
  }
  if (
    !KAMINO_ALLOWED_RESERVES.has(collateral.reserve) ||
    collateral.reserve === KAMINO_USDC_BORROW.reserve
  ) {
    throw new Error(`Reserve ${collateral.reserve} is not an allowed reserve`)
  }
  const borrow: KaminoActionLeg = {
    action: "borrow",
    reserve: KAMINO_USDC_BORROW.reserve,
    amountAtomic: borrowUsdcAtomic,
    max: false,
  }
  const legs: KaminoActionLeg[] =
    collateralAtomic === 0n
      ? [borrow]
      : [
          {
            action: "deposit",
            reserve: collateral.reserve,
            amountAtomic: collateralAtomic,
            max: false,
          },
          borrow,
        ]
  const out = await buildKaminoAction({
    market: "kamino-xstocks",
    owner: args.owner,
    legs,
    referrer: args.referrer ?? null,
    fee: null,
    rpcUrl: args.rpcUrl,
    meter: args.meter ?? createRpcMeter("server"),
    route: args.route ?? DEFAULT_ROUTE,
    priority: async () => args.priorityMicroLamports,
    computeUnitLimit: args.computeUnitLimit,
  })
  return out.txs
}

// Fetches each LUT on its own so a missing table (e.g. one created by this
// action's setup ixs) is skipped rather than failing the whole build.
async function fetchLookupTables(
  rpc: Parameters<typeof fetchAddressesForLookupTables>[1],
  lutAddresses: string[]
): Promise<AddressesByLookupTableAddress> {
  const unique = [...new Set(lutAddresses)].map((a) => address(a))
  const results = await Promise.allSettled(
    unique.map((lut: Address) => fetchAddressesForLookupTables([lut], rpc))
  )
  const merged: AddressesByLookupTableAddress = {}
  for (const result of results) {
    if (result.status === "fulfilled") Object.assign(merged, result.value)
  }
  return merged
}

// ===========================================================================
// Reads (design §9.5)

export type { KaminoMarketKey } from "@/lib/kamino/reserves"

/** How a read reaches the RPC. */
export interface KaminoReadDeps {
  rpcUrl: string
  /** RPC meter to record calls on. A throwaway meter is used if omitted. */
  meter?: RpcMeter
  /**
   * Route the calls are recorded under. A getter keeps a cached market
   * attributing its later calls to whichever route is current.
   */
  route?: string | (() => string)
  /** Skip the 20 s market cache (builds always load fresh). */
  fresh?: boolean
}

/** One registered reserve, live. Plain types only. */
export interface KaminoReserveSnapshot {
  market: KaminoMarketKey
  reserve: string
  /** Registry symbol. */
  symbol: string
  mint: string
  /** `liquidity.mintDecimals`, live. */
  decimals: number
  /** `liquidity.tokenProgram`, live. */
  tokenProgram: "token" | "token-2022"
  /** `config.status`: 0 active, 1 obsolete, 2 hidden. */
  status: number
  /** `getOracleMarketPrice()` × 1e15, floored. 0n when `!priceValid`. */
  priceScaled: bigint
  /** `hasValidOraclePrice()`, and the conversion succeeded. */
  priceValid: boolean
  maxLtvBps: bigint
  liquidationThresholdBps: bigint
  /** `max(10_000, borrowFactorPct × 100)`, as the program applies it. */
  borrowFactorBps: bigint
  depositLimitAtomic: bigint
  borrowLimitAtomic: bigint
  /** Estimated at the snapshot's instant, floored. */
  totalSupplyAtomic: bigint
  totalBorrowsAtomic: bigint
  /**
   * Drawable now outside an elevation group: klend's minimum of free
   * liquidity, the borrow caps, the utilisation limit and the debt
   * withdrawal cap. 0n when borrowing is off.
   */
  borrowableAtomic: bigint
  /** Display only. */
  depositsUsd: number
  borrowsUsd: number
  /** `totalBorrowAPY(instant)`, used as-is (already an APY). */
  borrowApy: number
  /** Per `KAMINO_INCLUDE_RESERVE_REWARDS_APY` (design §9.5). */
  depositApy: number
  /** `totalSupplyAPY(instant)` (check:kamino diagnostic). */
  supplyApyBase: number
  /** `calculateAPYFromAPR(supplyAPR + effective reserve-rewards APR)` (diagnostic). */
  supplyApyWithRewards: number
  /** `calculateAPYFromAPR(calculateBorrowAPR(instant, 0))` (diagnostic). */
  borrowApyFromApr: number
  /** `config.fees.originationFeeSf` in bps, floored. */
  venueBorrowFeeBps: number
  /** `state.liquidity.supplyVault`, used by points verification (§14.3). */
  supplyVault: string
  /** `liquidity.marketPriceSf` × 1e15 (staleness diagnostic only). */
  cachedPriceScaled: bigint | null
  lastUpdateSlot: bigint
  /** The snapshot's ledger slot. */
  currentSlot: bigint
}

/** One deposit or borrow leg of an obligation, registered or not. */
export interface KaminoLegSnapshot {
  reserve: string
  mint: string
  symbol: string
  decimals: number
  tokenProgram: "token" | "token-2022"
  /** False for a reserve of the market that Cantle does not list (read-only). */
  registered: boolean
  /** Deposits floored, borrows (accrued debt) ceiled. */
  amountAtomic: bigint
  /** Oracle price, the same for limits and health on Kamino. 0n when invalid. */
  priceScaled: bigint
  priceValid: boolean
  /** Elevation-group aware (klend `getLtvForReserve`). */
  liquidationThresholdBps: bigint
  maxLtvBps: bigint
  /** Elevation-group aware (klend `getBorrowFactorForReserve`), at least 10_000. */
  borrowFactorBps: bigint
}

export interface KaminoObligationSnapshot {
  market: KaminoMarketKey
  obligation: string
  owner: string
  elevationGroup: number
  deposits: KaminoLegSnapshot[]
  borrows: KaminoLegSnapshot[]
  /**
   * floor(borrowLiquidationLimit × 10^4 / userTotalBorrowBorrowFactorAdjusted)
   * from klend's `refreshedStats` on the same market load; null with no debt.
   * The input to `kaminoPositionHealth` (lib/borrow/health.ts).
   */
  sdkHealthFactorBps: bigint | null
  /** Display only. */
  netValueUsd: number
  /** The obligation's stored referrer, or null when unset. */
  referrer: string | null
}

export interface KaminoReferralSnapshot {
  referrer: string | null
  markets: {
    market: KaminoMarketKey
    /** Live `LendingMarket.referralFeeBps` (0 on both markets on 2026-10-29). */
    referralFeeBps: number
    /** Per mint, from the referrer's `ReferrerTokenState`s. Empty without a referrer. */
    fees: { mint: string; cumulativeAtomic: bigint; unclaimedAtomic: bigint }[]
  }[]
}

export const KAMINO_MARKET_TTL_MS = 20_000
export const REFERRER_STATE_TTL_MS = 10 * 60 * 1000
const MAX_ACCOUNTS_PER_CALL = 100
const SAMPLE_MAX_BATCHES = 20
const HOUR_MS = 60 * 60 * 1000
const DEFAULT_PUBKEY = "11111111111111111111111111111111"

type KitRpc = ReturnType<typeof createMeteredRpcV2>
type LedgerInstant = Awaited<ReturnType<typeof getCurrentLedgerInstant>>
// klend bundles its own decimal.js; take its Decimal type from a getter so
// both copies never meet in one signature.
type KDecimal = ReturnType<KaminoReserve["getOracleMarketPrice"]>

interface LoadedMarket {
  key: KaminoMarketKey
  market: KaminoMarket
  instant: LedgerInstant
  rpc: KitRpc
}

function rpcFor(deps: KaminoReadDeps): KitRpc {
  const meter = deps.meter ?? createRpcMeter("server")
  const route = deps.route ?? DEFAULT_ROUTE
  const routeFn = typeof route === "function" ? route : () => route
  return createMeteredRpcV2(deps.rpcUrl, meter, routeFn)
}

const SLOT_DURATION_TTL_MS = 5 * 60 * 1000
const SLOT_SAMPLES = 4
let slotDuration: { at: number; ms: number } | null = null

function plausibleSlotMs(ms: number): boolean {
  return Number.isFinite(ms) && ms >= 50 && ms <= 2000
}

/**
 * The cluster's recent slot duration, cached 5 minutes. A Legacy (per-slot)
 * reserve's displayed APY scales with `500 ms / recentSlotDurationMs`;
 * klend's 350 ms default no longer matches the cluster (≈ 213 ms on
 * 2026-10-30), and with it the Legacy reserves' APYs were ~100 bps below
 * Kamino's metrics API (check:kamino). Source order: Kamino's own figure
 * (klend `getMedianSlotDurationInMsFromLastEpochs`, the value its API
 * uses), then the RPC's performance samples, then klend's default.
 */
async function recentSlotDurationMs(rpc: KitRpc): Promise<number> {
  const now = Date.now()
  if (slotDuration && now - slotDuration.at < SLOT_DURATION_TTL_MS) {
    return slotDuration.ms
  }
  try {
    const ms = Number(await getMedianSlotDurationInMsFromLastEpochs())
    if (plausibleSlotMs(ms)) {
      slotDuration = { at: now, ms }
      return ms
    }
  } catch {
    // fall through to the RPC samples
  }
  try {
    const samples = await rpc.getRecentPerformanceSamples(SLOT_SAMPLES).send()
    let slots = 0
    let secs = 0
    for (const s of samples) {
      slots += Number(s.numSlots)
      secs += Number(s.samplePeriodSecs)
    }
    const ms = slots > 0 ? (secs * 1000) / slots : NaN
    if (plausibleSlotMs(ms)) {
      slotDuration = { at: now, ms }
      return ms
    }
  } catch {
    // fall through to the default
  }
  return DEFAULT_RECENT_SLOT_DURATION_MS
}

const marketCache = new Map<
  string,
  { at: number; promise: Promise<LoadedMarket> }
>()

/** One market load plus its ledger instant; cached 20 s unless `deps.fresh`. */
async function loadMarket(
  key: KaminoMarketKey,
  deps: KaminoReadDeps
): Promise<LoadedMarket> {
  const cacheKey = `${key}|${deps.rpcUrl}`
  const now = Date.now()
  if (!deps.fresh) {
    const hit = marketCache.get(cacheKey)
    if (hit && now - hit.at < KAMINO_MARKET_TTL_MS) return hit.promise
  }
  const promise = (async (): Promise<LoadedMarket> => {
    const rpc = rpcFor(deps)
    const cfg = KAMINO_MARKETS[key]
    const market = await KaminoMarket.load(
      rpc,
      address(cfg.address),
      await recentSlotDurationMs(rpc)
    )
    if (!market) throw new Error(`Kamino market ${cfg.address} not found`)
    const instant = await getCurrentLedgerInstant(rpc)
    return { key, market, instant, rpc }
  })()
  if (!deps.fresh) {
    marketCache.set(cacheKey, { at: now, promise })
    promise.catch(() => {
      if (marketCache.get(cacheKey)?.promise === promise) {
        marketCache.delete(cacheKey)
      }
    })
  }
  return promise
}

const loggedAt = new Map<string, number>()
/** logWarn at most once per hour per key. */
function warnHourly(key: string, prefix: string, ...parts: unknown[]): void {
  const now = Date.now()
  const last = loggedAt.get(key)
  if (last !== undefined && now - last < HOUR_MS) return
  loggedAt.set(key, now)
  logWarn(prefix, ...parts)
}

function floorBig(d: KDecimal): bigint {
  return BigInt(d.floor().toFixed(0))
}

function ceilBig(d: KDecimal): bigint {
  return BigInt(d.ceil().toFixed(0))
}

function ratioToBps(d: KDecimal): bigint {
  return BigInt(d.mul(10_000).toDecimalPlaces(0).toFixed(0))
}

function pctToBps(pct: number | { toString(): string }): bigint {
  return BigInt(pct.toString()) * 100n
}

function maxBig(a: bigint, b: bigint): bigint {
  return a > b ? a : b
}

function tokenProgramOf(reserve: KaminoReserve): "token" | "token-2022" {
  return reserve.getLiquidityTokenProgram() === TOKEN_2022_PROGRAM_ID
    ? "token-2022"
    : "token"
}

/** The oracle price as USD × 1e15, or 0n / invalid (design §9.5 "Invalid price"). */
function reservePrice(reserve: KaminoReserve): {
  priceScaled: bigint
  priceValid: boolean
} {
  if (!reserve.hasValidOraclePrice())
    return { priceScaled: 0n, priceValid: false }
  try {
    return {
      priceScaled: oraclePriceToScaled(
        reserve.getOracleMarketPrice().toString()
      ),
      priceValid: true,
    }
  } catch {
    warnHourly(
      `price:${reserve.address}`,
      "kamino",
      `bad oracle price ${reserve.address}`
    )
    return { priceScaled: 0n, priceValid: false }
  }
}

function snapshotReserve(
  loaded: LoadedMarket,
  reserve: KaminoReserve,
  symbol: string
): KaminoReserveSnapshot {
  const { instant, key } = loaded
  const config = reserve.state.config
  const decimals = reserve.getMintDecimals()
  const { priceScaled, priceValid } = reservePrice(reserve)
  const { totalBorrow, totalSupply } = reserve.getEstimatedDebtAndSupply(
    instant,
    0
  )
  let borrowableAtomic: bigint
  try {
    borrowableAtomic = BigInt(
      reserve
        .getBorrowableLiquidityAmountOutsideElevationGroup(
          Number(instant.blockTime)
        )
        .toString()
    )
  } catch {
    borrowableAtomic = floorBig(reserve.getLiquidityAvailableAmount())
  }
  const borrowLimitAtomic = BigInt(config.borrowLimit.toString())
  if (borrowLimitAtomic === 0n) borrowableAtomic = 0n

  const supplyApyBase = reserve.totalSupplyAPY(instant)
  const supplyApyWithRewards = calculateAPYFromAPR(
    reserve.calculateSupplyAPR(instant, 0) +
      reserve.calculateEffectiveReserveRewardsSupplyAPR(instant, 0)
  )
  const priceNumber = reserve.getOracleMarketPrice().toNumber()
  const mintFactor = 10 ** decimals

  let cachedPriceScaled: bigint | null = null
  try {
    cachedPriceScaled = oraclePriceToScaled(
      new Fraction(reserve.state.liquidity.marketPriceSf).toDecimal().toString()
    )
  } catch {
    cachedPriceScaled = null
  }

  return {
    market: key,
    reserve: reserve.address,
    symbol,
    mint: reserve.getLiquidityMint(),
    decimals,
    tokenProgram: tokenProgramOf(reserve),
    status: config.status,
    priceScaled,
    priceValid,
    maxLtvBps: pctToBps(config.loanToValuePct),
    liquidationThresholdBps: pctToBps(config.liquidationThresholdPct),
    borrowFactorBps: maxBig(10_000n, pctToBps(config.borrowFactorPct)),
    depositLimitAtomic: BigInt(config.depositLimit.toString()),
    borrowLimitAtomic,
    totalSupplyAtomic: floorBig(totalSupply),
    totalBorrowsAtomic: floorBig(totalBorrow),
    borrowableAtomic,
    depositsUsd: (totalSupply.toNumber() / mintFactor) * priceNumber,
    borrowsUsd: (totalBorrow.toNumber() / mintFactor) * priceNumber,
    borrowApy: reserve.totalBorrowAPY(instant),
    depositApy: KAMINO_INCLUDE_RESERVE_REWARDS_APY
      ? supplyApyWithRewards
      : supplyApyBase,
    supplyApyBase,
    supplyApyWithRewards,
    borrowApyFromApr: calculateAPYFromAPR(
      reserve.calculateBorrowAPR(instant, 0)
    ),
    venueBorrowFeeBps: Number(floorBig(reserve.getBorrowFee().mul(10_000))),
    supplyVault: reserve.state.liquidity.supplyVault,
    cachedPriceScaled,
    lastUpdateSlot: BigInt(reserve.state.lastUpdate.slot.toString()),
    currentSlot: BigInt(instant.slot),
  }
}

/**
 * Every registered reserve of `market`, live, from one cached market load
 * (20 s). A registered reserve missing from the market is skipped with a
 * warning (`check:kamino` fails on it).
 */
export async function readKaminoMarket(
  market: KaminoMarketKey,
  deps: KaminoReadDeps
): Promise<KaminoReserveSnapshot[]> {
  const loaded = await loadMarket(market, deps)
  const out: KaminoReserveSnapshot[] = []
  for (const entry of KAMINO_MARKETS[market].reserves) {
    const reserve = loaded.market.getReserveByAddress(address(entry.reserve))
    if (!reserve) {
      warnHourly(
        `missing:${entry.reserve}`,
        "kamino",
        `registered reserve ${entry.reserve} (${entry.symbol}) not in market ${market}`
      )
      continue
    }
    out.push(snapshotReserve(loaded, reserve, entry.symbol))
  }
  return out
}

function legFor(
  loaded: LoadedMarket,
  reserveAddress: string,
  position: Position,
  side: "deposit" | "borrow",
  elevationGroup: number
): KaminoLegSnapshot {
  const { market, key } = loaded
  const entry = kaminoReserveEntry(key, reserveAddress)
  const reserve = market.getReserveByAddress(address(reserveAddress))
  const amountAtomic =
    side === "deposit" ? floorBig(position.amount) : ceilBig(position.amount)
  const mint = String(position.mintAddress)
  if (!reserve) {
    // Not expected: KaminoMarket.load loads every reserve of the market.
    return {
      reserve: reserveAddress,
      mint,
      symbol: entry?.symbol ?? mint.slice(0, 4),
      decimals: Math.round(Math.log10(position.mintFactor.toNumber())),
      tokenProgram: "token",
      registered: !!entry,
      amountAtomic,
      priceScaled: 0n,
      priceValid: false,
      liquidationThresholdBps: 0n,
      maxLtvBps: 0n,
      borrowFactorBps: 10_000n,
    }
  }
  const { priceScaled, priceValid } = reservePrice(reserve)
  const ltv = KaminoObligation.getLtvForReserve(market, reserve, elevationGroup)
  const bf = KaminoObligation.getBorrowFactorForReserve(reserve, elevationGroup)
  return {
    reserve: reserveAddress,
    mint: reserve.getLiquidityMint(),
    symbol: entry?.symbol ?? (reserve.symbol || mint.slice(0, 4)),
    decimals: reserve.getMintDecimals(),
    tokenProgram: tokenProgramOf(reserve),
    registered: !!entry,
    amountAtomic,
    priceScaled,
    priceValid,
    liquidationThresholdBps: ratioToBps(ltv.liquidationLtv),
    maxLtvBps: ratioToBps(ltv.maxLtv),
    borrowFactorBps: maxBig(10_000n, ratioToBps(bf)),
  }
}

function snapshotObligation(
  loaded: LoadedMarket,
  owner: string,
  obligation: KaminoObligation
): KaminoObligationSnapshot {
  const elevationGroup = obligation.state.elevationGroup
  const deposits = [...obligation.deposits.entries()].map(([reserve, p]) =>
    legFor(loaded, reserve, p, "deposit", elevationGroup)
  )
  const borrows = [...obligation.borrows.entries()].map(([reserve, p]) =>
    legFor(loaded, reserve, p, "borrow", elevationGroup)
  )
  const stats = obligation.refreshedStats
  const debt = stats.userTotalBorrowBorrowFactorAdjusted
  const sdkHealthFactorBps = debt.isZero()
    ? null
    : floorBig(stats.borrowLiquidationLimit.mul(10_000).div(debt))
  const referrer = String(obligation.state.referrer)
  return {
    market: loaded.key,
    obligation: obligation.obligationAddress,
    owner,
    elevationGroup,
    deposits,
    borrows,
    sdkHealthFactorBps,
    netValueUsd: stats.netAccountValue.toNumber(),
    referrer: referrer === DEFAULT_PUBKEY ? null : referrer,
  }
}

/** The owner's vanilla obligation PDA in `market`. */
export async function kaminoVanillaObligationPda(
  market: KaminoMarketKey,
  owner: string
): Promise<string> {
  return new VanillaObligation(PROGRAM_ID).toPda(
    address(KAMINO_MARKETS[market].address),
    address(owner)
  )
}

/**
 * The owner's vanilla obligation with **every** leg (registered or not),
 * priced and weighted from the same market load as klend's `refreshedStats`
 * (design §9.5 "One snapshot"). null when the obligation does not exist.
 */
export async function readKaminoObligation(
  market: KaminoMarketKey,
  owner: string,
  deps: KaminoReadDeps
): Promise<KaminoObligationSnapshot | null> {
  const loaded = await loadMarket(market, deps)
  const pda = await kaminoVanillaObligationPda(market, owner)
  const obligation = await KaminoObligation.load(
    loaded.market,
    address(pda),
    loaded.instant
  )
  if (!obligation) return null
  return snapshotObligation(loaded, owner, obligation)
}

/**
 * Logs `[positions] kamino hf mismatch <market> <ours> <sdk>` when the two
 * health factors differ by more than 1 bp (or one sees debt and the other
 * does not), at most once per obligation per hour. Wallet and obligation
 * addresses are not PII here.
 */
export function logKaminoHfMismatch(
  market: KaminoMarketKey,
  obligation: string,
  ours: bigint | null,
  sdk: bigint | null
): void {
  const differs =
    ours === null || sdk === null
      ? ours !== sdk
      : (ours > sdk ? ours - sdk : sdk - ours) > 1n
  if (!differs) return
  warnHourly(
    `hf:${obligation}`,
    "positions",
    `kamino hf mismatch ${market} ${ours ?? "null"} ${sdk ?? "null"}`
  )
}

export interface KaminoBatchLeg {
  reserve: string
  mint: string
  side: "supply" | "debt"
  amountAtomic: bigint
}

/**
 * Points reconciliation (§14.5): one market load, then
 * `KaminoObligation.loadAll` over the owners' vanilla PDAs in chunks of 100.
 * A missing obligation reads as no legs.
 */
export async function readKaminoObligationsBatch(
  market: KaminoMarketKey,
  owners: readonly string[],
  deps: KaminoReadDeps
): Promise<Map<string, KaminoBatchLeg[]>> {
  const loaded = await loadMarket(market, deps)
  const pdas = await Promise.all(
    owners.map((o) => kaminoVanillaObligationPda(market, o))
  )
  const out = new Map<string, KaminoBatchLeg[]>()
  for (let i = 0; i < owners.length; i += MAX_ACCOUNTS_PER_CALL) {
    const chunk = pdas
      .slice(i, i + MAX_ACCOUNTS_PER_CALL)
      .map((p) => address(p))
    const obligations = await KaminoObligation.loadAll(
      loaded.market,
      chunk,
      loaded.instant
    )
    obligations.forEach((obligation, j) => {
      const legs: KaminoBatchLeg[] = []
      if (obligation) {
        for (const [reserve, p] of obligation.deposits) {
          legs.push({
            reserve,
            mint: String(p.mintAddress),
            side: "supply",
            amountAtomic: floorBig(p.amount),
          })
        }
        for (const [reserve, p] of obligation.borrows) {
          legs.push({
            reserve,
            mint: String(p.mintAddress),
            side: "debt",
            amountAtomic: ceilBig(p.amount),
          })
        }
      }
      out.set(owners[i + j], legs)
    })
  }
  return out
}

interface ObligationLayout {
  span: number
  offsetOf(property: string): number
}

/**
 * The byte offset of `lendingMarket` in an Obligation account (8-byte
 * discriminator included), computed from the codegen layout. Throws unless
 * it is 32, the offset the sampler's `memcmp` assumes (design §28 U25).
 */
export function kaminoObligationMarketOffset(): number {
  const layout = Obligation.layout as unknown as ObligationLayout
  const offset = layout.offsetOf("lendingMarket") + 8
  if (offset !== 32) {
    throw new Error(`Obligation.lendingMarket offset is ${offset}, expected 32`)
  }
  return offset
}

export interface SampledObligationLegs {
  legs: { reserve: string; side: "supply" | "debt" }[]
  /** The obligation's stored referrer, or null when unset. */
  referrer: string | null
  /** USD values cached on the account at its last refresh (display grade). */
  depositedValueUsd: number
  allowedBorrowValueUsd: number
  borrowFactorAdjustedDebtValueUsd: number
}

export interface SampledObligation extends SampledObligationLegs {
  obligation: string
  owner: string
}

const obligationAddressCache = new Map<KaminoMarketKey, string[]>()

/** Every obligation address of the market (address-only GPA), cached per process. */
async function obligationAddresses(
  market: KaminoMarketKey,
  rpc: KitRpc
): Promise<string[]> {
  const hit = obligationAddressCache.get(market)
  if (hit) return hit
  const offset = kaminoObligationMarketOffset()
  const layout = Obligation.layout as unknown as ObligationLayout
  const accounts = await rpc
    .getProgramAccounts(PROGRAM_ID, {
      encoding: "base64",
      dataSlice: { offset: 0, length: 0 },
      filters: [
        { dataSize: BigInt(layout.span + 8) },
        {
          memcmp: {
            offset: BigInt(offset),
            bytes: KAMINO_MARKETS[market].address as never,
            encoding: "base58",
          },
        },
      ],
    })
    .send()
  const addresses = (accounts as unknown as { pubkey: string }[]).map(
    (a) => a.pubkey
  )
  obligationAddressCache.set(market, addresses)
  return addresses
}

function sfToNumber(sf: ConstructorParameters<typeof Fraction>[0]): number {
  try {
    return new Fraction(sf).toDecimal().toNumber()
  } catch {
    return 0
  }
}

/**
 * sim:launch only (§25.3): up to `max` vanilla obligations of the market
 * that match `predicate`, from random decoded batches of 100 over the
 * address-only GPA; at most 20 batches.
 */
export async function sampleKaminoObligationsMany(
  market: KaminoMarketKey,
  predicate: (o: SampledObligationLegs) => boolean,
  deps: KaminoReadDeps,
  max: number
): Promise<SampledObligation[]> {
  const rpc = rpcFor(deps)
  const addresses = [...(await obligationAddresses(market, rpc))]
  // Fisher–Yates; the sample does not need a cryptographic shuffle.
  for (let i = addresses.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[addresses[i], addresses[j]] = [addresses[j], addresses[i]]
  }
  const out: SampledObligation[] = []
  for (let b = 0; b < SAMPLE_MAX_BATCHES && out.length < max; b++) {
    const batch = addresses.slice(
      b * MAX_ACCOUNTS_PER_CALL,
      (b + 1) * MAX_ACCOUNTS_PER_CALL
    )
    if (batch.length === 0) break
    const decoded = await Obligation.fetchMultiple(
      rpc,
      batch.map((a) => address(a)),
      PROGRAM_ID
    )
    for (let i = 0; i < decoded.length && out.length < max; i++) {
      const o = decoded[i]
      if (!o || o.tag.toString() !== "0") continue
      const legs: SampledObligationLegs["legs"] = []
      for (const d of o.deposits) {
        if (String(d.depositReserve) !== DEFAULT_PUBKEY) {
          legs.push({ reserve: String(d.depositReserve), side: "supply" })
        }
      }
      for (const l of o.borrows) {
        if (String(l.borrowReserve) !== DEFAULT_PUBKEY) {
          legs.push({ reserve: String(l.borrowReserve), side: "debt" })
        }
      }
      const referrer = String(o.referrer)
      const sample: SampledObligationLegs = {
        legs,
        referrer: referrer === DEFAULT_PUBKEY ? null : referrer,
        depositedValueUsd: sfToNumber(o.depositedValueSf),
        allowedBorrowValueUsd: sfToNumber(o.allowedBorrowValueSf),
        borrowFactorAdjustedDebtValueUsd: sfToNumber(
          o.borrowFactorAdjustedDebtValueSf
        ),
      }
      if (predicate(sample)) {
        out.push({ ...sample, obligation: batch[i], owner: String(o.owner) })
      }
    }
  }
  return out
}

/** The owner's klend `UserMetadata` PDA (sim:launch first-time checks). */
export async function kaminoUserMetadataPda(owner: string): Promise<string> {
  const [pda] = await userMetadataPda(address(owner), PROGRAM_ID)
  return String(pda)
}

let initReferrerDiscriminator: Uint8Array | null = null

/** True for a klend `initReferrerTokenState` instruction (sim:launch assertion). */
export function isKaminoInitReferrerTokenStateIx(
  programId: string,
  data: Uint8Array
): boolean {
  if (programId !== String(PROGRAM_ID)) return false
  initReferrerDiscriminator ??= initReferrerTokenState(
    {
      payer: createNoopSigner(address(DEFAULT_PUBKEY)),
      lendingMarket: address(DEFAULT_PUBKEY),
      reserve: address(DEFAULT_PUBKEY),
      referrer: address(DEFAULT_PUBKEY),
      referrerTokenState: address(DEFAULT_PUBKEY),
      rent: address(SYSVAR_RENT),
      systemProgram: address(DEFAULT_PUBKEY),
    },
    undefined,
    PROGRAM_ID
  ).data!.slice(0, 8)
  const d = initReferrerDiscriminator
  return data.length >= 8 && d.every((b, i) => data[i] === b)
}

/** klend's program id. */
export const KAMINO_LEND_PROGRAM_ID = String(PROGRAM_ID)

/**
 * sim:launch only (§25.3): the first vanilla obligation matching
 * `predicate` (see `sampleKaminoObligationsMany`), or null.
 */
export async function sampleKaminoObligations(
  market: KaminoMarketKey,
  predicate: (o: SampledObligationLegs) => boolean,
  deps: KaminoReadDeps
): Promise<{ obligation: string; owner: string } | null> {
  const [first] = await sampleKaminoObligationsMany(market, predicate, deps, 1)
  return first ? { obligation: first.obligation, owner: first.owner } : null
}

const referrerStatePresent = new Map<string, number>()

/**
 * The reserves (of `reserves`) whose `ReferrerTokenState` for `referrer`
 * does not exist. One `getMultipleAccounts` over the PDAs; present states
 * are cached 10 minutes, a missing one is re-checked on every call.
 */
export async function referrerStateMissing(
  market: KaminoMarketKey,
  referrer: string,
  reserves: readonly string[],
  deps: KaminoReadDeps
): Promise<string[]> {
  void market // states are per reserve; the market key documents the caller's scope
  const now = Date.now()
  const unique = [...new Set(reserves)]
  const toCheck = unique.filter((r) => {
    const at = referrerStatePresent.get(`${referrer}:${r}`)
    return at === undefined || now - at >= REFERRER_STATE_TTL_MS
  })
  if (toCheck.length === 0) return []
  const rpc = rpcFor(deps)
  const pdas = await Promise.all(
    toCheck.map((r) =>
      referrerTokenStatePda(address(referrer), address(r), PROGRAM_ID)
    )
  )
  const missing: string[] = []
  for (let i = 0; i < pdas.length; i += MAX_ACCOUNTS_PER_CALL) {
    const { value } = await rpc
      .getMultipleAccounts(pdas.slice(i, i + MAX_ACCOUNTS_PER_CALL), {
        encoding: "base64",
        dataSlice: { offset: 0, length: 0 },
      })
      .send()
    value.forEach((account, j) => {
      const reserve = toCheck[i + j]
      if (account) referrerStatePresent.set(`${referrer}:${reserve}`, now)
      else missing.push(reserve)
    })
  }
  return missing
}

/**
 * Each market's live `referralFeeBps` and, when `referrer` is set, the
 * referrer's cumulative and unclaimed fees per mint (from its
 * `ReferrerTokenState`s, in mint atomic units, floored).
 */
export async function readKaminoReferral(
  deps: KaminoReadDeps & { referrer: string | null }
): Promise<KaminoReferralSnapshot> {
  const keys = Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]
  const markets = await Promise.all(
    keys.map(async (key) => {
      const { market } = await loadMarket(key, deps)
      const fees: KaminoReferralSnapshot["markets"][number]["fees"] = []
      if (deps.referrer) {
        const states = await market.getAllReferrerTokenStates(
          address(deps.referrer)
        )
        for (const [mint, state] of states) {
          fees.push({
            mint: String(mint),
            cumulativeAtomic: floorBig(
              new Fraction(state.amountCumulativeSf).toDecimal()
            ),
            unclaimedAtomic: floorBig(
              new Fraction(state.amountUnclaimedSf).toDecimal()
            ),
          })
        }
      }
      return {
        market: key,
        referralFeeBps: market.state.referralFeeBps,
        fees,
      }
    })
  )
  return { referrer: deps.referrer, markets }
}

// ===========================================================================
// Builders (design §10.1, §10.2, addendum M1, L1, L2)

export const KAMINO_VENUE_URL = "https://app.kamino.finance/"
const SYSVAR_RENT = "SysvarRent111111111111111111111111111111111"
const REFERRER_INIT_CU_LIMIT = 200_000
const REFERRER_WITHDRAW_CU_LIMIT = 300_000
const MAX_PRIORITY_KEYS = 32

/** One leg of a Kamino action, in the reserve's atomic units. */
export interface KaminoActionLeg {
  action: LendAction
  reserve: string
  amountAtomic: bigint
  /** Use klend's U64_MAX (full withdraw / full repay). */
  max: boolean
}

export interface KaminoActionArgs {
  market: KaminoMarketKey
  owner: string
  /** One leg, or a (deposit, borrow) / (repay, withdraw) pair. */
  legs: KaminoActionLeg[]
  /**
   * Cantle's referrer candidate, already null unless the treasury is
   * enabled. Passed to klend only when the owner has no `UserMetadata` and
   * every touched reserve has its `ReferrerTokenState` (addendum M1).
   */
  referrer: string | null
  /** The Cantle fee transfer; present only for a borrow with the fee on. */
  fee: NeutralIx | null
  rpcUrl: string
  meter: RpcMeter
  route: string | (() => string)
  /** Resolves the CU price once the venue instructions exist (design §10.1). */
  priority: (
    writableKeys: string[],
    computeUnitLimit: number
  ) => Promise<bigint>
  /** Default KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT. */
  computeUnitLimit?: number
}

export interface KaminoBuildOutput {
  txs: BuiltTransaction[]
  /** Serialized size of each tx, in order. */
  txBytes: number[]
  /** `totalBorrowAPY(instant)`; null unless a leg is a borrow or repay. */
  borrowApyBefore: number | null
  /** `calculateAPYFromAPR(calcSimulatedBorrowAPR(amount, action, instant, 0))`. */
  borrowApyAfter: number | null
  /** klend `refreshedStats` HF of the loaded obligation; null with no debt. */
  sdkHealthBeforeBps: bigint | null
  /** klend `getSimulatedObligationStats` HF after the action; null with no debt or on error. */
  sdkHealthAfterBps: bigint | null
  /** The referrer Cantle passed (`some`), or null when `none()` was passed. */
  referrerUsed: string | null
  /** The referrer klend applies: the stored one, or `referrerUsed`. */
  effectiveReferrer: string | null
  /** The setup contains an `initReferrerTokenState` (any referrer). */
  setupInitsReferrerState: boolean
  /** That init is for a referrer other than Cantle's (the user pays its rent). */
  foreignReferrerInit: boolean
  /** klend `getMaxBorrowAmountV2` (… `WithDeposit` for a pair); null without an obligation. */
  klendMaxBorrowAtomic: bigint | null
  /** klend `getMaxWithdrawAmount` (… `WithRepay` for a pair); null without an obligation. */
  klendMaxWithdrawAtomic: bigint | null
  /** The owner's obligation from the same market load (every leg). */
  obligation: KaminoObligationSnapshot | null
  /** Snapshots of the legs' reserves, from the same load. */
  reserves: KaminoReserveSnapshot[]
  priorityMicroLamports: bigint
  computeUnitLimit: number
}

type KlendAction = Awaited<ReturnType<typeof KaminoAction.buildBorrowTxns>>
type LatestBlockhash = Awaited<
  ReturnType<ReturnType<KitRpc["getLatestBlockhash"]>["send"]>
>["value"]

interface ActionIxs {
  setup: Instruction[]
  lending: Instruction[]
  cleanup: Instruction[]
  luts: string[]
  setupLabels: string[]
}

interface CompiledTx {
  transaction: string
  bytes: number
}

const warnedReferrerReserves = new Set<string>()

function legsName(legs: readonly KaminoActionLeg[]): string {
  return legs.map((l) => l.action).join("+")
}

function assertLegShape(legs: readonly KaminoActionLeg[]): void {
  if (legs.length === 1) return
  const shape = legsName(legs)
  if (
    legs.length === 2 &&
    (shape === "deposit+borrow" || shape === "repay+withdraw")
  ) {
    return
  }
  throw new Error(`unsupported Kamino leg shape ${shape}`)
}

function kitIx(ix: NeutralIx): Instruction {
  return {
    programAddress: address(ix.programAddress),
    accounts: ix.accounts.map((a) => ({
      address: address(a.address),
      role: a.signer
        ? a.writable
          ? AccountRole.WRITABLE_SIGNER
          : AccountRole.READONLY_SIGNER
        : a.writable
          ? AccountRole.WRITABLE
          : AccountRole.READONLY,
    })),
    data: ix.data,
  }
}

function kitWritableKeys(ixs: readonly Instruction[]): string[] {
  const out = new Set<string>()
  for (const ix of ixs) {
    for (const a of ix.accounts ?? []) {
      if (
        a.role === AccountRole.WRITABLE ||
        a.role === AccountRole.WRITABLE_SIGNER
      ) {
        out.add(String(a.address))
      }
    }
  }
  return [...out]
}

function kitCbIxs(units: number, microLamports: bigint): Instruction[] {
  return kitComputeBudgetIxs({ units, microLamports }).map((ix) => ({
    programAddress: address(ix.programAddress),
    accounts: [],
    data: ix.data,
  }))
}

function compileKit(
  feePayer: Address,
  latest: LatestBlockhash,
  luts: AddressesByLookupTableAddress,
  ixs: Instruction[]
): CompiledTx {
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
    (m) => compressTransactionMessageUsingAddressLookupTables(m, luts)
  )
  const transaction = getBase64EncodedWireTransaction(
    compileTransaction(message)
  )
  return { transaction, bytes: base64ToBytes(transaction).length }
}

function ixsOf(action: KlendAction): ActionIxs {
  return {
    setup: [...action.setupIxs],
    lending: [
      ...KaminoAction.actionToLendingIxs(action),
      ...action.postLendingIxs,
    ],
    cleanup: [...action.cleanupIxs],
    luts: [...action.luts],
    setupLabels: [...action.setupIxsLabels],
  }
}

type Plan =
  | { ok: true; txs: { tx: CompiledTx; label: string }[] }
  | { ok: false; bytes: number }

/**
 * §10.2 split, with addendum L1: one tx when it fits; else setup | lending
 * + fee + cleanup when both fit; else not buildable here.
 */
function planTxs(
  ixs: ActionIxs,
  fee: Instruction | null,
  cb: Instruction[],
  compile: (ixs: Instruction[]) => CompiledTx,
  singleLabel: string
): Plan {
  const lendingPart = [...ixs.lending, ...(fee ? [fee] : []), ...ixs.cleanup]
  const single = compile([...cb, ...ixs.setup, ...lendingPart])
  if (single.bytes <= MAX_TX_BYTES) {
    return { ok: true, txs: [{ tx: single, label: singleLabel }] }
  }
  if (ixs.setup.length === 0) return { ok: false, bytes: single.bytes }
  const setup = compile([...cb, ...ixs.setup])
  if (setup.bytes > MAX_TX_BYTES) return { ok: false, bytes: setup.bytes }
  const lending = compile([...cb, ...lendingPart])
  if (lending.bytes > MAX_TX_BYTES) return { ok: false, bytes: lending.bytes }
  return {
    ok: true,
    txs: [
      { tx: setup, label: "setup" },
      { tx: lending, label: "lending" },
    ],
  }
}

function decimalLike(ref: KDecimal, value: bigint | string): KDecimal {
  const Ctor = ref.constructor as new (v: string) => KDecimal
  return new Ctor(value.toString())
}

function healthFromStats(stats: {
  borrowLiquidationLimit: KDecimal
  userTotalBorrowBorrowFactorAdjusted: KDecimal
}): bigint | null {
  const debt = stats.userTotalBorrowBorrowFactorAdjusted
  if (debt.isZero()) return null
  return floorBig(stats.borrowLiquidationLimit.mul(10_000).div(debt))
}

function nonNegative(d: KDecimal): bigint {
  const v = floorBig(d)
  return v > 0n ? v : 0n
}

interface BuildCtx {
  loaded: LoadedMarket
  owner: ReturnType<typeof createNoopSigner>
  obligation: KaminoObligation | null
}

async function klendAction(
  ctx: BuildCtx,
  legs: readonly KaminoActionLeg[],
  referrer: Option<Address>
): Promise<KlendAction> {
  const { loaded, owner } = ctx
  const amount = (l: KaminoActionLeg) =>
    l.max ? U64_MAX : l.amountAtomic.toString()
  const base = {
    kaminoMarket: loaded.market,
    obligation: ctx.obligation ?? new VanillaObligation(PROGRAM_ID),
    useV2Ixs: true,
    scopeRefreshConfig: undefined,
    includeAtaIxs: true,
    // Our own compute-budget ixs go first; klend's would duplicate them.
    extraComputeBudget: 0,
    // A user LUT is a fast-follow; a LUT created in the setup ixs can't
    // compress the same message.
    initUserMetadata: { skipInitialization: false, skipLutCreation: true },
    referrer,
    currentLedgerInstant: loaded.instant,
  }
  const [first, second] = legs
  if (!second) {
    const single = {
      ...base,
      owner,
      amount: amount(first),
      reserveAddress: address(first.reserve),
    }
    switch (first.action) {
      case "deposit":
        return KaminoAction.buildDepositTxns(single)
      case "withdraw":
        return KaminoAction.buildWithdrawTxns(single)
      case "borrow":
        return KaminoAction.buildBorrowTxns(single)
      case "repay":
        return KaminoAction.buildRepayTxns({ ...single, payer: owner })
    }
  }
  if (first.action === "deposit") {
    return KaminoAction.buildDepositAndBorrowTxns({
      ...base,
      owner,
      depositAmount: amount(first),
      depositReserveAddress: address(first.reserve),
      borrowAmount: amount(second),
      borrowReserveAddress: address(second.reserve),
    })
  }
  return KaminoAction.buildRepayAndWithdrawTxns({
    ...base,
    payer: owner,
    repayAmount: amount(first),
    repayReserveAddress: address(first.reserve),
    withdrawAmount: amount(second),
    withdrawReserveAddress: address(second.reserve),
  })
}

function klendActionType(
  legs: readonly KaminoActionLeg[]
):
  | "deposit"
  | "withdraw"
  | "borrow"
  | "repay"
  | "depositAndBorrow"
  | "repayAndWithdraw" {
  if (legs.length === 2) {
    return legs[0].action === "deposit"
      ? "depositAndBorrow"
      : "repayAndWithdraw"
  }
  return legs[0].action
}

/** A leg's amount for klend's simulators: a max leg uses the obligation's current amount (L2). */
function simAmount(
  ref: KDecimal,
  leg: KaminoActionLeg,
  obligation: KaminoObligation | null
): KDecimal {
  if (leg.max && obligation) {
    const map =
      leg.action === "repay" ? obligation.borrows : obligation.deposits
    const position = map.get(address(leg.reserve))
    if (position) return position.amount
  }
  return decimalLike(ref, leg.amountAtomic)
}

function simulatedHealth(
  loaded: LoadedMarket,
  obligation: KaminoObligation | null,
  legs: readonly KaminoActionLeg[],
  ref: KDecimal
): bigint | null {
  const collateral = legs.find(
    (l) => l.action === "deposit" || l.action === "withdraw"
  )
  const debt = legs.find((l) => l.action === "borrow" || l.action === "repay")
  const params = {
    action: klendActionType(legs),
    market: loaded.market,
    currentLedgerInstant: loaded.instant,
    ...(collateral
      ? {
          amountCollateral: simAmount(ref, collateral, obligation),
          collateralReserveAddress: address(collateral.reserve),
        }
      : {}),
    ...(debt
      ? {
          amountDebt: simAmount(ref, debt, obligation),
          debtReserveAddress: address(debt.reserve),
        }
      : {}),
  }
  // A first action has no obligation for klend to simulate on (its
  // simulator needs the account's fixed slots); Cantle's own math covers it.
  if (!obligation) return null
  try {
    const result = obligation.getSimulatedObligationStats({
      ...params,
      reserves: loaded.market.reserves,
    })
    return healthFromStats(result.stats)
  } catch (err) {
    warnHourly(
      `simhf:${loaded.key}:${legsName(legs)}`,
      "kamino",
      `simulated obligation stats failed for ${legsName(legs)}:`,
      err
    )
    return null
  }
}

function klendLimits(
  loaded: LoadedMarket,
  obligation: KaminoObligation | null,
  legs: readonly KaminoActionLeg[],
  ref: KDecimal
): { maxBorrow: bigint | null; maxWithdraw: bigint | null } {
  if (!obligation) return { maxBorrow: null, maxWithdraw: null }
  const { market, instant } = loaded
  let maxBorrow: bigint | null = null
  let maxWithdraw: bigint | null = null
  const borrow = legs.find((l) => l.action === "borrow")
  const deposit = legs.find((l) => l.action === "deposit")
  const withdraw = legs.find((l) => l.action === "withdraw")
  const repay = legs.find((l) => l.action === "repay")
  try {
    if (borrow) {
      maxBorrow = nonNegative(
        deposit
          ? obligation.getMaxBorrowAmountV2WithDeposit(
              market,
              address(borrow.reserve),
              instant,
              undefined,
              decimalLike(ref, deposit.amountAtomic),
              address(deposit.reserve)
            )
          : obligation.getMaxBorrowAmountV2(
              market,
              address(borrow.reserve),
              instant
            )
      )
    }
    if (withdraw) {
      const result = repay
        ? obligation.getMaxWithdrawAmountWithRepay(
            market,
            address(withdraw.reserve),
            instant,
            repay.max
              ? decimalLike(ref, U64_MAX)
              : decimalLike(ref, repay.amountAtomic),
            address(repay.reserve)
          )
        : obligation.getMaxWithdrawAmount(
            market,
            address(withdraw.reserve),
            instant
          )
      maxWithdraw = nonNegative(result.maxWithdrawAmount)
    }
  } catch (err) {
    warnHourly(
      `limits:${loaded.key}:${legsName(legs)}`,
      "kamino",
      `klend limit helpers failed for ${legsName(legs)}:`,
      err
    )
  }
  return { maxBorrow, maxWithdraw }
}

/**
 * Builds a Kamino action on either market (design §10.2): deposit,
 * withdraw, borrow, repay, deposit+borrow, or repay+withdraw.
 *
 * @throws PriceUnavailableError when a leg's reserve or any reserve of the
 *   owner's obligation has no valid oracle price.
 * @throws TxTooLargeError `{ stepMode: true }` for a pair whose legs each
 *   fit alone, else `{ stepMode: false, venueUrl }`.
 */
export async function buildKaminoAction(
  args: KaminoActionArgs
): Promise<KaminoBuildOutput> {
  assertLegShape(args.legs)
  const deps: KaminoReadDeps = {
    rpcUrl: args.rpcUrl,
    meter: args.meter,
    route: args.route,
    fresh: true,
  }
  const loaded = await loadMarket(args.market, deps)
  const { market, instant, rpc } = loaded
  const ownerAddress = address(args.owner)
  const owner = createNoopSigner(ownerAddress)

  const legReserves: KaminoReserve[] = args.legs.map((l) => {
    const r = market.getReserveByAddress(address(l.reserve))
    if (!r) throw new Error(`reserve ${l.reserve} not in ${args.market}`)
    return r
  })

  const pda = await kaminoVanillaObligationPda(args.market, args.owner)
  const obligation = await KaminoObligation.load(market, address(pda), instant)

  // Oracle guard (§9.5, AC-5e.8): every touched reserve, and every reserve
  // of the obligation, must have a valid price.
  const touched = new Set<string>(args.legs.map((l) => l.reserve))
  if (obligation) {
    for (const r of obligation.deposits.keys()) touched.add(String(r))
    for (const r of obligation.borrows.keys()) touched.add(String(r))
  }
  const invalid = [...touched].filter((r) => {
    const reserve = market.getReserveByAddress(address(r))
    return !reserve || !reserve.hasValidOraclePrice()
  })
  if (invalid.length > 0) {
    for (const r of invalid) {
      warnHourly(`noprice:${r}`, "kamino", `no valid oracle price for ${r}`)
    }
    throw new PriceUnavailableError(invalid)
  }

  // Referrer (addendum M1): a stored UserMetadata wins; Cantle's referrer
  // is passed only to a first-time user and only when no state is missing.
  const [, userMetadata] = await market.getUserMetadata(ownerAddress)
  let referrerOpt: Option<Address> = none()
  let referrerUsed: string | null = null
  let effectiveReferrer: string | null = null
  if (userMetadata) {
    const stored = String(userMetadata.referrer)
    effectiveReferrer = stored === DEFAULT_PUBKEY ? null : stored
  } else if (args.referrer) {
    const missing = await referrerStateMissing(
      args.market,
      args.referrer,
      [...new Set(args.legs.map((l) => l.reserve))],
      deps
    )
    if (missing.length === 0) {
      referrerOpt = some(address(args.referrer))
      referrerUsed = args.referrer
      effectiveReferrer = args.referrer
    } else {
      for (const r of missing) {
        if (warnedReferrerReserves.has(r)) continue
        warnedReferrerReserves.add(r)
        logWarn("kamino", `referrer state missing for ${r}; referrer omitted`)
      }
    }
  }

  const ctx: BuildCtx = { loaded, owner, obligation }
  const action = await klendAction(ctx, args.legs, referrerOpt)
  const ixs = ixsOf(action)
  const feeIx = args.fee ? kitIx(args.fee) : null
  const setupInitsReferrerState = ixs.setupLabels.some((l) =>
    l.startsWith("InitReferrerTokenState")
  )
  const foreignReferrerInit =
    setupInitsReferrerState && effectiveReferrer !== args.referrer
  if (setupInitsReferrerState && !foreignReferrerInit) {
    warnHourly(
      `cantle-init:${args.market}`,
      "kamino",
      `user setup initialises Cantle's referrer state on ${args.market}; run referrer:init:build`
    )
  }

  const computeUnitLimit =
    args.computeUnitLimit ?? KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT
  const venueIxs = [
    ...ixs.setup,
    ...ixs.lending,
    ...(feeIx ? [feeIx] : []),
    ...ixs.cleanup,
  ]
  const priorityMicroLamports = await args.priority(
    kitWritableKeys(venueIxs).slice(0, MAX_PRIORITY_KEYS),
    computeUnitLimit
  )
  const cb = kitCbIxs(computeUnitLimit, priorityMicroLamports)

  const { value: latest } = await rpc.getLatestBlockhash().send()
  const lastValidBlockHeight = Number(latest.lastValidBlockHeight)
  const lutsFor = (extra: string[]) =>
    fetchLookupTables(rpc, [KAMINO_MARKETS[args.market].lut, ...extra])
  const luts = await lutsFor(ixs.luts)
  const compileWith =
    (tables: AddressesByLookupTableAddress) => (list: Instruction[]) =>
      compileKit(ownerAddress, latest, tables, list)

  const builder = `kamino:${legsName(args.legs)}`
  const plan = planTxs(ixs, feeIx, cb, compileWith(luts), legsName(args.legs))
  if (!plan.ok) {
    if (args.legs.length === 2) {
      const fits: boolean[] = []
      for (const leg of args.legs) {
        const alone = ixsOf(await klendAction(ctx, [leg], referrerOpt))
        const tables = await lutsFor(alone.luts)
        const legPlan = planTxs(
          alone,
          leg.action === "borrow" ? feeIx : null,
          cb,
          compileWith(tables),
          leg.action
        )
        fits.push(legPlan.ok)
      }
      if (fits.every(Boolean)) {
        throw new TxTooLargeError({
          stepMode: true,
          bytes: plan.bytes,
          builder,
        })
      }
    }
    throw new TxTooLargeError({
      stepMode: false,
      venueUrl: KAMINO_VENUE_URL,
      bytes: plan.bytes,
      builder,
    })
  }

  const txs: BuiltTransaction[] = plan.txs.map(({ tx, label }) => ({
    transaction: tx.transaction,
    blockhash: latest.blockhash,
    lastValidBlockHeight,
    protocol: "kamino",
    label,
  }))

  // Borrow APY before → after on one basis (§10.2, addendum L2).
  const ref = legReserves[0].getOracleMarketPrice()
  let borrowApyBefore: number | null = null
  let borrowApyAfter: number | null = null
  const rateIndex = args.legs.findIndex(
    (l) => l.action === "borrow" || l.action === "repay"
  )
  if (rateIndex >= 0) {
    const leg = args.legs[rateIndex]
    const r = legReserves[rateIndex]
    borrowApyBefore = r.totalBorrowAPY(instant)
    const amount = simAmount(ref, leg, obligation)
    borrowApyAfter = calculateAPYFromAPR(
      r.calcSimulatedBorrowAPR(
        amount,
        leg.action === "borrow" ? "borrow" : "repay",
        instant,
        0
      )
    )
  }

  const limits = klendLimits(loaded, obligation, args.legs, ref)
  const snapshot = obligation
    ? snapshotObligation(loaded, args.owner, obligation)
    : null

  return {
    txs,
    txBytes: plan.txs.map(({ tx }) => tx.bytes),
    borrowApyBefore,
    borrowApyAfter,
    sdkHealthBeforeBps: snapshot?.sdkHealthFactorBps ?? null,
    sdkHealthAfterBps: simulatedHealth(loaded, obligation, args.legs, ref),
    referrerUsed,
    effectiveReferrer,
    setupInitsReferrerState,
    foreignReferrerInit,
    klendMaxBorrowAtomic: limits.maxBorrow,
    klendMaxWithdrawAtomic: limits.maxWithdraw,
    obligation: snapshot,
    reserves: legReserves.map((r) =>
      snapshotReserve(
        loaded,
        r,
        kaminoReserveEntry(args.market, r.address)?.symbol ?? r.symbol
      )
    ),
    priorityMicroLamports,
    computeUnitLimit,
  }
}

/** Packs instructions into as few txs as fit, each behind its own CB ixs. */
function packTxs(
  ixs: Instruction[],
  cb: Instruction[],
  compile: (list: Instruction[]) => CompiledTx,
  builder: string
): CompiledTx[] {
  const out: CompiledTx[] = []
  let batch: Instruction[] = []
  let last: CompiledTx | null = null
  for (const ix of ixs) {
    const attempt = compile([...cb, ...batch, ix])
    if (attempt.bytes <= MAX_TX_BYTES) {
      batch.push(ix)
      last = attempt
      continue
    }
    if (batch.length === 0 || !last) {
      throw new TxTooLargeError({
        stepMode: false,
        bytes: attempt.bytes,
        builder,
      })
    }
    out.push(last)
    batch = [ix]
    last = compile([...cb, ix])
    if (last.bytes > MAX_TX_BYTES) {
      throw new TxTooLargeError({ stepMode: false, bytes: last.bytes, builder })
    }
  }
  if (last && batch.length > 0) out.push(last)
  return out
}

async function opsTxs(
  loaded: LoadedMarket,
  feePayer: string,
  ixs: Instruction[],
  luts: string[],
  cuLimit: number,
  priorityMicroLamports: bigint,
  label: string,
  pack: boolean
): Promise<BuiltTransaction[]> {
  const { rpc, key } = loaded
  const payer = address(feePayer)
  const tables = await fetchLookupTables(rpc, [
    KAMINO_MARKETS[key].lut,
    ...luts,
  ])
  const { value: latest } = await rpc.getLatestBlockhash().send()
  const cb = kitCbIxs(cuLimit, priorityMicroLamports)
  const compile = (list: Instruction[]) =>
    compileKit(payer, latest, tables, list)
  const compiled = pack
    ? packTxs(ixs, cb, compile, `kamino:${label}`)
    : [compile([...cb, ...ixs])]
  return compiled.map((tx) => {
    if (tx.bytes > MAX_TX_BYTES) {
      throw new TxTooLargeError({
        stepMode: false,
        bytes: tx.bytes,
        builder: `kamino:${label}`,
      })
    }
    return {
      transaction: tx.transaction,
      blockhash: latest.blockhash,
      lastValidBlockHeight: Number(latest.lastValidBlockHeight),
      protocol: "kamino" as const,
      label,
    }
  })
}

/**
 * Unsigned txs that create the referrer's missing `ReferrerTokenState`s for
 * `reserves` (ops only: `payer` is an ops wallet, never a user). Reserves
 * whose state exists are skipped; returns [] when none is missing.
 */
export async function buildKaminoReferrerInit(args: {
  referrer: string
  market: KaminoMarketKey
  reserves: readonly string[]
  payer: string
  rpcUrl: string
  priorityMicroLamports: bigint
  meter?: RpcMeter
  route?: string
}): Promise<BuiltTransaction[]> {
  const deps: KaminoReadDeps = {
    rpcUrl: args.rpcUrl,
    meter: args.meter,
    route: args.route,
    fresh: true,
  }
  const loaded = await loadMarket(args.market, deps)
  const missing = await referrerStateMissing(
    args.market,
    args.referrer,
    args.reserves,
    deps
  )
  if (missing.length === 0) return []
  const payer = createNoopSigner(address(args.payer))
  const ixs: Instruction[] = []
  for (const reserve of missing) {
    const state = await referrerTokenStatePda(
      address(args.referrer),
      address(reserve),
      PROGRAM_ID
    )
    ixs.push(
      initReferrerTokenState(
        {
          payer,
          lendingMarket: address(KAMINO_MARKETS[args.market].address),
          reserve: address(reserve),
          referrer: address(args.referrer),
          referrerTokenState: state,
          rent: address(SYSVAR_RENT),
          systemProgram: address(DEFAULT_PUBKEY),
        },
        undefined,
        PROGRAM_ID
      )
    )
  }
  return opsTxs(
    loaded,
    args.payer,
    ixs,
    [],
    REFERRER_INIT_CU_LIMIT,
    args.priorityMicroLamports,
    "referrer-init",
    true
  )
}

/**
 * Unsigned txs that withdraw the referrer's unclaimed fees, one per
 * registered reserve of `market` whose `ReferrerTokenState` exists. The
 * signer and fee payer is the referrer (the Squads vault in
 * CANTLE_TREASURY): the txs are for a Squads proposal, never sent here.
 */
export async function buildKaminoReferrerWithdraw(args: {
  referrer: string
  market: KaminoMarketKey
  rpcUrl: string
  priorityMicroLamports: bigint
  meter?: RpcMeter
  route?: string
}): Promise<BuiltTransaction[]> {
  const deps: KaminoReadDeps = {
    rpcUrl: args.rpcUrl,
    meter: args.meter,
    route: args.route,
    fresh: true,
  }
  const loaded = await loadMarket(args.market, deps)
  const reserves = KAMINO_MARKETS[args.market].reserves.map((r) => r.reserve)
  const missing = new Set(
    await referrerStateMissing(args.market, args.referrer, reserves, deps)
  )
  const owner = createNoopSigner(address(args.referrer))
  const out: BuiltTransaction[] = []
  for (const reserve of reserves) {
    if (missing.has(reserve)) continue
    const action = await KaminoAction.buildWithdrawReferrerFeeTxns({
      owner,
      reserveAddress: address(reserve),
      kaminoMarket: loaded.market,
      currentLedgerInstant: loaded.instant,
    })
    const ixs = [
      ...action.setupIxs,
      ...KaminoAction.actionToLendingIxs(action),
      ...action.postLendingIxs,
      ...action.cleanupIxs,
    ]
    out.push(
      ...(await opsTxs(
        loaded,
        args.referrer,
        ixs,
        [...action.luts],
        REFERRER_WITHDRAW_CU_LIMIT,
        args.priorityMicroLamports,
        `referrer-withdraw:${reserve}`,
        false
      ))
    )
  }
  return out
}
