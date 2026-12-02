// POST /api/lend/build: an unsigned deposit, withdraw, borrow or repay (or a
// deposit+borrow / repay+withdraw pair) on the venue the user picked, with
// the authoritative preview (design §7, §7.3, §8, §10, §12.4).
//
// Pipeline: IP rate limit and geo block (withCompliance) → body (8 KB, zod)
// → registry check (an unregistered or read-only asset is 400) → terms,
// xStock geo rule and sanctions screening (checkBuild) → treasury fee config
// and referrer → the venue adapter (fresh reads, §7.3 limits, priority fee,
// simulation of the first tx, preview lines) → { txs, preview }.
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
import {
  buildRequestFromDto,
  lendBuildRequest,
  previewToDto,
  type BuiltTransactionDto,
} from "@/lib/markets/dto"
import { resolveRequestAssets, touchesXStock } from "@/lib/markets/lend-request"
import { adapterCtx, adapterFor } from "@/lib/markets/registry.server"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

export const dynamic = "force-dynamic"

const ROUTE = "api/lend/build"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const parsed = lendBuildRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const request = buildRequestFromDto(parsed.data)

  const assets = resolveRequestAssets(request)
  if (!assets) throw new ApiError("invalid_request", 400)

  await ctx.checkBuild({
    owner: request.owner,
    termsVersion: parsed.data.termsVersion,
    touchesXStock: touchesXStock(request.marketId, assets),
  })

  try {
    const actx = await adapterCtx(ROUTE, ctx.geo, request.owner)
    const result = await adapterFor(request.marketId).build(request, actx)
    const txs: BuiltTransactionDto[] = result.txs.map((tx) => ({
      transaction: tx.transaction,
      blockhash: tx.blockhash,
      lastValidBlockHeight: tx.lastValidBlockHeight,
      ...(tx.protocol ? { protocol: tx.protocol } : {}),
      ...(tx.label ? { label: tx.label } : {}),
    }))
    return NextResponse.json(
      {
        txs,
        preview: previewToDto(result.preview),
        ...(result.jupiterNftId !== undefined
          ? { jupiterNftId: result.jupiterNftId }
          : {}),
      },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    const mapped = mapBuildError(err)
    if (err instanceof TxTooLargeError) {
      const legs = [
        request.primary,
        ...(request.secondary ? [request.secondary] : []),
      ]
        .map((l) => l.action)
        .join("+")
      logWarn("lend/build", "tx too large", err.builder, err.bytes, legs)
    } else if (mapped.code === "price_unavailable") {
      logWarn("lend/build", "price unavailable:", err)
    } else if (mapped.log === "error") {
      logError("lend/build", "venue error:", err)
    }
    return buildErrorResponse(mapped)
  }
}

export const POST = withServerMetrics(ROUTE, withCompliance("build", handler))
