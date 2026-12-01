import "server-only"

// LendingAdapter for Jupiter Lend (design §6, §9.4, §9.5): the xStock borrow
// vaults (77–80) and Earn (jlUSDC, jlUSDT), as the one `jupiter-lend`
// market.
//
// Vault prices: `priceScaled` is the operate price (sizing) and
// `liquidationPriceScaled` the liquidation price (health), both at
// Jupiter's 1e15 scale, collateral priced in the debt token. The debt leg
// (USDC) is therefore priced at exactly 1e15, so a vault's health factor is
// in Jupiter's own basis.
//
// Position discovery (§9.5, AC-5e.9): one `getParsedTokenAccountsByOwner`
// per token program per request gives the owner's NFT mints; a client hint
// is confirmed against them without RPC; a 5-minute server-side negative
// cache keyed by (owner, vault, NFT mint set) skips `getProgramAccounts`
// for vaults known to hold no position; no NFT mints means no
// `getProgramAccounts` at all.
import { healthFactorBps, toHealthLegs, toLimitLegs } from "@/lib/borrow/health"
import {
  availableToBorrowAtomic,
  maxWithdrawAtomic,
  PRICE_SCALE,
} from "@/lib/borrow/limit"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { netReceivedAtomic } from "@/lib/fees/origination"
import { fetchBorrowVaults } from "@/lib/jupiter/api.server"
import {
  buildVaultAction,
  fetchPositionState,
  findExistingNftId,
  findPositionNftIds,
  JUPITER_OPERATE_COMPUTE_UNIT_LIMIT,
  jupiterVenueFeeAtomic,
  parseLiveVault,
  positionMintFor,
  vaultById,
  XSTOCK_BORROW_VAULTS,
  type XStockBorrowVault,
} from "@/lib/jupiter/borrow"
import {
  buildEarnTx,
  JUPITER_EARN_COMPUTE_UNIT_LIMIT,
  readEarnMarkets,
  readEarnPosition,
} from "@/lib/jupiter/earn"
import {
  earnTokenByJlToken,
  JUPITER_EARN_TOKENS,
  type JupiterEarnToken,
} from "@/lib/jupiter/earn-tokens"
import { xstockByMint } from "@/lib/jupiter/xstocks"
import {
  cantleFee,
  serverPriority,
  simulateOrThrow,
} from "@/lib/markets/build.server"
import { marketsCache } from "@/lib/markets/cache.server"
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
  PositionHints,
  PositionLeg,
  TokenRef,
  TxPreview,
  VenuePosition,
} from "@/lib/markets/types"
import { readOwnerTokenAccounts } from "@/lib/solana/balances.server"
import { getServerConnection } from "@/lib/solana/connection.server"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import {
  TOKEN_PROGRAM_ID,
  USDC_DECIMALS,
  USDC_MINT,
} from "@/lib/solana/constants"
import { nftMintsOf } from "@/lib/solana/token-accounts"

const MARKET_ID = "jupiter-lend" as const
const ONE = 10n ** BigInt(PRICE_SCALE)
export const NEGATIVE_DISCOVERY_TTL_MS = 5 * 60 * 1000

const USDC_TOKEN: TokenRef = {
  symbol: "USDC",
  name: "USD Coin",
  mint: USDC_MINT,
  decimals: USDC_DECIMALS,
  tokenProgram: "token",
  logo: "/logos/usdc.png",
}

function collateralToken(vault: XStockBorrowVault): TokenRef {
  const x = xstockByMint(vault.collateralMint)
  return {
    symbol: vault.collateralSymbol,
    name: x?.name ?? vault.collateralSymbol,
    mint: vault.collateralMint,
    decimals: vault.collateralDecimals,
    tokenProgram: x?.tokenProgram ?? "token-2022",
    logo: x?.logo ?? null,
  }
}

