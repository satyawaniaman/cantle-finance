import type { Metadata } from "next"

import { PoolsTable } from "@/components/pools/pools-table"

export const metadata: Metadata = {
  title: "Pools",
  description:
    "Every Kamino market, Jupiter Lend vault and Earn pool Cantle lists, with TVL and your equity.",
}

export default function PoolsPage() {
  return <PoolsTable />
}
