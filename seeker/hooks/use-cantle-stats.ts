"use client"

// $CANTLE page data (design §3.7): `/api/cantle/stats`, refetched every 5 min.
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"

const day = z.object({
  date: z.string(),
  usd: z.number(),
  bySource: z.object({
    origination: z.number(),
    swap: z.number(),
    kaminoReferrer: z.number(),
  }),
})

export const cantleStatsSchema = z.object({
  token: z
    .object({
      mint: z.string(),
      decimals: z.number(),
      priceUsd: z.number().nullable(),
      supplyAtomic: z.string(),
      burnedAtomic: z.string(),
      fdvUsd: z.number().nullable(),
    })
    .nullable(),
  revenue: z
    .object({
      annualizedUsd: z.number(),
      last30dUsd: z.number(),
      series: z.array(day),
      kaminoReferrerUnclaimedUsd: z.number(),
      partial: z.boolean(),
      asOf: z.string(),
    })
    .nullable(),
  buybacks: z.array(
    z.object({
      date: z.string(),
      usdcSpentAtomic: z.string(),
      cantleBoughtAtomic: z.string(),
      cantleBurnedAtomic: z.string(),
      cantleToStakersAtomic: z.string(),
      swapSignature: z.string(),
      burnSignature: z.string(),
      fundSignature: z.string(),
    })
  ),
  treasury: z.string().nullable(),
})
export type CantleStatsDto = z.infer<typeof cantleStatsSchema>

export function useCantleStats(enabled = true) {
  return useQuery({
    queryKey: ["cantle", "stats"],
    queryFn: async () => {
      const res = await fetch("/api/cantle/stats", {
        headers: analyticsHeaders(),
      })
      if (!res.ok) throw new Error(`stats ${res.status}`)
      return cantleStatsSchema.parse(await res.json())
    },
    enabled,
    refetchInterval: 300_000,
    staleTime: 300_000,
  })
}
