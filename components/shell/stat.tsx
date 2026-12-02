import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

// One metric (design.md "Layout"): a small uppercase label, a tabular value,
// an optional delta chip and an optional muted sub-line. `sm` for KPI cells
// in a card header, `hero` for the big-number row at the top of a page.
// Render inside a <dl>. StatSkeleton keeps the real label and replaces only
// the value (and sub-line) with blocks of the same height, so nothing moves
// when the data lands.

type Size = "sm" | "hero"

const LABEL =
  "text-[11px] font-medium tracking-wider text-muted-foreground uppercase"

// Line boxes the value occupies: text-lg is 28px, text-4xl is 40px.
const VALUE: Record<Size, string> = {
  sm: "h-7 text-lg",
  hero: "h-10 text-4xl tracking-tight",
}
const VALUE_BLOCK: Record<Size, string> = {
  sm: "h-5 w-24",
  hero: "h-8 w-36",
}

export interface StatDelta {
  /** e.g. "+2.4%" or "Up 3"; a sign or a word, never colour alone. */
  text: string
  tone: "up" | "down"
}

export function Stat({
  label,
  value,
  sub,
  delta,
  size = "sm",
  className,
}: {
  label: React.ReactNode
  value: React.ReactNode
  sub?: React.ReactNode
  delta?: StatDelta
  size?: Size
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className={LABEL}>{label}</dt>
      <dd
        className={cn(
          "flex items-center gap-2 font-mono tabular-nums leading-none",
          VALUE[size]
        )}
      >
        <span className="truncate">{value}</span>
        {delta ? (
          <span
            className={cn(
              "rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium",
              delta.tone === "up" ? "text-success" : "text-destructive"
            )}
          >
            {delta.text}
          </span>
        ) : null}
      </dd>
      {sub ? (
        <dd className="min-h-4 text-xs text-muted-foreground">{sub}</dd>
      ) : null}
    </div>
  )
}

export function StatSkeleton({
  label,
  size = "sm",
  sub = false,
  className,
}: {
  label: React.ReactNode
  size?: Size
  /** Reserve the sub-line the loaded Stat shows. */
  sub?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className={LABEL}>{label}</dt>
      <dd className={cn("flex items-center", VALUE[size])}>
        <Skeleton className={VALUE_BLOCK[size]} />
      </dd>
      {sub ? (
        <dd className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-28" />
        </dd>
      ) : null}
    </div>
  )
}
