// POST /api/swap/execute: return a user-signed Swap V2 order transaction to
// Jupiter's managed landing endpoint. The server never signs; the client must
// have produced the signature through the one Signing_Path.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError, redactSecrets } from "@/lib/errors/redact"
import { readJsonBody } from "@/lib/http/body"
import { verifyManagedOrderProof } from "@/lib/swap/execution-proof.server"
import { executeSwapV2Order } from "@/lib/swap/rfq.server"
import { swapExecuteRequestSchema } from "@/lib/swap/schema"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/swap/execute"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const parsed = swapExecuteRequestSchema.safeParse(await readJsonBody(req))
  if (!parsed.success) throw new ApiError("invalid_request", 400)
  const body = parsed.data
  const input = swapTokenByMint(body.inputMint)
  const output = swapTokenByMint(body.outputMint)
  if (!input || !output) throw new ApiError("invalid_request", 400)
  if (
    !verifyManagedOrderProof(
      {
        requestId: body.requestId,
        owner: body.owner,
        inputMint: input.mint,
        outputMint: output.mint,
      },
      body.proof
    )
  ) {
    throw new ApiError("invalid_request", 400)
  }

  await ctx.checkBuild({
    owner: body.owner,
    termsVersion: body.termsVersion,
    touchesXStock: input.xstock || output.xstock,
    issuer: input.stock?.issuer ?? output.stock?.issuer ?? null,
    action: "stock_swap",
  })

  try {
    const result = await executeSwapV2Order({
      signedTransaction: body.signedTransaction,
      requestId: body.requestId,
    })
    return NextResponse.json(
      {
        status: result.status,
        signature: result.signature ?? null,
        slot: result.slot === undefined ? null : String(result.slot),
        error: result.error ? redactSecrets(result.error) : null,
        code: result.code ?? (result.status === "Success" ? 0 : -1001),
        totalInputAmount: result.totalInputAmount ?? null,
        inputAmountResult: result.inputAmountResult ?? null,
        outputAmountResult: result.outputAmountResult ?? null,
        totalOutputAmount: result.totalOutputAmount ?? null,
      },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    if (err instanceof ApiError) throw err
    logError("swap/execute", "managed execution failed:", err)
    throw new ApiError("venue_error", 502)
  }
}

export const POST = withServerMetrics(ROUTE, withCompliance("build", handler))
