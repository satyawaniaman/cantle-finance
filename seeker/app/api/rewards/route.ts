// GET /api/rewards?wallet=: the Rewards summary (design §7.2, §14.4).
// Read-only: a wallet with no row gets zeros and `referralCode: null`.
// Rates are filtered by geo on the server and `xstockRestricted` is
// returned (plan P5). DATABASE_URL unset → 503 rewards_unavailable.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { base58Address } from "@/lib/markets/dto"
import {
  rankOf,
  refereeCount,
  requireDb,
  summary,
  walletRow,
} from "@/lib/points/db.server"
import { ratesFor } from "@/lib/points/rates"
import type { RewardsSummaryDto } from "@/lib/points/schema"

export const dynamic = "force-dynamic"

const ROUTE = "api/rewards"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const sql = requireDb()
  const raw = new URL(req.url).searchParams.get("wallet")
  const wallet = raw === null ? null : base58Address.safeParse(raw)
  if (wallet && !wallet.success) throw new ApiError("invalid_request", 400)
  const address = wallet?.success ? wallet.data : null
  const xstockRestricted = ctx.geo === "xstock_restricted"
  try {
    let body: RewardsSummaryDto = {
      wallet: address,
      totalPoints: "0",
      pendingPoints: "0",
      nextUnlockAt: null,
      pointsPerDay: "0",
      referralPoints: "0",
      rank: null,
      referralCode: null,
      referees: 0,
      rates: ratesFor(xstockRestricted),
      xstockRestricted,
    }
    if (address) {
      const [s, rank, row, referees] = await Promise.all([
        summary(sql, address),
        rankOf(sql, address),
        walletRow(sql, address),
        refereeCount(sql, address),
      ])
      body = {
        ...body,
        totalPoints: s.total.toString(),
        pendingPoints: s.pending.toString(),
        nextUnlockAt: s.nextUnlockAt,
        pointsPerDay: s.perDay.toString(),
        referralPoints: s.referral.toString(),
        rank,
        referralCode: row?.referralCode ?? null,
        referees,
      }
    }
    return NextResponse.json(body, { headers: { "cache-control": "no-store" } })
  } catch (err) {
    logError("rewards", "summary failed:", err)
    throw new ApiError("rewards_unavailable", 503)
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "rewards_read" })
)
