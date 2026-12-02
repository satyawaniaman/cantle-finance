// GET /api/staking?owner=: the $CANTLE stake pool and the owner's entries
// (design §7, §18). `{ enabled: false }` until NEXT_PUBLIC_CANTLE_STAKE_POOL
// and NEXT_PUBLIC_CANTLE_MINT are set and agree. The pool part is cached
// 60 s in memory (addendum M3).
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { base58Address } from "@/lib/markets/dto"
import {
  readStakeEntries,
  readStakingPool,
  stakingConfig,
} from "@/lib/staking/streamflow.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/staking"

async function handler(req: Request): Promise<Response> {
  const raw = new URL(req.url).searchParams.get("owner")
  const owner = raw === null ? null : base58Address.safeParse(raw)
  if (owner && !owner.success) throw new ApiError("invalid_request", 400)
  const cfg = stakingConfig()
  const off = NextResponse.json(
    { enabled: false },
    { headers: { "cache-control": "no-store" } }
  )
  if (!cfg) return off
  try {
    const pool = await readStakingPool(cfg)
    if (!pool) return off
    const entries = owner?.success
      ? await readStakeEntries(cfg, owner.data)
      : null
    return NextResponse.json(
      { enabled: true, pool, position: entries ? { entries } : null },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    logWarn("staking", "read failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
