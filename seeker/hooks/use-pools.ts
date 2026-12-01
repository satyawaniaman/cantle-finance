"use client"

// Pools page rows (design §3.7, §7.2): `/api/pools`, with "your equity"
// when an owner is given, refetched every 60 s.
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"
import { marketIdSchema, poolSummaryDtoSchema } from "@/lib/markets/dto"
import type { MarketId, PoolSummary } from "@/lib/markets/types"

const poolsResponseSchema = z.object({
  pools: z.array(poolSummaryDtoSchema),
  degraded: z.array(marketIdSchema),
})

export interface PoolsData {
  pools: PoolSummary[]
  degraded: MarketId[]
}

export function poolsQueryKey(owner: string | null) {
  return ["cantle", "pools", owner ?? "anon"] as const
}

async function fetchPools(owner: string | null): Promise<PoolsData> {
  const query = owner ? `?owner=${encodeURIComponent(owner)}` : ""
  const res = await fetch(`/api/pools${query}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`pools ${res.status}`)
  return poolsResponseSchema.parse(await res.json())
}

export function usePools(owner: string | null) {
  return useQuery({
    queryKey: poolsQueryKey(owner),
    queryFn: () => fetchPools(owner),
    refetchInterval: 60_000,
  })
}
