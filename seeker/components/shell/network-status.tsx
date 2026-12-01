"use client"

import { useStatus } from "@/hooks/use-status"
import { cn } from "@/lib/utils"

// RPC health as a dot plus a word (never colour alone): "Mainnet" while the
// RPC answers, "Degraded" when /api/status reports rpcOk false or fails.

export function NetworkStatus({ className }: { className?: string }) {
  const { data, isError, isPending } = useStatus()
  const degraded = isError || data?.rpcOk === false
  const label = degraded ? "Degraded" : "Mainnet"

  return (
    <span
      role="status"
      title={
        data?.slot != null ? `Slot ${data.slot.toLocaleString("en-US")}` : ""
      }
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full",
          isPending
            ? "bg-muted-foreground"
            : degraded
              ? "bg-warning"
              : "bg-success"
        )}
      />
      {label}
    </span>
  )
}
