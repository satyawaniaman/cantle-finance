// POST /api/rpc: the APK's Solana JSON-RPC endpoint. The server Helius key
// stays behind this route; only the method allowlist in
// lib/mobile/json-rpc.ts is forwarded. `sendTransaction` is rate-limited as a
// mutation and its fee payer is sanctions-screened before the signed bytes
// are relayed. The server never signs anything here.
import { NextResponse } from "next/server"

import { withServerMetrics } from "@/lib/analytics/server"
import {
  withCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { readJsonBody } from "@/lib/http/body"
import {
  MOBILE_RPC_MAX_BODY_BYTES,
  validateMobileRpcPayload,
} from "@/lib/mobile/json-rpc"
import {
  enforceMobileRpcMutationLimit,
  relayMobileRpc,
} from "@/lib/mobile/rpc.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/rpc"

async function handler(req: Request, ctx: ComplianceCtx): Promise<Response> {
  const payload = await readJsonBody(req, MOBILE_RPC_MAX_BODY_BYTES)
  const validated = validateMobileRpcPayload(payload)
  if (!validated.ok) {
    throw new ApiError(
      "invalid_request",
      validated.reason === "method_not_allowed" ? 403 : 400
    )
  }

  enforceMobileRpcMutationLimit(req.headers, validated.requests)
  for (const feePayer of validated.transactionFeePayers) {
    await ctx.screen(feePayer)
  }

  const result = await relayMobileRpc(payload)
  return NextResponse.json(result, {
    headers: { "cache-control": "no-store" },
  })
}

export const POST = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
