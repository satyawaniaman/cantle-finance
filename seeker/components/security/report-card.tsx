import { COMPANY } from "@/components/marketing/company"

// "Report a vulnerability" (design §20.2). No bounty amount is promised.
export function ReportCard() {
  return (
    <section
      aria-labelledby="report-title"
      className="rounded-xl border border-border bg-card p-4"
    >
      <h2 id="report-title" className="pb-2 font-medium">
        Report a vulnerability
      </h2>
      <p className="text-sm text-muted-foreground">
        Email{" "}
        <a
          href={`mailto:${COMPANY.securityEmail}`}
          className="text-primary underline-offset-2 hover:underline"
        >
          {COMPANY.securityEmail}
        </a>{" "}
        with steps to reproduce. In scope: the Cantle front end, its build
        routes and its fee handling. Issues in Kamino, Jupiter, Streamflow,
        Meteora or Squads programs go to those teams; Kamino runs a{" "}
        <a
          href="https://kamino.com/docs/security/bug-bounty"
          target="_blank"
          rel="noreferrer"
          className="text-primary underline-offset-2 hover:underline"
        >
          bug bounty
        </a>
        . Please give us time to fix an issue before you disclose it. A bounty
        programme has not been set up yet.
      </p>
    </section>
  )
}