function usdPriceScaled(price: number | null): bigint {
  if (price === null || !Number.isFinite(price) || price <= 0) return 0n
  // Display-grade API price → the shared scale; floored.
  return BigInt(Math.floor(price * 1e6)) * 10n ** BigInt(PRICE_SCALE - 6)
}

async function listJupiterMarkets(ctx: AdapterCtx): Promise<AssetMarket[]> {
  const connection = getServerConnection()
  const [rawVaults, earn] = await Promise.all([
    fetchBorrowVaults(),
    readEarnMarkets(connection),
  ])
  const rawById = new Map(rawVaults.map((v) => [v.id, v]))
  const usdcFeeOn =
    ctx.fees.borrowFeeBps > 0 &&
    ctx.fees.feeAtaFor(USDC_MINT, TOKEN_PROGRAM_ID) !== null

  const earnRows: AssetMarket[] = earn.map((e) => {
    const token: TokenRef = {
      symbol: e.token.symbol,
      name: e.token.name,
      mint: e.token.asset,
      decimals: e.token.decimals,
      tokenProgram: e.token.tokenProgram,
      logo: e.token.logo,
    }
    const price = usdPriceScaled(e.assetPriceUsd)
    return {
      id: assetId(MARKET_ID, e.token.jlToken),
      marketId: MARKET_ID,
      venue: "jupiter",
      venueLabel: "Jupiter Lend",
      kind: "jupiter-earn",
      ref: e.token.jlToken,
      group: "earn",
      token,
      debtToken: null,
      isXStock: false,
      kaminoOnly: false,
      priceScaled: price,
      liquidationPriceScaled: price,
      priceValid: true,
      debtPriceScaled: null,
      totalDepositsAtomic: e.totalAssetsAtomic,
      totalBorrowsAtomic: 0n,
      depositsUsd:
        (Number(e.totalAssetsAtomic) / 10 ** e.token.decimals) *
        (e.assetPriceUsd ?? 0),
      borrowsUsd: 0,
      maxLtvBps: 0n,
      liquidationThresholdBps: 0n,
      borrowFactorBps: 10_000n,
      depositApy: e.apy,
      borrowApy: null,
      canDeposit: true,
      canBorrow: false,
      depositCapRemainingAtomic: null,
      borrowCapRemainingAtomic: null,
      availableLiquidityAtomic: e.withdrawableAtomic,
      minimumBorrowAtomic: null,
      cantleBorrowFeeBps: 0,
      venueBorrowFeeBps: 0,
    }
  })

  const vaultRows: AssetMarket[] = []
  for (const vault of XSTOCK_BORROW_VAULTS) {
    const raw = rawById.get(vault.vaultId)
    if (!raw) {
      logWarn("jupiter", `vault ${vault.vaultId} missing from the vaults API`)
      continue
    }
    const live = parseLiveVault(raw)
    const token = collateralToken(vault)
    vaultRows.push({
      id: assetId(MARKET_ID, String(vault.vaultId)),
      marketId: MARKET_ID,
      venue: "jupiter",
      venueLabel: "Jupiter Lend",
      kind: "jupiter-vault",
      ref: String(vault.vaultId),
      group: "vaults",
      token,
      debtToken: USDC_TOKEN,
      isXStock: !!xstockByMint(vault.collateralMint),
      kaminoOnly: false,
      priceScaled: BigInt(live.oraclePriceOperateScaled),
      liquidationPriceScaled: BigInt(live.oraclePriceLiquidateScaled),
      priceValid: true,
      // The vault oracle prices collateral in USDC, so USDC is exactly 1.
      debtPriceScaled: ONE,
      totalDepositsAtomic: BigInt(raw.totalSupply ?? "0"),
      totalBorrowsAtomic: BigInt(raw.totalBorrow ?? "0"),
      depositsUsd: live.totalSuppliedUsd ?? 0,
      borrowsUsd: live.totalBorrowedUsd ?? 0,
      maxLtvBps: BigInt(live.collateralFactor) * 10n,
      liquidationThresholdBps: BigInt(live.liquidationThreshold) * 10n,
      borrowFactorBps: 10_000n,
      depositApy: live.supplyRateAnnual,
      borrowApy: live.borrowRateAnnual,
      canDeposit: true,
      canBorrow: true,
      depositCapRemainingAtomic: null,
      borrowCapRemainingAtomic: null,
      availableLiquidityAtomic: BigInt(live.borrowableAtomic),
      minimumBorrowAtomic: BigInt(live.minimumBorrowingAtomic),
      cantleBorrowFeeBps: usdcFeeOn ? ctx.fees.borrowFeeBps : 0,
      venueBorrowFeeBps: live.venueBorrowFeeBps,
    })
  }
  return [...earnRows, ...vaultRows]
}

