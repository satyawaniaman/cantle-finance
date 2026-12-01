import "server-only"

// $CANTLE staking on Streamflow (design §18). Reads the pool, its reward
// pools and the owner's stake entries; builds unsigned stake, unstake and
// claim transactions with the SDK's `prepare*` methods only (never the
// methods that sign and send). Every tx is composed with Cantle's
// compute-budget ixs and size-checked; a stake whose reward entries do not
// fit in 1232 bytes is split into the stake tx and one reward-entry tx per
// reward pool. Gated on NEXT_PUBLIC_CANTLE_STAKE_POOL and
// NEXT_PUBLIC_CANTLE_MINT; the pool's mint must equal the configured mint.
import { constants } from "@streamflow/staking"
import { PublicKey, type TransactionInstruction } from "@solana/web3.js"
import BN from "bn.js"

import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { softBase58 } from "@/lib/fees/env-parse"
import { serverPriority } from "@/lib/markets/build.server"
import { composeV0 } from "@/lib/solana/compose"
import { getServerConnection } from "@/lib/solana/connection.server"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"
import { getStakingClient } from "@/lib/staking/client.server"
import {
  nextNonce,
  STREAMFLOW_COMPUTE_UNIT_LIMIT,
  type StakeEntryDto,
  type StakingPoolDto,
} from "@/lib/staking/types"

const POOL_TTL_MS = 60_000

export interface StakingConfig {
  pool: string
  mint: string
}

/** The configured pool and mint, or null when staking is off. */
export function stakingConfig(): StakingConfig | null {
  const pool = softBase58(
    process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL,
    "NEXT_PUBLIC_CANTLE_STAKE_POOL"
  )
  const mint = softBase58(
    process.env.NEXT_PUBLIC_CANTLE_MINT,
    "NEXT_PUBLIC_CANTLE_MINT"
  )
  return pool && mint ? { pool, mint } : null
}

let poolCache: { at: number; value: StakingPoolDto | null } | null = null

/** The pool part, cached 60 s in memory. null when the mint does not match. */
export async function readStakingPool(
  cfg: StakingConfig
): Promise<StakingPoolDto | null> {
  if (poolCache && Date.now() - poolCache.at < POOL_TTL_MS)
    return poolCache.value
  const client = getStakingClient()
  const sp = await client.getStakePool(cfg.pool)
  if (sp.mint.toBase58() !== cfg.mint) {
    logWarn(
      "staking",
      "stake pool mint differs from NEXT_PUBLIC_CANTLE_MINT; staking disabled"
    )
    poolCache = { at: Date.now(), value: null }
    return null
  }
  const [supply, rewardPools, fee] = await Promise.all([
    getServerConnection().getTokenSupply(sp.mint, "confirmed"),
    client.searchRewardPools({ stakePool: new PublicKey(cfg.pool) }),
    client.getDefaultFeeValue().catch(() => null),
  ])
  const precision = Number(constants.FEE_PRECISION_FACTOR)
  const value: StakingPoolDto = {
    address: cfg.pool,
    mint: cfg.mint,
    decimals: supply.value.decimals,
    totalStakedAtomic: sp.totalStake.toString(),
    minDurationSeconds: Number(sp.minDuration.toString()),
    maxDurationSeconds: Number(sp.maxDuration.toString()),
    unstakePeriodSeconds: Number(sp.unstakePeriod.toString()),
    rewardPools: rewardPools.map((rp) => ({
      address: rp.publicKey.toBase58(),
      mint: rp.account.mint.toBase58(),
      nonce: rp.account.nonce,
    })),
    streamflowFeeFraction:
      // streamflowFee is in 1 / FEE_PRECISION_FACTOR (1e4) units.
      fee && precision > 0
        ? Number(fee.streamflowFee.toString()) / precision
        : null,
  }
  poolCache = { at: Date.now(), value }
  return value
}

/** The owner's open stake entries. */
export async function readStakeEntries(
  cfg: StakingConfig,
  owner: string
): Promise<StakeEntryDto[]> {
  const entries = await getStakingClient().searchStakeEntries({
    stakePool: new PublicKey(cfg.pool),
    payer: new PublicKey(owner),
  })
  return entries
    .filter((e) => e.account.closedTs.toString() === "0")
    .map((e) => {
      const createdAt = Number(e.account.createdTs.toString())
      const durationSeconds = Number(e.account.duration.toString())
      return {
        nonce: e.account.nonce,
        amountAtomic: e.account.amount.toString(),
        createdAt,
        durationSeconds,
        unlockAt: createdAt + durationSeconds,
      }
    })
}

