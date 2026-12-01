"use client"

// Tokenized-stock catalog reads. Responses are already bigint-free DTOs;
// zod validation here is the boundary that keeps malformed server data out
// of components.
import { useQuery } from "@tanstack/react-query"

import { analyticsHeaders } from "@/lib/analytics/client"
import {
  stockDetailResponseSchema,
  stocksIndexResponseSchema,
  type StockDetailResponse,
  type StocksIndexResponse,
} from "@/lib/stocks/dto"

export function stocksQueryKey() {
  return ["stocks", "index"] as const
}

export function stockQueryKey(ticker: string) {
  return ["stocks", "asset", ticker.toUpperCase()] as const
}

async function fetchStocks(): Promise<StocksIndexResponse> {
  const res = await fetch("/api/stocks", { headers: analyticsHeaders() })
  if (!res.ok) throw new Error(`stocks ${res.status}`)
  return stocksIndexResponseSchema.parse(await res.json())
}

async function fetchStock(ticker: string): Promise<StockDetailResponse> {
  const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`stock ${res.status}`)
  return stockDetailResponseSchema.parse(await res.json())
}

export function useStocks() {
  return useQuery({
    queryKey: stocksQueryKey(),
    queryFn: fetchStocks,
    refetchInterval: 30_000,
  })
}

export function useStock(ticker: string | null) {
  return useQuery({
    queryKey: stockQueryKey(ticker ?? ""),
    queryFn: () => fetchStock(ticker!),
    enabled: ticker !== null && ticker.trim() !== "",
    refetchInterval: 30_000,
  })
}
