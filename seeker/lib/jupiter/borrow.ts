import BN from "bn.js"
import bs58 from "bs58"
import { Connection, PublicKey } from "@solana/web3.js"

import { numberToAtomicString } from "@/lib/decimal"
import { logWarn } from "@/lib/errors/redact"
import type { NeutralIx } from "@/lib/fees/transfer"
import { composeV0 } from "@/lib/solana/compose"
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_DECIMALS,
  USDC_MINT,
} from "@/lib/solana/constants"
import { getProgramAccountsWithFallback } from "@/lib/solana/program-accounts"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

const JUPITER_LEND_PROGRAM_ID = new PublicKey(
  "jupr81YtYssSyPt8jbnGuiWon5f6x9TcDEFxYe3Bdzi"
)
// Anchor discriminator for the `position` account type from the IDL.
const POSITION_DISCRIMINATOR = new Uint8Array([
  170, 188, 143, 228, 122, 64, 247, 208,
])

// Cantle only ever operates on Jupiter Lend's main market.
const JUPITER_MARKET = "main" as const

// xStock → USDC vaults that exist on mainnet today. JupUSD pairs (81-84) are out of scope for v1.
// Source: https://api.jup.ag/lend/v1/borrow/vaults (verified 2026-05-21).
export interface XStockBorrowVault {
  vaultId: number
  collateralSymbol: "TSLAx" | "SPYx" | "QQQx" | "NVDAx"
  collateralMint: string
  collateralDecimals: number
  borrowSymbol: "USDC"
  borrowMint: string
  borrowDecimals: number
  // PDA of the on-chain VaultState account. Used to read cached exchange prices.
  vaultStateAddress: string
  // Tenths of a percent: 800 means 80%.
  collateralFactor: number
  liquidationThreshold: number
  liquidationMaxLimit: number
}

const COLLATERAL_DECIMALS = 8 // xStocks are 8-decimal Token-2022

export const XSTOCK_BORROW_VAULTS: readonly XStockBorrowVault[] = [
  {
    vaultId: 77,
    collateralSymbol: "TSLAx",
    collateralMint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    collateralDecimals: COLLATERAL_DECIMALS,
    borrowSymbol: "USDC",
    borrowMint: USDC_MINT,
    borrowDecimals: USDC_DECIMALS,
    vaultStateAddress: "Hs4oBSGMJqAEKnKrwmhcaznNJJMnuwsurgbYeCX25oZP",
    collateralFactor: 650,
    liquidationThreshold: 750,
    liquidationMaxLimit: 900,
  },
  {
    vaultId: 78,
    collateralSymbol: "SPYx",
    collateralMint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
    collateralDecimals: COLLATERAL_DECIMALS,
    borrowSymbol: "USDC",
    borrowMint: USDC_MINT,
    borrowDecimals: USDC_DECIMALS,
    vaultStateAddress: "2tTCSrD9NhHUqiNXpu2xrvhHeo3hXLfCrkEjDA2xkq4Y",
    collateralFactor: 750,
    liquidationThreshold: 850,
    liquidationMaxLimit: 900,
  },
  {
    vaultId: 79,
    collateralSymbol: "QQQx",
    collateralMint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
    collateralDecimals: COLLATERAL_DECIMALS,
    borrowSymbol: "USDC",
    borrowMint: USDC_MINT,
    borrowDecimals: USDC_DECIMALS,
    vaultStateAddress: "BdETSYbU13DVcTVYR9AG7ghEhSjbqbk5uZz7nRZ5gRLZ",
    collateralFactor: 750,
    liquidationThreshold: 850,
    liquidationMaxLimit: 900,
  },
  {
    vaultId: 80,
    collateralSymbol: "NVDAx",
    collateralMint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
    collateralDecimals: COLLATERAL_DECIMALS,
    borrowSymbol: "USDC",
    borrowMint: USDC_MINT,
    borrowDecimals: USDC_DECIMALS,
    vaultStateAddress: "8GmQKSaHvjuYpEDPNXsDJQGud8jWr6J19Rcro7Ve5SUB",
    collateralFactor: 650,
    liquidationThreshold: 750,
    liquidationMaxLimit: 900,
  },
] as const

