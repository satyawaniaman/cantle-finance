import { cn } from "@/lib/utils"

// A thin stacked bar with a legend (design.md "Layout"): how a total splits
// across a few parts, e.g. TVL by venue. Segment colours come from existing
// tokens only, and every segment is named with its share in the legend, so
// the split never depends on colour alone. Widths are static; nothing
// animates.

const SEGMENT = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-success",
  "bg-muted-foreground",
] as const

export interface ProportionPart {
  label: string
  value: number
  /** Formatted value for the legend, e.g. "$12.4M". */
  display: string
}

export function ProportionBar({
  label,
  parts,
  className,
}: {
  /** Accessible name, e.g. "TVL by venue". */
  label: string
  parts: readonly ProportionPart[]
  className?: string
}) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0)
  const share = (v: number) => (total > 0 ? Math.max(0, v) / total : 0)
  const pct = (v: number) =>
    `${(share(v) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <div
        aria-hidden
        className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
      >
        {parts.map((p, i) =>
          share(p.value) > 0 ? (
            <span
              key={p.label}
              style={{ width: `${share(p.value) * 100}%` }}
              className={cn("h-full", SEGMENT[i % SEGMENT.length])}
            />
          ) : null
        )}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className={cn("size-2 rounded-full", SEGMENT[i % SEGMENT.length])}
            />
            <span className="text-muted-foreground">{p.label}</span>
            <span className="font-mono tabular-nums">{p.display}</span>
            <span className="font-mono tabular-nums text-muted-foreground">
              {pct(p.value)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