// The prepare methods only read `invoker.publicKey`; nothing here signs.
function invoker(owner: string) {
  return { invoker: { publicKey: new PublicKey(owner) } as never }
}

async function compose(
  owner: string,
  ixs: TransactionInstruction[],
  label: string,
  priority: ReturnType<typeof serverPriority>
): Promise<{ tx: BuiltTransaction; bytes: number }> {
  const r = await composeV0({
    owner,
    ixs,
    cuLimit: STREAMFLOW_COMPUTE_UNIT_LIMIT,
    priority,
    connection: getServerConnection(),
    builder: `streamflow:${label}`,
    venueUrl: "https://app.streamflow.finance/staking",
    label,
  })
  return { tx: r.tx, bytes: r.bytes }
}

export interface StakeBuildArgs {
  owner: string
  action: "stake" | "unstake" | "claim"
  amountAtomic?: bigint
  durationSeconds?: number
  nonce?: number
}

export async function buildStakeTxs(
  cfg: StakingConfig,
  pool: StakingPoolDto,
  a: StakeBuildArgs
): Promise<{ txs: BuiltTransaction[]; bytes: number[] }> {
  const client = getStakingClient()
  const priority = serverPriority()
  const base = { stakePool: cfg.pool, stakePoolMint: cfg.mint }
  const rewardPools = pool.rewardPools.map((rp) => ({
    nonce: rp.nonce,
    mint: rp.mint,
    rewardPoolType: "fixed" as const,
  }))
  const entries = await readStakeEntries(cfg, a.owner)
  const out: { tx: BuiltTransaction; bytes: number }[] = []

  if (a.action === "stake") {
    const d = a.durationSeconds ?? 0
    if (d < pool.minDurationSeconds || d > pool.maxDurationSeconds)
      throw new ApiError("invalid_duration", 422)
    const nonce = nextNonce(entries.map((e) => e.nonce))
    const args = {
      ...base,
      nonce,
      amount: new BN((a.amountAtomic ?? 0n).toString()),
      duration: new BN(d),
    }
    try {
      const { ixs } = await client.prepareStakeAndCreateEntriesInstructions(
        { ...args, rewardPools },
        invoker(a.owner)
      )
      out.push(await compose(a.owner, ixs, "stake", priority))
    } catch (err) {
      if (!(err instanceof TxTooLargeError) || rewardPools.length === 0)
        throw err
      // Split: the stake, then one reward-entry tx per reward pool.
      const { ixs } = await client.prepareStakeInstructions(
        args,
        invoker(a.owner)
      )
      out.push(await compose(a.owner, ixs, "stake", priority))
      for (const rp of rewardPools) {
        const r = await client.prepareCreateRewardEntryInstructions(
          {
            ...base,
            depositNonce: nonce,
            rewardPoolNonce: rp.nonce,
            rewardMint: rp.mint,
            rewardPoolType: "fixed",
          },
          invoker(a.owner)
        )
        out.push(await compose(a.owner, r.ixs, "reward-entry", priority))
      }
    }
  } else {
    const entry = entries.find((e) => e.nonce === a.nonce)
    if (!entry) throw new ApiError("no_position", 404)
    if (a.action === "unstake") {
      if (Date.now() / 1000 < entry.unlockAt) throw new ApiError("locked", 422)
      const { ixs } = await client.prepareUnstakeAndClaimInstructions(
        { ...base, nonce: entry.nonce, rewardPools },
        invoker(a.owner)
      )
      out.push(await compose(a.owner, ixs, "unstake", priority))
    } else {
      if (rewardPools.length === 0) throw new ApiError("no_position", 404)
      const per = await Promise.all(
        rewardPools.map((rp) =>
          client.prepareClaimRewardsInstructions(
            {
              ...base,
              depositNonce: entry.nonce,
              rewardPoolNonce: rp.nonce,
              rewardMint: rp.mint,
              rewardPoolType: "fixed",
            },
            invoker(a.owner)
          )
        )
      )
      try {
        out.push(
          await compose(
            a.owner,
            per.flatMap((p) => p.ixs),
            "claim",
            priority
          )
        )
      } catch (err) {
        if (!(err instanceof TxTooLargeError)) throw err
        for (const p of per)
          out.push(await compose(a.owner, p.ixs, "claim", priority))
      }
    }
  }
  return { txs: out.map((o) => o.tx), bytes: out.map((o) => o.bytes) }
}
