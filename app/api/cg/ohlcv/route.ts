import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgOhlcv } from "@/lib/coingecko/service.server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/ohlcv"
const base58Address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
const querySchema = z.object({
  pool: base58Address,
  tf: z.enum(["minute", "hour", "day", "second"]).default("hour"),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
})

async function handler(req: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(req.url).searchParams.entries())
  const parsed = querySchema.safeParse(query)
  if (!parsed.success) throw new ApiError("invalid_request", 400)

  try {
    const payload = await buildCgOhlcv(
      parsed.data.pool,
      parsed.data.tf,
      parsed.data.limit
    )
    const maxAge =
      parsed.data.tf === "day" ? 300 : parsed.data.tf === "hour" ? 60 : 15
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(maxAge) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, `pool ${parsed.data.pool}`, {
      notFoundOn404: true,
    })
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
