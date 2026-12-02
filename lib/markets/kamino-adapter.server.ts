import "server-only"

// LendingAdapter for the two Kamino markets (design §6, §9.5). Reads go
// through lib/kamino/sdk.ts, the only klend importer; this module maps its
// plain snapshots onto the shared market and position contracts.
import {
  healthFactorBps,
  kaminoPositionHealth,
  lowerHealth,
  toHealthLegs,
  toLimitLegs,
} from "@/lib/borrow/health"
import { availableToBorrowAtomic, maxWithdrawAtomic } from "@/lib/borrow/limit"
import { serverEnv } from "@/lib/env/server"
import { ApiError } from "@/lib/errors/messages"
import { netReceivedAtomic } from "@/lib/fees/origination"
import { isKaminoOnly, xstockByMint } from "@/lib/jupiter/xstocks"
import { kaminoReserveEntry, type KaminoMarketKey } from "@/lib/kamino/reserves"
import {
  buildKaminoAction,
  logKaminoHfMismatch,
  readKaminoMarket,
  readKaminoObligation,
  type KaminoBuildOutput,
  type KaminoLegSnapshot,
  type KaminoReadDeps,
  type KaminoReserveSnapshot,
} from "@/lib/kamino/sdk"
import {
  cantleFee,
  serverPriority,
  simulateOrThrow,
  type CantleFee,
} from "@/lib/markets/build.server"
import { assetId, parseAssetId } from "@/lib/markets/ids"
import {
  legsAfter,
  liquidationAfter,
  networkFeeLamports,
  oursHealth,
  previewLines,
  rentLabel,
  rentLamports,
  venueFeeLine,
} from "@/lib/markets/preview"
import type {
  MarketPositionsResult,
  ServerLendingAdapter,
} from "@/lib/markets/registry.server"
import type {
  ActionLeg,
  AdapterCtx,
  AssetMarket,
  BuildRequest,
  BuildResult,
  MarketId,
  PositionLeg,
  TokenRef,
  TxPreview,
  VenuePosition,
} from "@/lib/markets/types"
import { tokenProgramId } from "@/lib/solana/ata"
import {
  getServerMeter,
  getServerRpcRoute,
} from "@/lib/solana/connection.server"

const KAMINO_MARKET_IDS = ["kamino-xstocks", "kamino-main"] as const

function isKaminoMarket(id: MarketId): id is KaminoMarketKey {
  return id === "kamino-xstocks" || id === "kamino-main"
}

function readDeps(): KaminoReadDeps {
  return {
    rpcUrl: serverEnv.SOLANA_RPC_URL,
    meter: getServerMeter(),
    route: getServerRpcRoute,
  }
}

function remaining(limit: bigint, used: bigint): bigint {
  return limit > used ? limit - used : 0n
}

function toAssetMarket(
  marketId: KaminoMarketKey,
  s: KaminoReserveSnapshot,
  ctx: AdapterCtx
): AssetMarket {
  const entry = kaminoReserveEntry(marketId, s.reserve)
  const token: TokenRef = {
    symbol: entry?.symbol ?? s.symbol,
    name: entry?.name ?? s.symbol,
    mint: s.mint,
    decimals: s.decimals,
    tokenProgram: s.tokenProgram,
    logo: entry?.logo ?? null,
  }
  const x = xstockByMint(s.mint)
  const active = s.status === 0
  const borrowable = s.borrowLimitAtomic > 0n
  const feeOn =
    borrowable &&
    ctx.fees.borrowFeeBps > 0 &&
    ctx.fees.feeAtaFor(s.mint, tokenProgramId(s.tokenProgram)) !== null
  return {
    id: assetId(marketId, s.reserve),
    marketId,
    venue: "kamino",
    venueLabel: "Kamino",
    kind: "kamino-reserve",
    ref: s.reserve,
    group: entry?.group ?? "main",
    token,
    debtToken: token,
    isXStock: !!x,
    kaminoOnly: x ? isKaminoOnly(x) : false,
    priceScaled: s.priceScaled,
    liquidationPriceScaled: s.priceScaled,
    priceValid: s.priceValid,
    debtPriceScaled: s.priceScaled,
    totalDepositsAtomic: s.totalSupplyAtomic,
    totalBorrowsAtomic: s.totalBorrowsAtomic,
    depositsUsd: s.depositsUsd,
    borrowsUsd: s.borrowsUsd,
    maxLtvBps: s.maxLtvBps,
    liquidationThresholdBps: s.liquidationThresholdBps,
    borrowFactorBps: s.borrowFactorBps,
    depositApy: s.depositApy,
    borrowApy: borrowable ? s.borrowApy : null,
    canDeposit: s.priceValid && active,
    canBorrow: s.priceValid && active && borrowable,
    depositCapRemainingAtomic: remaining(
      s.depositLimitAtomic,
      s.totalSupplyAtomic
    ),
    borrowCapRemainingAtomic: borrowable
      ? remaining(s.borrowLimitAtomic, s.totalBorrowsAtomic)
      : 0n,
    availableLiquidityAtomic: s.borrowableAtomic,
    minimumBorrowAtomic: null,
    cantleBorrowFeeBps: feeOn ? ctx.fees.borrowFeeBps : 0,
    venueBorrowFeeBps: s.venueBorrowFeeBps,
  }
}

