"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"

import { TokenIcon } from "@/components/dashboard/asset-cell"
import { Skeleton } from "@/components/ui/skeleton"
import { formatUsdCompact } from "@/lib/format"
import type { PoolSummary } from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// One Pools row (AC-5c.1, AC-5c.2): the asset icon stack with "+N" for the
// assets not shown, the name, TVL and your equity ("—" when disconnected).
// The row opens the Dashboard on that pool's tab.

const STACK = 4

export function poolKey(p: PoolSummary): string {
  return `${p.marketId}:${p.kind}:${p.ref ?? ""}`
}

/** A placeholder shaped like PoolRow: icon stack, name, TVL and equity. */
export function PoolRowSkeleton() {
  return (
    <tr aria-hidden className="h-14 border-t border-border/60">
      <td className="py-2 pr-3 pl-4">
        <div className="flex items-center">
          {[0, 1, 2].map((i) => (
            <Skeleton
              key={i}
              className={cn(
                "size-7 rounded-full ring-2 ring-background",
                i > 0 && "-ml-1.5"
              )}
            />
          ))}
        </div>
      </td>
      <td className="px-3 py-2">
        <Skeleton className="h-3 w-28" />
      </td>
      <td className="px-3 py-2">
        <Skeleton className="ml-auto h-3 w-14" />
      </td>
      <td className="py-2 pr-4 pl-3">
        <Skeleton className="ml-auto h-3 w-10" />
      </td>
    </tr>
  )
}

export function PoolRow({ pool }: { pool: PoolSummary }) {
  const router = useRouter()
  const href = `/?pool=${pool.marketId}`
  const extra = pool.assetCount - Math.min(pool.assets.length, STACK)

  return (
    <tr
      onClick={() => router.push(href)}
      className="h-14 cursor-pointer border-t border-border/60 hover:bg-muted/40"
    >
      <td className="py-2 pr-3 pl-4">
        <span className="flex items-center">
          {pool.assets.slice(0, STACK).map((t, i) => (
            <TokenIcon
              key={`${t.mint}:${i}`}
              token={t}
              size={28}
              className={
                i > 0
                  ? "-ml-1.5 ring-2 ring-background"
                  : "ring-2 ring-background"
              }
            />
          ))}
          {extra > 0 ? (
            <span className="ml-2 font-mono tabular-nums text-xs text-muted-foreground">
              +{extra}
            </span>
          ) : null}
        </span>
      </td>
      <th scope="row" className="px-3 py-2 text-left font-normal">
        <Link
          href={href}
          onClick={(e) => e.stopPropagation()}
          className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pool.label}
        </Link>
      </th>
      <td className="px-3 py-2 text-right font-mono tabular-nums">
        {formatUsdCompact(pool.tvlUsd)}
      </td>
      <td className="py-2 pr-4 pl-3 text-right font-mono tabular-nums">
        {pool.yourEquityUsd === null
          ? "—"
          : formatUsdCompact(pool.yourEquityUsd)}
      </td>
    </tr>
  )
}
