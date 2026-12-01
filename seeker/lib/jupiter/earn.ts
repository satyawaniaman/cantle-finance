import "server-only"

// Jupiter Lend Earn reads (design §9.4, §9.5). The only module besides
// lib/jupiter/borrow.ts that imports `@jup-ag/lend` (subpath `/earn`), always
// with `market: "main"`. The deposit/withdraw builders land with the lending
// builders (design §10.4).
//
// Totals and rates come from the chain (`getLendingTokenDetails`; rates are
// nominal bps, verified equal in unit to the Earn API's `supplyRate`).
// Withdrawable liquidity and the asset price come from the Earn API, which
// is the only source of `liquiditySupplyData.withdrawable`.
import BN from "bn.js"
import {
  PublicKey,
  type Connection,
  type TransactionInstruction,
} from "@solana/web3.js"

import type { NeutralIx } from "@/lib/fees/transfer"
import { fetchEarnTokens } from "@/lib/jupiter/api.server"
import { JUPITER_LEND_VENUE_URL } from "@/lib/jupiter/borrow"
import {
  earnApyFromBps,
  JUPITER_EARN_TOKENS,
  type JupiterEarnToken,
} from "@/lib/jupiter/earn-tokens"
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAtaIdempotentIx,
  getAssociatedTokenAddress,
} from "@/lib/solana/ata"
import { composeV0 } from "@/lib/solana/compose"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

const JUPITER_MARKET = "main" as const

/** Compute-unit limit for an Earn deposit or withdraw (design §10.4). */
export const JUPITER_EARN_COMPUTE_UNIT_LIMIT = 250_000

export interface EarnMarketSnapshot {
  token: JupiterEarnToken
  /** Underlying assets held by the jlToken, asset atomic units. */
  totalAssetsAtomic: bigint
  supplyRateBps: number
  rewardsRateBps: number
  totalRateBps: number
  /** `Math.expm1(totalRate / 1e4)`: supply plus rewards on the APY basis. */
  apy: number
  /** Withdrawable now from the liquidity layer, asset atomic units. */
  withdrawableAtomic: bigint
  /** USD per whole asset (display only), null when the API omits it. */
  assetPriceUsd: number | null
}

function bnToNumber(v: { toString(): string }): number {
  return Number(v.toString())
}

/** Every listed Earn token, live. Throws when the chain or the API read fails. */
export async function readEarnMarkets(
  connection: Connection
): Promise<EarnMarketSnapshot[]> {
  const { getLendingTokenDetails } = await import("@jup-ag/lend/earn")
  const [apiTokens, details] = await Promise.all([
    fetchEarnTokens(),
    Promise.all(
      JUPITER_EARN_TOKENS.map((t) =>
        getLendingTokenDetails({
          lendingToken: new PublicKey(t.jlToken),
          connection,
          market: JUPITER_MARKET,
        })
      )
    ),
  ])
  const apiByAddress = new Map(apiTokens.map((t) => [t.address, t]))
  return JUPITER_EARN_TOKENS.map((token, i) => {
    const d = details[i]
    if (d.asset.toBase58() !== token.asset) {
      throw new Error(`Earn token ${token.jlToken} asset changed`)
    }
    const api = apiByAddress.get(token.jlToken)
    const supplyRateBps = bnToNumber(d.supplyRate)
    const rewardsRateBps = bnToNumber(d.rewardsRate)
    const totalRateBps = supplyRateBps + rewardsRateBps
    const withdrawable = api?.liquiditySupplyData?.withdrawable
    const price = api?.asset?.price
    return {
      token,
      totalAssetsAtomic: BigInt(d.totalAssets.toString()),
      supplyRateBps,
      rewardsRateBps,
      totalRateBps,
      apy: earnApyFromBps(totalRateBps),
      withdrawableAtomic:
        withdrawable && /^\d+$/.test(withdrawable) ? BigInt(withdrawable) : 0n,
      assetPriceUsd:
        price && Number.isFinite(Number(price)) ? Number(price) : null,
    }
  })
}

/**
 * The owner's Earn position for `token`: underlying assets (asset atomic
 * units) via `getUserLendingPositionByAsset`. 0n when the owner holds none.
 */
