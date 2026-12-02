import Image from "next/image"

import type { IssuerId } from "@/lib/stocks/types"
import { issuerById } from "@/lib/stocks/issuers"
import { cn } from "@/lib/utils"

function issuerOrder(id: string): number {
  return [
    "xstocks",
    "ondo",
    "backpack",
    "shift",
    "robinhood",
    "coinbase",
    "bstocks",
  ].indexOf(id)
}

function IssuerBadge({ issuer }: { issuer: IssuerId }) {
  const record = issuerById(issuer)
  if (record?.logo) {
    return (
      <Image
        src={record.logo}
        alt=""
        width={20}
        height={20}
        className="size-5 rounded-full border border-background bg-secondary object-cover"
      />
    )
  }
  return (
    <span
      aria-hidden
      className="inline-flex size-5 items-center justify-center rounded-full border border-background bg-secondary text-[0.55rem] font-medium text-muted-foreground uppercase"
    >
      {(record?.short ?? issuer).slice(0, 2)}
    </span>
  )
}

// Compact issuer overlap plus the Anystock-style variant count: “6 on 4”
// means six token variants across four chains. The second line states how
// many are executable on Solana without making the user infer it.
export function VariantCluster({
  coverage,
  variantCount,
  executableVariantCount,
  chainCount,
  className,
}: {
  coverage: readonly { issuer: IssuerId; count: number }[]
  variantCount: number
  executableVariantCount: number
  chainCount: number
  className?: string
}) {
  const ordered = [...coverage].sort(
    (a, b) => issuerOrder(a.issuer) - issuerOrder(b.issuer)
  )
  const shown = ordered.slice(0, 4)
  const extra = Math.max(0, ordered.length - shown.length)
  const label = `${variantCount} token variant${variantCount === 1 ? "" : "s"} on ${chainCount} chain${chainCount === 1 ? "" : "s"}; ${executableVariantCount} executable on Solana`

  return (
    <span
      className={cn("inline-flex min-w-0 items-center gap-2", className)}
      role="img"
      aria-label={label}
    >
      <span aria-hidden className="flex shrink-0 -space-x-1.5">
        {shown.map((row) => (
          <IssuerBadge key={row.issuer} issuer={row.issuer} />
        ))}
        {extra > 0 ? (
          <span className="inline-flex size-5 items-center justify-center rounded-full border border-background bg-secondary text-[0.55rem] font-medium text-muted-foreground">
            +{extra}
          </span>
        ) : null}
      </span>
      <span aria-hidden className="flex min-w-0 flex-col leading-tight">
        <span className="font-mono tabular-nums text-sm whitespace-nowrap">
          {variantCount} on {chainCount}
        </span>
        <span className="text-xs whitespace-nowrap text-muted-foreground">
          {executableVariantCount} on Solana
        </span>
      </span>
    </span>
  )
}