// (owner, vault, NFT mint set) → when "no position here" was last seen.
const negativeDiscovery = new Map<string, number>()
const NEGATIVE_CACHE_MAX = 10_000

function negativeKey(owner: string, vaultId: number, mintsKey: string) {
  return `${owner}|${vaultId}|${mintsKey}`
}

function rememberNegative(key: string, at: number): void {
  if (negativeDiscovery.size >= NEGATIVE_CACHE_MAX) {
    const oldest = negativeDiscovery.keys().next().value
    if (oldest !== undefined) negativeDiscovery.delete(oldest)
  }
  negativeDiscovery.set(key, at)
}

function vaultPosition(
  vault: XStockBorrowVault,
  row: AssetMarket | undefined,
  nftId: number,
  collateralAtomic: bigint,
  debtAtomic: bigint,
  ctx: AdapterCtx
): VenuePosition {
  const id = assetId(MARKET_ID, String(vault.vaultId))
  const operate = row?.priceScaled ?? 0n
  const liquidate = row?.liquidationPriceScaled ?? operate
  const deposit: PositionLeg = {
    assetId: id,
    registered: true,
    token: collateralToken(vault),
    amountAtomic: collateralAtomic,
    priceScaled: operate,
    liquidationPriceScaled: liquidate,
    priceValid: row !== undefined,
    weightBps:
      row?.liquidationThresholdBps ?? BigInt(vault.liquidationThreshold) * 10n,
    maxLtvBps: row?.maxLtvBps ?? BigInt(vault.collateralFactor) * 10n,
  }
  const borrows: PositionLeg[] =
    debtAtomic > 0n
      ? [
          {
            assetId: id,
            registered: true,
            token: USDC_TOKEN,
            amountAtomic: debtAtomic,
            priceScaled: ONE,
            liquidationPriceScaled: ONE,
            priceValid: true,
            weightBps: 10_000n,
            maxLtvBps: 0n,
          },
        ]
      : []
  const health = toHealthLegs({ deposits: [deposit], borrows })
  const handle = `vault:${vault.vaultId}:nft:${nftId}`
  return {
    id: `${MARKET_ID}:${handle}`,
    marketId: MARKET_ID,
    venue: "jupiter",
    venueLabel: "Jupiter Lend",
    handle,
    deposits: [deposit],
    borrows,
    healthFactorBps: healthFactorBps(health.deposits, health.borrows),
    hasUnregisteredLegs: false,
    netValueUsd:
      (Number(collateralAtomic) / 10 ** vault.collateralDecimals) *
        (Number(operate) / Number(ONE)) -
      Number(debtAtomic) / 10 ** vault.borrowDecimals,
    restricted: ctx.xstockRestricted,
  }
}

