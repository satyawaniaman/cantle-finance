"use client"

import { IconArrowUpRight } from "@tabler/icons-react"
import Link from "next/link"

import { isMarketId } from "@/lib/markets/ids"
import type { MarketId } from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// The Dashboard's pool tabs (AC-5b.1): the selected pool lives in the URL
// (`?pool=`), so a tab is a link and every view is shareable. The Kamino
// xStocks tab is hidden for an xStock-restricted visitor (§16.2). "All
// pools ↗" opens /pools.

export const POOL_LABELS: Record<MarketId, string> = {
  "kamino-xstocks": "Kamino xStocks",
  "kamino-main": "Kamino Main",
  "jupiter-lend": "Jupiter Lend",
}

export const POOL_ORDER: readonly MarketId[] = [
  "kamino-xstocks",
  "kamino-main",
  "jupiter-lend",
]

export const DEFAULT_POOL: MarketId = "kamino-xstocks"

/** The pool a `?pool=` value selects; unknown or missing values fall back. */
export function poolFromParam(
  value: string | null,
  xstockRestricted: boolean
): MarketId {
  const fallback = xstockRestricted ? "kamino-main" : DEFAULT_POOL
  if (!isMarketId(value)) return fallback
  if (xstockRestricted && value === "kamino-xstocks") return fallback
  return value
}

export function PoolTabs({
  selected,
  xstockRestricted,
}: {
  selected: MarketId
  xstockRestricted: boolean
}) {
  const pools = POOL_ORDER.filter(
    (id) => !(xstockRestricted && id === "kamino-xstocks")
  )
  return (
    <nav aria-label="Pools" className="flex items-center gap-4 sm:gap-5">
      {pools.map((id) => {
        const active = id === selected
        return (
          <Link
            key={id}
            href={`/?pool=${id}`}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-1 py-3 text-sm whitespace-nowrap outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-primary font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            )}
          >
            {POOL_LABELS[id]}
          </Link>
        )
      })}
    </nav>
  )
}

export function AllPoolsLink() {
  return (
    <Link
      href="/pools"
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm font-medium whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
    >
      All pools
      <IconArrowUpRight aria-hidden className="size-4" />
    </Link>
  )
}
