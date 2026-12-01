// POST /api/points/settle { wallet }: settle and reconcile one wallet
// against its live positions (design §14.5 trigger 2). A wallet with no
// points row gets zeros and no write.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { readJsonBody } from "@/lib/http/body"
import { requireDb, walletRow } from "@/lib/points/db.server"
import { settleRequest } from "@/lib/points/schema"
import { settleWallet } from "@/lib/points/settle.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/points/settle"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const sql = requireDb()
  const parsed = settleRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const { wallet } = parsed.data
  await ctx.screen(wallet)
  try {
    const result = (await walletRow(sql, wallet))
      ? await settleWallet(sql, wallet)
      : { settled: 0, reconciled: 0, skipped: null }
    return NextResponse.json(result, {
      headers: { "cache-control": "no-store" },
    })
  } catch (err) {
    logError("points/settle", "settle failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }
}

export const POST = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "points_settle" })
)
