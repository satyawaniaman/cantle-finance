// GET /api/cantle/stats: $CANTLE launch facts, token price and supply,
// on-chain fee revenue and buybacks (design §17). Cached in memory for
// 300 s per instance inside stats.server.ts (addendum M3); the route itself
// is dynamic and never exports `revalidate`.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { getCantleStats } from "@/lib/token/stats.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const ROUTE = "api/cantle/stats"

async function handler(): Promise<Response> {
  const stats = await getCantleStats()
  return NextResponse.json(stats, { headers: { "cache-control": "no-store" } })
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
