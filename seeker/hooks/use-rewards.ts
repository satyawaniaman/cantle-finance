"use client"

// Rewards reads and the settle trigger (design §3.7, §14.5). `useRewards`
// reports `unavailable` when the server answers 503 rewards_unavailable
// (no database configured), so the page can say Rewards are not live yet.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import { analyticsHeaders } from "@/lib/analytics/client"
import {
  leaderboardSchema,
  rewardsSummarySchema,
  type RewardsSummaryDto,
} from "@/lib/points/schema"

export class RewardsUnavailableError extends Error {
  constructor() {
    super("Rewards are not live yet.")
    this.name = "RewardsUnavailableError"
  }
}

export function rewardsQueryKey(wallet: string | null) {
  return ["cantle", "rewards", wallet ?? "anon"] as const
}

async function fetchRewards(wallet: string | null): Promise<RewardsSummaryDto> {
  const qs = wallet ? `?wallet=${encodeURIComponent(wallet)}` : ""
  const res = await fetch(`/api/rewards${qs}`, { headers: analyticsHeaders() })
  if (res.status === 503) throw new RewardsUnavailableError()
  if (!res.ok) throw new Error(`rewards ${res.status}`)
  return rewardsSummarySchema.parse(await res.json())
}

export function useRewards(wallet: string | null) {
  return useQuery({
    queryKey: rewardsQueryKey(wallet),
    queryFn: () => fetchRewards(wallet),
    refetchInterval: 60_000,
    retry: (count, err) =>
      !(err instanceof RewardsUnavailableError) && count < 1,
  })
}

export function useLeaderboard(enabled: boolean) {
  return useQuery({
    queryKey: ["cantle", "leaderboard"],
    queryFn: async () => {
      const res = await fetch("/api/rewards/leaderboard?limit=100", {
        headers: analyticsHeaders(),
      })
      if (res.status === 503) throw new RewardsUnavailableError()
      if (!res.ok) throw new Error(`leaderboard ${res.status}`)
      return leaderboardSchema.parse(await res.json()).rows
    },
    enabled,
    refetchInterval: 60_000,
    retry: false,
  })
}

const SETTLE_EVERY_MS = 10 * 60 * 1000
const settleKey = (wallet: string) => `seeker:points-settle:${wallet}`

/** POST /api/points/settle on load and after connect, at most once per 10 min per wallet. */
export function usePointsSettle(wallet: string | null, enabled: boolean) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: async (w: string) => {
      const res = await fetch("/api/points/settle", {
        method: "POST",
        headers: { "content-type": "application/json", ...analyticsHeaders() },
        body: JSON.stringify({ wallet: w }),
      })
      if (!res.ok) throw new Error(`settle ${res.status}`)
      return res.json() as Promise<unknown>
    },
    onSuccess: (_d, w) =>
      queryClient.invalidateQueries({ queryKey: rewardsQueryKey(w) }),
  })
  const { mutate } = mutation
  useEffect(() => {
    if (!wallet || !enabled) return
    try {
      const last = Number(localStorage.getItem(settleKey(wallet)) ?? 0)
      if (Date.now() - last < SETTLE_EVERY_MS) return
      localStorage.setItem(settleKey(wallet), String(Date.now()))
    } catch {
      // Storage disabled: settle once per page load.
    }
    mutate(wallet)
  }, [wallet, enabled, mutate])
  return mutation
}
