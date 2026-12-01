import { IconCalendarRepeat } from "@tabler/icons-react"

import { EmptyState } from "@/components/shell/empty-state"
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

export function BuybacksTable({
  buybacks,
  decimals,
}: {
  buybacks: CantleStatsDto["buybacks"]
  decimals: number
}) {
  return (
    <section
      aria-labelledby="buybacks-title"
      className="overflow-x-auto rounded-xl border border-border bg-card"
    >
      <h2 id="buybacks-title" className="px-4 pt-4 font-medium">
        Buybacks
      </h2>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">Published buybacks</caption>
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
        <tbody>
          {buybacks.length === 0 ? (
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
