import type { Protocol } from "@/lib/jupiter/xstocks"

// Display names for the protocols in lib/jupiter/xstocks, declared once for
// the marketing group. Order is the order they render in.
export const PROTOCOL_LABELS: Record<Protocol, string> = {
  kamino: "Kamino",
  jupiter: "Jupiter Lend",
}

export const PROTOCOL_ORDER: readonly Protocol[] = ["kamino", "jupiter"]
