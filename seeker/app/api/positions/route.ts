// GET /api/positions?owner=<base58>&jnft=<vaultId>:<nftId>,…: the owner's
// positions on every venue (design §7, §9.5). Kamino obligations carry
// every leg, registered or not; Jupiter vault positions are discovered with
// at most one token-account read per program, client `jnft` hints confirmed
// against the owner's NFT mints, and a 5-minute server-side negative cache
// (AC-5e.9). For an xStock-restricted visitor, xStock positions are still
// returned, marked `restricted: true` (read-only, §16.2). A failed venue
// lands in `degraded`; 503 `rpc_unavailable` only when every venue failed.
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { vaultById } from "@/lib/jupiter/borrow"
import { base58Address, positionToDto } from "@/lib/markets/dto"
import { MARKET_IDS } from "@/lib/markets/ids"
import { adapterCtx, readPositions } from "@/lib/markets/registry.server"
import type { PositionHints } from "@/lib/markets/types"

export const dynamic = "force-dynamic"

const ROUTE = "api/positions"
const MAX_JNFT_PAIRS = 4
const U32_MAX = 4_294_967_295

const querySchema = z.object({
  owner: base58Address,
  jnft: z.string().max(200).optional(),
})

/** Up to 4 `vault:nft` pairs on registered vaults; anything else is dropped. */
function parseJnft(raw: string | undefined): PositionHints {
  const ids: Record<number, number> = {}
  if (!raw) return {}
  for (const pair of raw.split(",").slice(0, MAX_JNFT_PAIRS)) {
    if (!/^\d{1,3}:\d{1,10}$/.test(pair)) continue
    const [vault, nft] = pair.split(":").map(Number)
    if (!vaultById(vault) || nft <= 0 || nft > U32_MAX) continue
    ids[vault] = nft
  }
  return Object.keys(ids).length > 0 ? { jupiterNftIds: ids } : {}
}

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const params = new URL(req.url).searchParams
  const query = querySchema.safeParse({
    owner: params.get("owner") ?? undefined,
    jnft: params.get("jnft") ?? undefined,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)
  const { owner, jnft } = query.data

  const actx = await adapterCtx(ROUTE, ctx.geo, owner)
  const { positions, degraded, jupiterNftIds } = await readPositions(
    owner,
    actx,
    parseJnft(jnft)
  )
  if (degraded.length === MARKET_IDS.length) {
    throw new ApiError("rpc_unavailable", 503, { degraded })
  }

  return NextResponse.json(
    {
      positions: positions.map(positionToDto),
      degraded,
      jupiterNftIds,
    },
    { headers: { "cache-control": "no-store" } }
  )
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