function toLeg(
  marketId: KaminoMarketKey,
  l: KaminoLegSnapshot,
  side: "deposit" | "borrow"
): PositionLeg {
  const entry = kaminoReserveEntry(marketId, l.reserve)
  return {
    assetId: assetId(marketId, l.reserve),
    registered: l.registered,
    token: {
      symbol: l.symbol,
      name: entry?.name ?? l.symbol,
      mint: l.mint,
      decimals: l.decimals,
      tokenProgram: l.tokenProgram,
      logo: entry?.logo ?? null,
    },
    amountAtomic: l.amountAtomic,
    // Kamino values limits and health at the same oracle price (§9.5).
    priceScaled: l.priceScaled,
    liquidationPriceScaled: l.priceScaled,
    priceValid: l.priceValid,
    weightBps:
      side === "deposit" ? l.liquidationThresholdBps : l.borrowFactorBps,
    maxLtvBps: side === "deposit" ? l.maxLtvBps : 0n,
  }
}

async function marketPositions(
  marketId: KaminoMarketKey,
  owner: string,
  ctx: AdapterCtx
): Promise<VenuePosition[]> {
  const snap = await readKaminoObligation(marketId, owner, readDeps())
  if (!snap) return []
  const deposits = snap.deposits.map((l) => toLeg(marketId, l, "deposit"))
  const borrows = snap.borrows.map((l) => toLeg(marketId, l, "borrow"))
  if (deposits.length === 0 && borrows.length === 0) return []
  const legs = [...deposits, ...borrows]
  const health = toHealthLegs({ deposits, borrows })
  const ours = healthFactorBps(health.deposits, health.borrows)
  const allPricesValid = legs.every((l) => l.priceValid)
  if (allPricesValid) {
    logKaminoHfMismatch(
      marketId,
      snap.obligation,
      ours,
      snap.sdkHealthFactorBps
    )
  }
  return [
    {
      id: `${marketId}:${snap.obligation}`,
      marketId,
      venue: "kamino",
      venueLabel: "Kamino",
      handle: snap.obligation,
      deposits,
      borrows,
      healthFactorBps: kaminoPositionHealth(
        ours,
        snap.sdkHealthFactorBps,
        allPricesValid
      ),
      hasUnregisteredLegs: legs.some((l) => !l.registered),
      netValueUsd: snap.netValueUsd,
      restricted:
        ctx.xstockRestricted &&
        (marketId === "kamino-xstocks" ||
          legs.some((l) => !!xstockByMint(l.token.mint))),
    },
  ]
}

export const kaminoAdapter: ServerLendingAdapter = {
  venue: "kamino",
  marketIds: KAMINO_MARKET_IDS,

  async listMarkets(marketId, ctx) {
    if (!isKaminoMarket(marketId)) {
      throw new Error(`kamino adapter does not serve ${marketId}`)
    }
    const snapshots = await readKaminoMarket(marketId, readDeps())
    return snapshots.map((s) => toAssetMarket(marketId, s, ctx))
  },

  async listMarketPositions(
    marketId,
    owner,
    ctx
  ): Promise<MarketPositionsResult> {
    if (!isKaminoMarket(marketId)) {
      throw new Error(`kamino adapter does not serve ${marketId}`)
    }
    return { positions: await marketPositions(marketId, owner, ctx) }
  },

  async listPositions(owner, ctx) {
    const results = await Promise.all(
      KAMINO_MARKET_IDS.map((id) => marketPositions(id, owner, ctx))
    )
    return results.flat()
  },

  async build(req, ctx) {
    if (!isKaminoMarket(req.marketId)) {
      throw new ApiError("invalid_request", 400)
    }
    return buildKamino(req.marketId, req, ctx)
  },
}

const WSOL_MINT = "So11111111111111111111111111111111111111112"

/** A position leg for a reserve the obligation does not hold yet. */
function templateLeg(
  marketId: KaminoMarketKey,
  s: KaminoReserveSnapshot,
  side: "deposit" | "borrow"
): PositionLeg {
  const entry = kaminoReserveEntry(marketId, s.reserve)
  return {
    assetId: assetId(marketId, s.reserve),
    registered: true,
    token: {
      symbol: entry?.symbol ?? s.symbol,
      name: entry?.name ?? s.symbol,
      mint: s.mint,
      decimals: s.decimals,
      tokenProgram: s.tokenProgram,
      logo: entry?.logo ?? null,
    },
    amountAtomic: 0n,
    priceScaled: s.priceScaled,
    liquidationPriceScaled: s.priceScaled,
    priceValid: s.priceValid,
    weightBps:
      side === "deposit" ? s.liquidationThresholdBps : s.borrowFactorBps,
    maxLtvBps: side === "deposit" ? s.maxLtvBps : 0n,
  }
}

