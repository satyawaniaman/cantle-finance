"use client"

import { IconCheck } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

// Step mode (design §3.7, §10.2): a pair that does not fit in one Solana
// transaction runs as two single-leg flows, each reviewed and signed on
// its own. This lists the steps and marks the current one.

export interface StepInfo {
  label: string
  done: boolean
}

export function StepRunner({
  steps,
  current,
}: {
  steps: readonly StepInfo[]
  current: number
}) {
  return (
    <div className="rounded-lg border border-border px-3 py-2 text-sm">
      <p className="pb-1 font-medium">This needs two transactions</p>
      <ol className="flex flex-col gap-1">
        {steps.map((step, i) => (
          <li
            key={step.label}
            aria-current={i === current ? "step" : undefined}
            className={cn(
              "flex items-center gap-2",
              i === current ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <span className="font-mono tabular-nums">{i + 1}.</span>
            <span>{step.label}</span>
            {step.done ? (
              <>
                <IconCheck aria-hidden className="size-4 text-success" />
                <span className="sr-only">done</span>
              </>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  )
}
