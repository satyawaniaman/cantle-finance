"use client"

import { useMemo, useState } from "react"

import { TokenIcon } from "@/components/dashboard/asset-cell"
import { ColumnHeader } from "@/components/dashboard/column-header"
import { Skeleton } from "@/components/ui/skeleton"
import type { BalancesData } from "@/hooks/use-balances"
import { useFirstLoadEnter } from "@/hooks/use-first-load-enter"
import { useMarkets } from "@/hooks/use-markets"
import { PRICE_SCALE, atomicToNumber } from "@/lib/borrow/limit"
import { formatTokenAmount, formatUsdCompact } from "@/lib/format"
import { xstockByMint } from "@/lib/jupiter/xstocks"
import {
  nextSort,
  sortRows,
  type SortAccessors,
  type SortState,
} from "@/lib/markets/sort"

// "Wallet balances (n)" (design §3.7, AC-5e.1, AC-5e.5): SOL plus every
// listed token the wallet holds on either token program, sorted by USD by
// default, with sortable Asset and Amount headers (Amount sorts by USD).
// SOL's USD and the logos come from the Kamino Main rows already cached for
// the Dashboard; xStock logos from the registry.

const SOL_MINT = "So11111111111111111111111111111111111111112"
const SOL_DECIMALS = 9

interface BalanceRow {
  mint: string
  symbol: string
  logo: string | null
  amount: number
  usd: number | null
}

type BalanceSortKey = "asset" | "amount"

const ACCESSORS: SortAccessors<BalanceRow, BalanceSortKey> = {
  asset: (r) => r.symbol.toLowerCase(),
  amount: (r) => r.usd,
}

export function WalletBalances({
  balances,
  loading,
  failed,
}: {
  balances: BalancesData | undefined
  loading: boolean
  failed: boolean
}) {
  const main = useMarkets("kamino-main")
  const enter = useFirstLoadEnter(!loading)
  const [sort, setSort] = useState<SortState<BalanceSortKey> | null>({
    key: "amount",
    direction: "desc",
  })

  const rows = useMemo<BalanceRow[]>(() => {
    if (!balances) return []
    const byMint = new Map(
      (main.data?.markets ?? []).map((m) => [m.token.mint, m] as const)
    )
    const logoOf = (mint: string) =>
      byMint.get(mint)?.token.logo ?? xstockByMint(mint)?.logo ?? null
    const sol = byMint.get(SOL_MINT)
    const out: BalanceRow[] = []
    if (balances.lamports > 0n) {
      const amount = atomicToNumber(balances.lamports, SOL_DECIMALS)
      out.push({
        mint: "native-sol",
        symbol: "SOL",
        logo: logoOf(SOL_MINT),
        amount,
        usd:
          sol && sol.priceValid
            ? amount * atomicToNumber(sol.priceScaled, PRICE_SCALE)
            : null,
      })
    }
    for (const t of balances.tokens) {
      out.push({
        mint: t.mint,
        symbol: t.symbol,
        logo: logoOf(t.mint),
        amount: atomicToNumber(t.amountAtomic, t.decimals),
        usd: t.usd > 0 ? t.usd : null,
      })
    }
    return out
  }, [balances, main.data])

  const sorted = sortRows(rows, sort, ACCESSORS, (r) => r.mint)

  function onSort(key: BalanceSortKey) {
    setSort((s) => nextSort(s, key, key === "asset" ? "asc" : "desc"))
  }

  return (
    <section aria-labelledby="wallet-balances-heading">
      <h3
        id="wallet-balances-heading"
        className="flex items-center gap-2 px-4 pt-3 pb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase"
      >
        Wallet balances
        <span className="font-mono tabular-nums">{rows.length}</span>
      </h3>
      {failed ? (
        <p
          role="alert"
          className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground"
        >
          Wallet balances are unavailable right now.
        </p>
      ) : loading ? (
        <div aria-busy="true">
          <span className="sr-only">Loading balances</span>
          <BalanceRowsSkeleton />
        </div>
      ) : rows.length === 0 ? (
        <p className="border-t border-border/60 px-4 py-3 text-sm text-muted-foreground">
          No listed tokens in this wallet.
        </p>
      ) : (
        <div className={enter.className} onAnimationEnd={enter.onAnimationEnd}>
          <table className="w-full border-t border-border/60 text-sm">
            <caption className="sr-only">Wallet balances</caption>
            <thead>
              <tr>
                <ColumnHeader
                  label="Asset"
                  sortKey="asset"
                  sort={sort}
                  onSort={onSort}
                  align="left"
                  className="px-4"
                />
                <ColumnHeader
                  label="Amount"
                  sortKey="amount"
                  sort={sort}
                  onSort={onSort}
                  className="px-4"
                />
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.mint} className="border-t border-border/60">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal">
                    <span className="flex items-center gap-2.5">
                      <TokenIcon token={r} size={28} />
                      <span className="font-medium">{r.symbol}</span>
                    </span>
                  </th>
                  <td className="px-4 py-2.5 text-right">
                    <span className="flex flex-col items-end">
                      <span className="font-mono tabular-nums">
                        {formatTokenAmount(r.amount)} {r.symbol}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-muted-foreground">
                        {r.usd === null ? "—" : formatUsdCompact(r.usd)}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Placeholder rows shaped like a balance row (icon, symbol, amount, USD). */
function BalanceRowsSkeleton() {
  return (
    <ul aria-hidden>
      {[0, 1].map((i) => (
        <li
          key={i}
          className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-2.5"
        >
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-3 w-12" />
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-2.5 w-10" />
          </div>
        </li>
      ))}
    </ul>
  )
}
