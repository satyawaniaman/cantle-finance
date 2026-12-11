import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  cgCacheControl,
  rethrowCoinGeckoError,
} from "@/lib/coingecko/http.server"
import { buildCgWallet } from "@/lib/coingecko/wallet.server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"

export const dynamic = "force-dynamic"

const ROUTE = "api/cg/wallet/[address]"
const addressSchema = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)

function addressFromUrl(url: string): string | null {
  const part = new URL(url).pathname.split("/").filter(Boolean).at(-1)
  if (!part) return null
  try {
    return decodeURIComponent(part)
  } catch {
    return null
  }
}

async function handler(req: Request): Promise<Response> {
  const parsed = addressSchema.safeParse(addressFromUrl(req.url))
  if (!parsed.success) throw new ApiError("invalid_request", 400)

  try {
    const payload = await buildCgWallet(parsed.data)
    return NextResponse.json(payload, {
      headers: { "cache-control": cgCacheControl(30, { personal: true }) },
    })
  } catch (err) {
    rethrowCoinGeckoError(err, ROUTE, `wallet ${parsed.data}`, {
      notFoundOn404: true,
    })
  }
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
