import type { Metadata } from "next"

import { IssuerCard } from "@/components/issuers/issuer-card"
import { PageHeader } from "@/components/shell/page-header"
import { ISSUERS } from "@/lib/stocks/issuers"
import { VARIANTS } from "@/lib/stocks/registry"

export const metadata: Metadata = {
  title: "Issuers",
  description:
    "Tokenized stock issuers, what their tokens represent, and the assets they issue on Solana.",
}

export default function IssuersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Issuers"
        subtitle="Who issues each tokenized stock, what holders actually hold, and which assets are represented."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {ISSUERS.map((issuer) => {
          const variants = VARIANTS.filter(
            (variant) => variant.issuer === issuer.id
          )
          const assets = new Set(variants.map((variant) => variant.ticker))
          return (
            <IssuerCard
              key={issuer.id}
              issuer={issuer}
              assetCount={assets.size}
              tokenCount={variants.length}
            />
          )
        })}
      </div>
    </div>
  )
}