export function vaultByCollateralMint(
  collateralMint: string
): XStockBorrowVault | undefined {
  return XSTOCK_BORROW_VAULTS.find((v) => v.collateralMint === collateralMint)
}

export function vaultById(vaultId: number): XStockBorrowVault | undefined {
  return XSTOCK_BORROW_VAULTS.find((v) => v.vaultId === vaultId)
}

// Live vault state from Jupiter's public endpoint. We only surface what the UI uses.
export interface LiveVaultState {
  vaultId: number
  // Oracle price in USD, decimal. Same conversion for operate vs liquidate is fine for display.
  oraclePriceUsd: number
  // Annualised borrow APY, decimal (0.05 = 5%). This is the compounded rate,
  // matching what Jupiter's own UI shows — not the nominal APR the API returns.
  borrowRateAnnual: number
  // How much can still be borrowed from this vault, in atomic units of the borrow token.
  borrowableAtomic: string
  // The same figure in USD. This is the hard ceiling on any borrow from this
  // vault regardless of how much collateral is posted, so it gates the form as
  // well as the catalog's liquidity column.
  borrowableUsd: number | null
  // Total collateral supplied to this vault, in USD — the market's size. Null if
  // the upstream payload lacks the price/supply fields to compute it.
  totalSuppliedUsd: number | null
  // Total debt drawn from this vault, in USD. Null if the payload lacks the
  // borrow-token price/total needed to compute it.
  totalBorrowedUsd: number | null

  // ── Live risk parameters, for sizing a borrow ────────────────────────────
  //
  // These are the figures the protocol enforces, published per vault. The
  // registry in this file snapshots collateralFactor and liquidationThreshold
  // too; those are for rendering a market that has not been read yet. Anything
  // that sizes a transaction uses these.

  // Max LTV, per mille (650 = 65%).
  collateralFactor: number
  // Liquidation threshold, per mille (750 = 75%).
  liquidationThreshold: number
  // Oracle price for OPERATIONS, at Jupiter's own 1e15 scale, as an exact
  // string. The protocol marks borrows and withdrawals at this price and
  // liquidations at `oraclePriceLiquidate`, which is separately configured.
  // They are often equal -- both were, on every xStock vault on 2026-09-22 --
  // which is what makes reading the wrong one easy to miss and hard to catch.
  oraclePriceOperateScaled: string
  // Smallest borrow the vault accepts, in atomic units of the borrow token.
  // About $1.02 on the xStock vaults. A draw below it reverts, so a form that
  // offers one is offering a failure.
  minimumBorrowingAtomic: string
  // Oracle price for LIQUIDATIONS, same 1e15 scale. Health factor and
  // liquidation price use it (design §9.4, §11); sizing never does. Falls
  // back to the operate price, then the plain price, when absent.
  oraclePriceLiquidateScaled: string
  // Venue borrow fee in bps, parsed from `borrowFee` (design §9.4). The unit
  // (bps) and its effect (added to debt) are UNVERIFIED for a non-zero value
  // (§28 U22); check:jupiter fails while any registered vault is above 0.
  venueBorrowFeeBps: number
  // Collateral supply APY on the same expm1 basis (0 on the xStock vaults).
  supplyRateAnnual: number
}

const warnedBorrowFee = new Set<number>()

/**
 * `borrowFee` → bps: `^\d{1,5}$` parsed as an integer, absent → 0, anything
 * else → 0 plus one warning per vault per process.
 */
export function parseBorrowFeeBps(
  raw: string | undefined,
  vaultId: number
): number {
  if (raw === undefined || raw === null) return 0
  if (/^\d{1,5}$/.test(raw)) return Number(raw)
  if (!warnedBorrowFee.has(vaultId)) {
    warnedBorrowFee.add(vaultId)
    logWarn("jupiter", `unparseable borrowFee for vault ${vaultId}`)
  }
  return 0
}

