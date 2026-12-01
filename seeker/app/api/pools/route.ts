// GET /api/pools?owner=<base58>: one card per Kamino market, Jupiter vault
// and Earn token, with TVL and, given an owner, "your equity" (design §7,
// §7.2). Built from the 20 s markets cache plus a positions read. For an
// xStock-restricted visitor the kamino-xstocks market and the xStock vaults
// are left out (§16.2). 503 `rpc_unavailable` only when every market failed.
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { base58Address } from "@/lib/markets/dto"
import { MARKET_IDS } from "@/lib/markets/ids"
import {
  adapterCtx,
  poolSummaries,
  readMarkets,
  readPositions,
} from "@/lib/markets/registry.server"
import type { AssetMarket, MarketId, VenuePosition } from "@/lib/markets/types"

export const dynamic = "force-dynamic"

const ROUTE = "api/pools"

const querySchema = z.object({ owner: base58Address.optional() })

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const query = querySchema.safeParse({
    owner: new URL(req.url).searchParams.get("owner") ?? undefined,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)
  const { owner } = query.data

  const xstockRestricted = ctx.geo === "xstock_restricted"
  const ids = MARKET_IDS.filter(
    (id) => !(xstockRestricted && id === "kamino-xstocks")
  )
  const actx = await adapterCtx(ROUTE, ctx.geo, owner)
  const [markets, positionsRead] = await Promise.all([
    readMarkets(ids, actx),
    owner ? readPositions(owner, actx, undefined, ids) : null,
  ])
  if (markets.byId.size === 0) {
    throw new ApiError("rpc_unavailable", 503, { degraded: markets.degraded })
  }

  const byId = new Map<MarketId, AssetMarket[]>()
  for (const [id, rows] of markets.byId) {
    byId.set(
      id,
      rows.filter((r) => !(xstockRestricted && r.isXStock))
    )
  }
  const positions: VenuePosition[] | null = positionsRead
    ? positionsRead.positions
    : null
  const degraded = [
    ...new Set([...markets.degraded, ...(positionsRead?.degraded ?? [])]),
  ]

  return NextResponse.json(
    { pools: poolSummaries(byId, positions), degraded },
    { headers: { "cache-control": "no-store" } }
  )
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
