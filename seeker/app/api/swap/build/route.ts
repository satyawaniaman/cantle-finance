// POST /api/swap/build: one unsigned swap execution envelope. Pool variants
// use Cantle-composed Metis instructions; RFQ stock variants use Jupiter Swap
// V2 `/order` and must later return the signed transaction to `/execute`.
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
import { assertRequiredSigner } from "@/lib/solana/tx-bytes"
import { swapExecutionKind } from "@/lib/swap/execution.server"
import { createManagedOrderProof } from "@/lib/swap/execution-proof.server"
import { swapFeeAccount } from "@/lib/swap/fee.server"
import { quoteToDto, swapFeeLines } from "@/lib/swap/metis"
import { buildSwapTx } from "@/lib/swap/metis.server"
import {
  rfqFeeLines,
  rfqLastValidBlockHeight,
  rfqOrderToQuote,
} from "@/lib/swap/rfq"
import { fetchSwapV2Order } from "@/lib/swap/rfq.server"
import { swapBuildRequest, type SwapPreviewDto } from "@/lib/swap/schema"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/swap/build"

function decimalsForMint(mint: string): number | null {
  return swapTokenByMint(mint)?.decimals ?? null
}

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
    const executionKind = await swapExecutionKind({ input, output })

    if (executionKind === "rfq") {
      const order = await fetchSwapV2Order({
        inputMint: input.mint,
        outputMint: output.mint,
        amountAtomic: BigInt(body.amountAtomic),
        slippageBps: body.slippageBps,
        taker: body.owner,
      })
      if (!order.transaction) throw new ApiError("no_route", 422)
      const bytes = new Uint8Array(Buffer.from(order.transaction, "base64"))
      // Gasless RFQ transactions often have a market-maker or Jupiter gas
      // wallet as fee payer. The user must nevertheless be a required signer.
      assertRequiredSigner(bytes, body.owner)

      const quote = rfqOrderToQuote(order, decimalsForMint)
      const preview: SwapPreviewDto = {
        ...quote,
        lines: rfqFeeLines({
          order,
          owner: body.owner,
          feeDecimals: quote.venueFee?.decimals ?? null,
        }).map(feeLineToDto),
        // A managed order cannot be locally simulated before the market maker
        // co-signs during /execute. `complete:false` means "not simulated here",
        // never a fake successful simulation.
        simulation: {
          ok: true,
          unitsConsumed: null,
          error: null,
          complete: false,
        },
        txBytes: [bytes.length],
      }
      return NextResponse.json(
        {
          execution: {
            kind: "managed",
            order: {
              transaction: order.transaction,
              requestId: order.requestId,
              expireAt: order.expireAt ?? null,
              lastValidBlockHeight: rfqLastValidBlockHeight(order),
              proof: createManagedOrderProof({
                requestId: order.requestId,
                owner: body.owner,
                inputMint: input.mint,
                outputMint: output.mint,
              }),
            },
          },
          preview,
        },
        { headers: { "cache-control": "no-store" } }
      )
    }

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
      { execution: { kind: "broadcast", txs: [built.tx] }, preview },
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
