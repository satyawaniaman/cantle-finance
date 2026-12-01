// GET /api/stocks/[ticker]: one real asset and every registry variant. The
// variants include non-executable rows with executable:false and disclosure
// metadata; they are never hidden or blocked by issuer geography.
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { assetByTicker } from "@/lib/stocks/registry"
import { readStockAssetSnapshot } from "@/lib/stocks/snapshot.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/stocks/[ticker]"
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
    const snapshot = await readStockAssetSnapshot(parsed.data)
    if (!snapshot) throw new ApiError("not_found", 404)
    return NextResponse.json(snapshot, {
      headers: { "cache-control": "no-store" },
    })
  } catch (err) {
    if (err instanceof ApiError) throw err
    logWarn("stocks", `stock detail read failed for ${parsed.data}:`, err)
    throw new ApiError("rpc_unavailable", 503)
  }
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
