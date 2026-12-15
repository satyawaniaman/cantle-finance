import { HealthBadge } from "@/components/account/health-badge"
import { legUsd } from "@/components/account/position-list"
import { POOL_LABELS } from "@/components/dashboard/pool-tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { formatUsdCompact } from "@/lib/format"
import type { VenuePosition } from "@/lib/markets/types"

// The account overview (design §3.7, AC-5e.1): net value, total deposits,
// total borrows, the lowest health factor across positions, and the health
// factor of each position. Health factors are the server's (Kamino: the
// lower of Cantle's and klend's); USD figures are display only.

function lowest(values: (bigint | null)[]): bigint | null {
  let min: bigint | null = null
  for (const v of values) {
    if (v !== null && (min === null || v < min)) min = v
  }
  return min
}

const LABELS = ["Net value", "Total deposits", "Total borrows"] as const

export interface AccountSummary {
  net: number
  deposits: number
  borrows: number
  lowestHf: bigint | null
}

/** Net value, deposits, borrows and the lowest health factor, in one place. */
export function summarizeAccount(
  positions: readonly VenuePosition[]
): AccountSummary {
  const net = positions.reduce((s, p) => s + p.netValueUsd, 0)
  const deposits = positions.reduce(
    (s, p) => s + p.deposits.reduce((t, l) => t + legUsd(l), 0),
    0
  )
  const borrows = positions.reduce(
    (s, p) => s + p.borrows.reduce((t, l) => t + legUsd(l), 0),
    0
  )
  const lowestHf = lowest(positions.map((p) => p.healthFactorBps))
  return { net, deposits, borrows, lowestHf }
}

/** The overview's shape with real labels and placeholder values. */
export function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
      <dl className="grid grid-cols-3 gap-2">
        {LABELS.map((label) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 flex h-5 items-center">
              <Skeleton className="h-3 w-14" />
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Lowest health factor
        </span>
        <Skeleton className="h-3.5 w-20" />
      </div>
    </div>
  )
}

export function OverviewCard({ positions }: { positions: VenuePosition[] }) {
  const { net, deposits, borrows, lowestHf } = summarizeAccount(positions)

  const values = [net, deposits, borrows]
  const stats = LABELS.map((label, i) => ({
    label,
    value: formatUsdCompact(values[i]),
  }))

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
      <dl className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-sm">{s.value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Lowest health factor
        </span>
        <HealthBadge hfBps={lowestHf} />
      </div>
      {positions.length > 0 ? (
        <ul className="flex flex-col gap-1.5 border-t border-border pt-3">
          {positions.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="truncate text-muted-foreground">
                {POOL_LABELS[p.marketId]}
                {p.deposits.length > 0
                  ? ` · ${p.deposits.map((d) => d.token.symbol).join(", ")}`
                  : ""}
              </span>
              <HealthBadge hfBps={p.healthFactorBps} className="text-xs" />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