async function jupiterPositions(
  owner: string,
  ctx: AdapterCtx,
  hints: PositionHints | undefined
): Promise<MarketPositionsResult> {
  const connection = getServerConnection()
  const [accounts, markets] = await Promise.all([
    readOwnerTokenAccounts(owner, connection),
    marketsCache.get(MARKET_ID, () => listJupiterMarkets(ctx)),
  ])
  const nftMints = nftMintsOf(accounts)
  const mintsKey = [...nftMints].sort().join(",")
  const rowByRef = new Map(markets.map((m) => [m.ref, m]))
  const now = Date.now()

  const jupiterNftIds: Record<string, number> = {}
  const idsByVault = new Map<number, number[]>()
  const toDiscover: XStockBorrowVault[] = []
  for (const vault of XSTOCK_BORROW_VAULTS) {
    const hint = hints?.jupiterNftIds?.[vault.vaultId]
    if (hint !== undefined && hint > 0 && nftMints.size > 0) {
      const mint = await positionMintFor(vault.vaultId, hint, owner)
      if (nftMints.has(mint)) {
        idsByVault.set(vault.vaultId, [hint])
        continue
      }
    }
    if (nftMints.size === 0) {
      jupiterNftIds[vault.vaultId] = 0
      continue
    }
    const seen = negativeDiscovery.get(
      negativeKey(owner, vault.vaultId, mintsKey)
    )
    if (seen !== undefined && now - seen < NEGATIVE_DISCOVERY_TTL_MS) {
      jupiterNftIds[vault.vaultId] = 0
      continue
    }
    toDiscover.push(vault)
  }

  const found = await findPositionNftIds(
    owner,
    toDiscover,
    nftMints,
    connection,
    process.env.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL || null
  )
  for (const vault of toDiscover) {
    const ids = found[vault.vaultId] ?? []
    if (ids.length === 0) {
      rememberNegative(negativeKey(owner, vault.vaultId, mintsKey), now)
      jupiterNftIds[vault.vaultId] = 0
    } else {
      idsByVault.set(vault.vaultId, ids)
    }
  }

  const positions: VenuePosition[] = []
  for (const vault of XSTOCK_BORROW_VAULTS) {
    const ids = idsByVault.get(vault.vaultId)
    if (!ids) continue
    const states = await Promise.all(
      ids.map((id) => fetchPositionState(vault, id, connection))
    )
    const sorted = [...ids].sort((a, b) => b - a)
    let chosen: number | null = null
    for (let i = 0; i < states.length; i++) {
      const state = states[i]
      if (!state) continue
      const collateral = BigInt(state.collateralAtomic.toString())
      const debt = BigInt(state.debtAtomic.toString())
      if (collateral === 0n && debt === 0n) continue
      if (chosen === null || ids[i] > chosen) chosen = ids[i]
      positions.push(
        vaultPosition(
          vault,
          rowByRef.get(String(vault.vaultId)),
          ids[i],
          collateral,
          debt,
          ctx
        )
      )
    }
    // The id a repeat borrow should reuse: the newest live position, else the
    // newest (empty) one, so no rent is paid for a fresh NFT.
    jupiterNftIds[vault.vaultId] = chosen ?? sorted[0]
  }

  const earnAmounts = await Promise.all(
    JUPITER_EARN_TOKENS.map((t) => readEarnPosition(owner, t, connection))
  )
  JUPITER_EARN_TOKENS.forEach((t, i) => {
    const amount = earnAmounts[i]
    if (amount <= 0n) return
    const row = rowByRef.get(t.jlToken)
    const price = row?.priceScaled ?? 0n
    const handle = `earn:${t.jlToken}`
    positions.push({
      id: `${MARKET_ID}:${handle}`,
      marketId: MARKET_ID,
      venue: "jupiter",
      venueLabel: "Jupiter Lend",
      handle,
      deposits: [
        {
          assetId: assetId(MARKET_ID, t.jlToken),
          registered: true,
          token: {
            symbol: t.symbol,
            name: t.name,
            mint: t.asset,
            decimals: t.decimals,
            tokenProgram: t.tokenProgram,
            logo: t.logo,
          },
          amountAtomic: amount,
          priceScaled: price,
          liquidationPriceScaled: price,
          priceValid: true,
          weightBps: 0n,
          maxLtvBps: 0n,
        },
      ],
      borrows: [],
      healthFactorBps: null,
      hasUnregisteredLegs: false,
      netValueUsd:
        (Number(amount) / 10 ** t.decimals) * (Number(price) / Number(ONE)),
      restricted: false,
    })
  })

  return { positions, jupiterNftIds }
}

