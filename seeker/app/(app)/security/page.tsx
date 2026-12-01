import type { Metadata } from "next"

import { AddressesCard } from "@/components/security/addresses-card"
import { AuditsTable } from "@/components/security/audits-table"
import { ControlList } from "@/components/security/control-list"
import { ReportCard } from "@/components/security/report-card"
import { PageHeader } from "@/components/shell/page-header"
import { serverEnv } from "@/lib/env/server"
import { softBase58 } from "@/lib/fees/env-parse"

export const metadata: Metadata = {
  title: "Security",
  description:
    "How Cantle stays non-custodial, the audits of the venues it uses, and its public addresses.",
}

// Server component: the treasury and multisig come from server env and are
// public addresses. Rendered per request so a changed env shows at once.
export const dynamic = "force-dynamic"

export default function SecurityPage() {
  const rows = [
    {
      label: "Treasury (Squads vault)",
      address: softBase58(serverEnv.CANTLE_TREASURY, "CANTLE_TREASURY") ?? null,
      kind: "account" as const,
    },
    {
      label: "Squads multisig",
      address: softBase58(serverEnv.CANTLE_MULTISIG, "CANTLE_MULTISIG") ?? null,
      kind: "account" as const,
    },
    {
      label: "Kamino referrer",
      address:
        softBase58(
          process.env.NEXT_PUBLIC_KAMINO_REFERRER,
          "NEXT_PUBLIC_KAMINO_REFERRER"
        ) ?? null,
      kind: "account" as const,
    },
    {
      label: "$CANTLE mint",
      address:
        softBase58(
          process.env.NEXT_PUBLIC_CANTLE_MINT,
          "NEXT_PUBLIC_CANTLE_MINT"
        ) ?? null,
      kind: "token" as const,
    },
    {
      label: "$CANTLE stake pool",
      address:
        softBase58(
          process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL,
          "NEXT_PUBLIC_CANTLE_STAKE_POOL"
        ) ?? null,
      kind: "account" as const,
    },
  ].flatMap((row) =>
    row.address === null ? [] : [{ ...row, address: row.address }]
  )
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Security"
        subtitle="Cantle is a non-custodial front end. It never holds your funds or keys, and every position lives on the venue you picked."
      />
      <ControlList />
      <AuditsTable />
      {rows.length === 0 ? (
        <ReportCard />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <AddressesCard rows={rows} />
          <ReportCard />
        </div>
      )}
    </div>
  )
}
