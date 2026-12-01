import type { Metadata } from "next"
import { headers } from "next/headers"

import { SwapCard } from "@/components/swap/swap-card"
import { geoPolicyFromHeaders } from "@/lib/compliance/geo"

export const metadata: Metadata = {
  title: "Swap",
  description:
    "Swap Solana tokens and buy xStocks through Jupiter, with every fee shown before you sign.",
}

function one(v: string | string[] | undefined): string | null {
  return typeof v === "string" ? v : null
}

export default async function SwapPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [params, h] = await Promise.all([searchParams, headers()])
  const xstockRestricted = geoPolicyFromHeaders(h) === "xstock_restricted"
  return (
    <SwapCard
      xstockRestricted={xstockRestricted}
      initialInput={one(params.input)}
      initialOutput={one(params.output)}
    />
  )
}
