import { formatUsdPrice } from "@/lib/format"
import { cn } from "@/lib/utils"

function pointsFor(values: readonly number[], width: number, height: number) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const padX = 4
  const padY = 10
  return {
    min,
    max,
    points: values
      .map((value, index) => {
        const x = padX + (index / (values.length - 1)) * (width - padX * 2)
        const y =
          span === 0
            ? height / 2
            : height - padY - ((value - min) / span) * (height - padY * 2)
        return `${x.toFixed(2)},${y.toFixed(2)}`
      })
      .join(" "),
  }
}

// Static seven-day fair-value chart. Values are rendered immediately as SVG;
// there is no rAF or number motion dependency.
export function PriceChart({
  values,
  title = "7 day fair value",
  className,
}: {
  values: readonly number[]
  title?: string
  className?: string
}) {
  const clean = values.filter((value) => Number.isFinite(value))
  return (
    <section
      className={cn("rounded-xl border border-border bg-card p-4", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium">{title}</h2>
        <span className="text-xs text-muted-foreground">7d</span>
      </div>
      {clean.length < 2 ? (
        <div className="flex h-48 items-center justify-center rounded-lg bg-muted/50">
          <p className="text-sm text-muted-foreground">No 7 day price data —</p>
        </div>
      ) : (
        <div>
          {(() => {
            const width = 720
            const height = 220
            const chart = pointsFor(clean, width, height)
            return (
              <>
                <svg
                  role="img"
                  aria-label={`${title}, range $${formatUsdPrice(chart.min)} to $${formatUsdPrice(chart.max)}`}
                  viewBox={`0 0 ${width} ${height}`}
                  className="h-48 w-full text-primary"
                  preserveAspectRatio="none"
                >
                  <polyline
                    points={chart.points}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <div className="mt-2 flex justify-between font-mono tabular-nums text-xs text-muted-foreground">
                  <span>${formatUsdPrice(chart.min)}</span>
                  <span>${formatUsdPrice(chart.max)}</span>
                </div>
              </>
            )
          })()}
        </div>
      )}
    </section>
  )
}

export function PriceChartSkeleton() {
  return (
    <section
      aria-busy="true"
      className="rounded-xl border border-border bg-card p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium">7 day fair value</h2>
        <span className="text-xs text-muted-foreground">7d</span>
      </div>
      <div className="h-48 cantle-skeleton rounded-lg" />
    </section>
  )
}