function minBig(a: bigint, b: bigint | null): bigint {
  return b !== null && b < a ? b : a
}

function venueFeeAtomic(borrowAtomic: bigint, bps: number): bigint {
  if (bps <= 0 || borrowAtomic <= 0n) return 0n
  return (borrowAtomic * BigInt(bps) + 9_999n) / 10_000n
}

/** §7.3 limits on fresh reads; the borrow and withdraw ceilings are the lower of Cantle's and klend's. */
function checkKaminoLimits(
  legs: readonly ActionLeg[],
  reserves: readonly KaminoReserveSnapshot[],
  deposits: readonly PositionLeg[],
  borrows: readonly PositionLeg[],
  templates: readonly PositionLeg[],
  out: KaminoBuildOutput
): void {
  legs.forEach((leg, i) => {
    const s = reserves[i]
    if (leg.action === "deposit") {
      if (
        leg.amountAtomic > remaining(s.depositLimitAtomic, s.totalSupplyAtomic)
      ) {
        throw new ApiError("cap_reached", 422)
      }
    }
    if (leg.action === "borrow") {
      // A paired deposit counts toward the borrow power.
      const pairDeposit = legs.find((l) => l.action === "deposit")
      const after = pairDeposit
        ? legsAfter(deposits, borrows, [
            {
              action: "deposit",
              template: templates[legs.indexOf(pairDeposit)],
              amountAtomic: pairDeposit.amountAtomic,
              max: false,
            },
          ])
        : { deposits: [...deposits], borrows: [...borrows] }
      const limit = toLimitLegs(after)
      const ours = availableToBorrowAtomic({
        pools: limit.deposits.map((d) => ({
          atomic: d.amountAtomic,
          decimals: d.decimals,
          priceScaled: d.priceScaled,
          ltvBps: d.weightBps,
        })),
        borrowDecimals: s.decimals,
        debtAtomic: 0n,
        borrowFactorBps: s.borrowFactorBps,
        debtPriceScaled: s.priceScaled,
        debtLegs: limit.borrows,
        borrowCapRemainingAtomic: remaining(
          s.borrowLimitAtomic,
          s.totalBorrowsAtomic
        ),
        liquidityAtomic: s.borrowableAtomic,
      })
      if (leg.amountAtomic > minBig(ours, out.klendMaxBorrowAtomic)) {
        throw new ApiError("exceeds_limit", 422)
      }
    }
    if (leg.action === "withdraw") {
      const pairRepay = legs.find((l) => l.action === "repay")
      const after = pairRepay
        ? legsAfter(deposits, borrows, [
            {
              action: "repay",
              template: templates[legs.indexOf(pairRepay)],
              amountAtomic: pairRepay.amountAtomic,
              max: pairRepay.max,
            },
          ])
        : { deposits: [...deposits], borrows: [...borrows] }
      const index = after.deposits.findIndex(
        (d) => d.assetId === templates[i].assetId
      )
      if (index < 0) throw new ApiError("no_position", 422)
      const limit = toLimitLegs(after)
      const deposited = after.deposits[index].amountAtomic
      const requested = leg.max ? deposited : leg.amountAtomic
      // A full withdraw with no debt left is always allowed (klend's helper
      // can round a hair below the deposit).
      if (leg.max && after.borrows.length === 0) return
      const ours = maxWithdrawAtomic(index, limit.deposits, limit.borrows)
      if (requested > minBig(ours, out.klendMaxWithdrawAtomic)) {
        throw new ApiError("exceeds_limit", 422)
      }
    }
  })
}

