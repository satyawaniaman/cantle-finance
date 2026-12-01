"use client"

// Dashboard rows for one market (design §3.7): `/api/markets?market=`,
// refetched every 30 s. The body is parsed with the DTO schema and converted
// to domain types, so components only ever see bigint amounts and rates
// already on one APY basis (the adapter normalised them; nothing here
// converts a rate).
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"
import {
  assetMarketDtoSchema,
  assetMarketFromDto,
  marketIdSchema,
} from "@/lib/markets/dto"
import type { AssetMarket, MarketId } from "@/lib/markets/types"

const marketsResponseSchema = z.object({
  markets: z.array(assetMarketDtoSchema),
  degraded: z.array(marketIdSchema),
  xstockRestricted: z.boolean(),
  fees: z.object({ swapFeeBps: z.number() }),
  updatedAt: z.string(),
})

export interface MarketsData {
  markets: AssetMarket[]
  degraded: MarketId[]
  xstockRestricted: boolean
  swapFeeBps: number
  updatedAt: string
}

export function marketsQueryKey(marketId: MarketId) {
  return [
    marketId === "jupiter-lend" ? "jupiter" : "kamino",
    "markets",
    marketId,
  ] as const
}

async function fetchMarkets(marketId: MarketId): Promise<MarketsData> {
  const res = await fetch(`/api/markets?market=${marketId}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`markets ${res.status}`)
  const body = marketsResponseSchema.parse(await res.json())
  return {
    markets: body.markets.map(assetMarketFromDto),
    degraded: body.degraded,
    xstockRestricted: body.xstockRestricted,
    swapFeeBps: body.fees.swapFeeBps,
    updatedAt: body.updatedAt,
  }
}

export function useMarkets(marketId: MarketId) {
  return useQuery({
    queryKey: marketsQueryKey(marketId),
    queryFn: () => fetchMarkets(marketId),
    refetchInterval: 30_000,
  })
}
