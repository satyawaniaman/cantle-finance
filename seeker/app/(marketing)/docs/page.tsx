import type { Metadata } from "next"

import { OverviewPage } from "@/components/marketing/docs/pages/start"

export const metadata: Metadata = {
  title: "Docs",
  description:
    "How Cantle works: lending and borrowing on Kamino and Jupiter Lend, swaps, rewards, $CANTLE, fees and the non-custodial model.",
  alternates: { canonical: "/docs" },
}

export default function DocsIndexPage() {
  return <OverviewPage />
}
