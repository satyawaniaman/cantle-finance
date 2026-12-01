// POST /api/swap/build: an unsigned Jupiter Metis swap (design §7, §13).
//
// Pipeline: IP rate limit and geo block (withCompliance) → body (8 KB, zod)
// → both mints in the curated list → terms, xStock geo rule and sanctions
// screening (checkBuild) → a fresh server-side quote (the client's quote is
// never accepted) with the platform fee only when the treasury ATA of the
// output mint exists → `/swap-instructions` → compose with Cantle's
// compute-budget ixs → simulate → { txs, preview }.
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
import { serverPriority, simulateOrThrow } from "@/lib/markets/build.server"
import { feeLineToDto } from "@/lib/markets/dto"
import { getServerConnection } from "@/lib/solana/connection.server"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"
import { swapFeeAccount } from "@/lib/swap/fee.server"
import { quoteToDto, swapFeeLines } from "@/lib/swap/metis"
import { buildSwapTx } from "@/lib/swap/metis.server"
import { swapBuildRequest, type SwapPreviewDto } from "@/lib/swap/schema"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/swap/build"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const parsed = swapBuildRequest.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const body = parsed.data
  const input = swapTokenByMint(body.inputMint)
  const output = swapTokenByMint(body.outputMint)
  if (!input || !output) throw new ApiError("invalid_request", 400)

  await ctx.checkBuild({
    owner: body.owner,
    termsVersion: body.termsVersion,
    touchesXStock: input.xstock || output.xstock,
    issuer: input.stock?.issuer ?? output.stock?.issuer ?? null,
    action: "stock_swap",
  })

  try {
    const feeToken = output.stock && !input.stock ? input : output
    const { feeBps, feeAccount } = await swapFeeAccount(input, output)
    const built = await buildSwapTx({
      owner: body.owner,
      inputMint: input.mint,
      outputMint: output.mint,
      amountAtomic: BigInt(body.amountAtomic),
      slippageBps: body.slippageBps,
      feeBps,
      feeAccount,
      connection: getServerConnection(),
      priority: serverPriority(),
    })
    const sim = await simulateOrThrow([built.tx], body.owner, ROUTE)
    const quote = quoteToDto(built.quote, feeToken.mint)
    const preview: SwapPreviewDto = {
      ...quote,
      lines: swapFeeLines({
        quote,
        outputDecimals: output.decimals,
        outputSymbol: output.symbol,
        feeDecimals: feeToken.decimals,
        cuLimit: built.cuLimit,
        priorityMicroLamports: built.priorityMicroLamports,
      }).map(feeLineToDto),
      simulation: {
        ok: sim.ok,
        unitsConsumed: sim.unitsConsumed,
        error: sim.error,
        complete: sim.complete,
      },
      txBytes: [built.bytes],
    }
    return NextResponse.json(
      { txs: [built.tx], preview },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    const mapped = mapBuildError(err)
    if (err instanceof TxTooLargeError) {
      logWarn("swap/build", "tx too large", err.builder, err.bytes)
    } else if (mapped.log === "error") {
      logError("swap/build", "venue error:", err)
    }
    return buildErrorResponse(mapped)
  }
}

export const POST = withServerMetrics(ROUTE, withCompliance("build", handler))
