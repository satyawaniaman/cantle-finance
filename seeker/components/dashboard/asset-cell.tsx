import Image from "next/image"

import { formatUsdPrice } from "@/lib/format"
import type { TokenRef } from "@/lib/markets/types"
import { issuerById } from "@/lib/stocks/issuers"
import { variantByMint } from "@/lib/stocks/registry"
import { cn } from "@/lib/utils"

// The Asset column (AC-5b.3, AC-5b.6, AC-5b.11): logo or a two-letter
// monogram, the symbol, and the price, or "Price updating" when the
// reserve has no valid oracle price. The "Kamino only" tag comes from
// `AssetMarket.kaminoOnly`, which the adapter sets from `isKaminoOnly`.

export function TokenIcon({
  token,
  size = 32,
  className,
}: {
  token: Pick<TokenRef, "symbol" | "logo">
  size?: number
  className?: string
}) {
  if (token.logo) {
    return (
      <Image
        src={token.logo}
        alt=""
        width={size}
        height={size}
        unoptimized={token.logo.startsWith("http")}
        className={cn("shrink-0 rounded-full", className)}
      />
    )
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-secondary text-[0.65rem] font-medium text-muted-foreground uppercase",
        className
      )}
    >
      {token.symbol.replace(/^jl/, "").slice(0, 2)}
    </span>
  )
}

export function KaminoOnlyTag() {
  return (
    <span className="shrink-0 rounded-sm bg-secondary px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
      Kamino only
    </span>
  )
}

export function AssetCell({
  token,
  price,
  priceValid,
  kaminoOnly,
  suffix,
}: {
  token: TokenRef
  /** USD per whole token, display only. */
  price: number
  priceValid: boolean
  kaminoOnly: boolean
  /** e.g. "→ USDC" for a Jupiter vault. */
  suffix?: string
}) {
  const stockVariant = variantByMint(token.mint)
  const issuer = stockVariant ? issuerById(stockVariant.issuer) : null

  return (
    <span className="flex min-w-0 items-center gap-3">
      <TokenIcon token={token} />
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{token.symbol}</span>
          {issuer ? (
            <span className="shrink-0 text-xs text-muted-foreground">
              · {issuer.short}
            </span>
          ) : null}
          {suffix ? (
            <span className="text-xs text-muted-foreground">{suffix}</span>
          ) : null}
          {kaminoOnly ? <KaminoOnlyTag /> : null}
        </span>
        <span className="font-mono tabular-nums text-xs text-muted-foreground">
          {priceValid ? `$${formatUsdPrice(price)}` : "Price updating"}
        </span>
      </span>
    </span>
  )
}