export async function readEarnPosition(
  owner: string,
  token: JupiterEarnToken,
  connection: Connection
): Promise<bigint> {
  const { getUserLendingPositionByAsset } = await import("@jup-ag/lend/earn")
  const position = await getUserLendingPositionByAsset({
    user: new PublicKey(owner),
    asset: new PublicKey(token.asset),
    connection,
    market: JUPITER_MARKET,
  })
  return BigInt(position.underlyingAssets.toString())
}

const mintProgramCache = new Map<string, string>()

/** The token program that owns `mint` (cached; mint owners never change). */
async function mintProgram(
  mint: string,
  connection: Connection
): Promise<string> {
  const hit = mintProgramCache.get(mint)
  if (hit) return hit
  const info = await connection.getAccountInfo(new PublicKey(mint))
  if (!info) throw new Error(`mint ${mint} not found`)
  const program = info.owner.toBase58()
  mintProgramCache.set(mint, program)
  return program
}

/** True when one of `ixs` is an ATA-program ix that writes `ata`. */
function createsAta(ixs: readonly TransactionInstruction[], ata: string) {
  return ixs.some(
    (ix) =>
      ix.programId.toBase58() === ASSOCIATED_TOKEN_PROGRAM_ID &&
      ix.keys.some((k) => k.isWritable && k.pubkey.toBase58() === ata)
  )
}

/**
 * An idempotent create-ATA ix for `owner`'s `mint` account, or null when the
 * SDK's own ixs already create it or the account exists (design §10.4, U3).
 */
async function ataSetupIx(
  owner: string,
  mint: string,
  sdkIxs: readonly TransactionInstruction[],
  connection: Connection
): Promise<NeutralIx | null> {
  const tokenProgram = await mintProgram(mint, connection)
  const ata = getAssociatedTokenAddress(owner, mint, tokenProgram)
  if (createsAta(sdkIxs, ata)) return null
  const info = await connection.getAccountInfo(new PublicKey(ata))
  if (info) return null
  return createAtaIdempotentIx({ payer: owner, owner, mint, tokenProgram })
}

export interface EarnTxResult {
  tx: BuiltTransaction
  bytes: number
  priorityMicroLamports: bigint
  /** True when Cantle prepended a create-ATA ix the SDK did not emit. */
  addedAtaIx: boolean
}

/**
 * One Earn deposit or withdraw tx (design §10.4) on market "main". A max
 * withdraw uses the SDK's MAX_WITHDRAW sentinel. If the SDK's ixs do not
 * create the owner's jlToken account (deposit) or asset account (withdraw)
 * and it is missing, an idempotent create-ATA ix is prepended. Earn charges
 * no fee and Cantle adds none.
 */
export async function buildEarnTx(args: {
  owner: string
  token: JupiterEarnToken
  action: "deposit" | "withdraw"
  amountAtomic: bigint
  max: boolean
  connection: Connection
  priority: (
    writableKeys: string[],
    computeUnitLimit: number
  ) => Promise<bigint>
}): Promise<EarnTxResult> {
  const { getDepositIxs, getWithdrawIxs, MAX_WITHDRAW } =
    await import("@jup-ag/lend/earn")
  const signer = new PublicKey(args.owner)
  const asset = new PublicKey(args.token.asset)
  const amount =
    args.action === "withdraw" && args.max
      ? MAX_WITHDRAW
      : new BN(args.amountAtomic.toString())
  const { ixs } =
    args.action === "deposit"
      ? await getDepositIxs({
          amount,
          asset,
          signer,
          connection: args.connection,
          market: JUPITER_MARKET,
        })
      : await getWithdrawIxs({
          amount,
          asset,
          signer,
          connection: args.connection,
          market: JUPITER_MARKET,
        })
  if (!ixs?.length) throw new Error("Jupiter Earn SDK returned no instructions")

  const setup = await ataSetupIx(
    args.owner,
    args.action === "deposit" ? args.token.jlToken : args.token.asset,
    ixs,
    args.connection
  )
  const composed = await composeV0({
    owner: args.owner,
    ixs: [...(setup ? [setup] : []), ...ixs],
    cuLimit: JUPITER_EARN_COMPUTE_UNIT_LIMIT,
    priority: args.priority,
    connection: args.connection,
    builder: `jupiter:earn-${args.action}`,
    venueUrl: JUPITER_LEND_VENUE_URL,
    protocol: "jupiter",
    label: `earn-${args.action}`,
  })
  return {
    tx: composed.tx,
    bytes: composed.bytes,
    priorityMicroLamports: composed.priorityMicroLamports,
    addedAtaIx: setup !== null,
  }
}
