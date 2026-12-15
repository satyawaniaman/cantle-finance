"use client"

import { IconPlugConnectedX, IconRefresh } from "@tabler/icons-react"
import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { AccountPanel } from "@/components/account/account-panel"
import { AccountSummaryStrip } from "@/components/account/account-summary-strip"
import { ActionDialog } from "@/components/action/action-dialog"
import { MarketTable } from "@/components/dashboard/market-table"
import {
  POOL_LABELS,
  PoolTabs,
  poolFromParam,
} from "@/components/dashboard/pool-tabs"
import { SummaryStrip } from "@/components/dashboard/summary-strip"
import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useMarkets } from "@/hooks/use-markets"
import { capture } from "@/lib/analytics/client"

// The Dashboard at `/` (design §3.5, AC-5b.1–AC-5b.11): pool tabs in the
// URL, a labelled asset search, the summary strip and the grouped market
// table. A venue that fails to load shows its name and a retry; the other
// tabs keep working. For an xStock-restricted visitor the API leaves out
// every xStock row and says so (`xstockRestricted`); the Kamino xStocks tab
// is then hidden and the Jupiter Lend tab explains why. The account panel
// is the right rail from 1024px and stacks below the table under that.

export function Dashboard() {
  const params = useSearchParams()
  // Sticky for the page load: once any markets response says the visitor is
  // xStock-restricted, the xStocks tab stays hidden while other tabs load.
  const [restricted, setRestricted] = useState(false)
  const pool = poolFromParam(params.get("pool"), restricted)
  const query = useMarkets(pool)
  if (query.data?.xstockRestricted && !restricted) setRestricted(true)

  const noticeShown = restricted && pool === "jupiter-lend"
  const noticeReported = useRef(false)
  useEffect(() => {
    if (!noticeShown || noticeReported.current) return
    noticeReported.current = true
    capture("geo_notice_viewed", { policy: "xstock_restricted" })
  }, [noticeShown])

  const [search, setSearch] = useState("")
  const degraded =
    query.isError || (query.data?.degraded.includes(pool) ?? false)
  const rows = query.data && !degraded ? query.data.markets : null

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <AccountSummaryStrip />
      <section
        aria-labelledby="dashboard-heading"
        className="min-w-0 rounded-xl border border-border bg-card"
      >
        <h1 id="dashboard-heading" className="sr-only">
          Dashboard
        </h1>
        <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-border px-4 pt-1">
          <PoolTabs selected={pool} xstockRestricted={restricted} />
          <div className="flex items-center gap-2 py-2">
            <Label
              htmlFor="asset-search"
              className="font-normal text-muted-foreground"
            >
              Search assets
            </Label>
            <Input
              id="asset-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Symbol or name"
              autoComplete="off"
              className="h-8 w-full sm:w-44"
            />
          </div>
        </div>

        <SummaryStrip rows={rows} loading={rows === null && !degraded} />

        {noticeShown ? (
          <p
            role="note"
            className="border-b border-border px-4 py-3 text-sm text-muted-foreground"
          >
            Tokenized stocks aren&apos;t available in your region.
          </p>
        ) : null}

        {degraded ? (
          <EmptyState
            role="alert"
            icon={IconPlugConnectedX}
            title={`${POOL_LABELS[pool]} is unavailable right now.`}
            hint="The other pools keep working. Try again in a moment."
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
          <MarketTable marketId={pool} rows={rows} search={search} />
        )}
      </section>
      <AccountPanel />
      <ActionDialog />
    </div>
  )
}
