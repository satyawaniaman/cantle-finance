import type { Metadata } from "next"
import { SwapCard } from "@/components/swap/swap-card"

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
  const params = await searchParams
  return (
    <SwapCard
      xstockRestricted={false}
      initialInput={one(params.input)}
      initialOutput={one(params.output)}
    />
  )
}
