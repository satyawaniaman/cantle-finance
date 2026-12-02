import { IconExternalLink } from "@tabler/icons-react"

import type { Issuer } from "@/lib/stocks/types"

export function IssuerFacts({ issuer }: { issuer: Issuer }) {
  const eligibility = issuer.facts.find((fact) => fact.key === "eligibility")
  const redemption = issuer.facts.find((fact) => fact.key === "redemption")
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-medium">What you hold</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Issuer eligibility and redemption terms are information only. They do
        not block secondary-market swaps or lending on Cantle.
      </p>
      {eligibility || redemption ? (
        <div className="mt-3 rounded-lg bg-muted/50 p-3 text-sm">
          {eligibility ? (
            <p>
              <span className="font-medium">Eligibility:</span>{" "}
              {eligibility.text}
            </p>
          ) : null}
          {redemption ? (
            <p className="mt-2">
              <span className="font-medium">Redemption:</span> {redemption.text}
            </p>
          ) : null}
        </div>
      ) : null}
      {issuer.blockedCountries.length > 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Issuer-published exclusions include{" "}
          {issuer.blockedCountries.join(", ")}. This list is disclosure copy,
          not a Cantle geographic block.
        </p>
      ) : null}
      {issuer.facts.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          This issuer has not been reviewed yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {issuer.facts.map((fact) => (
            <li
              key={fact.key}
              className="border-t border-border/60 pt-3 text-sm"
            >
              <p className="font-medium capitalize">{fact.key}</p>
              <p className="mt-1 text-muted-foreground">{fact.text}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                Checked {fact.checkedAt} ·
                <a
                  href={fact.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  source <IconExternalLink aria-hidden className="size-3" />
                </a>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
