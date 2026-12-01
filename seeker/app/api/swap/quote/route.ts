// GET /api/swap/quote?input=&output=&amount=&slippageBps=: a Jupiter Metis
// ExactIn quote for display (design §7, §13). Both mints must be in the
// curated list; an xStock mint is refused for xStock-restricted visitors.
// The platform fee is quoted only when the treasury ATA of the output mint
// exists. The build route re-quotes; this quote is never trusted later.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { quoteToDto } from "@/lib/swap/metis"
import { metisQuote } from "@/lib/swap/metis.server"
import { swapFeeAccount } from "@/lib/swap/fee.server"
import { swapQuoteQuery } from "@/lib/swap/schema"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/swap/quote"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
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
  if (ctx.geo === "xstock_restricted" && (input.xstock || output.xstock)) {
    throw new ApiError("xstock_restricted", 451)
  }

  try {
    const { feeBps } = await swapFeeAccount(output)
    const quote = await metisQuote({
      inputMint: input.mint,
      outputMint: output.mint,
      amountAtomic: BigInt(query.data.amount),
      slippageBps: query.data.slippageBps,
      platformFeeBps: feeBps,
    })
    return NextResponse.json(quoteToDto(quote), {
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
