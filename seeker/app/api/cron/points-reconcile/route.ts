// GET /api/cron/points-reconcile: the daily points reconciliation (design
// §14.5 trigger 3). Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`;
// it is compared in constant time. CRON_SECRET unset → 503 cron_disabled
// with no work. Not wrapped in withCompliance (no geo or rate limit for
// the scheduler).
import { timingSafeEqual } from "node:crypto"

import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { serverEnv } from "@/lib/env/server"
import { ApiError, errorResponse } from "@/lib/errors/messages"
import { logError, logWarn } from "@/lib/errors/redact"
import { requireDb } from "@/lib/points/db.server"
import { reconcileRun } from "@/lib/points/settle.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const ROUTE = "api/cron/points-reconcile"

function authorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`)
  const got = Buffer.from(header ?? "")
  return got.length === expected.length && timingSafeEqual(got, expected)
}

async function handler(req: Request): Promise<Response> {
  const secret = serverEnv.CRON_SECRET
  if (!secret) return errorResponse("cron_disabled", 503)
  if (!authorized(req.headers.get("authorization"), secret))
    return errorResponse("unauthorized", 401)
  try {
    const report = await reconcileRun(requireDb())
    logWarn("points", "reconcile run", JSON.stringify(report))
    return NextResponse.json(report, {
      headers: { "cache-control": "no-store" },
    })
  } catch (err) {
    if (err instanceof ApiError) return err.toResponse()
    logError("points/reconcile", "reconcile failed:", err)
    return errorResponse("rpc_unavailable", 503)
  }
}

export const GET = withServerMetrics(ROUTE, handler)
