// POST /api/rewards/referral { wallet, code, issuedAt, signature }: bind a
// referral code to a new wallet (design §14.6). The wallet signs a fixed
// message; the server verifies it before writing.
import { NextResponse } from "next/server"

import { captureServer, withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { readJsonBody } from "@/lib/http/body"
import { requireDb } from "@/lib/points/db.server"
import { bindReferral } from "@/lib/points/referral.server"
import { referralRequest } from "@/lib/points/schema"

export const dynamic = "force-dynamic"

const ROUTE = "api/rewards/referral"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const sql = requireDb()
  const parsed = referralRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  await ctx.screen(parsed.data.wallet)
  try {
    const result = await bindReferral(sql, parsed.data)
    captureServer("referral_bound", { referrer_account: result.referrer }, req)
    return NextResponse.json(
      { bound: true },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    if (err instanceof ApiError) throw err
    logError("rewards/referral", "bind failed:", err)
    throw new ApiError("rewards_unavailable", 503)
  }
}

export const POST = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "rewards_referral" })
)
