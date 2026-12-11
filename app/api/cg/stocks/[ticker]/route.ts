import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgStockDetail } from "@/lib/coingecko/service.server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { assetByTicker } from "@/lib/stocks/registry"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/stocks/[ticker]"
const tickerSchema = z.string().trim().min(1).max(32)

function tickerFromUrl(url: string): string | null {
  const part = new URL(url).pathname.split("/").filter(Boolean).at(-1)
  if (!part) return null
  try {
    return decodeURIComponent(part).toUpperCase()
  } catch {
    return null
  }
}

async function handler(req: Request): Promise<Response> {
  const parsed = tickerSchema.safeParse(tickerFromUrl(req.url))
  if (!parsed.success || !assetByTicker(parsed.data)) {
    throw new ApiError("not_found", 404)
  }

  try {
    const payload = await buildCgStockDetail(parsed.data)
    if (!payload) throw new ApiError("not_found", 404)
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(30) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, `stock detail ${parsed.data}`, {
      notFoundOn404: true,
    })
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
