"use client"

// Swap quote and build (design §3.7, §13). The quote refetches every 15 s
// while the tab is visible; the build is a mutation that re-quotes on the
// server, so the quote shown here is display only.
import { useMutation, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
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
  swapExecuteResponseSchema,
  swapQuoteDtoSchema,
  type SwapExecutionDto,
  type SwapExecuteResponseDto,
  type SwapPreviewDto,
  type SwapQuoteDto,
} from "@/lib/swap/schema"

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
  const query = useQuery({
    queryKey: p ? swapQuoteKey(p) : ["jupiter", "quote", "none"],
    queryFn: () => fetchQuote(p!),
    enabled: p !== null && p.amountAtomic > 0n,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  })
  // Seconds until the next 15 s refresh, shown with the quote so a number is
  // never mistaken for live (same pattern as useStockRoutes).
  const [refreshIn, setRefreshIn] = useState(15)
  useEffect(() => {
    const tick = () => {
      const elapsed = Date.now() - (query.dataUpdatedAt || Date.now())
      setRefreshIn(Math.max(0, Math.ceil((15_000 - elapsed) / 1000)))
    }
    tick()
    const id = setInterval(tick, 1_000)
    return () => clearInterval(id)
  }, [query.dataUpdatedAt])
  return { ...query, refreshIn }
}

export interface SwapBuild {
  execution: SwapExecutionDto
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
  return {
    execution: body.execution,
    preview: body.preview,
    builtAt: Date.now(),
  }
}

export function useSwapBuild() {
  return useMutation<
    SwapBuild,
    LendBuildError | Error,
    SwapParams & { owner: string }
  >({ mutationFn: postSwapBuild, retry: false })
}

export interface SwapExecuteParams {
  owner: string
  inputMint: string
  outputMint: string
  signedTransaction: string
  requestId: string
  proof: string
}

async function postSwapExecute(
  p: SwapExecuteParams
): Promise<SwapExecuteResponseDto> {
  let res: Response
  try {
    res = await fetch("/api/swap/execute", {
      method: "POST",
      headers: { "content-type": "application/json", ...analyticsHeaders() },
      body: JSON.stringify({
        owner: p.owner,
        inputMint: p.inputMint,
        outputMint: p.outputMint,
        signedTransaction: p.signedTransaction,
        requestId: p.requestId,
        proof: p.proof,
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
  return swapExecuteResponseSchema.parse(await res.json())
}

export function useSwapExecute() {
  return useMutation<
    SwapExecuteResponseDto,
    LendBuildError | Error,
    SwapExecuteParams
  >({ mutationFn: postSwapExecute, retry: false })
}
