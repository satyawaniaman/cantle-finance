// Request and response schemas for the points and rewards routes (design
// §7.1, §7.2). Pure.
import { z } from "zod"

import { base58Address, base58Signature } from "@/lib/markets/dto"
import { REFERRAL_CODE_RE } from "@/lib/points/referral"

export const claimRequest = z.object({
  wallet: base58Address,
  signature: base58Signature,
})

export const settleRequest = z.object({ wallet: base58Address })

export const referralRequest = z.object({
  wallet: base58Address,
  code: z.string().regex(REFERRAL_CODE_RE),
  issuedAt: z.string().min(10).max(40),
  /** base64 ed25519 signature of `referralMessage(wallet, code, issuedAt)`. */
  signature: z.string().min(80).max(100),
})

export const rateRowSchema = z.object({
  action: z.string(),
  label: z.string(),
  points: z.string(),
  xstock: z.boolean(),
})

export const rewardsSummarySchema = z.object({
  wallet: base58Address.nullable(),
  totalPoints: z.string(),
  pendingPoints: z.string(),
  nextUnlockAt: z.string().nullable(),
  pointsPerDay: z.string(),
  referralPoints: z.string(),
  rank: z.number().int().nullable(),
  referralCode: z.string().nullable(),
  referees: z.number().int(),
  rates: z.array(rateRowSchema),
  xstockRestricted: z.boolean(),
})
export type RewardsSummaryDto = z.infer<typeof rewardsSummarySchema>

export const leaderboardSchema = z.object({
  rows: z.array(
    z.object({ rank: z.number().int(), wallet: z.string(), points: z.string() })
  ),
})
