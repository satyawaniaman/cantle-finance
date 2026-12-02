"use client"

// Network status for the shell (design §3.7): `/api/status`, refetched every
// 30 s, parsed with zod so a malformed body is a query error, not a crash.
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"

const statusSchema = z.object({
  tps: z.number().nullable(),
  slot: z.number().nullable(),
  tvlUsd: z.number().nullable(),
  rpcOk: z.boolean(),
})

export type StatusDto = z.infer<typeof statusSchema>

export const STATUS_QUERY_KEY = ["cantle", "status"] as const

async function fetchStatus(): Promise<StatusDto> {
  const res = await fetch("/api/status", { headers: analyticsHeaders() })
  if (!res.ok) throw new Error(`status ${res.status}`)
  return statusSchema.parse(await res.json())
}

export function useStatus() {
  return useQuery({
    queryKey: STATUS_QUERY_KEY,
    queryFn: fetchStatus,
    refetchInterval: 30_000,
  })
}
