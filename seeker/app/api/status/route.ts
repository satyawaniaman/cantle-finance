// GET /api/status: TPS, slot, RPC health and TVL for the shell's network
// status and footer (design §3.4, §7). Caching is the 30 s in-memory memo in
// lib/solana/status.server.ts; the route itself is dynamic (addendum M3), so
// nothing reads the RPC at build time.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { getNetworkStatus } from "@/lib/solana/status.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/status"

async function handler(): Promise<Response> {
  const status = await getNetworkStatus()
  return NextResponse.json(status, {
    headers: { "cache-control": "no-store" },
  })
}

export const GET = withServerMetrics(ROUTE, withCompliance("read", handler))