export interface RawVault {
  id: number
  oraclePrice: string
  // Separately configured marks for operations and for liquidation. See
  // LiveVaultState.oraclePriceOperateScaled.
  oraclePriceOperate?: string
  oraclePriceLiquidate?: string
  // Per mille, both of them.
  collateralFactor?: string
  liquidationThreshold?: string
  // Atomic units of the borrow token.
  minimumBorrowing?: string
  borrowRate: string
  // Nominal bps, like borrowRate.
  supplyRate?: string
  // Venue borrow fee, a decimal string ("0" on vaults 77–80, 2026-10-30).
  borrowFee?: string
  borrowable: string
  // Total collateral (supply token) deposited, in atomic units.
  totalSupply?: string
  // Total debt drawn, in atomic units of the borrow token.
  totalBorrow?: string
  // Supply (collateral) token metadata. `price` is USD per whole token.
  supplyToken?: { decimals?: number; price?: string }
  // Borrow token metadata, same shape as supplyToken.
  borrowToken?: { decimals?: number; price?: string }
}

export function parseLiveVault(raw: RawVault): LiveVaultState {
  // Jupiter returns oraclePrice scaled 1e15 for xStock vaults. Divide and trust the
  // float for display purposes only — never use this for tx math.
  const oraclePriceUsd = Number(raw.oraclePrice) / 1e15
  // borrowRate is the nominal annual rate in basis points (e.g. "418" = 4.18%).
  // Jupiter's UI displays the *compounded* APY, so convert with e^r - 1 to match
  // it. Verified against their app: supplyRate 3.00% renders as 3.05%
  // (e^0.03 - 1) and 2.00% as 2.02% (e^0.02 - 1). Per-second compounding in
  // Fluid is numerically identical to the continuous limit at these rates.
  const borrowRateAnnual = Math.expm1(Number(raw.borrowRate) / 10_000)
  // Market size: total collateral supplied, valued at the supply token's price.
  const supplyDecimals = raw.supplyToken?.decimals ?? 8
  const supplyPrice = raw.supplyToken?.price
    ? Number(raw.supplyToken.price)
    : null
  const totalSuppliedUsd =
    supplyPrice != null && raw.totalSupply != null
      ? (Number(raw.totalSupply) / 10 ** supplyDecimals) * supplyPrice
      : null
  const borrowDecimals = raw.borrowToken?.decimals ?? 6
  const borrowPrice = raw.borrowToken?.price
    ? Number(raw.borrowToken.price)
    : null
  const totalBorrowedUsd =
    borrowPrice != null && raw.totalBorrow != null
      ? (Number(raw.totalBorrow) / 10 ** borrowDecimals) * borrowPrice
      : null
  // Drawable liquidity. Jupiter's `borrowable` is already the min of the vault's
  // borrow-limit headroom and what the shared liquidity layer can actually pay
  // out, so it can legitimately exceed this vault's own collateral.
  const borrowableUsd =
    borrowPrice != null && raw.borrowable != null
      ? (Number(raw.borrowable) / 10 ** borrowDecimals) * borrowPrice
      : null
  // Risk parameters, live. The registry entry is the fallback for a payload
  // that predates these fields, not the source: it is a snapshot, and sizing a
  // borrow against a snapshot is how a quote and the chain come to disagree.
  const registry = XSTOCK_BORROW_VAULTS.find((v) => v.vaultId === raw.id)
  return {
    vaultId: raw.id,
    oraclePriceUsd,
    borrowRateAnnual,
    borrowableAtomic: raw.borrowable,
    borrowableUsd,
    totalSuppliedUsd,
    totalBorrowedUsd,
    collateralFactor:
      raw.collateralFactor != null
        ? Number(raw.collateralFactor)
        : (registry?.collateralFactor ?? 0),
    liquidationThreshold:
      raw.liquidationThreshold != null
        ? Number(raw.liquidationThreshold)
        : (registry?.liquidationThreshold ?? 0),
    // Falls back to the plain `oraclePrice`, which is what every caller read
    // before the distinction existed.
    oraclePriceOperateScaled: raw.oraclePriceOperate ?? raw.oraclePrice,
    minimumBorrowingAtomic: raw.minimumBorrowing ?? "0",
    oraclePriceLiquidateScaled:
      raw.oraclePriceLiquidate ?? raw.oraclePriceOperate ?? raw.oraclePrice,
    venueBorrowFeeBps: parseBorrowFeeBps(raw.borrowFee, raw.id),
    supplyRateAnnual: Math.expm1(Number(raw.supplyRate ?? "0") / 10_000),
  }
}

