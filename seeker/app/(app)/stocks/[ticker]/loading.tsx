import { AssetHeaderSkeleton } from "@/components/stocks/asset-header"
import { PriceChartSkeleton } from "@/components/stocks/price-chart"
import { Skeleton } from "@/components/ui/skeleton"

function TradeCardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Swap</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Swap tokens and trade tokenized stocks, routed by Jupiter.
          </p>
        </div>
        <Skeleton className="size-8 rounded-lg" />
      </div>
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <div className="rounded-lg border border-border p-3">
          <p className="text-sm font-medium">In</p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-sm font-medium">Out</p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        </div>
        <div className="space-y-2 rounded-lg border border-border p-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
        </div>
        <Skeleton className="h-9 w-full rounded-lg" />
      </section>
    </div>
  )
}

function EveryTokenTableSkeleton() {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-medium">Every token</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Per-real-share prices use live multipliers; missing or stale rows stay
          —.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-sm sm:table-fixed">
          <caption className="sr-only">Loading every token variant</caption>
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="h-10 px-4 text-left font-normal">Token</th>
              <th className="h-10 px-3 text-left font-normal">Chain</th>
              <th className="h-10 px-3 text-right font-normal">
                Per real share
              </th>
              <th className="h-10 px-3 text-right font-normal">
                Vs fair value
              </th>
              <th className="h-10 px-3 text-right font-normal">Depth</th>
              <th className="h-10 px-4 text-right font-normal">
                Mint / contract
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 4 }, (_, index) => (
              <tr key={index} className="border-t border-border/60">
                <td className="px-4 py-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="mt-2 h-3 w-28" />
                </td>
                <td className="px-3 py-3">
                  <Skeleton className="h-4 w-14" />
                </td>
                <td className="px-3 py-3">
                  <Skeleton className="ml-auto h-4 w-16" />
                </td>
                <td className="px-3 py-3">
                  <Skeleton className="ml-auto h-4 w-14" />
                </td>
                <td className="px-3 py-3">
                  <Skeleton className="ml-auto h-4 w-14" />
                </td>
                <td className="px-4 py-3">
                  <Skeleton className="ml-auto h-4 w-24" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function StockLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <AssetHeaderSkeleton />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <aside className="min-w-0 self-start lg:col-start-2 lg:row-start-1">
          <TradeCardSkeleton />
        </aside>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <PriceChartSkeleton />
          <EveryTokenTableSkeleton />
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium">
              Issuer terms and eligibility
            </h2>
            <div className="mt-3 space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          </section>
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium">Asset facts</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
