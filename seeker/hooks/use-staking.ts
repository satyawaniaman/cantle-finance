"use client"

// Staking reads and builds (design §3.7, §18).
import { useMutation, useQuery } from "@tanstack/react-query"

import { LendBuildError } from "@/hooks/use-lend-build"
import { analyticsHeaders } from "@/lib/analytics/client"
import { TERMS_VERSION } from "@/lib/compliance/terms"
import { ERROR_MESSAGES, isErrorCode } from "@/lib/errors/messages"
import {
  stakeBuildResponseSchema,
  stakingResponseSchema,
} from "@/lib/staking/types"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"

export function stakingQueryKey(owner: string | null) {
  return ["streamflow", "staking", owner ?? "anon"] as const
}

export function useStaking(owner: string | null, enabled: boolean) {
  return useQuery({
    queryKey: stakingQueryKey(owner),
    queryFn: async () => {
      const qs = owner ? `?owner=${encodeURIComponent(owner)}` : ""
      const res = await fetch(`/api/staking${qs}`, {
        headers: analyticsHeaders(),
      })
      if (!res.ok) throw new Error(`staking ${res.status}`)
      return stakingResponseSchema.parse(await res.json())
    },
    enabled,
    refetchInterval: 60_000,
  })
}

export interface StakeBuildInput {
  owner: string
  action: "stake" | "unstake" | "claim"
  amountAtomic?: bigint
  durationSeconds?: number
  nonce?: number
}

export function useStakeBuild() {
  return useMutation<
    { txs: BuiltTransaction[] },
    LendBuildError | Error,
    StakeBuildInput
  >({
    retry: false,
    mutationFn: async (input) => {
      const res = await fetch("/api/staking/build", {
        method: "POST",
        headers: { "content-type": "application/json", ...analyticsHeaders() },
        body: JSON.stringify({
          ...input,
          amountAtomic: input.amountAtomic?.toString(),
          termsVersion: TERMS_VERSION,
        }),
      })
      const json: unknown = await res.json().catch(() => null)
      if (!res.ok) {
        const body = json as { error?: string; message?: string } | null
        const code = isErrorCode(body?.error) ? body.error : "venue_error"
        throw new LendBuildError({
          code,
          status: res.status,
          message: body?.message ?? ERROR_MESSAGES[code],
        })
      }
      return { txs: stakeBuildResponseSchema.parse(json).txs }
    },
  })
}