// Convert a UI float to a BN of base units, BN-typed for the SDK.
export function toAtomicBN(amount: number, decimals: number): BN {
  return new BN(numberToAtomicString(amount, decimals))
}

// Display only: BN of base units back to a float.
export function fromAtomicBN(amount: BN, decimals: number): number {
  const s = amount.toString().padStart(decimals + 1, "0")
  const whole = s.slice(0, s.length - decimals)
  const frac = s.slice(s.length - decimals)
  return Number(`${whole}.${frac}`)
}

// Returns the SDK's `MAX_REPAY_AMOUNT` and `MAX_WITHDRAW_AMOUNT` sentinels for
// use as debt/collateral deltas when closing a position fully. Dynamic import
// keeps Anchor out of the SSR bundle.
export async function getMaxSentinels(): Promise<{
  maxRepay: BN
  maxWithdraw: BN
}> {
  const { MAX_REPAY_AMOUNT, MAX_WITHDRAW_AMOUNT } =
    await import("@jup-ag/lend/borrow")
  return { maxRepay: MAX_REPAY_AMOUNT, maxWithdraw: MAX_WITHDRAW_AMOUNT }
}

/** Compute-unit limit for an operate tx (design §10.3). */
export const JUPITER_OPERATE_COMPUTE_UNIT_LIMIT = 400_000
/** Where a position too large for one tx is managed instead (§10.3). */
export const JUPITER_LEND_VENUE_URL = "https://jup.ag/lend"

// Build an operate transaction (deposit/borrow/repay/withdraw) and return it as
// base64 ready to sign. positionId=0 means "create new position + first op in one tx".
// Pass negative BN amounts to withdraw / repay, or the SDK sentinels for max.
export interface BuildOperateArgs {
  vaultId: number
  positionId: number
  collateralDeltaAtomic: BN
  debtDeltaAtomic: BN
  signerAddress: string
  connection: Connection
  // Fixed priority fee, micro-lamports per compute unit (the dev spike).
  // Callers clamp it with `clampPriorityFee` from lib/solana/priority-fee.ts.
  priorityMicroLamports?: bigint
  // Resolves the price once the instructions exist (design §10.1 rule 2);
  // wins over `priorityMicroLamports`. Receives every writable key; slice
  // to 32 for the estimator.
  priority?: (
    writableKeys: string[],
    computeUnitLimit: number
  ) => Promise<bigint>
  computeUnitLimit: number
  // The Cantle origination fee transfer, appended after the SDK ixs so it
  // shares the borrow's tx (design §10.1 rule 6).
  feeIx?: NeutralIx
  // Step name carried on the BuiltTransaction. Defaults to "operate".
  label?: string
}

export interface BuildOperateResult extends BuiltTransaction {
  protocol: "jupiter"
  label: string
  // If positionId was 0, this is the newly-created position NFT id.
  nftId: number
  // Serialized size, ≤ MAX_TX_BYTES.
  bytes: number
  priorityMicroLamports: bigint
}

/**
 * @throws TxTooLargeError `{ stepMode: false, venueUrl: jup.ag/lend }` when
 *   the operate tx is over 1232 bytes (a pair builder decides on step mode).
 */
