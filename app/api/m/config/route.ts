// GET /api/m/config: startup configuration for the APK. Values are public
// facts and booleans only — never the server RPC URL, treasury internals, or
// a key. Fee bps are display configuration; each transaction preview still
// shows the authoritative fee lines before signing.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { clientEnv } from "@/lib/env/client"
import { serverEnv } from "@/lib/env/server"
import { parseFeeBps, softBase58 } from "@/lib/fees/env-parse"
import {
  DEFAULT_BORROW_FEE_BPS,
  DEFAULT_SWAP_FEE_BPS,
} from "@/lib/fees/config.server"
import { buildMobileConfig } from "@/lib/mobile/config"

export const dynamic = "force-dynamic"

const ROUTE = "api/m/config"

async function handler(): Promise<Response> {
  const treasuryConfigured =
    softBase58(serverEnv.CANTLE_TREASURY, "CANTLE_TREASURY") !== undefined
  const stakingConfigured =
    softBase58(clientEnv.NEXT_PUBLIC_CANTLE_MINT, "NEXT_PUBLIC_CANTLE_MINT") !==
      undefined &&
    softBase58(
      clientEnv.NEXT_PUBLIC_CANTLE_STAKE_POOL,
      "NEXT_PUBLIC_CANTLE_STAKE_POOL"
    ) !== undefined

  const payload = buildMobileConfig({
    serverRpcUrl: serverEnv.SOLANA_RPC_URL,
    treasuryConfigured,
    borrowFeeBps: parseFeeBps(
      serverEnv.CANTLE_BORROW_FEE_BPS,
      DEFAULT_BORROW_FEE_BPS,
      "CANTLE_BORROW_FEE_BPS"
    ),
    swapFeeBps: parseFeeBps(
      serverEnv.CANTLE_SWAP_FEE_BPS,
      DEFAULT_SWAP_FEE_BPS,
      "CANTLE_SWAP_FEE_BPS"
    ),
    stakingConfigured,
  })
  return NextResponse.json(payload, {
    headers: { "cache-control": "no-store" },
  })
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
