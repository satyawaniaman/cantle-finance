// GET /api/swap/quote?input=&output=&amount=&slippageBps=: display quote for
// the exact selected mints. Pool pairs use Metis; RFQ stock pairs use Swap V2
// `/order` without a taker (quote only, no transaction assembly).
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { swapExecutionKind } from "@/lib/swap/execution.server"
import { swapFeeAccount } from "@/lib/swap/fee.server"
import { quoteToDto } from "@/lib/swap/metis"
import { metisQuote } from "@/lib/swap/metis.server"
import { rfqOrderToQuote } from "@/lib/swap/rfq"
import { fetchSwapV2Order } from "@/lib/swap/rfq.server"
import { swapQuoteQuery } from "@/lib/swap/schema"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/swap/quote"

function decimalsForMint(mint: string): number | null {
  return swapTokenByMint(mint)?.decimals ?? null
}

async function handler(req: Request): Promise<Response> {
  const p = new URL(req.url).searchParams
  const query = swapQuoteQuery.safeParse({
    input: p.get("input") ?? undefined,
    output: p.get("output") ?? undefined,
    amount: p.get("amount") ?? undefined,
    slippageBps: p.get("slippageBps") ?? undefined,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)
  const input = swapTokenByMint(query.data.input)
  const output = swapTokenByMint(query.data.output)
  if (!input || !output) throw new ApiError("invalid_request", 400)

  try {
    if ((await swapExecutionKind({ input, output })) === "rfq") {
      const order = await fetchSwapV2Order({
        inputMint: input.mint,
        outputMint: output.mint,
        amountAtomic: BigInt(query.data.amount),
        slippageBps: query.data.slippageBps,
      })
      return NextResponse.json(rfqOrderToQuote(order, decimalsForMint), {
        headers: { "cache-control": "no-store" },
      })
    }

    const feeToken = output.stock && !input.stock ? input : output
    const { feeBps } = await swapFeeAccount(input, output)
    const quote = await metisQuote({
      inputMint: input.mint,
      outputMint: output.mint,
      amountAtomic: BigInt(query.data.amount),
      slippageBps: query.data.slippageBps,
      platformFeeBps: feeBps,
    })
    return NextResponse.json(quoteToDto(quote, feeToken.mint), {
      headers: { "cache-control": "no-store" },
    })
  } catch (err) {
    if (err instanceof ApiError) throw err
    logError("swap/quote", "quote failed:", err)
    throw new ApiError("venue_error", 502)
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "swap_quote" })
)
