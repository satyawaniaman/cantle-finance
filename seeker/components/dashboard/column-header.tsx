"use client"

import {
  IconChevronDown,
  IconChevronUp,
  IconSelector,
} from "@tabler/icons-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { SortState } from "@/lib/markets/sort"
import { cn } from "@/lib/utils"

// A sortable table header (steering design.md "Tables"): every header sorts,
// and a header with a tooltip carries a dotted underline. The sort button is
// the tooltip trigger, so there is one focusable element per header.

export function ColumnHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  tooltip,
  align = "right",
  className,
}: {
  label: string
  sortKey: K
  sort: SortState<K> | null
  onSort: (key: K) => void
  tooltip?: string
  align?: "left" | "right"
  className?: string
}) {
  const direction = sort?.key === sortKey ? sort.direction : null
  const Icon =
    direction === "asc"
      ? IconChevronUp
      : direction === "desc"
        ? IconChevronDown
        : IconSelector

  const buttonProps = {
    type: "button" as const,
    onClick: () => onSort(sortKey),
    className: cn(
      "inline-flex items-center gap-1 rounded-sm text-xs font-normal outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
      direction ? "text-foreground" : "text-muted-foreground"
    ),
  }

  const content = (
    <>
      <span
        className={cn(
          tooltip &&
            "underline decoration-muted-foreground decoration-dotted underline-offset-4"
        )}
      >
        {label}
      </span>
      <Icon aria-hidden className="size-3.5" />
    </>
  )

  return (
    <th
      scope="col"
      aria-sort={
        direction === "asc"
          ? "ascending"
          : direction === "desc"
            ? "descending"
            : "none"
      }
      className={cn(
        "h-10 px-3 font-normal",
        align === "right" ? "text-right" : "text-left",
        className
      )}
    >
      {tooltip ? (
        <Tooltip>
          <TooltipTrigger render={<button {...buttonProps} />}>
            {content}
          </TooltipTrigger>
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
      ) : (
        <button {...buttonProps}>{content}</button>
      )}
    </th>
  )
}
