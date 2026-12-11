import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgPrices } from "@/lib/coingecko/service.server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/prices"
const base58Address = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
const mintsSchema = z.array(base58Address).min(1).max(30)

async function handler(req: Request): Promise<Response> {
  const raw = new URL(req.url).searchParams.get("mints")
  const mints = (raw ?? "")
    .split(",")
    .map((mint) => mint.trim())
    .filter((mint) => mint !== "")
  const parsed = mintsSchema.safeParse(mints)
  if (!parsed.success) throw new ApiError("invalid_request", 400)

  try {
    const payload = await buildCgPrices([...new Set(parsed.data)])
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(15) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, "batch prices")
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
