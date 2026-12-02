import { notFound } from "next/navigation"

import { SpikeClient } from "@/app/(dev)/spike/spike-client"
import { clientEnv } from "@/lib/env/client"

// Dev-only compat spike surface (design.md §9). Functional, not styled --
// see design.md "Scope for this phase".
export default function SpikePage() {
  if (clientEnv.NEXT_PUBLIC_APP_ENV === "production") {
    notFound()
  }

  return <SpikeClient />
}
