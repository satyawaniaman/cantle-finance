"use client"

import {
  IconPlugConnectedX,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react"
import Link from "next/link"
import { useMemo, useState } from "react"

import { ColumnHeader } from "@/components/dashboard/column-header"
import { EmptyState } from "@/components/shell/empty-state"
import { Sparkline } from "@/components/stocks/sparkline"
import {
  StockFilters,
  type StockChainFilter,
  type StockIssuerFilter,
} from "@/components/stocks/stock-filters"
import { StockSearch } from "@/components/stocks/stock-search"
import { VariantCluster } from "@/components/stocks/variant-cluster"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useBalances } from "@/hooks/use-balances"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { useStocks } from "@/hooks/use-stocks"
import { formatUsdPrice } from "@/lib/format"
import {
  nextSort,
  sortRows,
  type SortAccessors,
  type SortState,
} from "@/lib/markets/sort"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"
import type { StockAssetSummaryDto } from "@/lib/stocks/dto"
import type { ChainId, IssuerId } from "@/lib/stocks/types"
import { cn } from "@/lib/utils"

export interface StocksCatalogMeta {
  chainsByTicker: Record<string, ChainId[]>
  tickersByMint: Record<string, string[]>
  registryCheckedAt: string
}

type StocksSortKey = "asset" | "variants" | "spark" | "change" | "fairValue"

const ACCESSORS: SortAccessors<StockAssetSummaryDto, StocksSortKey> = {
  asset: (asset) => asset.ticker.toLowerCase(),
  variants: (asset) => asset.variantCount,
  spark: (asset) => asset.spark7d.at(-1) ?? null,
  change: (asset) => asset.change24hPct,
  fairValue: (asset) => asset.fairValueUsd,
}

const CHAIN_ZERO: Record<ChainId, number> = {
  solana: 0,
  ethereum: 0,
  base: 0,
  bnb: 0,
  robinhood: 0,
}
const ISSUER_ZERO: Record<IssuerId, number> = {
  xstocks: 0,
  ondo: 0,
  backpack: 0,
  robinhood: 0,
  coinbase: 0,
  bstocks: 0,
  shift: 0,
}

const COLUMNS = 5

function formatPct(value: number): string {
  const sign = value > 0 ? "+" : ""
  return `${sign}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function AssetLogo({ ticker, logo }: { ticker: string; logo: string }) {
  return (
    <span
      aria-hidden
      className="relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-[0.65rem] font-medium text-muted-foreground uppercase"
    >
      {ticker.slice(0, 2)}
      {logo ? (
        <span
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${logo}")` }}
        />
      ) : null}
    </span>
  )
}

function RowSkeleton() {
  return (
    <tr
      aria-hidden
      className="border-t border-border/60 max-sm:block max-sm:px-3 max-sm:py-3 sm:h-14"
    >
      <td className="px-3 py-2 max-sm:block max-sm:px-0">
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-32" />
          </div>
        </div>
      </td>
      {Array.from({ length: COLUMNS - 1 }, (_, i) => (
        <td
          key={i}
          className="px-2 py-2 align-middle max-sm:hidden sm:text-right [&>div]:ml-auto"
        >
          <div className="flex w-fit flex-col items-end gap-1.5">
            <Skeleton className={i === 1 ? "h-7 w-24" : "h-3 w-14"} />
            {i !== 1 ? <Skeleton className="h-2.5 w-10" /> : null}
          </div>
        </td>
      ))}
    </tr>
  )
}