async function buildKamino(
  marketId: KaminoMarketKey,
  req: BuildRequest,
  ctx: AdapterCtx
): Promise<BuildResult> {
  const legs = [req.primary, ...(req.secondary ? [req.secondary] : [])]
  const entries = legs.map((l) => {
    const parsed = parseAssetId(l.assetId)
    const entry =
      parsed && parsed.marketId === marketId
        ? kaminoReserveEntry(marketId, parsed.ref)
        : undefined
    if (!entry) throw new ApiError("invalid_request", 400)
    return entry
  })

  // The fee mint's decimals and token program come from the 20 s market
  // read; the build itself reloads the market fresh.
  const cached = await readKaminoMarket(marketId, readDeps())
  const borrowIndex = legs.findIndex((l) => l.action === "borrow")
  let fee: CantleFee = { ix: null, line: null, feeAtomic: 0n }
  if (borrowIndex >= 0) {
    const s = cached.find((r) => r.reserve === entries[borrowIndex].reserve)
    if (!s) throw new ApiError("venue_error", 502)
    fee = cantleFee({
      fees: ctx.fees,
      owner: req.owner,
      mint: s.mint,
      tokenProgram: tokenProgramId(s.tokenProgram),
      decimals: s.decimals,
      symbol: s.symbol,
      borrowAtomic: legs[borrowIndex].amountAtomic,
    })
  }

  const out = await buildKaminoAction({
    market: marketId,
    owner: req.owner,
    legs: legs.map((l, i) => ({
      action: l.action,
      reserve: entries[i].reserve,
      amountAtomic: l.amountAtomic,
      max: l.max,
    })),
    referrer: ctx.referrer,
    fee: fee.ix,
    rpcUrl: serverEnv.SOLANA_RPC_URL,
    meter: getServerMeter(),
    route: getServerRpcRoute,
    priority: serverPriority(),
  })

  const deposits = (out.obligation?.deposits ?? []).map((l) =>
    toLeg(marketId, l, "deposit")
  )
  const borrows = (out.obligation?.borrows ?? []).map((l) =>
    toLeg(marketId, l, "borrow")
  )
  const templates = legs.map((l, i) =>
    templateLeg(
      marketId,
      out.reserves[i],
      l.action === "deposit" || l.action === "withdraw" ? "deposit" : "borrow"
    )
  )
  checkKaminoLimits(legs, out.reserves, deposits, borrows, templates, out)

  const sim = await simulateOrThrow(out.txs, req.owner, ctx.route)

  // Health before → after: the lower of ours and klend's (§11.4).
  const venueFees = legs.map((l, i) =>
    l.action === "borrow"
      ? venueFeeAtomic(l.amountAtomic, out.reserves[i].venueBorrowFeeBps)
      : 0n
  )
  const after = legsAfter(
    deposits,
    borrows,
    legs.map((l, i) => ({
      action: l.action,
      template: templates[i],
      amountAtomic: l.amountAtomic + venueFees[i],
      max: l.max,
    }))
  )
  const touchedCollateral = legs.findIndex(
    (l) => l.action === "deposit" || l.action === "withdraw"
  )
  const liq = liquidationAfter(
    after,
    touchedCollateral >= 0 ? templates[touchedCollateral].assetId : null
  )

  const networkFees = out.txs.map(() =>
    networkFeeLamports(out.priorityMicroLamports, out.computeUnitLimit)
  )
  let solSpent = 0n
  if (out.txs.length === 1) {
    legs.forEach((l, i) => {
      if (out.reserves[i].mint !== WSOL_MINT) return
      if (l.action === "deposit") solSpent += l.amountAtomic
      if (l.action === "repay") {
        solSpent += l.max
          ? (borrows.find((b) => b.assetId === templates[i].assetId)
              ?.amountAtomic ?? 0n)
          : l.amountAtomic
      }
    })
  }
  const rent = rentLamports(sim.ownerLamportsDelta, networkFees[0], solSpent)
  const venueIndex = venueFees.findIndex((v) => v > 0n)
  const preview: TxPreview = {
    lines: previewLines({
      origination: fee.line,
      venueFee:
        venueIndex >= 0
          ? venueFeeLine({
              venue: "Kamino",
              amountAtomic: venueFees[venueIndex],
              bps: out.reserves[venueIndex].venueBorrowFeeBps,
              mint: out.reserves[venueIndex].mint,
              decimals: out.reserves[venueIndex].decimals,
            })
          : null,
      networkFeeLamports: networkFees.reduce((a, b) => a + b, 0n),
      rent:
        rent === null
          ? null
          : {
              lamports: rent,
              label: rentLabel({
                complete: sim.complete,
                referralAccount: out.foreignReferrerInit,
                refundable: null,
              }),
            },
    }),
    healthBeforeBps: lowerHealth(
      oursHealth({ deposits, borrows }),
      out.sdkHealthBeforeBps
    ),
    healthAfterBps: lowerHealth(oursHealth(after), out.sdkHealthAfterBps),
    liquidationPriceAfterScaled: liq.priceScaled,
    liquidationPriceAssetId: liq.assetId,
    borrowApyBefore: out.borrowApyBefore,
    borrowApyAfter: out.borrowApyAfter,
    netReceivedAtomic:
      borrowIndex >= 0
        ? netReceivedAtomic(legs[borrowIndex].amountAtomic, fee.feeAtomic)
        : null,
    simulation: {
      ok: sim.ok,
      unitsConsumed: sim.unitsConsumed,
      error: sim.error,
      complete: sim.complete,
    },
    txBytes: out.txBytes,
  }
  return { txs: out.txs, preview }
}
