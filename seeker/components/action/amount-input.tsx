"use client"

import { useId } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { atomicToNumber } from "@/lib/borrow/limit"
import { formatTokenAmount } from "@/lib/format"

// The amount field of the action box (AC-5d.2): a visible label, the
// balance it is measured against, and Max. The typed text is parsed
// straight into atomic units (no float), and Max writes the exact bigint
// the caller computed.

/** "1.5" at 6 decimals → 1_500_000n. null for empty or malformed input or too many decimals. */
export function parseAmountAtomic(
  text: string,
  decimals: number
): bigint | null {
  const t = text.trim()
  if (!/^\d*(\.\d*)?$/.test(t) || t === "" || t === ".") return null
  const [whole, frac = ""] = t.split(".")
  if (frac.length > decimals) return null
  return BigInt(`${whole || "0"}${frac.padEnd(decimals, "0")}`)
}

/** 1_500_000n at 6 decimals → "1.5". Exact. */
export function atomicToInput(atomic: bigint, decimals: number): string {
  if (decimals === 0) return atomic.toString()
  const s = atomic.toString().padStart(decimals + 1, "0")
  const whole = s.slice(0, s.length - decimals)
  const frac = s.slice(s.length - decimals).replace(/0+$/, "")
  return frac ? `${whole}.${frac}` : whole
}

export function AmountInput({
  label,
  symbol,
  decimals,
  value,
  onChange,
  balanceLabel,
  balanceAtomic,
  maxAtomic,
  onMax,
  invalid,
  describedBy,
  disabled,
}: {
  label: string
  symbol: string
  decimals: number
  value: string
  onChange: (text: string) => void
  /** e.g. "Wallet balance", "Deposited", "Debt". */
  balanceLabel: string
  balanceAtomic: bigint | null
  /** null hides Max. */
  maxAtomic: bigint | null
  /** Called with the exact max so the caller can send `max: true` where it applies. */
  onMax?: (maxAtomic: bigint) => void
  invalid?: boolean
  describedBy?: string
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs text-muted-foreground">
          {balanceLabel}:{" "}
          <span className="font-mono tabular-nums">
            {balanceAtomic === null
              ? "—"
              : formatTokenAmount(atomicToNumber(balanceAtomic, decimals))}
          </span>{" "}
          {symbol}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value.replace(",", "."))}
          className="h-10 font-mono tabular-nums text-base"
        />
        <span className="min-w-12 text-sm text-muted-foreground">{symbol}</span>
        {maxAtomic !== null ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || maxAtomic <= 0n}
            onClick={() => {
              onChange(atomicToInput(maxAtomic, decimals))
              onMax?.(maxAtomic)
            }}
          >
            Max
          </Button>
        ) : null}
      </div>
    </div>
  )
}
