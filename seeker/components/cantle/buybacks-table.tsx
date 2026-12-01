import { IconCalendarRepeat } from "@tabler/icons-react"

import { EmptyState } from "@/components/shell/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import type { CantleStatsDto } from "@/hooks/use-cantle-stats"
import { formatTokenAmount } from "@/lib/format"
import { SOLSCAN_TX_BASE } from "@/lib/solana/constants"

// Published buybacks (design §19.1): each week's USDC spent, $CANTLE
// bought, burned and sent to stakers, with the three signatures.

const amount = (atomic: string, decimals: number) =>
  formatTokenAmount(Number(BigInt(atomic)) / 10 ** decimals)

function Tx({ sig, label }: { sig: string; label: string }) {
  return (
    <a
      href={`${SOLSCAN_TX_BASE}${sig}`}
      target="_blank"
      rel="noreferrer"
      className="text-primary underline-offset-2 hover:underline"
    >
      {label}
    </a>
  )
}

function BuybacksHead() {
  return (
    <thead>
      <tr className="text-right text-muted-foreground">
        <th scope="col" className="px-4 py-3 text-left font-normal">
          Date
        </th>
        <th scope="col" className="px-4 py-3 font-normal">
          USDC spent
        </th>
        <th scope="col" className="px-4 py-3 font-normal">
          Bought
        </th>
        <th scope="col" className="px-4 py-3 font-normal">
          Burned
        </th>
        <th scope="col" className="px-4 py-3 font-normal">
          To stakers
        </th>
        <th scope="col" className="px-4 py-3 font-normal">
          Transactions
        </th>
      </tr>
    </thead>
  )
}

function BuybacksRowsSkeleton() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <tr key={i} className="h-12 border-t border-border/60 text-right">
          <td className="px-4 py-3 text-left">
            <Skeleton className="h-3 w-20" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="ml-auto h-3 w-14" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="ml-auto h-3 w-16" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="ml-auto h-3 w-16" />
          </td>
          <td className="px-4 py-3">
            <Skeleton className="ml-auto h-3 w-16" />
          </td>
          <td className="flex justify-end gap-2 px-4 py-3">
            <Skeleton className="h-3 w-8" />
            <Skeleton className="h-3 w-8" />
            <Skeleton className="h-3 w-8" />
          </td>
        </tr>
      ))}
    </>
  )
}

export function BuybacksTable({
  buybacks,
  decimals,
  loading = false,
}: {
  buybacks: CantleStatsDto["buybacks"]
  decimals: number
  loading?: boolean
}) {
  return (
    <section
      aria-labelledby="buybacks-title"
      aria-busy={loading}
      className="overflow-x-auto rounded-xl border border-border bg-card"
    >
      <h2 id="buybacks-title" className="px-4 pt-4 font-medium">
        Buybacks
      </h2>
      {loading ? <span className="sr-only">Loading buybacks</span> : null}
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Published buybacks</caption>
        <BuybacksHead />
        <tbody aria-hidden={loading || undefined}>
          {loading ? (
            <BuybacksRowsSkeleton />
          ) : buybacks.length === 0 ? (
            <tr className="border-t border-border/60">
              <td colSpan={6}>
                <EmptyState
                  icon={IconCalendarRepeat}
                  title="No buybacks yet"
                  hint="The first buyback runs the Monday after launch."
                />
              </td>
            </tr>
          ) : (
            buybacks.map((b) => (
              <tr
                key={b.date}
                className="h-12 border-t border-border/60 text-right font-mono tabular-nums"
              >
                <td className="px-4 py-3 text-left">{b.date}</td>
                <td className="px-4 py-3">{amount(b.usdcSpentAtomic, 6)}</td>
                <td className="px-4 py-3">
                  {amount(b.cantleBoughtAtomic, decimals)}
                </td>
                <td className="px-4 py-3">
                  {amount(b.cantleBurnedAtomic, decimals)}
                </td>
                <td className="px-4 py-3">
                  {amount(b.cantleToStakersAtomic, decimals)}
                </td>
                <td className="flex justify-end gap-2 px-4 py-3 font-sans">
                  <Tx sig={b.swapSignature} label="Swap" />
                  <Tx sig={b.burnSignature} label="Burn" />
                  <Tx sig={b.fundSignature} label="Fund" />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  )
}
