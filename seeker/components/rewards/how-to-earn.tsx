import Link from "next/link"

import type { RewardsSummaryDto } from "@/lib/points/schema"

// "How to earn" (design §3.7): the rates the API returned (xStock rows are
// already removed for restricted visitors) and links to the actions.

const LINKS: Record<string, { href: string; label: string }> = {
  deposit: { href: "/", label: "Dashboard" },
  "deposit-xstock": { href: "/", label: "Dashboard" },
  borrow: { href: "/", label: "Dashboard" },
  swap: { href: "/swap", label: "Swap" },
  "swap-xstock": { href: "/swap", label: "Swap" },
  stake: { href: "/cantle", label: "$CANTLE" },
}

export function HowToEarn({ rates }: { rates: RewardsSummaryDto["rates"] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">How to earn points</caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="px-4 py-3 font-normal">
              Action
            </th>
            <th scope="col" className="px-4 py-3 font-normal">
              Points
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Where
            </th>
          </tr>
        </thead>
        <tbody>
          {rates.map((r) => {
            const link = LINKS[r.action]
            return (
              <tr key={r.action} className="border-t border-border">
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  {r.label}
                </th>
                <td className="px-4 py-3 text-muted-foreground">{r.points}</td>
                <td className="px-4 py-3 text-right">
                  {link ? (
                    <Link
                      href={link.href}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {link.label}
                    </Link>
                  ) : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
