"use client"

// After a Cantle tx confirms, ask the server to credit its points (design
// §14.1 step 1). Retries 2, 4, 8 s on 404 (not indexed yet) and 503, then
// gives up silently. Fire and forget: points never block the UI.
import { analyticsHeaders } from "@/lib/analytics/client"

const BACKOFF_MS = [2_000, 4_000, 8_000] as const

export async function claimPoints(
  wallet: string,
  signature: string
): Promise<void> {
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    try {
      const res = await fetch("/api/points/claim", {
        method: "POST",
        headers: { "content-type": "application/json", ...analyticsHeaders() },
        body: JSON.stringify({ wallet, signature }),
      })
      if (res.status !== 404 && res.status !== 503) return
    } catch {
      // Network error: retry like a 503.
    }
    const wait = BACKOFF_MS[attempt]
    if (wait === undefined) return
    await new Promise((r) => setTimeout(r, wait))
  }
}

/** Claims every signature of a flow, in order. */
export function claimAll(wallet: string, signatures: readonly string[]): void {
  void (async () => {
    for (const sig of signatures) await claimPoints(wallet, sig)
  })()
}
