"use client"

import { IconAdjustmentsHorizontal } from "@tabler/icons-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

const PRESETS = [10, 50, 100, 300] as const

/** Max slippage in bps (1..300), presets only (design §13.3). */
export function SlippagePopover({
  value,
  onChange,
}: {
  value: number
  onChange: (bps: number) => void
}) {
  const id = useId()
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Slippage ${value / 100}%`}
          />
        }
      >
        <IconAdjustmentsHorizontal aria-hidden className="size-4" />
        <span className="font-mono tabular-nums">{value / 100}%</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <p id={id} className="text-sm font-medium">
          Max slippage
        </p>
        <div role="group" aria-labelledby={id} className="flex gap-2">
          {PRESETS.map((bps) => (
            <Button
              key={bps}
              type="button"
              size="sm"
              variant={bps === value ? "default" : "secondary"}
              aria-pressed={bps === value}
              onClick={() => onChange(bps)}
            >
              {bps / 100}%
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          The swap fails instead of filling below the minimum received.
        </p>
      </PopoverContent>
    </Popover>
  )
}
