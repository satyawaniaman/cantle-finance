import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgStocksList } from "@/lib/coingecko/service.server"
import { withCompliance } from "@/lib/compliance/guard.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/stocks"

async function handler(): Promise<Response> {
  try {
    const payload = await buildCgStocksList()
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(30) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, "stock list")
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
