"use client"

import { IconChartBar } from "@tabler/icons-react"
import { useId, useState } from "react"

import { EmptyState } from "@/components/shell/empty-state"
import { Label } from "@/components/ui/label"
import { Segmented } from "@/components/ui/segmented"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import type { CantleStatsDto } from "@/hooks/use-cantle-stats"
import { formatUsdCompact } from "@/lib/format"

// Daily revenue bars (design §17): SVG with a <title> per bar for screen
// readers and a visually hidden data table. 30D / 90D and a cumulative
// switch. Nothing animates.

type Revenue = NonNullable<CantleStatsDto["revenue"]>

const RANGES = [
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
] as const

const CARD_CLASS =
  "flex flex-col gap-3 rounded-xl border border-border bg-card p-4"

export function RevenueChartSkeleton() {
  return (
    <section
      aria-labelledby="revenue-title"
      aria-busy="true"
      className={CARD_CLASS}
    >
      <span className="sr-only">Loading revenue</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="revenue-title" className="font-medium">
          Revenue
        </h2>
        <div aria-hidden className="flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-[18.4px] w-[32px] items-center rounded-full bg-input px-px">
              <span className="block size-4 rounded-full bg-background dark:bg-foreground" />
            </span>
            <span>Cumulative</span>
          </div>
          <div className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-muted p-0.5">
            <span className="inline-flex h-6 items-center rounded-md bg-accent px-2 text-xs font-medium text-foreground">
              30D
            </span>
            <span className="inline-flex h-6 items-center rounded-md px-2 text-xs font-medium text-muted-foreground">
              90D
            </span>
          </div>
        </div>
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </section>
  )
}

export function RevenueChart({ revenue }: { revenue: Revenue }) {
  const [range, setRange] = useState<30 | 90>(30)
  const [cumulative, setCumulative] = useState(false)
  const switchId = useId()
  const days = revenue.series.slice(-range)
  const values = cumulative
    ? days.map((_, i) => days.slice(0, i + 1).reduce((a, d) => a + d.usd, 0))
    : days.map((d) => d.usd)
  const max = Math.max(1, ...values)
  const W = 600
  const H = 160
  const barW = days.length > 0 ? W / Math.max(days.length, range) : W

  return (
    <section aria-labelledby="revenue-title" className={CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="revenue-title" className="font-medium">
          Revenue
        </h2>
        <div className="flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Switch
              id={switchId}
              checked={cumulative}
              onCheckedChange={(v) => setCumulative(v === true)}
            />
            <Label htmlFor={switchId} className="font-normal">
              Cumulative
            </Label>
          </div>
          <Segmented
            label="Range"
            value={range}
            options={RANGES}
            onChange={setRange}
          />
        </div>
      </div>
      {revenue.partial ? (
        <p className="text-xs text-muted-foreground">
          Revenue history is still loading; older days fill in over the next few
          minutes.
        </p>
      ) : null}
      {days.length === 0 ? (
        <EmptyState
          icon={IconChartBar}
          title="No fee revenue recorded yet"
          hint="Daily revenue shows here once fees reach the treasury."
          className="py-8"
        />
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Daily revenue, last ${range} days`}
          className="h-40 w-full"
          preserveAspectRatio="none"
        >
          {values.map((v, i) => {
            const h = (v / max) * (H - 4)
            return (
              <rect
                key={days[i].date}
                x={i * barW + 1}
                y={H - h}
                width={Math.max(1, barW - 2)}
                height={h}
                className="fill-primary"
              >
                <title>{`${days[i].date}: ${formatUsdCompact(v)}`}</title>
              </rect>
            )
          })}
        </svg>
      )}
      <table className="sr-only">
        <caption>Revenue by day</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Revenue (USD)</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{formatUsdCompact(values[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground">
        Cantle origination and swap fees received by the treasury, valued at
        current prices. Unclaimed Kamino referrer fees:{" "}
        {formatUsdCompact(revenue.kaminoReferrerUnclaimedUsd)}.
      </p>
    </section>
  )
}
