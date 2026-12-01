"use client"

import {
  IconPlugConnectedX,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react"
import { useMemo, useState } from "react"

import { ColumnHeader } from "@/components/dashboard/column-header"
import { POOL_LABELS, POOL_ORDER } from "@/components/dashboard/pool-tabs"
import { PoolRow, PoolRowSkeleton, poolKey } from "@/components/pools/pool-row"
import { EmptyState } from "@/components/shell/empty-state"
import { PageHeader } from "@/components/shell/page-header"
import { ProportionBar } from "@/components/shell/proportion-bar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { usePools } from "@/hooks/use-pools"
import { formatUsdCompact } from "@/lib/format"
import {
  nextSort,
  sortRows,
  type SortAccessors,
  type SortState,
} from "@/lib/markets/sort"
import type { PoolSummary } from "@/lib/markets/types"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"

// The Pools table (design §3.7, AC-5c.1): both Kamino markets, each Jupiter
// borrow vault and Jupiter Earn, with TVL and your equity. Sortable and
// searchable. There is no "Create pool": Cantle does not create markets.

type PoolSortKey = "assets" | "name" | "tvl" | "equity"

const ACCESSORS: SortAccessors<PoolSummary, PoolSortKey> = {
  assets: (p) => p.assetCount,
  name: (p) => p.label.toLowerCase(),
  tvl: (p) => p.tvlUsd,
  equity: (p) => p.yourEquityUsd,
}

const COLUMNS = 4

export function PoolsTable() {
  const { active } = useActiveSolanaWallet()
  const owner = active?.address ?? null
  const query = usePools(owner)
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<SortState<PoolSortKey> | null>(null)
  const enter = useFirstLoadEnter(query.data !== undefined)

  const rows = useMemo(() => {
    if (!query.data) return null
    const q = search.trim().toLowerCase()
    const matching = q
      ? query.data.pools.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.assets.some((a) => a.symbol.toLowerCase().includes(q))
        )
      : query.data.pools
    return sortRows(matching, sort, ACCESSORS, poolKey)
  }, [query.data, search, sort])

  function onSort(key: PoolSortKey) {
    setSort((s) => nextSort(s, key, key === "name" ? "asc" : "desc"))
  }

  const degraded = query.data?.degraded ?? []

  // TVL by venue market, from the rows already loaded (display only).
  const byVenue = useMemo(() => {
    if (!query.data) return null
    return POOL_ORDER.map((id) => {
      const value = query.data.pools
        .filter((p) => p.marketId === id)
        .reduce((s, p) => s + p.tvlUsd, 0)
      return { label: POOL_LABELS[id], value, display: formatUsdCompact(value) }
    })
  }, [query.data])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pools"
        subtitle="Every market and vault Cantle lists, with TVL and your equity."
        actions={
          <>
            <Label
              htmlFor="pool-search"
              className="font-normal text-muted-foreground"
            >
              Search pools
            </Label>
            <Input
              id="pool-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or asset"
              autoComplete="off"
              className="h-8 w-full sm:w-52"
            />
          </>
        }
      />

      {query.isError ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            role="alert"
            icon={IconPlugConnectedX}
            title="Pools are unavailable right now."
            hint="Try again in a moment."
            action={
              <Button
                variant="outline"
                onClick={() => void query.refetch()}
                disabled={query.isFetching}
                aria-busy={query.isFetching}
              >
                <IconRefresh aria-hidden />
                Retry
              </Button>
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border px-4 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                TVL by venue
              </h2>
              {degraded.length > 0 ? (
                <p role="status" className="text-xs text-muted-foreground">
                  {degraded.map((id) => POOL_LABELS[id]).join(", ")}{" "}
                  {degraded.length === 1 ? "is" : "are"} unavailable right now.
                </p>
              ) : null}
            </div>
            {byVenue ? (
              <ProportionBar label="TVL by venue" parts={byVenue} />
            ) : (
              <div aria-hidden className="flex flex-col gap-3">
                <Skeleton className="h-1.5 w-full rounded-full" />
                <div className="flex h-4 items-center gap-5">
                  {POOL_ORDER.map((id) => (
                    <Skeleton key={id} className="h-2.5 w-32" />
                  ))}
                </div>
              </div>
            )}
          </div>
          <table className="w-full min-w-xl border-collapse text-sm [&_thead_th:first-child]:pl-4 [&_thead_th:last-child]:pr-4">
            <caption className="sr-only">
              Pools with TVL and your equity. Column headers sort the table.
            </caption>
            <thead>
              <tr>
                <ColumnHeader
                  label="Pool assets"
                  sortKey="assets"
                  sort={sort}
                  onSort={onSort}
                  align="left"
                />
                <ColumnHeader
                  label="Pool name"
                  sortKey="name"
                  sort={sort}
                  onSort={onSort}
                  align="left"
                />
                <ColumnHeader
                  label="TVL"
                  sortKey="tvl"
                  sort={sort}
                  onSort={onSort}
                />
                <ColumnHeader
                  label="Your equity"
                  sortKey="equity"
                  sort={sort}
                  onSort={onSort}
                  tooltip="Your deposits minus your debt in this pool, in USD. Shown when a wallet is connected."
                />
              </tr>
            </thead>
            {rows === null ? (
              <tbody aria-busy="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <PoolRowSkeleton key={i} />
                ))}
              </tbody>
            ) : (
              <tbody
                className={enter.className}
                onAnimationEnd={enter.onAnimationEnd}
              >
                {rows.length === 0 ? (
                  <tr className="border-t border-border/60">
                    <td colSpan={COLUMNS}>
                      <EmptyState
                        icon={IconSearch}
                        title={
                          search.trim()
                            ? `No pools match “${search.trim()}”`
                            : "No pools to show"
                        }
                        hint={
                          search.trim()
                            ? "Try a pool name or an asset symbol."
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  rows.map((p) => <PoolRow key={poolKey(p)} pool={p} />)
                )}
              </tbody>
            )}
          </table>
        </div>
      )}
    </div>
  )
}
