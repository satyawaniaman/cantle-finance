"use client"

import { IconCheck, IconWallet } from "@tabler/icons-react"

import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { useStockRoutes } from "@/hooks/use-stock-routes"
import { atomicToNumber } from "@/lib/borrow/limit"
import { formatPercent, formatTokenAmount } from "@/lib/format"
import { issuerById } from "@/lib/stocks/issuers"
import type { StockRouteRowDto } from "@/lib/stocks/routes.server"
import { formatShares } from "@/lib/stocks/shares"
import type { IssuerId } from "@/lib/stocks/types"
import type { SwapToken } from "@/lib/swap/tokens"
import { cn } from "@/lib/utils"

function truncate(mint: string) {
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`
}

function feeText(row: StockRouteRowDto, input: SwapToken) {
  const fee = row.platformFee ?? row.venueFee
  if (!fee) return "—"
  const decimals = fee.mint === input.mint ? input.decimals : row.decimals
  return `${formatTokenAmount(atomicToNumber(BigInt(fee.amountAtomic), decimals))} (${(fee.bps / 100).toFixed(2)}%)`
}

function RowSkeleton() {
  return (
    <div
      aria-hidden
      className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5"
    >
      <div className="space-y-1.5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-2.5 w-32" />
      </div>
      <Skeleton className="h-4 w-20" />
    </div>
  )
}

export function RoutesPanel({
  query,
  input,
  selectedMint,
  connected,
  onConnect,
  onSelect,
}: {
  query: ReturnType<typeof useStockRoutes>
  input: SwapToken
  selectedMint: string
  connected: boolean
  onConnect: () => void
  onSelect: (row: StockRouteRowDto) => void
}) {
  if (!connected) {
    return (
      <div className="rounded-lg border border-border bg-muted/30">
        <EmptyState
          icon={IconWallet}
          title="Connect to compare routes"
          hint="Connect your wallet to compare exact token variants by real shares."
          action={
            <Button size="sm" onClick={onConnect}>
              Connect
            </Button>
          }
          className="py-6"
        />
      </div>
    )
  }
  if (query.isPending) {
    return (
      <div
        aria-busy="true"
        className="space-y-2 rounded-lg border border-border bg-muted/30 p-3"
      >
        <span className="sr-only">Loading route comparison</span>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Route comparison</span>
          <span>refreshing</span>
        </div>
        <RowSkeleton />
        <RowSkeleton />
      </div>
    )
  }
  if (query.isError || !query.data) {
    return (
      <p
        role="alert"
        className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground"
      >
        Route comparison is unavailable right now.
      </p>
    )
  }
  const rows = query.data.routes
  return (
    <section
      aria-label="Variant route comparison"
      className="rounded-lg border border-border bg-muted/30 p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Compare exact variants by real shares</span>
        <span className="font-mono tabular-nums">
          refresh in {query.refreshIn}s
        </span>
      </div>
      <div className="space-y-1.5">
        {rows.map((row) => {
          const issuer = issuerById(row.issuer as IssuerId)
          const selected = row.mint === selectedMint
          return (
            <button
              key={row.variantId}
              type="button"
              aria-pressed={selected}
              onClick={() => row.status === "ok" && onSelect(row)}
              disabled={row.status !== "ok"}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                selected
                  ? "border-primary/60 bg-primary/10"
                  : "border-border/60 hover:bg-muted"
              )}
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {row.best ? (
                    <span className="rounded-sm bg-primary/15 px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase">
                      Most shares
                    </span>
                  ) : null}
                  {row.symbol} · {issuer?.short ?? row.issuer}
                  {selected ? (
                    <IconCheck aria-hidden className="size-3.5" />
                  ) : null}
                </span>
                <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">
                  {truncate(row.mint)}
                  {row.routeLabel ? ` · ${row.routeLabel}` : ""}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  fee {feeText(row, input)} · impact{" "}
                  {row.priceImpactPct === null
                    ? "—"
                    : formatPercent(row.priceImpactPct / 100)}{" "}
                  · ETA network
                </span>
                {row.status !== "ok" ? (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    No route: {row.reasons.join(", ") || "quote unavailable"}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 text-right font-mono tabular-nums text-sm">
                {row.sharesOutScaled
                  ? formatShares(BigInt(row.sharesOutScaled))
                  : "—"}
                <span className="block text-xs font-normal text-muted-foreground">
                  real shares
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
