// POST /api/staking/build: an unsigned $CANTLE stake, unstake or claim on
// the Streamflow pool (design §18). Terms, geo and sanctions screening run
// first (staking never touches an xStock); the first tx is simulated before
// the wallet prompt.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError, logWarn } from "@/lib/errors/redact"
import { readJsonBody } from "@/lib/http/body"
import { buildErrorResponse, mapBuildError } from "@/lib/markets/build-errors"
import { simulateOrThrow } from "@/lib/markets/build.server"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"
import {
  buildStakeTxs,
  readStakingPool,
  stakingConfig,
} from "@/lib/staking/streamflow.server"
import { stakeBuildRequest } from "@/lib/staking/types"

export const dynamic = "force-dynamic"

const ROUTE = "api/staking/build"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const parsed = stakeBuildRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const body = parsed.data
  const cfg = stakingConfig()
  if (!cfg) throw new ApiError("staking_disabled", 404)
  await ctx.checkBuild({
    owner: body.owner,
    termsVersion: body.termsVersion,
    touchesXStock: false,
  })
  try {
    const pool = await readStakingPool(cfg)
    if (!pool) throw new ApiError("staking_disabled", 404)
    const built = await buildStakeTxs(cfg, pool, {
      owner: body.owner,
      action: body.action,
      amountAtomic: body.amountAtomic ? BigInt(body.amountAtomic) : undefined,
      durationSeconds: body.durationSeconds,
      nonce: body.nonce,
    })
    const sim = await simulateOrThrow(built.txs, body.owner, ROUTE)
    return NextResponse.json(
      {
        txs: built.txs,
        preview: {
          lines: [],
          simulation: {
            ok: sim.ok,
            unitsConsumed: sim.unitsConsumed,
            error: sim.error,
            complete: sim.complete,
          },
          txBytes: built.bytes,
        },
      },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    const mapped = mapBuildError(err)
    if (err instanceof TxTooLargeError)
      logWarn("staking/build", "tx too large", err.builder, err.bytes)
    else if (mapped.log === "error")
      logError("staking/build", "venue error:", err)
    return buildErrorResponse(mapped)
  }
}

export const POST = withServerMetrics(ROUTE, withCompliance("build", handler))