export const jupiterAdapter: ServerLendingAdapter = {
  venue: "jupiter",
  marketIds: [MARKET_ID],

  async listMarkets(marketId, ctx) {
    if (marketId !== MARKET_ID) {
      throw new Error(`jupiter adapter does not serve ${marketId}`)
    }
    return listJupiterMarkets(ctx)
  },

  async listMarketPositions(marketId, owner, ctx, hints) {
    if (marketId !== MARKET_ID) {
      throw new Error(`jupiter adapter does not serve ${marketId}`)
    }
    return jupiterPositions(owner, ctx, hints)
  },

  async listPositions(owner, ctx, hints) {
    return (await jupiterPositions(owner, ctx, hints)).positions
  },

  async build(req, ctx) {
    if (req.marketId !== MARKET_ID) throw new ApiError("invalid_request", 400)
    const legs = [req.primary, ...(req.secondary ? [req.secondary] : [])]
    const refs = legs.map((l) => parseAssetId(l.assetId)?.ref ?? "")
    if (refs.some((r) => r !== refs[0])) {
      throw new ApiError("invalid_request", 400)
    }
    const vault = /^\d{1,3}$/.test(refs[0])
      ? vaultById(Number(refs[0]))
      : undefined
    if (vault) return buildVault(vault, req, legs, ctx)
    const token = earnTokenByJlToken(refs[0])
    if (token && legs.length === 1) {
      const leg = legs[0]
      if (leg.action === "deposit" || leg.action === "withdraw") {
        return buildEarn(token, req.owner, { ...leg, action: leg.action }, ctx)
      }
    }
    throw new ApiError("invalid_request", 400)
  },
}

function vaultLegs(
  vault: XStockBorrowVault,
  row: Pick<
    AssetMarket,
    | "priceScaled"
    | "liquidationPriceScaled"
    | "maxLtvBps"
    | "liquidationThresholdBps"
  >,
  collateralAtomic: bigint,
  debtAtomic: bigint
): { deposit: PositionLeg; debt: PositionLeg } {
  const id = assetId(MARKET_ID, String(vault.vaultId))
  return {
    deposit: {
      assetId: id,
      registered: true,
      token: collateralToken(vault),
      amountAtomic: collateralAtomic,
      priceScaled: row.priceScaled,
      liquidationPriceScaled: row.liquidationPriceScaled,
      priceValid: true,
      weightBps: row.liquidationThresholdBps,
      maxLtvBps: row.maxLtvBps,
    },
    debt: {
      assetId: id,
      registered: true,
      token: USDC_TOKEN,
      amountAtomic: debtAtomic,
      priceScaled: ONE,
      liquidationPriceScaled: ONE,
      priceValid: true,
      weightBps: 10_000n,
      maxLtvBps: 0n,
    },
  }
}

