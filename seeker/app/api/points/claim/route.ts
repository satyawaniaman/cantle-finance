// POST /api/points/claim { wallet, signature }: credit points for one
// confirmed Cantle transaction (design §14.1). The server re-reads the tx
// from chain and trusts nothing else the client sends. Addendum M2: legs in
// xStock mints are dropped for xStock-restricted visitors; the signature is
// still recorded so it is not re-fetched.
import { NextResponse } from "next/server"

import { captureServer, withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { readJsonBody } from "@/lib/http/body"
import { processClaim } from "@/lib/points/claim.server"
import { requireDb } from "@/lib/points/db.server"
import { claimRequest } from "@/lib/points/schema"

export const dynamic = "force-dynamic"

const ROUTE = "api/points/claim"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const sql = requireDb()
  const parsed = claimRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const { wallet, signature } = parsed.data
  await ctx.screen(wallet)
  try {
    const result = await processClaim(sql, wallet, signature, ctx.geo)
    captureServer(
      "points_claimed",
      {
        outcome: result.credited ? "credited" : result.reason,
        reason: null,
      },
      req
    )
    return NextResponse.json(result, {
      headers: { "cache-control": "no-store" },
    })
  } catch (err) {
    if (err instanceof ApiError) {
      captureServer(
        "points_claimed",
        { outcome: "rejected", reason: err.code },
        req
      )
      throw err
    }
    logError("points/claim", "claim failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }
}

export const POST = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "points_claim" })
)
