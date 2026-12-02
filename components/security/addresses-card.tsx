import { IconExternalLink } from "@tabler/icons-react"

// Cantle's configured public addresses (design §20.2), each with a Solscan
// link. Rows whose env var is unset are filtered out by the page.
export interface AddressRow {
  label: string
  address: string
  kind: "account" | "token"
}

export function AddressesCard({ rows }: { rows: readonly AddressRow[] }) {
  return (
    <section
      aria-labelledby="addresses-title"
      className="rounded-xl border border-border bg-card p-4"
    >
      <h2 id="addresses-title" className="pb-2 font-medium">
        Addresses
      </h2>
      <dl className="text-sm">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border py-2 first:border-t-0"
          >
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="min-w-0 font-mono">
              <a
                href={`https://solscan.io/${r.kind}/${r.address}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 break-all text-primary"
              >
                {r.address}
                <IconExternalLink aria-hidden className="size-3.5 shrink-0" />
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