export async function buildOperateTx({
  vaultId,
  positionId,
  collateralDeltaAtomic,
  debtDeltaAtomic,
  signerAddress,
  connection,
  priorityMicroLamports,
  priority,
  computeUnitLimit,
  feeIx,
  label = "operate",
}: BuildOperateArgs): Promise<BuildOperateResult> {
  // Dynamic import keeps the SDK out of the SSR bundle and avoids hydrating
  // anchor's `Buffer` dependency on the server.
  const { getOperateIx } = await import("@jup-ag/lend/borrow")

  const signer = new PublicKey(signerAddress)
  const { ixs, addressLookupTableAccounts, nftId } = await getOperateIx({
    vaultId,
    positionId,
    colAmount: collateralDeltaAtomic,
    debtAmount: debtDeltaAtomic,
    connection,
    signer,
    market: JUPITER_MARKET,
    // 0.3.0 defaults this to false. A first-time borrower may not hold a USDC
    // token account yet; the SDK only emits create-ATA ixs for missing ones.
    includeATASetup: true,
  })
  if (!ixs?.length) {
    throw new Error("Jupiter Lend SDK returned no instructions")
  }
  if (priority === undefined && priorityMicroLamports === undefined) {
    throw new Error("buildOperateTx needs priority or priorityMicroLamports")
  }

  // Compute-budget ixs first (added by composeV0), then the SDK ixs, then
  // the Cantle fee.
  const composed = await composeV0({
    owner: signerAddress,
    ixs: [...ixs, ...(feeIx ? [feeIx] : [])],
    cuLimit: computeUnitLimit,
    priority: priority ?? (priorityMicroLamports as bigint),
    luts: addressLookupTableAccounts ?? [],
    connection,
    builder: "jupiter:operate",
    venueUrl: JUPITER_LEND_VENUE_URL,
    protocol: "jupiter",
    label,
  })
  return {
    ...composed.tx,
    protocol: "jupiter",
    label,
    nftId,
    bytes: composed.bytes,
    priorityMicroLamports: composed.priorityMicroLamports,
  }
}

/**
 * The venue borrow fee Jupiter adds to the debt: ceil(borrow × bps / 10_000)
 * (design §10.3). 0n when bps ≤ 0 or the borrow is ≤ 0.
 */
export function jupiterVenueFeeAtomic(
  borrowAtomic: bigint,
  bps: number
): bigint {
  if (!Number.isSafeInteger(bps) || bps <= 0 || borrowAtomic <= 0n) return 0n
  return (borrowAtomic * BigInt(bps) + 9_999n) / 10_000n
}

export interface VaultLeg {
  action: "deposit" | "withdraw" | "borrow" | "repay"
  amountAtomic: bigint
  max: boolean
}

/**
 * Signed deltas for one operate (design §10.3 table). A max withdraw or
 * repay uses the SDK's sentinel; a pair is (deposit, borrow) or (repay,
 * withdraw).
 */
export async function operateDeltas(
  legs: readonly VaultLeg[]
): Promise<{ collateral: BN; debt: BN }> {
  const { maxRepay, maxWithdraw } = await getMaxSentinels()
  let collateral = new BN(0)
  let debt = new BN(0)
  for (const leg of legs) {
    const amount = new BN(leg.amountAtomic.toString())
    switch (leg.action) {
      case "deposit":
        collateral = amount
        break
      case "withdraw":
        collateral = leg.max ? maxWithdraw : amount.neg()
        break
      case "borrow":
        debt = amount
        break
      case "repay":
        debt = leg.max ? maxRepay : amount.neg()
        break
    }
  }
  return { collateral, debt }
}

export interface VaultActionArgs {
  vaultId: number
  owner: string
  legs: readonly VaultLeg[]
  /** The owner's position NFT id, or 0 to open one (deposit / deposit+borrow only). */
  positionId: number
  feeIx: NeutralIx | null
  connection: Connection
  priority: (
    writableKeys: string[],
    computeUnitLimit: number
  ) => Promise<bigint>
}

/**
 * One operate tx for a vault action (design §10.3). A pair over 1232 bytes
 * is re-built leg by leg: when each fits alone it throws
 * `TxTooLargeError({ stepMode: true })`, else `stepMode: false` with the
 * Jupiter Lend link.
 */
