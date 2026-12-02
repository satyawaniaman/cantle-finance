"use client"

import { IconBuildingBank } from "@tabler/icons-react"
import Link from "next/link"
import { useMemo } from "react"

import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { BalancesData, WalletTokenBalance } from "@/hooks/use-balances"
import { atomicToNumber } from "@/lib/borrow/limit"
import { formatTokenAmount, formatUsdCompact } from "@/lib/format"
import { issuerById } from "@/lib/stocks/issuers"
import { formatShares } from "@/lib/stocks/shares"
import type { IssuerId } from "@/lib/stocks/types"

interface StockGroup {
  ticker: string
  totalUsd: number
  totalShares: bigint | null
  rows: WalletTokenBalance[]
}

function groupStocks(balances: BalancesData | undefined): StockGroup[] {
  const groups = new Map<string, StockGroup>()
  for (const row of balances?.tokens ?? []) {
    if (!row.stock || row.amountAtomic <= 0n) continue
    const group = groups.get(row.stock.ticker) ?? {
      ticker: row.stock.ticker,
      totalUsd: 0,
      totalShares: 0n,
      rows: [],
    }
    group.totalUsd += row.usd
    if (group.totalShares !== null && row.stock.sharesScaled !== null) {
      group.totalShares += row.stock.sharesScaled
    } else if (row.stock.sharesScaled === null) {
      group.totalShares = null
    }
    group.rows.push(row)
    groups.set(row.stock.ticker, group)
  }
  return [...groups.values()].sort((a, b) => b.totalUsd - a.totalUsd)
}

function StockRowsSkeleton() {
  return (
    <div
      aria-busy="true"
      className="space-y-2 border-t border-border/60 px-4 py-3"
    >
      <span className="sr-only">Loading stock holdings</span>
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-28" />
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-12" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function StockHoldings({
  balances,
  loading,
  failed,
}: {
  balances: BalancesData | undefined
  loading: boolean
  failed: boolean
}) {
  const groups = useMemo(() => groupStocks(balances), [balances])

  return (
    <section aria-labelledby="stock-holdings-heading">
      <h3
        id="stock-holdings-heading"
        className="px-4 pt-3 pb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase"
      >
        Stock holdings
      </h3>
      {failed ? (
        <p
          role="alert"
          className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground"
        >
          Stock holdings are unavailable right now.
        </p>
      ) : loading ? (
        <StockRowsSkeleton />
      ) : groups.length === 0 ? (
        <div className="border-t border-border/60">
          <EmptyState
            icon={IconBuildingBank}
            title="No stocks yet"
            hint="Buy tokenized stocks to see real shares here."
            action={
              <Button
                size="sm"
                render={<Link href="/stocks" prefetch={false} />}
              >
                Buy stocks
              </Button>
            }
            className="py-7"
          />
        </div>
      ) : (
        <div className="border-t border-border/60">
          {groups.map((group) => (
            <div
              key={group.ticker}
              className="border-b border-border/60 px-4 py-3 last:border-b-0"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/stocks/${encodeURIComponent(group.ticker)}`}
                    prefetch={false}
                    className="rounded-md font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {group.ticker}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {group.totalShares === null
                      ? "Real shares —"
                      : `${formatShares(group.totalShares)} real shares`}
                  </p>
                </div>
                <p className="font-mono tabular-nums text-sm">
                  {formatUsdCompact(group.totalUsd)}
                </p>
              </div>
              <ul className="mt-2 space-y-1.5">
                {group.rows.map((row) => {
                  const stock = row.stock!
                  const issuer = issuerById(stock.issuer as IssuerId)
                  return (
                    <li
                      key={row.mint}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="min-w-0 truncate text-muted-foreground">
                        {issuer?.short ?? stock.issuer} · {row.symbol}
                      </span>
                      <span className="flex shrink-0 flex-col items-end font-mono tabular-nums">
                        <span>
                          {stock.sharesScaled === null
                            ? "—"
                            : formatShares(stock.sharesScaled)}{" "}
                          shares
                        </span>
                        <span className="text-muted-foreground">
                          {formatTokenAmount(
                            atomicToNumber(row.amountAtomic, row.decimals)
                          )}{" "}
                          {row.symbol} · {formatUsdCompact(row.usd)}
                        </span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
