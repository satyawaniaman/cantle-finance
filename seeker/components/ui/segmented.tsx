"use client"

import { cn } from "cn"

// A compact segmented control (design.md "Layout"): small pills in a
// `muted` track, the active pill on `accent`. Hand-rolled on buttons with
// `aria-pressed` inside a labelled group, so it needs no new primitive.

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  /** Accessible name of the group, e.g. "Range". */
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex h-7 items-center gap-0.5 rounded-lg bg-muted p-0.5",
        className
      )}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-6 items-center rounded-md px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