export async function buildVaultAction(
  args: VaultActionArgs
): Promise<BuildOperateResult> {
  const shape = args.legs.map((l) => l.action).join("+")
  if (
    args.legs.length === 0 ||
    args.legs.length > 2 ||
    (args.legs.length === 2 &&
      shape !== "deposit+borrow" &&
      shape !== "repay+withdraw")
  ) {
    throw new Error(`unsupported vault leg shape ${shape}`)
  }
  if (args.positionId === 0 && args.legs[0].action !== "deposit") {
    throw new Error("a new vault position must start with a deposit")
  }
  const build = async (legs: readonly VaultLeg[], withFee: boolean) => {
    const { collateral, debt } = await operateDeltas(legs)
    return buildOperateTx({
      vaultId: args.vaultId,
      positionId: args.positionId,
      collateralDeltaAtomic: collateral,
      debtDeltaAtomic: debt,
      signerAddress: args.owner,
      connection: args.connection,
      priority: args.priority,
      computeUnitLimit: JUPITER_OPERATE_COMPUTE_UNIT_LIMIT,
      ...(withFee && args.feeIx ? { feeIx: args.feeIx } : {}),
    })
  }
  try {
    return await build(args.legs, true)
  } catch (err) {
    if (!(err instanceof TxTooLargeError) || args.legs.length < 2) throw err
    const fits: boolean[] = []
    for (const leg of args.legs) {
      try {
        await build([leg], leg.action === "borrow")
        fits.push(true)
      } catch (legErr) {
        if (!(legErr instanceof TxTooLargeError)) throw legErr
        fits.push(false)
      }
    }
    throw new TxTooLargeError({
      stepMode: fits.every(Boolean),
      ...(fits.every(Boolean) ? {} : { venueUrl: JUPITER_LEND_VENUE_URL }),
      bytes: err.bytes,
      builder: `jupiter:${shape}`,
    })
  }
}

// Read the on-chain state of a known position. The caller tracks (vaultId -> nftId)
// in localStorage; v1 doesn't scan the wallet's NFTs to discover prior positions.
// Returned amounts are in real mint-atomic units (collateral in collateralDecimals,
// debt in borrowDecimals).
export interface UserPositionState {
  nftId: number
  collateralAtomic: BN
  debtAtomic: BN
  isLiquidated: boolean
}

const EXCHANGE_PRICES_PRECISION = new BN(10).pow(new BN(12))
// Jupiter Lend normalizes every asset to a 9-decimal protocol-internal precision
// regardless of mint decimals. Convert protocol units -> mint-atomic by dividing
// by 10^(PROTOCOL_PRECISION - mintDecimals).
const PROTOCOL_PRECISION = 9

// VaultState account uses `repr: { kind: "c", packed: true }` (bytemuck).
// After the 8-byte Anchor discriminator, fields are packed without padding:
//   vaultId u16          | 8..10
//   branchLiquidated u8  | 10..11
//   topmostTick i32      | 11..15
//   currentBranchId u32  | 15..19
//   totalBranchId u32    | 19..23
//   totalSupply u64      | 23..31
//   totalBorrow u64      | 31..39
//   totalPositions u32   | 39..43
//   absorbedDebtAmount u128   | 43..59
//   absorbedColAmount u128    | 59..75
//   absorbedDustDebt u64      | 75..83
//   liquiditySupplyExchangePrice u64 | 83..91
//   liquidityBorrowExchangePrice u64 | 91..99
//   vaultSupplyExchangePrice u64     | 99..107
//   vaultBorrowExchangePrice u64     | 107..115
const VAULT_SUPPLY_EX_PRICE_OFFSET = 99
const VAULT_BORROW_EX_PRICE_OFFSET = 107

function readU64LE(buf: Uint8Array, offset: number): BN {
  // BN constructor takes "le" endianness and a byte-array slice.
  return new BN(buf.subarray(offset, offset + 8), "le")
}

