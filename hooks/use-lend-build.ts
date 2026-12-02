"use client"

// POST /api/lend/build as a mutation (design §3.7, §7). The request carries
// the accepted terms version; the response is parsed with the DTO schema
// and converted to domain types. A non-200 becomes a `LendBuildError` with
// the server's code and fixed message (and, for `tx_too_large`, the step
// mode and venue link), so the action box can decide what comes next.
import { useMutation } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"
import { TERMS_VERSION } from "@/lib/compliance/terms"
import {
  ERROR_MESSAGES,
  isErrorCode,
  type ErrorCode,
} from "@/lib/errors/messages"
import {
  buildRequestToDto,
  lendBuildResponseSchema,
  previewFromDto,
} from "@/lib/markets/dto"
import type { BuildRequest, TxPreview } from "@/lib/markets/types"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

const errorSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  stepMode: z.boolean().optional(),
  venueUrl: z.string().nullable().optional(),
})

export class LendBuildError extends Error {
  readonly code: ErrorCode | "network"
  readonly status: number
  readonly stepMode: boolean | null
  readonly venueUrl: string | null

  constructor(args: {
    code: ErrorCode | "network"
    status: number
    message: string
    stepMode?: boolean | null
    venueUrl?: string | null
  }) {
    super(args.message)
    this.name = "LendBuildError"
    this.code = args.code
    this.status = args.status
    this.stepMode = args.stepMode ?? null
    this.venueUrl = args.venueUrl ?? null
  }
}

export interface LendBuild {
  txs: BuiltTransaction[]
  preview: TxPreview
  jupiterNftId: number | null
  /** Date.now() when the build returned (60 s freshness, design §3.7). */
  builtAt: number
}

async function postBuild(request: BuildRequest): Promise<LendBuild> {
  let res: Response
  try {
    res = await fetch("/api/lend/build", {
      method: "POST",
      headers: { "content-type": "application/json", ...analyticsHeaders() },
      body: JSON.stringify(buildRequestToDto(request, TERMS_VERSION)),
    })
  } catch {
    throw new LendBuildError({
      code: "network",
      status: 0,
      message: "Cantle could not be reached. Check your connection and retry.",
    })
  }
  const json: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const parsed = errorSchema.safeParse(json)
    const code =
      parsed.success && isErrorCode(parsed.data.error)
        ? parsed.data.error
        : "venue_error"
    throw new LendBuildError({
      code,
      status: res.status,
      // The server sends the fixed text; fall back to ours for the code.
      message: parsed.success
        ? (parsed.data.message ?? ERROR_MESSAGES[code])
        : ERROR_MESSAGES[code],
      stepMode: parsed.success ? (parsed.data.stepMode ?? null) : null,
      venueUrl: parsed.success ? (parsed.data.venueUrl ?? null) : null,
    })
  }
  const body = lendBuildResponseSchema.parse(json)
  return {
    txs: body.txs,
    preview: previewFromDto(body.preview),
    jupiterNftId: body.jupiterNftId ?? null,
    builtAt: Date.now(),
  }
}

export function useLendBuild() {
  return useMutation<LendBuild, LendBuildError | Error, BuildRequest>({
    mutationFn: postBuild,
    retry: false,
  })
}
