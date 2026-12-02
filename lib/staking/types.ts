// Staking DTOs and the build request (design §7.1, §7.2, §18). Pure.
import { z } from "zod"

import {
  atomicString,
  base58Address,
  builtTransactionDtoSchema,
  feeLineDtoSchema,
  simulationResultSchema,
} from "@/lib/markets/dto"

export const STREAMFLOW_COMPUTE_UNIT_LIMIT = 300_000

export const stakingPoolSchema = z.object({
  address: base58Address,
  mint: base58Address,
  decimals: z.number().int(),
  totalStakedAtomic: atomicString,
  minDurationSeconds: z.number(),
  maxDurationSeconds: z.number(),
  unstakePeriodSeconds: z.number(),
  rewardPools: z.array(
    z.object({
      address: base58Address,
      mint: base58Address,
      nonce: z.number().int(),
    })
  ),
  /** Streamflow's fee on claimed rewards, as a fraction (0.01 = 1%). */
  streamflowFeeFraction: z.number().nullable(),
})
export type StakingPoolDto = z.infer<typeof stakingPoolSchema>

export const stakeEntrySchema = z.object({
  nonce: z.number().int(),
  amountAtomic: atomicString,
  createdAt: z.number(),
  durationSeconds: z.number(),
  unlockAt: z.number(),
})
export type StakeEntryDto = z.infer<typeof stakeEntrySchema>

export const stakingResponseSchema = z.union([
  z.object({ enabled: z.literal(false) }),
  z.object({
    enabled: z.literal(true),
    pool: stakingPoolSchema,
    position: z.object({ entries: z.array(stakeEntrySchema) }).nullable(),
  }),
])
export type StakingResponse = z.infer<typeof stakingResponseSchema>

export const stakeBuildRequest = z
  .object({
    owner: base58Address,
    action: z.enum(["stake", "unstake", "claim"]),
    amountAtomic: atomicString.optional(),
    durationSeconds: z.number().int().positive().optional(),
    nonce: z.number().int().min(0).max(65_535).optional(),
    termsVersion: z.string().min(1).max(32),
  })
  .superRefine((r, ctx) => {
    if (
      r.action === "stake" &&
      (!r.amountAtomic || BigInt(r.amountAtomic) <= 0n || !r.durationSeconds)
    )
      ctx.addIssue({
        code: "custom",
        message: "stake needs an amount and a duration",
      })
    if (r.action !== "stake" && r.nonce === undefined)
      ctx.addIssue({
        code: "custom",
        message: "unstake and claim need a nonce",
      })
  })
export type StakeBuildRequest = z.infer<typeof stakeBuildRequest>

export const stakeBuildResponseSchema = z.object({
  txs: z.array(builtTransactionDtoSchema).min(1),
  preview: z.object({
    lines: z.array(feeLineDtoSchema),
    simulation: simulationResultSchema,
    txBytes: z.array(z.number().int().nonnegative()),
  }),
})

/** The smallest nonce in 0..65535 the owner does not use yet. */
export function nextNonce(used: readonly number[]): number {
  const set = new Set(used)
  for (let n = 0; n <= 65_535; n++) if (!set.has(n)) return n
  throw new RangeError("no free stake nonce")
}
