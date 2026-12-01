// GET /api/balances?owner=<base58>: SOL plus every listed token the wallet
// holds, from SPL Token and Token-2022 at `processed` commitment (design §7,
// §9.5, AC-5e.5). bigint amounts are decimal strings. No cache.
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import { base58Address } from "@/lib/markets/dto"
import {
  readWalletBalances,
  type WalletBalances,
} from "@/lib/solana/balances.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/balances"

const querySchema = z.object({ owner: base58Address })

async function handler(req: Request): Promise<Response> {
  const query = querySchema.safeParse({
    owner: new URL(req.url).searchParams.get("owner") ?? undefined,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)

  let balances: WalletBalances
  try {
    balances = await readWalletBalances(query.data.owner)
  } catch (err) {
    logWarn("balances", "balance read failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }

  return NextResponse.json(
    {
      sol: { lamports: balances.lamports.toString() },
      tokens: balances.tokens.map((t) => ({
        mint: t.mint,
        symbol: t.symbol,
        decimals: t.decimals,
        tokenProgram: t.tokenProgram,
        amountAtomic: t.amountAtomic.toString(),
        usd: t.usd,
        stock: t.stock
          ? {
              ...t.stock,
              sharesScaled: t.stock.sharesScaled?.toString() ?? null,
            }
          : null,
      })),
    },
    { headers: { "cache-control": "no-store" } }
  )
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
