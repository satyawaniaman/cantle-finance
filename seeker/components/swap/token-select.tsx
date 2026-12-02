"use client"

import { IconCheck, IconChevronDown } from "@tabler/icons-react"
import { useMemo, useState } from "react"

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
import { useBalances } from "@/hooks/use-balances"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"
import { issuerById } from "@/lib/stocks/issuers"
import { variantById } from "@/lib/stocks/registry"
import type { SwapToken } from "@/lib/swap/tokens"
import { cn } from "@/lib/utils"

function truncate(mint: string) {
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`
}

function chainOf(token: SwapToken): string {
  if (!token.stock) return "solana"
  return variantById(token.stock.variantId)?.chain ?? "solana"
}

interface Row {
  token: SwapToken
  key: string
  group: string
  chain: string
  held: boolean
  popular: boolean
}

// Asset-first variant picker. Ordinary tokens are single-row assets; stock
// assets expose every executable issuer variant with issuer, chain, mint and
// verification instead of hiding the distinction behind one ticker.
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
  const [chain, setChain] = useState("all")
  const { active } = useActiveSolanaWallet()
  const balances = useBalances(active?.address ?? null)

  const rows = useMemo<Row[]>(() => {
    const heldMints = new Set(
      (balances.data?.tokens ?? [])
        .filter((t) => t.amountAtomic > 0n)
        .map((t) => t.mint)
    )
    return tokens.map((token) => ({
      token,
      key: token.mint,
      group: token.stock?.ticker ?? token.symbol,
      chain: chainOf(token),
      held: active !== null && heldMints.has(token.mint),
      popular: token.stock === null,
    }))
  }, [tokens, balances.data, active])

  const chainCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows)
      counts.set(row.chain, (counts.get(row.chain) ?? 0) + 1)
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [rows])

  const needle = q.trim().toLowerCase()
  const groups = useMemo(() => {
    const filtered = rows.filter((row) => {
      if (chain !== "all" && row.chain !== chain) return false
      if (!needle) return true
      return [
        row.token.symbol,
        row.token.name,
        row.group,
        row.token.mint,
        row.token.stock?.issuer ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    })
    const byGroup = new Map<string, Row[]>()
    for (const row of filtered) {
      const list = byGroup.get(row.group) ?? []
      list.push(row)
      byGroup.set(row.group, list)
    }
    return [...byGroup.entries()].sort(([ak, a], [bk, b]) => {
      const ah = a.some((r) => r.held) ? 0 : 1
      const bh = b.some((r) => r.held) ? 0 : 1
      if (ah !== bh) return ah - bh
      const ap = a.some((r) => r.popular) ? 0 : 1
      const bp = b.some((r) => r.popular) ? 0 : 1
      if (active === null && ap !== bp) return ap - bp
      return ak.localeCompare(bk)
    })
  }, [rows, chain, needle, active])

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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="token-search">Search assets</Label>
            <Input
              id="token-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="NVDA, NVIDIA, issuer or mint"
              autoComplete="off"
            />
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Chain filter">
            {["all", ...chainCounts.map(([id]) => id)].map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={chain === id}
                onClick={() => setChain(id)}
                className={cn(
                  "rounded-md border px-2 py-1 text-xs capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  chain === id
                    ? "border-primary/60 bg-primary/10"
                    : "border-border text-muted-foreground"
                )}
              >
                {id === "all"
                  ? `All chains ${rows.length}`
                  : `${id} ${chainCounts.find(([c]) => c === id)?.[1] ?? 0}`}
              </button>
            ))}
          </div>
          <div className="max-h-96 overflow-y-auto pr-1">
            {groups.length === 0 ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">
                No token matches.
              </p>
            ) : null}
            {groups.map(([group, groupRows]) => {
              const first = groupRows[0].token
              const stock = first.stock
              const issuer = stock ? issuerById(stock.issuer) : null
              return (
                <section key={group} className="py-1.5">
                  <div className="flex items-center gap-2 px-2 py-1">
                    <TokenIcon token={first} size={22} />
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium">
                        {group}
                        <span className="ml-2 font-normal text-muted-foreground">
                          {first.name}
                        </span>
                      </h3>
                      {issuer ? (
                        <p className="text-xs text-muted-foreground">
                          {issuer.short} terms are informational; secondary
                          swaps are not geo-blocked.
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <ul>
                    {groupRows.map((row) => {
                      const variant = row.token.stock
                        ? variantById(row.token.stock.variantId)
                        : null
                      const selected = row.token.mint === value.mint
                      return (
                        <li key={row.key}>
                          <button
                            type="button"
                            className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => {
                              onChange(row.token)
                              setOpen(false)
                              setQ("")
                            }}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                                {row.token.symbol}
                                {row.held ? (
                                  <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] uppercase">
                                    Your token
                                  </span>
                                ) : null}
                                {row.popular ? (
                                  <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] uppercase">
                                    Popular
                                  </span>
                                ) : null}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-muted-foreground">
                                {issuer?.short ?? "Token"} · {row.chain} ·{" "}
                                {truncate(row.token.mint)}
                                {variant?.status === "verified" ? (
                                  <IconCheck
                                    aria-label="verified"
                                    className="size-3.5 text-success"
                                  />
                                ) : null}
                              </span>
                            </span>
                            {selected ? (
                              <IconCheck
                                aria-hidden
                                className="size-4 shrink-0"
                              />
                            ) : null}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
