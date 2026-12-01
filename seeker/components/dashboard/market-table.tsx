"use client"

import { IconSearch } from "@tabler/icons-react"
import { useMemo, useState } from "react"

import { ColumnHeader } from "@/components/dashboard/column-header"
import { GROUPS, GroupRow } from "@/components/dashboard/group-row"
import { MarketRow } from "@/components/dashboard/market-row"
import { EmptyState } from "@/components/shell/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import {
  nextSort,
  sortRows,
  type SortAccessors,
  type SortState,
} from "@/lib/markets/sort"
import type { AssetGroup, AssetMarket, MarketId } from "@/lib/markets/types"
import { cn } from "@/lib/utils"

// The grouped, sortable market table (AC-5b.3, AC-5b.4). Sorting applies
// inside each group, so a group never splits; ties keep registry order.

type MarketSortKey =
  "asset" | "deposits" | "borrows" | "ltv" | "depositApy" | "borrowApy"

const ACCESSORS: SortAccessors<AssetMarket, MarketSortKey> = {
  asset: (m) => m.token.symbol.toLowerCase(),
  deposits: (m) => m.depositsUsd,
  borrows: (m) => (m.kind === "jupiter-earn" ? null : m.borrowsUsd),
  ltv: (m) => (m.kind === "jupiter-earn" ? null : m.maxLtvBps),
  depositApy: (m) => m.depositApy,
  borrowApy: (m) => m.borrowApy,
}

const COLUMNS = 6

const HEADERS: {
  key: MarketSortKey
  label: string
  tooltip?: string
}[] = [
  { key: "deposits", label: "Deposits" },
  { key: "borrows", label: "Borrows" },
  {
    key: "ltv",
    label: "Max LTV / BW",
    tooltip:
      "Maximum loan-to-value / borrow weight. Hover a value for its liquidation threshold.",
  },
  {
    key: "depositApy",
    label: "Deposit APY",
    tooltip:
      "Annual percentage yield for depositing, compounded. Every venue is shown on the same APY basis.",
  },
  {
    key: "borrowApy",
    label: "Borrow APY",
    tooltip:
      "Annual percentage yield you pay to borrow, compounded. Every venue is shown on the same APY basis.",
  },
]

interface Section {
  group: AssetGroup
  label: string
  rows: AssetMarket[]
}

function sections(marketId: MarketId, rows: AssetMarket[]): Section[] {
  const known = GROUPS[marketId]
  const out: Section[] = known.map((g) => ({ ...g, rows: [] }))
  for (const row of rows) {
    let section = out.find((s) => s.group === row.group)
    if (!section) {
      section = { group: row.group, label: "Other assets", rows: [] }
      out.push(section)
    }
    section.rows.push(row)
  }
  return out.filter((s) => s.rows.length > 0)
}

// Loading shape: the pool's known group headers as real text, and rows
// shaped like MarketRow (same cells, padding and 56px height), so the
// loaded rows land where the placeholders were. The counts are the listed
// rows per group at launch; if a listing changes, only the rows after the
// last placeholder move.
const SKELETON_ROWS: Record<MarketId, Partial<Record<AssetGroup, number>>> = {
  "kamino-xstocks": { stables: 1, xstocks: 10 },
  "kamino-main": { main: 3, stables: 5, lsts: 4 },
  "jupiter-lend": { earn: 2, vaults: 4 },
}

function skeletonRows(marketId: MarketId, group: AssetGroup): number {
  return SKELETON_ROWS[marketId][group] ?? 2
}

function GroupHeaderSkeleton({ label }: { label: string }) {
  return (
    <tr className="bg-muted max-sm:block">
      <th
        scope="colgroup"
        colSpan={COLUMNS}
        className="px-3 py-2 text-left font-normal max-sm:block"
      >
        <span className="inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
          <span aria-hidden className="size-4" />
          {label}
        </span>
      </th>
    </tr>
  )
}

const SKELETON_CELL =
  "px-2 py-2 align-middle max-sm:hidden sm:text-right [&>div]:ml-auto"

