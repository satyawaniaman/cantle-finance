// GET /api/markets?market=<MarketId>: Dashboard rows for every market, or
// one (design §7, §16.2). Each venue is read on its own; a failed one is
// listed in `degraded` and the rest still answer, and the route returns 503
// `rpc_unavailable` only when every requested market failed. For an
// xStock-restricted visitor the kamino-xstocks market is not read at all,
// every `isXStock` row is dropped, and `xstockRestricted` is true: the API is
// the single enforcement point. Caching is the 20 s in-memory markets cache;
// the route itself is dynamic (addendum M3).
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { assetMarketToDto, marketIdSchema } from "@/lib/markets/dto"
import { MARKET_IDS } from "@/lib/markets/ids"
import { adapterCtx, readMarkets } from "@/lib/markets/registry.server"
import type { MarketId } from "@/lib/markets/types"

export const dynamic = "force-dynamic"

const ROUTE = "api/markets"

const querySchema = z.object({ market: marketIdSchema.optional() })

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const params = new URL(req.url).searchParams
  const query = querySchema.safeParse({
    market: params.get("market") ?? undefined,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)

  const xstockRestricted = ctx.geo === "xstock_restricted"
  const requested: MarketId[] = query.data.market
    ? [query.data.market]
    : [...MARKET_IDS]
  const ids = xstockRestricted
    ? requested.filter((id) => id !== "kamino-xstocks")
    : requested

  const actx = await adapterCtx(ROUTE, ctx.geo)
  const { byId, degraded } = await readMarkets(ids, actx)
  if (ids.length > 0 && byId.size === 0) {
    throw new ApiError("rpc_unavailable", 503, { degraded })
  }
  const markets = ids
    .flatMap((id) => byId.get(id) ?? [])
    .filter((m) => !(xstockRestricted && m.isXStock))

  return NextResponse.json(
    {
      markets: markets.map(assetMarketToDto),
      degraded,
      xstockRestricted,
      fees: { swapFeeBps: actx.fees.swapFeeBps },
      updatedAt: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } }
  )
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
