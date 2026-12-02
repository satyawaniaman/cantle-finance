import type { StockVariantDto } from "@/lib/stocks/dto"
import type { VariantReason } from "@/lib/stocks/types"

export function variantReasonText(reason: VariantReason): string {
  switch (reason) {
    case "missing_data":
      return "Market data is missing."
    case "fingerprint_mismatch":
      return "The on-chain fingerprint does not match the issuer record."
    case "not_on_official_list":
      return "This token is not on the issuer's official list."
    case "paused":
      return "Transfers are paused at the token mint."
    case "no_route":
      return "No executable route is available right now."
    case "stale_price":
      return "The latest price is stale."
  }
}

function reasonList(variant: StockVariantDto): string[] {
  const reasons = variant.reasons.map(variantReasonText)
  if (variant.status !== "verified") {
    reasons.unshift(`Registry status is ${variant.status}.`)
  }
  if (reasons.length === 0) reasons.push("This token is not quoted right now.")
  return reasons
}

// Plain-word disclosure for rows excluded from quoting or routing. Nothing in
// this list is hidden: the expander keeps the exclusion inspectable.
export function NotQuoted({
  variants,
}: {
  variants: readonly StockVariantDto[]
}) {
  const rows = variants.filter(
    (variant) =>
      variant.reasons.length > 0 ||
      variant.status !== "verified" ||
      (variant.chain !== "solana" && variant.pricePerRealShareUsd === null)
  )
  if (rows.length === 0) return null

  return (
    <details className="rounded-xl border border-border bg-card">
      <summary className="cursor-pointer list-none rounded-xl px-4 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        Not quoted right now ({rows.length})
      </summary>
      <div className="border-t border-border px-4 py-3">
        <ul className="space-y-3">
          {rows.map((variant) => (
            <li key={variant.variantId} className="text-sm">
              <p className="font-medium">
                {variant.symbol} · {variant.issuerDisclosure.short} ·{" "}
                {variant.chain}
              </p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                {reasonList(variant).map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}
