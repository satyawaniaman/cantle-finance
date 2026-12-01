import type { Metadata } from "next"
import { connection } from "next/server"

import { Dashboard } from "@/components/dashboard/dashboard"

export const metadata: Metadata = {
  title: "Dashboard",
}

// `/` renders per request: the Dashboard reads `?pool=` with
// useSearchParams, and a dynamic render lets the server HTML carry the
// selected tab and the table headers instead of a Suspense fallback.
export default async function DashboardPage() {
  await connection()
  return <Dashboard />
}
