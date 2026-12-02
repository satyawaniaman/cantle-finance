import { cn } from "@/lib/utils"

// Static 7d sparkline. Missing or flat data never invents a trend; callers
// render the em-dash branch instead of an empty chart.
export function Sparkline({
  values,
  className,
  label = "7 day price trend",
}: {
  values: readonly number[]
  className?: string
  label?: string
}) {
  const points = values.filter((value) => Number.isFinite(value))
  if (points.length < 2) {
    return <span className="text-muted-foreground">—</span>
  }

  const min = Math.min(...points)
  const max = Math.max(...points)
  const width = 96
  const height = 28
  const pad = 2
  const span = max - min
  const path = points
    .map((value, index) => {
      const x = pad + (index / (points.length - 1)) * (width - pad * 2)
      const y =
        span === 0
          ? height / 2
          : height - pad - ((value - min) / span) * (height - pad * 2)
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(" ")

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-7 w-24 text-muted-foreground", className)}
      preserveAspectRatio="none"
    >
      <polyline
        points={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