async function buildVault(
  vault: XStockBorrowVault,
  req: BuildRequest,
  legs: ActionLeg[],
  ctx: AdapterCtx
): Promise<BuildResult> {
  const connection = getServerConnection()
  // Fresh vault read (sizing uses the operate price, §11.3).
  const raw = (await fetchBorrowVaults()).find((v) => v.id === vault.vaultId)
  if (!raw) throw new ApiError("venue_error", 502)
  const live = parseLiveVault(raw)
  const row = {
    priceScaled: BigInt(live.oraclePriceOperateScaled),
    liquidationPriceScaled: BigInt(live.oraclePriceLiquidateScaled),
    maxLtvBps: BigInt(live.collateralFactor) * 10n,
    liquidationThresholdBps: BigInt(live.liquidationThreshold) * 10n,
  }

  const nftId = await findExistingNftId(
    req.owner,
    vault,
    connection,
    process.env.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL || null
  )
  const state = nftId
    ? await fetchPositionState(vault, nftId, connection)
    : null
  const collateral = state ? BigInt(state.collateralAtomic.toString()) : 0n
  const debt = state ? BigInt(state.debtAtomic.toString()) : 0n
  const hasPosition = collateral > 0n || debt > 0n
  const positionId = nftId ?? 0
  if (
    legs.some((l) => l.action === "withdraw" || l.action === "repay") &&
    !hasPosition
  ) {
    throw new ApiError("no_position", 422)
  }

  const borrow = legs.find((l) => l.action === "borrow")
  const venueFee = borrow
    ? jupiterVenueFeeAtomic(borrow.amountAtomic, live.venueBorrowFeeBps)
    : 0n
  const base = vaultLegs(vault, row, collateral, debt)
  const changes = legs.map((l) => ({
    action: l.action,
    template:
      l.action === "deposit" || l.action === "withdraw"
        ? base.deposit
        : base.debt,
    amountAtomic: l.amountAtomic + (l.action === "borrow" ? venueFee : 0n),
    max: l.max,
  }))
  const beforeLegs = {
    deposits: collateral > 0n ? [base.deposit] : [],
    borrows: debt > 0n ? [base.debt] : [],
  }
  const after = legsAfter(beforeLegs.deposits, beforeLegs.borrows, changes)

  // §7.3 limits.
  if (borrow) {
    const minimum = BigInt(live.minimumBorrowingAtomic)
    if (borrow.amountAtomic < minimum) {
      throw new ApiError("below_minimum", 422)
    }
    const deposited = after.deposits[0]?.amountAtomic ?? 0n
    const available = availableToBorrowAtomic({
      pools: [
        {
          atomic: deposited,
          decimals: vault.collateralDecimals,
          priceScaled: row.priceScaled,
          ltvBps: row.maxLtvBps,
        },
      ],
      borrowDecimals: vault.borrowDecimals,
      debtAtomic: debt,
      liquidityAtomic: BigInt(live.borrowableAtomic),
    })
    if (borrow.amountAtomic + venueFee > available) {
      throw new ApiError("exceeds_limit", 422)
    }
  }
  const withdraw = legs.find((l) => l.action === "withdraw")
  if (withdraw) {
    const repay = legs.find((l) => l.action === "repay")
    const afterRepay = repay
      ? legsAfter(beforeLegs.deposits, beforeLegs.borrows, [
          changes[legs.indexOf(repay)],
        ])
      : beforeLegs
    const limit = toLimitLegs(afterRepay)
    const requested = withdraw.max ? collateral : withdraw.amountAtomic
    const max =
      afterRepay.borrows.length === 0
        ? collateral
        : maxWithdrawAtomic(0, limit.deposits, limit.borrows)
    if (requested > max) throw new ApiError("exceeds_limit", 422)
  }

  const fee = borrow
    ? cantleFee({
        fees: ctx.fees,
        owner: req.owner,
        mint: USDC_MINT,
        tokenProgram: TOKEN_PROGRAM_ID,
        decimals: USDC_DECIMALS,
        symbol: "USDC",
        borrowAtomic: borrow.amountAtomic,
      })
    : { ix: null, line: null, feeAtomic: 0n }

  const built = await buildVaultAction({
    vaultId: vault.vaultId,
    owner: req.owner,
    legs: legs.map((l) => ({
      action: l.action,
      amountAtomic: l.amountAtomic,
      max: l.max,
    })),
    positionId,
    feeIx: fee.ix,
    connection,
    priority: serverPriority(),
  })
  const tx: BuiltTransaction = {
    transaction: built.transaction,
    blockhash: built.blockhash,
    lastValidBlockHeight: built.lastValidBlockHeight,
    protocol: "jupiter",
    label: built.label,
  }
  const sim = await simulateOrThrow([tx], req.owner, ctx.route)
  const networkFee = networkFeeLamports(
    built.priorityMicroLamports,
    JUPITER_OPERATE_COMPUTE_UNIT_LIMIT
  )
  const rent = rentLamports(sim.ownerLamportsDelta, networkFee, 0n)
  const liq = liquidationAfter(after, base.deposit.assetId)
  const preview: TxPreview = {
    lines: previewLines({
      origination: fee.line,
      venueFee: venueFeeLine({
        venue: "Jupiter Lend",
        amountAtomic: venueFee,
        bps: live.venueBorrowFeeBps,
        mint: USDC_MINT,
        decimals: USDC_DECIMALS,
      }),
      networkFeeLamports: networkFee,
      rent:
        rent === null
          ? null
          : {
              lamports: rent,
              label: rentLabel({
                complete: sim.complete,
                referralAccount: false,
                refundable: positionId === 0 ? false : null,
              }),
            },
    }),
    healthBeforeBps: oursHealth(beforeLegs),
    healthAfterBps: oursHealth(after),
    liquidationPriceAfterScaled: liq.priceScaled,
    liquidationPriceAssetId: liq.assetId,
    borrowApyBefore: null,
    borrowApyAfter: null,
    netReceivedAtomic: borrow
      ? netReceivedAtomic(borrow.amountAtomic, fee.feeAtomic)
      : null,
    simulation: {
      ok: sim.ok,
      unitsConsumed: sim.unitsConsumed,
      error: sim.error,
      complete: sim.complete,
    },
    txBytes: [built.bytes],
  }
  return {
    txs: [tx],
    preview,
    ...(positionId === 0 ? { jupiterNftId: built.nftId } : {}),
  }
}

