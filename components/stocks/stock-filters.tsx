"use client"

import type { ChainId, IssuerId } from "@/lib/stocks/types"
import { ISSUERS } from "@/lib/stocks/issuers"
import { cn } from "@/lib/utils"

export type StockChainFilter = ChainId | "all"
export type StockIssuerFilter = IssuerId | "all"

const CHAIN_OPTIONS: readonly { value: ChainId; label: string }[] = [
  { value: "solana", label: "Solana" },
  { value: "ethereum", label: "Ethereum" },
  { value: "base", label: "Base" },
  { value: "bnb", label: "BNB" },
  { value: "robinhood", label: "Robinhood" },
]

function FilterButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean
  label: string
  count: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active
          ? "border-primary/60 bg-primary/10 text-foreground"
          : "text-muted-foreground"
      )}
    >
      <span>{label}</span>
      <span className="font-mono tabular-nums text-xs text-muted-foreground">
        {count}
      </span>
    </button>
  )
}

// Labelled chain and issuer filters. Counts always describe the unfiltered
// catalog, so the controls do not erase their own context while filtering.
export function StockFilters({
  chain,
  issuer,
  chainCounts,
  issuerCounts,
  totalAssets,
  onChainChange,
  onIssuerChange,
}: {
  chain: StockChainFilter
  issuer: StockIssuerFilter
  chainCounts: Record<ChainId, number>
  issuerCounts: Record<IssuerId, number>
  totalAssets: number
  onChainChange: (value: StockChainFilter) => void
  onIssuerChange: (value: StockIssuerFilter) => void
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
          Chain
        </legend>
        <div className="flex flex-wrap gap-1.5">
          <FilterButton
            active={chain === "all"}
            label="All chains"
            count={totalAssets}
            onClick={() => onChainChange("all")}
          />
          {CHAIN_OPTIONS.map((option) => (
            <FilterButton
              key={option.value}
              active={chain === option.value}
              label={option.label}
              count={chainCounts[option.value] ?? 0}
              onClick={() => onChainChange(option.value)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
          Issuer
        </legend>
        <div className="flex flex-wrap gap-1.5">
          <FilterButton
            active={issuer === "all"}
            label="All issuers"
            count={totalAssets}
            onClick={() => onIssuerChange("all")}
          />
          {ISSUERS.map((option) => (
            <FilterButton
              key={option.id}
              active={issuer === option.id}
              label={option.short}
              count={issuerCounts[option.id] ?? 0}
              onClick={() => onIssuerChange(option.id)}
            />
          ))}
        </div>
      </fieldset>
    </div>
  )
}