export async function fetchVaultExchangePrices(
  vault: XStockBorrowVault,
  connection: Connection
): Promise<{ supplyExPrice: BN; borrowExPrice: BN }> {
  const info = await connection.getAccountInfo(
    new PublicKey(vault.vaultStateAddress)
  )
  if (!info) {
    throw new Error(`VaultState ${vault.vaultStateAddress} not found`)
  }
  const data = info.data
  return {
    supplyExPrice: readU64LE(data, VAULT_SUPPLY_EX_PRICE_OFFSET),
    borrowExPrice: readU64LE(data, VAULT_BORROW_EX_PRICE_OFFSET),
  }
}

// Where a bound position-NFT id is remembered per (wallet, vault). Shared so the
// borrow card and the account-wide summary read the same binding instead of each
// paying for a full on-chain NFT scan.
export function positionNftStorageKey(
  walletAddress: string,
  vaultId: number
): string {
  return `seeker:borrow:${walletAddress}:${vaultId}`
}

export function readStoredNftId(
  walletAddress: string,
  vaultId: number
): number | null {
  if (typeof window === "undefined") return null
  const raw = localStorage.getItem(
    positionNftStorageKey(walletAddress, vaultId)
  )
  if (!raw) return null
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

function u16LE(value: number): Uint8Array {
  const bytes = new Uint8Array(2)
  new DataView(bytes.buffer).setUint16(0, value, true)
  return bytes
}

// Scan the wallet's NFTs for an existing Jupiter Lend position-NFT in this
// vault. Used to auto-recover after localStorage is cleared so the next borrow
// reuses the existing NFT instead of paying rent for a new one.
//
// That rent is 0.004446 SOL: the position record, the NFT mint and the token
// account holding it, measured on live mainnet accounts in vault 77 on
// 2026-09-05 and priced at today's rent.
//
// Strategy: one getProgramAccounts call to enumerate Position accounts in this
// vault, cross-reference each `positionMint` with the user's NFT mints.
//
// `fallbackUrl` is passed straight to getProgramAccountsWithFallback; callers
// pass `clientEnv.NEXT_PUBLIC_SOLANA_RPC_FALLBACK_URL` or nothing.
export async function findExistingNftId(
  walletAddress: string,
  vault: XStockBorrowVault,
  connection: Connection,
  fallbackUrl?: string | null
): Promise<number | null> {
  const owner = new PublicKey(walletAddress)

  // 1. Build a set of NFT-like mints the user owns (both legacy SPL and Token-2022).
  const userMints = new Set<string>()
  for (const programId of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
    const accounts = await connection.getParsedTokenAccountsByOwner(owner, {
      programId: new PublicKey(programId),
    })
    for (const acc of accounts.value) {
      const info = acc.account.data.parsed?.info as
        | {
            mint: string
            tokenAmount: { uiAmount: number | null; decimals: number }
          }
        | undefined
      if (
        info &&
        info.tokenAmount.uiAmount === 1 &&
        info.tokenAmount.decimals === 0
      ) {
        userMints.add(info.mint)
      }
    }
  }

  // 2–3. Every position NFT the user owns in this vault.
  const found = await findPositionNftIds(
    walletAddress,
    [vault],
    userMints,
    connection,
    fallbackUrl
  )
  const candidateNftIds = found[vault.vaultId] ?? []
  if (candidateNftIds.length === 0) return null
  if (candidateNftIds.length === 1) return candidateNftIds[0]

  // Multiple position NFTs in this vault: pick the one that actually holds a
  // balance. Read each on-chain and prefer a non-empty position; if several are
  // non-empty, prefer the highest (most recently created) nftId; if all are
  // empty, return the highest so the next borrow reuses it (no extra rent).
  const sorted = [...candidateNftIds].sort((a, b) => b - a)
  let firstNonEmpty: number | null = null
  for (const nftId of sorted) {
    try {
      const state = await fetchPositionState(vault, nftId, connection)
      if (state && (state.collateralAtomic.gtn(0) || state.debtAtomic.gtn(0))) {
        firstNonEmpty = nftId
        break
      }
    } catch {
      // Treat an unreadable candidate as empty and keep scanning.
    }
  }
  return firstNonEmpty ?? sorted[0]
}

/**
 * Every position NFT id `owner` holds in each of `vaults` (design §9.5).
 * `nftMints` are the owner's mints with amount 1 and 0 decimals, read once
 * per request by the caller. With `nftMints` empty it returns `{}` and makes
 * no RPC call; otherwise one `getProgramAccounts` per vault enumerates the
 * vault's Position accounts and keeps those whose `positionMint` the owner
 * holds. A user can hold several NFTs in one vault (closing a position only
 * zeroes it), so every match is returned, not the first.
 */
export async function findPositionNftIds(
  owner: string,
  vaults: readonly XStockBorrowVault[],
  nftMints: ReadonlySet<string>,
  connection: Connection,
  fallbackUrl?: string | null
): Promise<Record<number, number[]>> {
  void owner // ownership is the NFT mint; the owner names the caller's scope
  const out: Record<number, number[]> = {}
  if (nftMints.size === 0 || vaults.length === 0) return out
  for (const vault of vaults) {
    const positions = await getProgramAccountsWithFallback(
      connection,
      JUPITER_LEND_PROGRAM_ID,
      {
        filters: [
          {
            memcmp: { offset: 0, bytes: bs58.encode(POSITION_DISCRIMINATOR) },
          },
          { memcmp: { offset: 8, bytes: bs58.encode(u16LE(vault.vaultId)) } },
        ],
      },
      fallbackUrl
    )
    // Position layout (from IDL, packed): 8 disc + 2 vaultId + 4 nftId + 32 positionMint.
    const ids: number[] = []
    for (const { account } of positions) {
      const data = account.data
      if (data.length < 14 + 32) continue
      const positionMint = new PublicKey(data.subarray(14, 14 + 32)).toBase58()
      if (!nftMints.has(positionMint)) continue
      // nftId is u32 LE at offset 10.
      ids.push(
        new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(
          10,
          true
        )
      )
    }
    out[vault.vaultId] = ids
  }
  return out
}

/**
 * The position NFT mint of `(vaultId, nftId)`: a PDA, derived without RPC.
 * Confirms a client hint (`jnft=<vault>:<id>`) against the owner's NFT mints.
 */
export async function positionMintFor(
  vaultId: number,
  nftId: number,
  owner: string
): Promise<string> {
  const { getInitPositionContext } = await import("@jup-ag/lend/borrow")
  return getInitPositionContext(
    vaultId,
    nftId,
    new PublicKey(owner),
    JUPITER_MARKET
  ).positionMint.toBase58()
}

export async function fetchPositionState(
  vault: XStockBorrowVault,
  nftId: number,
  connection: Connection
): Promise<UserPositionState | null> {
  const { getCurrentPosition } = await import("@jup-ag/lend/borrow")

  let raw
  try {
    raw = await getCurrentPosition({
      vaultId: vault.vaultId,
      positionId: nftId,
      connection,
      market: JUPITER_MARKET,
    })
  } catch (err) {
    if (
      err instanceof Error &&
      /Account does not exist|not found/i.test(err.message)
    ) {
      return null
    }
    throw err
  }

  // Convert raw protocol units to real mint-atomic units:
  //   step 1: real_in_9dec = rawAtomic * exchangePrice / 1e12 (interest accrual)
  //   step 2: mint_atomic = real_in_9dec / 10^(9 - mintDecimals)
  const { supplyExPrice, borrowExPrice } = await fetchVaultExchangePrices(
    vault,
    connection
  )
  const collateralScale = new BN(10).pow(
    new BN(PROTOCOL_PRECISION - vault.collateralDecimals)
  )
  const borrowScale = new BN(10).pow(
    new BN(PROTOCOL_PRECISION - vault.borrowDecimals)
  )

  const collateralAtomic = raw.colRaw
    .mul(supplyExPrice)
    .div(EXCHANGE_PRICES_PRECISION)
    .div(collateralScale)
  const debtAtomic = raw.debtRaw
    .mul(borrowExPrice)
    .div(EXCHANGE_PRICES_PRECISION)
    .div(borrowScale)

  return {
    nftId,
    collateralAtomic,
    debtAtomic,
    isLiquidated: raw.userLiquidationStatus,
  }
}