async function buildEarn(
  token: JupiterEarnToken,
  owner: string,
  leg: ActionLeg & { action: "deposit" | "withdraw" },
  ctx: AdapterCtx
): Promise<BuildResult> {
  const connection = getServerConnection()
  if (leg.action === "withdraw") {
    const [markets, position] = await Promise.all([
      readEarnMarkets(connection),
      readEarnPosition(owner, token, connection),
    ])
    if (position <= 0n) throw new ApiError("no_position", 422)
    const requested = leg.max ? position : leg.amountAtomic
    if (requested > position) throw new ApiError("exceeds_limit", 422)
    const m = markets.find((e) => e.token.jlToken === token.jlToken)
    if (m && requested > m.withdrawableAtomic) {
      throw new ApiError("insufficient_liquidity", 422)
    }
  }
  const built = await buildEarnTx({
    owner,
    token,
    action: leg.action,
    amountAtomic: leg.amountAtomic,
    max: leg.max,
    connection,
    priority: serverPriority(),
  })
  const sim = await simulateOrThrow([built.tx], owner, ctx.route)
  const networkFee = networkFeeLamports(
    built.priorityMicroLamports,
    JUPITER_EARN_COMPUTE_UNIT_LIMIT
  )
  const rent = rentLamports(sim.ownerLamportsDelta, networkFee, 0n)
  return {
    txs: [built.tx],
    preview: {
      lines: previewLines({
        origination: null,
        venueFee: null,
        networkFeeLamports: networkFee,
        rent:
          rent === null
            ? null
            : {
                lamports: rent,
                label: rentLabel({
                  complete: sim.complete,
                  referralAccount: false,
                  refundable: null,
                }),
              },
      }),
      healthBeforeBps: null,
      healthAfterBps: null,
      liquidationPriceAfterScaled: null,
      liquidationPriceAssetId: null,
      borrowApyBefore: null,
      borrowApyAfter: null,
      netReceivedAtomic: null,
      simulation: {
        ok: sim.ok,
        unitsConsumed: sim.unitsConsumed,
        error: sim.error,
        complete: sim.complete,
      },
      txBytes: [built.bytes],
    },
  }
}
