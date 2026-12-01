import { cn } from "@/lib/utils"

interface CalloutProps {
  children: React.ReactNode
  /** "note" (default) is the accent aside; "warning" is the destructive
      tint, for rules a reader must not break. */
  variant?: "note" | "warning"
}

/** A bordered aside on the accent surface. */
export function Callout({ children, variant = "note" }: CalloutProps) {
  return (
    <aside
      className={cn(
        "rounded-lg border p-4 text-sm leading-relaxed",
        variant === "note" && "border-border bg-accent text-accent-foreground",
        variant === "warning" &&
          "border-destructive/30 bg-destructive/10 text-destructive"
      )}
    >
      {children}
    </aside>
  )
}
