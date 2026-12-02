import { Stat, StatSkeleton } from "@/components/shell/stat"
import type { CantleStatsDto } from "@/hooks/use-cantle-stats"
import {
  formatTokenAmount,
  formatUsdCompact,
  formatUsdPrice,
} from "@/lib/format"

// The $CANTLE hero row (Save Revenue layout, Hylo big-number stats): price,
// FDV, annualized revenue and burned, in one card. Null stats render the
// same cells with real labels and placeholder values.

const CELL = "px-5 py-5"
const LABELS = ["$CANTLE price", "FDV", "Ann. revenue", "Burned"] as const

export function KpiCards({ stats }: { stats: CantleStatsDto | null }) {
  const t = stats?.token ?? null
  const burned = t ? Number(BigInt(t.burnedAtomic)) / 10 ** t.decimals : null

  return (
    <dl
      aria-busy={stats === null}
      className="grid divide-border rounded-xl border border-border bg-card max-sm:divide-y sm:grid-cols-2 lg:grid-cols-4 lg:divide-x"
    >
      {stats === null ? (
        LABELS.map((label) => (
          <StatSkeleton
            key={label}
            label={label}
            size="hero"
            sub
            className={CELL}
          />
        ))
      ) : (
        <>
          <Stat
            label={LABELS[0]}
            size="hero"
            value={
              t?.priceUsd != null ? `$${formatUsdPrice(t.priceUsd, 6)}` : "—"
            }
            sub="Per token"
            className={CELL}
          />
          <Stat
            label={LABELS[1]}
            size="hero"
            value={t?.fdvUsd != null ? formatUsdCompact(t.fdvUsd) : "—"}
            sub="Fixed 1B supply"
            className={CELL}
          />
          <Stat
            label={LABELS[2]}
            size="hero"
            value={
              stats.revenue
                ? formatUsdCompact(stats.revenue.annualizedUsd)
                : "—"
            }
            sub={
              stats.treasury === null
                ? "Tracking starts when fees are enabled"
                : stats.revenue === null
                  ? "Temporarily unavailable"
                  : "Last 30 days × 365 / 30"
            }
            className={CELL}
          />
          <Stat
            label={LABELS[3]}
            size="hero"
            value={burned !== null ? formatTokenAmount(burned) : "—"}
            sub="Removed from the 1B supply"
            className={CELL}
          />
        </>
      )}
    </dl>
  )
}
