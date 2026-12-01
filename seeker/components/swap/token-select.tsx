"use client"

import { IconChevronDown } from "@tabler/icons-react"
import { useId, useState } from "react"

import { TokenIcon } from "@/components/dashboard/asset-cell"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { SwapToken } from "@/lib/swap/tokens"

// Token picker (design §13.3): a button showing the current token and a
// dialog with a labelled search over the curated list. Users never type a
// mint; the list is already filtered for the visitor's region.
export function TokenSelect({
  label,
  value,
  tokens,
  onChange,
}: {
  label: string
  value: SwapToken
  tokens: readonly SwapToken[]
  onChange: (t: SwapToken) => void
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const id = useId()
  const needle = q.trim().toLowerCase()
  const shown = tokens.filter(
    (t) =>
      !needle ||
      t.symbol.toLowerCase().includes(needle) ||
      t.name.toLowerCase().includes(needle)
  )
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
        aria-label={`${label}: ${value.symbol}`}
        className="h-10 shrink-0 gap-2 px-2"
      >
        <TokenIcon token={value} size={20} />
        <span className="font-medium">{value.symbol}</span>
        <IconChevronDown aria-hidden className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={id}>Search tokens</Label>
            <Input
              id={id}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Symbol or name"
              autoComplete="off"
            />
          </div>
          <ul className="flex max-h-80 flex-col overflow-y-auto">
            {shown.map((t) => (
              <li key={t.mint}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  onClick={() => {
                    onChange(t)
                    setOpen(false)
                    setQ("")
                  }}
                >
                  <TokenIcon token={t} size={24} />
                  <span className="font-medium">{t.symbol}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {t.name}
                  </span>
                </button>
              </li>
            ))}
            {shown.length === 0 ? (
              <li className="px-2 py-4 text-sm text-muted-foreground">
                No token matches.
              </li>
            ) : null}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
