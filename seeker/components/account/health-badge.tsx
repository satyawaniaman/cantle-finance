import { healthBand, type HealthBand } from "@/lib/borrow/health"
import { formatHealthFactor } from "@/lib/format"
import { cn } from "@/lib/utils"

// A health factor as a number and a word (steering design.md
// "Accessibility": never colour alone). Bands from `healthBand`.

const WORDS: Record<HealthBand, string> = {
  safe: "Safe",
  caution: "Caution",
  at_risk: "At risk",
  liquidatable: "Liquidatable",
}

const TONES: Record<HealthBand, string> = {
  safe: "text-success",
  caution: "text-warning",
  at_risk: "text-destructive",
  liquidatable: "text-destructive",
}

export function HealthBadge({
  hfBps,
  className,
}: {
  /** null = no debt. */
  hfBps: bigint | null
  className?: string
}) {
  if (hfBps === null) {
    return (
      <span className={cn("text-sm text-muted-foreground", className)}>
        No debt
      </span>
    )
  }
  const band = healthBand(hfBps)
  return (
    <span
      className={cn("inline-flex items-baseline gap-1.5 text-sm", className)}
    >
      <span className="font-mono tabular-nums">
        {formatHealthFactor(hfBps)}
      </span>
      <span className={TONES[band]}>{WORDS[band]}</span>
    </span>
  )
}
