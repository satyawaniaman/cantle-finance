"use client"

// Comparative stock route quotes, refreshed every 15 s. `refreshIn` is a
// countdown in seconds derived from the query's last successful update.
import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { analyticsHeaders } from "@/lib/analytics/client"
import {
  stockRoutesResponseSchema,
  type StockRoutesResponse,
} from "@/lib/stocks/routes.server"

export interface StockRoutesParams {
  ticker: string
  mint: string
  amountAtomic: bigint
  direction: "buy" | "sell"
  slippageBps: number
}

export function stockRoutesQueryKey(p: StockRoutesParams) {
  return [
    "stocks",
    "routes",
    p.ticker.toUpperCase(),
    p.mint,
    p.amountAtomic.toString(),
    p.direction,
    p.slippageBps,
  ] as const
}

async function fetchStockRoutes(
  p: StockRoutesParams
): Promise<StockRoutesResponse> {
  const qs = new URLSearchParams({
    ticker: p.ticker,
    mint: p.mint,
    amount: p.amountAtomic.toString(),
    direction: p.direction,
    slippageBps: String(p.slippageBps),
  })
  const res = await fetch(`/api/stocks/routes?${qs.toString()}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`stock routes ${res.status}`)
  return stockRoutesResponseSchema.parse(await res.json())
}

export function useStockRoutes(p: StockRoutesParams | null) {
  const query = useQuery({
    queryKey: p ? stockRoutesQueryKey(p) : ["stocks", "routes", "none"],
    queryFn: () => fetchStockRoutes(p!),
    enabled: p !== null && p.amountAtomic > 0n,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  })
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
