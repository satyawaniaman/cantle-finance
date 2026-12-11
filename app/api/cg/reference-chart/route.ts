import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgReferenceChart } from "@/lib/coingecko/service.server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/reference-chart"
const daysSchema = z
  .string()
  .default("30")
  .refine(
    (value) =>
      value === "max" ||
      (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 3650)
  )
const querySchema = z.object({
  ticker: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .transform((value) => value.toUpperCase()),
  days: daysSchema,
})

async function handler(req: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(req.url).searchParams.entries())
  const parsed = querySchema.safeParse(query)
  if (!parsed.success) throw new ApiError("invalid_request", 400)

  try {
    const payload = await buildCgReferenceChart(
      parsed.data.ticker,
      parsed.data.days
    )
    if (!payload) throw new ApiError("not_found", 404)
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(300) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, `reference chart ${parsed.data.ticker}`, {
      notFoundOn404: true,
    })
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
