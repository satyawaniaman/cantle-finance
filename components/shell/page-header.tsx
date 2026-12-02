import { cn } from "@/lib/utils"

// The page header (design.md "Layout"): a title, an optional one-line
// subtitle, an optional muted meta line (with a `success` dot when the data
// is live), and right-aligned actions such as a segmented control or a
// search field. Every product page except the Dashboard opens with it.

export function PageHeader({
  title,
  subtitle,
  meta,
  live = false,
  actions,
  icon,
  id,
  className,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  meta?: React.ReactNode
  /** Shows a `success` dot before `meta`. */
  live?: boolean
  actions?: React.ReactNode
  /** Decorative mark before the title. */
  icon?: React.ReactNode
  /** The h1 id, for a section that is labelled by the page title. */
  id?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1
          id={id}
          className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight"
        >
          {icon}
          {title}
        </h1>
        {subtitle ? (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
        {meta ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {live ? (
              <span aria-hidden className="size-1.5 rounded-full bg-success" />
            ) : null}
            {meta}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </div>
  )
}
