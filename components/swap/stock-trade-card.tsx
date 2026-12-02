"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { USDC_MINT } from "@/lib/solana/constants"
import { variantsFor } from "@/lib/stocks/registry"
import { SwapCard } from "@/components/swap/swap-card"

// Reusable Buy/Sell trade card for a real asset detail page. The nested swap
// card still chooses and executes exact registry mints; this component only
// chooses sensible direction-specific defaults.
export function StockTradeCard({ ticker }: { ticker: string }) {
  const variant =
    variantsFor(ticker).find((v) => v.executable) ?? variantsFor(ticker)[0]
  if (!variant) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        {ticker.toUpperCase()} has no verified Solana token variant.
      </div>
    )
  }
  return (
    <Tabs defaultValue="buy" className="gap-3">
      <TabsList className="w-full">
        <TabsTrigger value="buy" className="flex-1">
          Buy
        </TabsTrigger>
        <TabsTrigger value="sell" className="flex-1">
          Sell
        </TabsTrigger>
      </TabsList>
      <TabsContent value="buy">
        <SwapCard
          xstockRestricted={false}
          initialInput={USDC_MINT}
          initialOutput={variant.address}
        />
      </TabsContent>
      <TabsContent value="sell">
        <SwapCard
          xstockRestricted={false}
          initialInput={variant.address}
          initialOutput={USDC_MINT}
        />
      </TabsContent>
    </Tabs>
  )
}
