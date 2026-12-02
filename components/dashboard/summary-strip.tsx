import { Stat, StatSkeleton } from "@/components/shell/stat"
import { formatUsdCompact } from "@/lib/format"
import type { AssetMarket } from "@/lib/markets/types"

// Total deposits, total borrows and TVL (deposits − borrows) in USD for the
// selected pool (AC-5b.2), as the KPI cells heading the Dashboard card:
// hairline dividers, no box of their own. Display only. While the pool
// loads the labels stay and only the values are placeholders.

const LABELS = ["Total deposits", "Total borrows", "TVL"] as const

export function SummaryStrip({
  rows,
  loading,
}: {
  /** null while the pool loads or when it is unavailable. */
  rows: AssetMarket[] | null
  loading: boolean
}) {
  const deposits = rows?.reduce((s, r) => s + r.depositsUsd, 0) ?? null
  const borrows = rows?.reduce((s, r) => s + r.borrowsUsd, 0) ?? null
  const tvl = deposits !== null && borrows !== null ? deposits - borrows : null
  const values = [deposits, borrows, tvl]

  return (
    <dl
      aria-busy={loading}
      className="grid grid-cols-3 divide-x divide-border border-b border-border"
    >
      {LABELS.map((label, i) =>
        loading ? (
          <StatSkeleton key={label} label={label} className="px-4 py-3" />
        ) : (
          <Stat
            key={label}
            label={label}
            value={values[i] === null ? "—" : formatUsdCompact(values[i])}
            className="px-4 py-3"
          />
        )
      )}
    </dl>
  )
}
