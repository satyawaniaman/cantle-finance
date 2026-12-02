import Image from "next/image"
import Link from "next/link"

import type { Issuer } from "@/lib/stocks/types"

export function IssuerCard({
  issuer,
  assetCount,
  tokenCount,
}: {
  issuer: Issuer
  assetCount: number
  tokenCount: number
}) {
  const description =
    issuer.facts.find((fact) => fact.key === "holding")?.text ??
    "Issuer record has not been reviewed yet."
  return (
    <Link
      href={`/issuers/${issuer.id}`}
      prefetch={false}
      className="block rounded-xl border border-border bg-card p-4 transition-colors outline-none hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start gap-3">
        {issuer.logo ? (
          <Image
            src={issuer.logo}
            alt=""
            width={40}
            height={40}
            className="size-10 rounded-full bg-secondary"
          />
        ) : (
          <span
            aria-hidden
            className="flex size-10 items-center justify-center rounded-full bg-secondary text-sm font-medium text-muted-foreground uppercase"
          >
            {issuer.short.slice(0, 2)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="font-medium">{issuer.name}</h2>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Assets</dt>
          <dd className="font-mono tabular-nums">{assetCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Tokens</dt>
          <dd className="font-mono tabular-nums">{tokenCount}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Chains</dt>
          <dd className="font-mono tabular-nums">{issuer.chains.length}</dd>
        </div>
      </dl>
    </Link>
  )
}
