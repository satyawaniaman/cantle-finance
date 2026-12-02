"use client"

// Wallet balances (design §3.7, AC-5e.5): `/api/balances`, SOL plus every
// listed token from SPL Token and Token-2022, refetched every 30 s and
// invalidated on tx confirm.
import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { analyticsHeaders } from "@/lib/analytics/client"
import { atomicString, base58Address } from "@/lib/markets/dto"

const balancesResponseSchema = z.object({
  sol: z.object({ lamports: atomicString }),
  tokens: z.array(
    z.object({
      mint: base58Address,
      symbol: z.string(),
      decimals: z.number().int().min(0).max(255),
      tokenProgram: z.enum(["token", "token-2022"]),
      amountAtomic: atomicString,
      usd: z.number(),
      stock: z
        .object({
          variantId: z.string(),
          ticker: z.string(),
          issuer: z.string(),
          multiplier: z.string().nullable(),
          sharesScaled: z.string().nullable(),
        })
        .nullable(),
    })
  ),
})

export interface WalletTokenBalance {
  mint: string
  symbol: string
  decimals: number
  tokenProgram: "token" | "token-2022"
  amountAtomic: bigint
  /** Display only; 0 when the server had no price. */
  usd: number
  stock: {
    variantId: string
    ticker: string
    issuer: string
    multiplier: string | null
    sharesScaled: bigint | null
  } | null
}

export interface BalancesData {
  lamports: bigint
  tokens: WalletTokenBalance[]
}

export function balancesQueryKey(owner: string | null) {
  return ["cantle", "balances", owner] as const
}

async function fetchBalances(owner: string): Promise<BalancesData> {
  const res = await fetch(`/api/balances?owner=${encodeURIComponent(owner)}`, {
    headers: analyticsHeaders(),
  })
  if (!res.ok) throw new Error(`balances ${res.status}`)
  const body = balancesResponseSchema.parse(await res.json())
  return {
    lamports: BigInt(body.sol.lamports),
    tokens: body.tokens.map((t) => ({
      ...t,
      amountAtomic: BigInt(t.amountAtomic),
      stock: t.stock
        ? {
            ...t.stock,
            sharesScaled: t.stock.sharesScaled
              ? BigInt(t.stock.sharesScaled)
              : null,
          }
        : null,
    })),
  }
}

export function useBalances(owner: string | null) {
  return useQuery({
    queryKey: balancesQueryKey(owner),
    queryFn: () => fetchBalances(owner!),
    enabled: owner !== null,
    refetchInterval: 30_000,
  })
}
