"use client"

import { IconChevronRight } from "@tabler/icons-react"

import { HealthBadge } from "@/components/account/health-badge"
import { summarizeAccount } from "@/components/account/overview-card"
import { Skeleton } from "@/components/ui/skeleton"
import { usePositions } from "@/hooks/use-positions"
import { formatUsdCompact } from "@/lib/format"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The account summary as navigation (reference: the mobile trading app keeps
// balance and margin at the top of Home). Under lg the account panel sits
// below the market table, so this strip keeps net value and the lowest
// health factor visible above it, and jumps to the full panel. It shares the
// positions query cache with AccountPanel; nothing is fetched twice.
// Hidden while disconnected - the wallet button in the header already asks.

export function AccountSummaryStrip() {
  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const positions = usePositions(owner)

  if (owner === null) return null

  const summary = summarizeAccount(positions.data?.positions ?? [])
  const loading = positions.isPending

  return (
    <a
      href="#account"
      className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
    >
      <div className="min-w-0">
        <p className="text-[11px] tracking-wider text-muted-foreground uppercase">
          Account value
        </p>
        {loading ? (
          <Skeleton className="mt-1.5 h-4 w-20" />
        ) : (
          <p className="mt-0.5 font-mono tabular-nums text-sm">
            {positions.isError ? "—" : formatUsdCompact(summary.net)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 text-right">
          <p className="text-[11px] tracking-wider text-muted-foreground uppercase">
            Lowest health
          </p>
          {loading ? (
            <Skeleton className="mt-1.5 ml-auto h-4 w-16" />
          ) : positions.isError ? (
            <p className="mt-0.5 text-sm text-muted-foreground">Unavailable</p>
          ) : (
            <HealthBadge hfBps={summary.lowestHf} className="mt-0.5 text-xs" />
          )}
        </div>
        <IconChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="sr-only">Go to your account</span>
      </div>
    </a>
  )
}
