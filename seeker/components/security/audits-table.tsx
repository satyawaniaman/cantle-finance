import { IconExternalLink } from "@tabler/icons-react"

// Venue audits (design §20.1). An auditor is named only when the name is in
// the linked report page's text or a report filename in the linked folder;
// otherwise the row says "See report". Evidence (2026-10-30):
// github.com/Kamino-Finance/audits filenames kamino_lend_ottersec.pdf,
// kamino_lend_certora.pdf, kamino_lend_offside_1.13.0.pdf,
// kamino_lend_ackee_blockchain.pdf, kamino_klend_sec3.pdf.

const AUDITS = [
  {
    venue: "Kamino Lend",
    auditors: "OtterSec, Certora, Offside Labs, Ackee Blockchain, Sec3",
    scope: "klend lending program",
    links: [
      { label: "Reports", href: "https://github.com/Kamino-Finance/audits" },
    ],
  },
  {
    venue: "Jupiter Lend",
    auditors: null,
    scope: "Jupiter Lend (Fluid) programs",
    links: [
      { label: "Docs", href: "https://dev.jup.ag/docs/lend" },
      {
        label: "Fluid audits",
        href: "https://docs.fluid.instadapp.io/audits-and-security.html",
      },
    ],
  },
  {
    venue: "Streamflow",
    auditors: null,
    scope: "Staking and vesting",
    links: [
      {
        label: "Audits",
        href: "https://docs.streamflow.finance/en/articles/9675301-audits",
      },
    ],
  },
  {
    venue: "Meteora",
    auditors: null,
    scope: "DAMM v2 ($CANTLE pool)",
    links: [
      { label: "Audits", href: "https://docs.meteora.ag/resources/audits" },
    ],
  },
  {
    venue: "Squads",
    auditors: null,
    scope: "Squads v4 multisig (treasury)",
    links: [
      { label: "Audits", href: "https://docs.squads.so/main/security/audits" },
      {
        label: "Reports",
        href: "https://github.com/Squads-Protocol/v4/tree/main/audits",
      },
    ],
  },
] as const

export function AuditsTable() {
  return (
    <section
      aria-labelledby="audits-title"
      className="overflow-x-auto rounded-xl border border-border bg-card"
    >
      <h2 id="audits-title" className="px-4 pt-4 font-medium">
        Venue audits
      </h2>
      <p className="px-4 pt-1 text-sm text-muted-foreground">
        Cantle writes no smart contracts. Your funds sit in these programs, so
        their audits are the ones that matter. Cantle does not grade them.
      </p>
      <table className="mt-2 w-full border-collapse text-sm">
        <caption className="sr-only">
          Audits of the programs Cantle uses
        </caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="px-4 py-3 font-normal">
              Venue
            </th>
            <th scope="col" className="px-4 py-3 font-normal">
              Auditors
            </th>
            <th scope="col" className="px-4 py-3 font-normal">
              Scope
            </th>
            <th scope="col" className="px-4 py-3 font-normal">
              Status
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Reports
            </th>
          </tr>
        </thead>
        <tbody>
          {AUDITS.map((a) => (
            <tr key={a.venue} className="border-t border-border">
              <th scope="row" className="px-4 py-3 text-left font-medium">
                {a.venue}
              </th>
              <td className="px-4 py-3">
                {a.auditors ?? (
                  <span className="text-muted-foreground">See report</span>
                )}
              </td>
              <td className="px-4 py-3 text-muted-foreground">{a.scope}</td>
              <td className="px-4 py-3">
                <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs">
                  Published
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                <span className="inline-flex flex-wrap justify-end gap-3">
                  {a.links.map((l) => (
                    <a
                      key={l.href}
                      href={l.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary"
                    >
                      {l.label}{" "}
                      <IconExternalLink aria-hidden className="size-3.5" />
                    </a>
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
