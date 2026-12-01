"use client"

// Swap quote and build (design §3.7, §13). The quote refetches every 15 s
// while the tab is visible; the build is a mutation that re-quotes on the
// server, so the quote shown here is display only.
import { useMutation, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { LendBuildError } from "@/hooks/use-lend-build"
import { analyticsHeaders } from "@/lib/analytics/client"
import { TERMS_VERSION } from "@/lib/compliance/terms"
import {
  ERROR_MESSAGES,
  isErrorCode,
  type ErrorCode,
} from "@/lib/errors/messages"
import {
  swapBuildResponseSchema,
  swapQuoteDtoSchema,
  type SwapPreviewDto,
  type SwapQuoteDto,
} from "@/lib/swap/schema"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

const errorSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
})

async function toError(res: Response): Promise<LendBuildError> {
  const parsed = errorSchema.safeParse(await res.json().catch(() => null))
  const code: ErrorCode =
    parsed.success && isErrorCode(parsed.data.error)
      ? parsed.data.error
      : "venue_error"
  return new LendBuildError({
    code,
    status: res.status,
    message:
      parsed.success && parsed.data.message
        ? parsed.data.message
        : ERROR_MESSAGES[code],
  })
}

export interface SwapParams {
  inputMint: string
  outputMint: string
  amountAtomic: bigint
  slippageBps: number
}

export function swapQuoteKey(p: SwapParams) {
  return [
    "jupiter",
    "quote",
    p.inputMint,
    p.outputMint,
    p.amountAtomic.toString(),
    p.slippageBps,
  ] as const
}

async function fetchQuote(p: SwapParams): Promise<SwapQuoteDto> {
  const qs = new URLSearchParams({
    input: p.inputMint,
    output: p.outputMint,
    amount: p.amountAtomic.toString(),
    slippageBps: String(p.slippageBps),
  })
  const res = await fetch(`/api/swap/quote?${qs.toString()}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw await toError(res)
  return swapQuoteDtoSchema.parse(await res.json())
}

export function useSwapQuote(p: SwapParams | null) {
  return useQuery({
    queryKey: p ? swapQuoteKey(p) : ["jupiter", "quote", "none"],
    queryFn: () => fetchQuote(p!),
    enabled: p !== null && p.amountAtomic > 0n,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  })
}

export interface SwapBuild {
  txs: BuiltTransaction[]
  preview: SwapPreviewDto
  builtAt: number
}

async function postSwapBuild(
  p: SwapParams & { owner: string }
): Promise<SwapBuild> {
  let res: Response
  try {
    res = await fetch("/api/swap/build", {
      method: "POST",
      headers: { "content-type": "application/json", ...analyticsHeaders() },
      body: JSON.stringify({
        owner: p.owner,
        inputMint: p.inputMint,
        outputMint: p.outputMint,
        amountAtomic: p.amountAtomic.toString(),
        slippageBps: p.slippageBps,
        termsVersion: TERMS_VERSION,
      }),
    })
  } catch {
    throw new LendBuildError({
      code: "network",
      status: 0,
      message: "Cantle could not be reached. Check your connection and retry.",
    })
  }
  if (!res.ok) throw await toError(res)
  const body = swapBuildResponseSchema.parse(await res.json())
  return { txs: body.txs, preview: body.preview, builtAt: Date.now() }
}

export function useSwapBuild() {
  return useMutation<
    SwapBuild,
    LendBuildError | Error,
    SwapParams & { owner: string }
  >({ mutationFn: postSwapBuild, retry: false })
}
