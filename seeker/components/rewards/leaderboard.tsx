"use client"

import { IconTrophy } from "@tabler/icons-react"

import { EmptyState } from "@/components/shell/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { useLeaderboard } from "@/hooks/use-rewards"
import { truncateWallet } from "@/lib/points/leaderboard"
import { cn } from "@/lib/utils"

// The pseudonymous points leaderboard (design §3.7): rank, truncated
// wallet, points; the connected wallet's row says "You". While it loads,
// the headers stay and the rows are placeholders of the same height.

const ROW = "h-12 border-t border-border/60"

function RowSkeleton() {
  return (
    <tr aria-hidden className={ROW}>
      <td className="px-4 py-2">
        <Skeleton className="h-3 w-8" />
      </td>
      <td className="px-4 py-2">
        <Skeleton className="h-3 w-28" />
      </td>
      <td className="px-4 py-2">
        <Skeleton className="ml-auto h-3 w-16" />
      </td>
    </tr>
  )
}

export function Leaderboard({
  enabled,
  wallet,
}: {
  enabled: boolean
  wallet: string | null
}) {
  const query = useLeaderboard(enabled)
  const mine = wallet ? truncateWallet(wallet) : null
  const loading = enabled && query.isPending
  const enter = useFirstLoadEnter(!loading)

  if (!enabled || query.isError) {
    return (
      <div className="rounded-xl border border-border bg-card">
        <EmptyState
          role="status"
          icon={IconTrophy}
          title="The leaderboard is not available yet"
          hint="It opens with Rewards."
        />
      </div>
    )
  }

  if (query.data && query.data.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card">
        <EmptyState
          icon={IconTrophy}
          title="No points yet"
          hint="Be the first: deposit, borrow, swap or stake on Cantle."
        />
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Points leaderboard</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="h-10 px-4 font-normal">
              Rank
            </th>
            <th scope="col" className="h-10 px-4 font-normal">
              Wallet
            </th>
            <th scope="col" className="h-10 px-4 text-right font-normal">
              Points
            </th>
          </tr>
        </thead>
        {loading || !query.data ? (
          <tbody aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <RowSkeleton key={i} />
            ))}
          </tbody>
        ) : (
          <tbody
            className={enter.className}
            onAnimationEnd={enter.onAnimationEnd}
          >
            {query.data.map((r) => {
              const you = mine !== null && r.wallet === mine
              return (
                <tr
                  key={`${r.rank}:${r.wallet}`}
                  className={cn(ROW, you && "bg-muted/50")}
                >
                  <td className="px-4 py-2 font-mono tabular-nums">
                    #{r.rank}
                  </td>
                  <td className="px-4 py-2 font-mono">
                    {r.wallet}
                    {you ? (
                      <span className="ml-2 rounded-sm bg-primary px-1.5 py-0.5 font-sans text-xs text-primary-foreground">
                        You
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {BigInt(r.points).toLocaleString("en-US")}
                  </td>
                </tr>
              )
            })}
          </tbody>
        )}
      </table>
    </div>
  )
}
