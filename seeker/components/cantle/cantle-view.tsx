"use client"

import { IconChartBar, IconRefresh } from "@tabler/icons-react"

import { BuybacksTable } from "@/components/cantle/buybacks-table"
import { KpiCards } from "@/components/cantle/kpi-cards"
import { RevenueChart } from "@/components/cantle/revenue-chart"
import { StakingCard } from "@/components/cantle/staking-card"
import { TokenHeader } from "@/components/cantle/token-header"
import { EmptyState } from "@/components/shell/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCantleStats } from "@/hooks/use-cantle-stats"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { CANTLE_DECIMALS } from "@/lib/token/cantle"

// The live $CANTLE dashboard, rendered once NEXT_PUBLIC_CANTLE_MINT is set:
// the page header, the hero row, then "Revenue | Buybacks | Staking"
// underline tabs. While the stats load, the hero row keeps its labels and
// the revenue card keeps its frame.

function PanelSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <span className="sr-only">Loading</span>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  )
}

export function CantleView({ mint }: { mint: string }) {
  const query = useCantleStats()
  const stats = query.data ?? null
  const enter = useFirstLoadEnter(stats !== null)

  return (
    <div className="flex flex-col gap-6">
      <TokenHeader mint={mint} />
      {query.isError ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            role="alert"
            icon={IconChartBar}
            title="$CANTLE data is unavailable right now."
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
        <div className={enter.className} onAnimationEnd={enter.onAnimationEnd}>
          <KpiCards stats={stats} />
        </div>
      )}

      <Tabs defaultValue="revenue" className="gap-4">
        <TabsList variant="line">
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="buybacks">Buybacks</TabsTrigger>
          <TabsTrigger value="staking">Staking</TabsTrigger>
        </TabsList>
        <TabsContent value="revenue">
          {query.isError ? null : !stats ? (
            <PanelSkeleton />
          ) : stats.revenue ? (
            <RevenueChart revenue={stats.revenue} />
          ) : (
            <div className="rounded-xl border border-border bg-card">
              <EmptyState
                icon={IconChartBar}
                title={
                  stats.treasury === null
                    ? "Revenue tracking starts when fees are enabled"
                    : "Revenue data is temporarily unavailable"
                }
              />
            </div>
          )}
        </TabsContent>
        <TabsContent value="buybacks">
          {query.isError ? null : !stats ? (
            <PanelSkeleton />
          ) : (
            <BuybacksTable
              buybacks={stats.buybacks}
              decimals={stats.token?.decimals ?? CANTLE_DECIMALS}
            />
          )}
        </TabsContent>
        <TabsContent value="staking">
          <StakingCard />
        </TabsContent>
      </Tabs>
    </div>
  )
}
