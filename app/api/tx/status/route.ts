// GET /api/tx/status?sig=&lastValidBlockHeight=: mobile confirmation status.
// The verdict is blockhash-window based, never a bare-signature lookup: a
// missing status is `expired` only after the confirmed block height passes
// the caller's `lastValidBlockHeight` from the unsigned build response.
import { NextResponse } from "next/server"
import { z } from "zod"

import { withServerMetrics } from "@/lib/analytics/server"
import { withCompliance } from "@/lib/compliance/guard.server"
import { ApiError } from "@/lib/errors/messages"
import { isBase58Signature } from "@/lib/mobile/base58"
import { readMobileTxStatus } from "@/lib/mobile/status.server"

export const dynamic = "force-dynamic"

const ROUTE = "api/tx/status"

const querySchema = z.object({
  sig: z.string().refine(isBase58Signature),
  lastValidBlockHeight: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER),
})

async function handler(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams
  const lastValidBlockHeight = params.get("lastValidBlockHeight")
  if (!/^\d{1,20}$/.test(lastValidBlockHeight ?? "")) {
    throw new ApiError("invalid_request", 400)
  }
  const query = querySchema.safeParse({
    sig: params.get("sig") ?? undefined,
    lastValidBlockHeight,
  })
  if (!query.success) throw new ApiError("invalid_request", 400)

  const { signatureStatus, blockHeight, result } = await readMobileTxStatus(
    query.data.sig,
    query.data.lastValidBlockHeight
  )
  return NextResponse.json(
    {
      signature: query.data.sig,
      status: result.status,
      confirmationStatus: signatureStatus?.confirmationStatus ?? null,
      slot: signatureStatus ? String(signatureStatus.slot) : null,
      blockHeight: String(blockHeight),
      lastValidBlockHeight: query.data.lastValidBlockHeight,
      error: result.error,
    },
    { headers: { "cache-control": "no-store" } }
  )
}

export const GET = withServerMetrics(
  ROUTE,
  withCompliance("read", handler, { scope: ROUTE })
)
