// Kamino borrow builder. The only module that imports
// `@kamino-finance/klend-sdk`, and (besides `lib/solana/rpc.ts`) the only one
// that imports `@solana/kit-v2`, whose kit 2.3.0 types line up with klend's
// nested kit.
//
// Flow (design §8): load the xStocks market on a metered kit-v2 RPC, read the
// current ledger instant, build a deposit+borrow (or borrow-only) action for a
// noop signer on the owner, then compile the action's instructions into
// unsigned base64 v0 wire transactions behind our own compute-budget ixs,
// compressed with the market LUT. If one tx doesn't fit in MAX_TX_BYTES, the
// setup ixs go in their own tx ahead of the lending tx.

import {
  KaminoAction,
  KaminoMarket,
  DEFAULT_RECENT_SLOT_DURATION_MS,
  getCurrentLedgerInstant,
  PROGRAM_ID,
  VanillaObligation,
} from "@kamino-finance/klend-sdk"
import {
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
import {
  KAMINO_ALLOWED_RESERVES,
  KAMINO_USDC_BORROW,
  KAMINO_XSTOCKS_MARKET,
  KAMINO_XSTOCKS_MARKET_LUT,
  type KaminoCollateralReserve,
} from "@/lib/kamino/reserves"
import { kitComputeBudgetIxs } from "@/lib/solana/compute-budget"
import { createMeteredRpcV2 } from "@/lib/solana/rpc"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { base64ToBytes, MAX_TX_BYTES } from "@/lib/solana/tx-bytes"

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

/** Thrown when a tx is still over MAX_TX_BYTES after the setup/lending split. */
export class TxTooLargeError extends Error {
  readonly byteLength: number
  readonly label: string

  constructor(label: string, byteLength: number) {
    super(
      `Kamino ${label} transaction is ${byteLength} bytes, over the ${MAX_TX_BYTES}-byte limit.`
    )
    this.name = "TxTooLargeError"
    this.label = label
    this.byteLength = byteLength
  }
}

interface Compiled {
  transaction: string
  byteLength: number
}

export async function buildKaminoBorrow(
  args: KaminoBorrowArgs
): Promise<BuiltTransaction[]> {
  const { collateral, collateralAtomic, borrowUsdcAtomic } = args
  if (borrowUsdcAtomic <= BigInt(0)) {
    throw new RangeError("borrowUsdcAtomic must be greater than 0")
  }
  if (collateralAtomic < BigInt(0)) {
    throw new RangeError("collateralAtomic must not be negative")
  }
  if (
    !KAMINO_ALLOWED_RESERVES.has(collateral.reserve) ||
    collateral.reserve === KAMINO_USDC_BORROW.reserve
  ) {
    throw new Error(`Reserve ${collateral.reserve} is not an allowed reserve`)
  }

  const meter = args.meter ?? createRpcMeter("server")
  const route = args.route ?? DEFAULT_ROUTE
  const rpc = createMeteredRpcV2(args.rpcUrl, meter, () => route)

  const marketAddress = address(KAMINO_XSTOCKS_MARKET)
  const market = await KaminoMarket.load(
    rpc,
    marketAddress,
    DEFAULT_RECENT_SLOT_DURATION_MS
  )
  if (!market) {
    throw new Error(`Kamino market ${KAMINO_XSTOCKS_MARKET} not found`)
  }
  const currentLedgerInstant = await getCurrentLedgerInstant(rpc)

  const ownerAddress = address(args.owner)
  const owner = createNoopSigner(ownerAddress)
  const obligation = new VanillaObligation(PROGRAM_ID)
  const referrer: Option<Address> = args.referrer
    ? some(address(args.referrer))
    : none()
  const borrowReserveAddress = address(KAMINO_USDC_BORROW.reserve)
  const shared = {
    kaminoMarket: market,
    owner,
    obligation,
    useV2Ixs: true,
    scopeRefreshConfig: undefined,
    includeAtaIxs: true,
    // Our own compute-budget ixs go first; klend's would duplicate them.
    extraComputeBudget: 0,
    // A user LUT isn't needed for a single borrow, and a LUT created in the
    // setup ixs can't be used to compress the same message.
    initUserMetadata: { skipInitialization: false, skipLutCreation: true },
    referrer,
    currentLedgerInstant,
  }

  const action =
    collateralAtomic === BigInt(0)
      ? await KaminoAction.buildBorrowTxns({
          ...shared,
          amount: borrowUsdcAtomic.toString(),
          reserveAddress: borrowReserveAddress,
        })
      : await KaminoAction.buildDepositAndBorrowTxns({
          ...shared,
          depositAmount: collateralAtomic.toString(),
          depositReserveAddress: address(collateral.reserve),
          borrowAmount: borrowUsdcAtomic.toString(),
          borrowReserveAddress,
        })

  const setupIxs: Instruction[] = [...action.setupIxs]
  const lendingIxs: Instruction[] = [
    ...KaminoAction.actionToLendingIxs(action),
    ...action.postLendingIxs,
    ...action.cleanupIxs,
  ]

  const computeBudgetIxs: Instruction[] = kitComputeBudgetIxs({
    units: args.computeUnitLimit ?? KAMINO_DEFAULT_COMPUTE_UNIT_LIMIT,
    microLamports: args.priorityMicroLamports,
  }).map((ix) => ({
    programAddress: address(ix.programAddress),
    accounts: [],
    data: ix.data,
  }))

  const luts = await fetchLookupTables(rpc, [
    KAMINO_XSTOCKS_MARKET_LUT,
    ...action.luts,
  ])
  const { value: latest } = await rpc.getLatestBlockhash().send()
  const lastValidBlockHeight = Number(latest.lastValidBlockHeight)

  const compile = (ixs: Instruction[]): Compiled => {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(ownerAddress, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latest, m),
      (m) => appendTransactionMessageInstructions(ixs, m),
      (m) => compressTransactionMessageUsingAddressLookupTables(m, luts)
    )
    const transaction = getBase64EncodedWireTransaction(
      compileTransaction(message)
    )
    return { transaction, byteLength: base64ToBytes(transaction).length }
  }
  const built = (tx: Compiled, label: string): BuiltTransaction => ({
    transaction: tx.transaction,
    blockhash: latest.blockhash,
    lastValidBlockHeight,
    protocol: "kamino",
    label,
  })

  const single = compile([...computeBudgetIxs, ...setupIxs, ...lendingIxs])
  if (single.byteLength <= MAX_TX_BYTES) return [built(single, "borrow")]

  // Split: setup (user metadata, obligation, ATAs, farm/referrer init) must
  // confirm before the lending tx, which depends on those accounts.
  if (setupIxs.length === 0) {
    throw new TxTooLargeError("borrow", single.byteLength)
  }
  const setup = compile([...computeBudgetIxs, ...setupIxs])
  if (setup.byteLength > MAX_TX_BYTES) {
    throw new TxTooLargeError("setup", setup.byteLength)
  }
  const lending = compile([...computeBudgetIxs, ...lendingIxs])
  if (lending.byteLength > MAX_TX_BYTES) {
    throw new TxTooLargeError("lending", lending.byteLength)
  }
  return [built(setup, "setup"), built(lending, "lending")]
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
