"use client"

import { IconChevronDown } from "@tabler/icons-react"

import type { AssetGroup, MarketId } from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// A collapsible group header inside the market table (AC-5b.4). The groups
// and their order per tab are design §9.3.

export const GROUPS: Record<
  MarketId,
  readonly { group: AssetGroup; label: string }[]
> = {
  "kamino-xstocks": [
    { group: "stables", label: "Borrow assets" },
    { group: "xstocks", label: "xStocks" },
  ],
  "kamino-main": [
    { group: "main", label: "Main assets" },
    { group: "stables", label: "Stablecoins" },
    { group: "lsts", label: "Liquid staking" },
  ],
  "jupiter-lend": [
    { group: "earn", label: "Earn" },
    { group: "vaults", label: "xStock vaults" },
  ],
}

export function GroupRow({
  label,
  count,
  open,
  onToggle,
  colSpan,
}: {
  label: string
  count: number
  open: boolean
  onToggle: () => void
  colSpan: number
}) {
  return (
    <tr className="bg-muted max-sm:block">
      <th
        scope="colgroup"
        colSpan={colSpan}
        className="px-3 py-2 text-left font-normal max-sm:block"
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="inline-flex items-center gap-2 rounded-sm text-xs font-medium tracking-wide uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconChevronDown
            aria-hidden
            className={cn(
              "size-4 transition-transform motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
          {label}
          <span className="font-mono tabular-nums text-muted-foreground">
            {count}
          </span>
        </button>
      </th>
    </tr>
  )
}
