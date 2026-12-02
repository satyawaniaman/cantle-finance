// GET /api/stocks/routes: comparative unsigned quotes for every executable
// variant of one real asset. This is a read route; no transaction is built.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logError } from "@/lib/errors/redact"
import { getFeeConfig } from "@/lib/fees/config.server"
import { tokenProgramId } from "@/lib/solana/ata"
import { getServerConnection } from "@/lib/solana/connection.server"
import { assetByTicker } from "@/lib/stocks/registry"
import {
  compareStockRoutes,
  stockRoutesQuerySchema,
} from "@/lib/stocks/routes.server"
import {
  readStockAssetSnapshot,
  readStockMintShareStates,
} from "@/lib/stocks/snapshot.server"
import { metisQuote } from "@/lib/swap/metis.server"
import { fetchSwapV2Order } from "@/lib/swap/rfq.server"
import { swapTokenByMint } from "@/lib/swap/tokens"

export const dynamic = "force-dynamic"

const ROUTE = "api/stocks/routes"

async function handler(req: Request): Promise<Response> {
  const p = new URL(req.url).searchParams
  const query = stockRoutesQuerySchema.safeParse({
    ticker: p.get("ticker") ?? undefined,
    mint: p.get("mint") ?? undefined,
    amount: p.get("amount") ?? undefined,
    direction: p.get("direction") ?? undefined,
    slippageBps: p.get("slippageBps") ?? undefined,
  })
  if (!query.success || !assetByTicker(query.data.ticker)) {
    throw new ApiError("invalid_request", 400)
  }
  const cash = swapTokenByMint(query.data.mint)
  if (!cash) throw new ApiError("invalid_request", 400)

  try {
    const connection = getServerConnection()
    const fees = await getFeeConfig(connection)
    const feeAccount = fees.feeAtaFor(
      cash.mint,
      tokenProgramId(cash.tokenProgram)
    )
    const platformFeeBps = feeAccount ? fees.swapFeeBps : 0
    const snapshot = await readStockAssetSnapshot(query.data.ticker)
    const kindByVariant = new Map(
      (snapshot?.asset.variants ?? []).map((variant) => [
        variant.variantId,
        variant.executionKind,
      ])
    )
    const routes = await compareStockRoutes({
      ticker: query.data.ticker,
      cashMint: cash.mint,
      amountAtomic: BigInt(query.data.amount),
      direction: query.data.direction,
      slippageBps: query.data.slippageBps,
      platformFeeBps,
      deps: {
        quote: (input) =>
          input.executionKind === "rfq"
            ? fetchSwapV2Order({
                inputMint: input.inputMint,
                outputMint: input.outputMint,
                amountAtomic: input.amountAtomic,
                slippageBps: input.slippageBps,
              })
            : metisQuote(input),
        executionKind: async (variant) =>
          kindByVariant.get(variant.id) ??
          (variant.issuer === "ondo" ? "rfq" : "pool"),
        readShareStates: (mints) => readStockMintShareStates(mints, connection),
      },
    })
    return NextResponse.json(
      {
        ticker: assetByTicker(query.data.ticker)!.ticker,
        direction: query.data.direction,
        mint: cash.mint,
        amountAtomic: query.data.amount,
        routes,
        updatedAt: new Date().toISOString(),
      },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (err) {
    if (err instanceof ApiError) throw err
    logError("stocks/routes", "route comparison failed:", err)
    throw new ApiError("venue_error", 502)
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { limit: "swap_quote" })
)
