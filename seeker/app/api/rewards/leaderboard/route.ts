// GET /api/rewards/leaderboard?limit=: the pseudonymous leaderboard
// (design §15.3): truncated wallets only, cached in memory for 60 s per
// instance (addendum M3).
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { leaderboard, requireDb } from "@/lib/points/db.server"
import { truncateWallet } from "@/lib/points/leaderboard"

export const dynamic = "force-dynamic"

const ROUTE = "api/rewards/leaderboard"
const TTL_MS = 60_000
const limitSchema = z.coerce.number().int().min(1).max(100)

let cache: {
  at: number
  rows: { rank: number; wallet: string; points: string }[]
} | null = null

async function handler(req: Request): Promise<Response> {
  const sql = requireDb()
  const raw = new URL(req.url).searchParams.get("limit") ?? "100"
  const limit = limitSchema.safeParse(raw)
  if (!limit.success) throw new ApiError("invalid_request", 400)
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      const rows = await leaderboard(sql, 100)
      cache = {
        at: Date.now(),
        rows: rows.map((r) => ({
          rank: r.rank,
          wallet: truncateWallet(r.wallet),
          points: r.points.toString(),
        })),
      }
    }
    return NextResponse.json(
      { rows: cache.rows.slice(0, limit.data) },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    logError("rewards/leaderboard", "leaderboard failed:", err)
    throw new ApiError("rewards_unavailable", 503)
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "rewards_read" })
)
