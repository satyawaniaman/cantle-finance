"use client"

// The owner's positions on every venue (design §3.7, AC-5e.9):
// `/api/positions`, refetched every 60 s and invalidated on tx confirm. It
// passes the Jupiter position NFT ids this browser remembers (`jnft`) so the
// server can skip a discovery scan, and stores every returned id > 0 under
// `positionNftStorageKey` (the `cantle:` prefix) for the next read.
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"
import {
  XSTOCK_BORROW_VAULTS,
  positionNftStorageKey,
  readStoredNftId,
} from "@/lib/jupiter/borrow"
import {
  marketIdSchema,
  positionFromDto,
  venuePositionDtoSchema,
} from "@/lib/markets/dto"
import type { MarketId, VenuePosition } from "@/lib/markets/types"

const positionsResponseSchema = z.object({
  positions: z.array(venuePositionDtoSchema),
  degraded: z.array(marketIdSchema),
  jupiterNftIds: z.record(z.string(), z.number().int().nonnegative()),
})

export interface PositionsData {
  positions: VenuePosition[]
  degraded: MarketId[]
}

export function positionsQueryKey(owner: string | null) {
  return ["cantle", "positions", owner] as const
}

/** `77:1234,78:99` from the ids remembered for this wallet. */
function storedHints(owner: string): string {
  const pairs: string[] = []
  for (const v of XSTOCK_BORROW_VAULTS) {
    const nft = readStoredNftId(owner, v.vaultId)
    if (nft !== null) pairs.push(`${v.vaultId}:${nft}`)
  }
  return pairs.join(",")
}

function rememberNftIds(owner: string, ids: Record<string, number>) {
  try {
    for (const [vault, nft] of Object.entries(ids)) {
      const vaultId = Number(vault)
      if (!Number.isInteger(vaultId) || nft <= 0) continue
      localStorage.setItem(positionNftStorageKey(owner, vaultId), String(nft))
    }
  } catch {
    // Storage full or disabled: the server rediscovers the ids next time.
  }
}

async function fetchPositions(owner: string): Promise<PositionsData> {
  const params = new URLSearchParams({ owner })
  const jnft = storedHints(owner)
  if (jnft) params.set("jnft", jnft)
  const res = await fetch(`/api/positions?${params}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`positions ${res.status}`)
  const body = positionsResponseSchema.parse(await res.json())
  rememberNftIds(owner, body.jupiterNftIds)
  return {
    positions: body.positions.map(positionFromDto),
    degraded: body.degraded,
  }
}

export function usePositions(owner: string | null) {
  return useQuery({
    queryKey: positionsQueryKey(owner),
    queryFn: () => fetchPositions(owner!),
    enabled: owner !== null,
    refetchInterval: 60_000,
  })
}