function MarketRowSkeleton() {
  return (
    <tr
      aria-hidden
      className="border-t border-border/60 max-sm:block max-sm:px-3 max-sm:py-3 sm:h-14"
    >
      <td className="px-3 py-2 max-sm:block max-sm:px-0">
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </div>
      </td>
      {Array.from({ length: COLUMNS - 1 }, (_, i) => (
        <td key={i} className={SKELETON_CELL}>
          <div className="flex w-fit flex-col items-end gap-1.5">
            <Skeleton className="h-3 w-14" />
            {i < 2 ? <Skeleton className="h-2.5 w-10" /> : null}
          </div>
        </td>
      ))}
    </tr>
  )
}

export function MarketTable({
  marketId,
  rows,
  search,
}: {
  marketId: MarketId
  /** null while the market loads. */
  rows: AssetMarket[] | null
  search: string
}) {
  const [sort, setSort] = useState<SortState<MarketSortKey> | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const enter = useFirstLoadEnter(rows !== null)

  const grouped = useMemo(() => {
    if (!rows) return null
    const query = search.trim().toLowerCase()
    const matching = query
      ? rows.filter(
          (m) =>
            m.token.symbol.toLowerCase().includes(query) ||
            m.token.name.toLowerCase().includes(query)
        )
      : rows
    return sections(marketId, matching).map((s) => ({
      ...s,
      rows: sortRows(s.rows, sort, ACCESSORS),
    }))
  }, [rows, search, sort, marketId])

  function onSort(key: MarketSortKey) {
    setSort((current) =>
      nextSort(current, key, key === "asset" ? "asc" : "desc")
    )
  }

  function toggle(key: string) {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <table className="w-full border-collapse text-sm max-sm:block sm:table-fixed sm:[&_tr>*:first-child]:pl-4 sm:[&_tr>*:last-child]:pr-4">
      <caption className="sr-only">
        Assets in this pool. Column headers sort the table.
      </caption>
      {/* Fixed column widths, so the loaded rows keep the skeleton's grid. */}
      <colgroup className="max-sm:hidden">
        <col className="w-[27%]" />
        {HEADERS.map((h) => (
          <col key={h.key} />
        ))}
      </colgroup>
      <thead className="max-sm:hidden">
        <tr>
          <ColumnHeader
            label="Asset"
            sortKey="asset"
            sort={sort}
            onSort={onSort}
            align="left"
          />
          {HEADERS.map((h) => (
            <ColumnHeader
              key={h.key}
              label={h.label}
              sortKey={h.key}
              sort={sort}
              onSort={onSort}
              tooltip={h.tooltip}
              className="px-2 whitespace-nowrap"
            />
          ))}
        </tr>
      </thead>
      {grouped === null ? (
        GROUPS[marketId].map((g) => (
          <tbody key={g.group} aria-busy="true" className="max-sm:block">
            <GroupHeaderSkeleton label={g.label} />
            {Array.from({ length: skeletonRows(marketId, g.group) }, (_, i) => (
              <MarketRowSkeleton key={i} />
            ))}
          </tbody>
        ))
      ) : grouped.length === 0 ? (
        <tbody className="max-sm:block">
          <tr className="border-t border-border/60 max-sm:block">
            <td colSpan={COLUMNS} className="max-sm:block">
              <EmptyState
                icon={IconSearch}
                title={
                  search.trim()
                    ? `No assets match “${search.trim()}”`
                    : "No assets in this pool"
                }
                hint={
                  search.trim()
                    ? "Try another symbol or token name."
                    : "Pick another pool above."
                }
              />
            </td>
          </tr>
        </tbody>
      ) : (
        grouped.map((s) => {
          const key = `${marketId}:${s.group}`
          const open = !collapsed.has(key)
          return (
            <tbody
              key={key}
              className={cn("max-sm:block", enter.className)}
              onAnimationEnd={enter.onAnimationEnd}
            >
              <GroupRow
                label={s.label}
                count={s.rows.length}
                open={open}
                onToggle={() => toggle(key)}
                colSpan={COLUMNS}
              />
              {open
                ? s.rows.map((m) => <MarketRow key={m.id} market={m} />)
                : null}
            </tbody>
          )
        })
      )}
    </table>
  )
}
