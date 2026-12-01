// GET /api/stocks: the whole committed launch catalog with coverage, fair
// value, 24h change and 7d sparklines. Read-only compliance only — issuer
// eligibility remains disclosure data, never a geographic or issuer block.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { stockAssetSummaryFromDetail } from "@/lib/stocks/dto"
import { readStockSnapshots } from "@/lib/stocks/snapshot.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/stocks"

async function handler(): Promise<Response> {
  try {
    const snapshots = await readStockSnapshots()
    return NextResponse.json(
      {
        assets: snapshots.assets.map(stockAssetSummaryFromDetail),
        degraded: snapshots.degraded,
        updatedAt: snapshots.updatedAt,
      },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    logWarn("stocks", "stock snapshot read failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