export function StocksTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="border-b border-border px-4 py-4">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-full sm:w-64" />
          <div className="grid gap-2 lg:grid-cols-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      </div>
      <table className="w-full border-collapse text-sm max-sm:block sm:table-fixed">
        <caption className="sr-only">Loading tokenized stocks</caption>
        <thead className="max-sm:hidden">
          <tr>
            {["Asset", "Variants", "7d", "24h", "Fair value"].map((label) => (
              <th
                key={label}
                scope="col"
                className="h-10 px-3 text-left text-xs font-normal text-muted-foreground first:pl-4 last:pr-4 sm:text-right sm:first:text-left"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {Array.from({ length: rows }, (_, i) => (
            <RowSkeleton key={i} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function StocksTable({
  catalogMeta,
}: {
  catalogMeta: StocksCatalogMeta
}) {
  const query = useStocks()
  const { active } = useActiveSolanaWallet()
  const balances = useBalances(active?.address ?? null)
  const [search, setSearch] = useState("")
  const [chain, setChain] = useState<StockChainFilter>("all")
  const [issuer, setIssuer] = useState<StockIssuerFilter>("all")
  const [sort, setSort] = useState<SortState<StocksSortKey> | null>(null)
  const assets = query.data?.assets ?? null
  const enter = useFirstLoadEnter(assets !== null)

  const counts = useMemo(() => {
    const chainCounts = { ...CHAIN_ZERO }
    const issuerCounts = { ...ISSUER_ZERO }
    for (const asset of assets ?? []) {
      for (const chainId of new Set(
        catalogMeta.chainsByTicker[asset.ticker] ?? []
      )) {
        chainCounts[chainId] += 1
      }
      for (const row of asset.coverage) {
        if (row.count > 0) issuerCounts[row.issuer] += 1
      }
    }
    return { chainCounts, issuerCounts }
  }, [assets, catalogMeta])

  const heldTickers = useMemo(() => {
    const held = new Set<string>()
    if (!active || !balances.data) return held
    for (const token of balances.data.tokens) {
      if (token.amountAtomic <= 0n) continue
      for (const ticker of catalogMeta.tickersByMint[token.mint] ?? []) {
        held.add(ticker)
      }
    }
    return held
  }, [active, balances.data, catalogMeta])

  const rows = useMemo(() => {
    if (!assets) return null
    const q = search.trim().toLowerCase()
    const filtered = assets.filter((asset) => {
      if (
        chain !== "all" &&
        !(catalogMeta.chainsByTicker[asset.ticker] ?? []).includes(chain)
      ) {
        return false
      }
      if (
        issuer !== "all" &&
        !asset.coverage.some((row) => row.issuer === issuer && row.count > 0)
      ) {
        return false
      }
      if (!q) return true
      return (
        asset.ticker.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q)
      )
    })
    return sortRows(filtered, sort, ACCESSORS, (asset) => asset.ticker)
  }, [assets, catalogMeta, chain, issuer, search, sort])

  function onSort(key: StocksSortKey) {
    setSort((current) =>
      nextSort(current, key, key === "asset" ? "asc" : "desc")
    )
  }

  function resetFilters() {
    setSearch("")
    setChain("all")
    setIssuer("all")
  }

  const filtering = search.trim() !== "" || chain !== "all" || issuer !== "all"

  return (
    <section
      aria-labelledby="stocks-table-heading"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <h2 id="stocks-table-heading" className="sr-only">
        Tokenized stock catalog
      </h2>
      <div className="flex flex-col gap-4 border-b border-border px-4 py-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <StockSearch value={search} onChange={setSearch} />
          <p className="text-xs text-muted-foreground">
            {assets === null
              ? "Loading catalog…"
              : `${rows?.length ?? 0} of ${assets.length} assets`}
            {query.data?.updatedAt
              ? ` · prices updated ${formatTime(query.data.updatedAt)}`
              : ""}
          </p>
        </div>
        <StockFilters
          chain={chain}
          issuer={issuer}
          chainCounts={counts.chainCounts}
          issuerCounts={counts.issuerCounts}
          totalAssets={assets?.length ?? 0}
          onChainChange={setChain}
          onIssuerChange={setIssuer}
        />
      </div>

      {query.isError ? (
        <EmptyState
          role="alert"
          icon={IconPlugConnectedX}
          title="Stocks are unavailable right now"
          hint="Market data could not be loaded. Try again in a moment."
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
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm max-sm:block sm:min-w-[760px] sm:table-fixed sm:[&_tr>*:first-child]:pl-4 sm:[&_tr>*:last-child]:pr-4">
            <caption className="sr-only">
              Real assets with tokenized variants. Column headers sort the
              table.
            </caption>
            <colgroup className="max-sm:hidden">
              <col className="w-[31%]" />
              <col className="w-[20%]" />
              <col className="w-[15%]" />
              <col className="w-[14%]" />
              <col />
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
                <ColumnHeader
                  label="Variants"
                  sortKey="variants"
                  sort={sort}
                  onSort={onSort}
                  tooltip="Token variants on every chain, with the count executable on Solana."
                />
                <ColumnHeader
                  label="7d"
                  sortKey="spark"
                  sort={sort}
                  onSort={onSort}
                  tooltip="Seven-day fair-value trend. Missing data stays an em dash."
                />
                <ColumnHeader
                  label="24h"
                  sortKey="change"
                  sort={sort}
                  onSort={onSort}
                  tooltip="Twenty-four hour fair-value change."
                />
                <ColumnHeader
                  label="Fair value"
                  sortKey="fairValue"
                  sort={sort}
                  onSort={onSort}
                  tooltip="Fair value of one real share, never a single token's price."
                />
              </tr>
            </thead>
            {rows === null ? (
              <tbody aria-busy="true" className="max-sm:block">
                {Array.from({ length: 10 }, (_, i) => (
                  <RowSkeleton key={i} />
                ))}
              </tbody>
            ) : rows.length === 0 ? (
              <tbody className="max-sm:block">
                <tr className="border-t border-border/60 max-sm:block">
                  <td colSpan={COLUMNS} className="max-sm:block">
                    <EmptyState
                      icon={IconSearch}
                      title={
                        filtering
                          ? "No stocks match these filters"
                          : "No stocks are in the launch catalog"
                      }
                      hint={
                        filtering
                          ? "Reset the search and filters to see every asset."
                          : "The verified registry is empty."
                      }
                      action={
                        filtering ? (
                          <Button variant="outline" onClick={resetFilters}>
                            Reset filters
                          </Button>
                        ) : null
                      }
                    />
                  </td>
                </tr>
              </tbody>
            ) : (
              <tbody
                className={cn("max-sm:block", enter.className)}
                onAnimationEnd={enter.onAnimationEnd}
              >
                {rows.map((asset) => {
                  const chains = catalogMeta.chainsByTicker[asset.ticker] ?? []
                  const held = heldTickers.has(asset.ticker)
                  return (
                    <tr
                      key={asset.ticker}
                      className="border-t border-border/60 transition-colors hover:bg-muted/35 max-sm:block max-sm:px-3 max-sm:py-3 sm:h-14"
                    >
                      <td className="px-3 py-2 max-sm:block max-sm:px-0 max-sm:pb-2">
                        <Link
                          href={`/stocks/${encodeURIComponent(asset.ticker)}`}
                          prefetch={false}
                          className="flex min-w-0 items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`View ${asset.name} ${asset.ticker}`}
                        >
                          <AssetLogo ticker={asset.ticker} logo={asset.logo} />
                          <span className="flex min-w-0 flex-col">
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="truncate font-medium">
                                {asset.ticker}
                              </span>
                              {held ? (
                                <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
                                  You hold
                                </span>
                              ) : null}
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {asset.name}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-2 align-middle max-sm:flex max-sm:items-center max-sm:justify-between max-sm:py-1 sm:text-right">
                        <span className="text-xs text-muted-foreground sm:hidden">
                          Variants
                        </span>
                        <VariantCluster
                          coverage={asset.coverage}
                          variantCount={asset.variantCount}
                          executableVariantCount={asset.executableVariantCount}
                          chainCount={Math.max(1, chains.length)}
                        />
                      </td>
                      <td className="px-2 py-2 align-middle max-sm:flex max-sm:items-center max-sm:justify-between max-sm:py-1 sm:text-right">
                        <span className="text-xs text-muted-foreground sm:hidden">
                          7d
                        </span>
                        <span className="inline-flex justify-end">
                          <Sparkline
                            values={asset.spark7d}
                            label={`${asset.ticker} 7 day price trend`}
                          />
                        </span>
                      </td>
                      <td className="px-2 py-2 align-middle max-sm:flex max-sm:items-center max-sm:justify-between max-sm:py-1 sm:text-right">
                        <span className="text-xs text-muted-foreground sm:hidden">
                          24h
                        </span>
                        {asset.change24hPct === null ? (
                          <span className="font-mono tabular-nums text-muted-foreground">
                            —
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "font-mono tabular-nums",
                              asset.change24hPct >= 0
                                ? "text-success"
                                : "text-destructive"
                            )}
                          >
                            {formatPct(asset.change24hPct)}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 align-middle max-sm:flex max-sm:items-center max-sm:justify-between max-sm:py-1 sm:text-right">
                        <span className="text-xs text-muted-foreground sm:hidden">
                          Fair value
                        </span>
                        <span className="flex flex-col sm:items-end">
                          {asset.fairValueUsd === null ? (
                            <span className="font-mono tabular-nums text-muted-foreground">
                              —
                            </span>
                          ) : (
                            <span className="font-mono tabular-nums">
                              ${formatUsdPrice(asset.fairValueUsd)}
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground">
                            {asset.marketSession ?? "session unknown"}
                          </span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            )}
          </table>
        </div>
      )}
      <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        Official lists checked {catalogMeta.registryCheckedAt || "—"}
        {query.data?.degraded.length
          ? " · some market-data sources are degraded; missing values show —"
          : ""}
      </div>
    </section>
  )
}
