import { cn } from "@/lib/utils"

// A centered empty state inside a card (design.md "Layout"): an icon, a
// one-line title and a one-line muted hint, with an optional action.

export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  role,
  className,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  title: React.ReactNode
  hint?: React.ReactNode
  action?: React.ReactNode
  role?: "status" | "alert"
  className?: string
}) {
  return (
    <div
      role={role}
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-4 py-12 text-center",
        className
      )}
    >
      <span className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon aria-hidden className="size-5" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {hint ? (
        <p className="max-w-xs text-sm text-muted-foreground">{hint}</p>
      ) : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  )
}
