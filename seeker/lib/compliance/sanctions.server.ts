import "server-only"

// Chainalysis sanctions screening for build routes and the points/referral
// routes (design §16.3). Fails closed: an outage throws
// ScreeningUnavailableError, which the guard maps to 503
// `screening_unavailable`. With CHAINALYSIS_API_KEY unset, screening is
// skipped with one warning per process.
import {
  createScreeningCache,
  screenAddress,
  ScreeningUnavailableError,
  type ScreeningResult,
} from "@/lib/compliance/sanctions"
import { serverEnv } from "@/lib/env/server"
import { logWarn } from "@/lib/errors/redact"

export { ScreeningUnavailableError, type ScreeningResult }

const cache = createScreeningCache()
let warnedSkipped = false

export async function screenWallet(
  address: string,
  deps?: { fetch?: typeof fetch }
): Promise<ScreeningResult> {
  const apiKey = serverEnv.CHAINALYSIS_API_KEY
  if (!apiKey) {
    if (!warnedSkipped) {
      warnedSkipped = true
      logWarn("sanctions", "CHAINALYSIS_API_KEY is not set; screening skipped")
    }
    return "skipped"
  }

  try {
    const result = await screenAddress(address, {
      apiKey,
      fetch: deps?.fetch ?? globalThis.fetch,
      cache,
    })
    // Wallet addresses are not PII here; the key and body are never logged.
    if (result === "flagged") logWarn("sanctions", "flagged wallet", address)
    return result
  } catch (err) {
    logWarn("sanctions", "screening unavailable:", err)
    throw err instanceof ScreeningUnavailableError
      ? err
      : new ScreeningUnavailableError("unexpected error")
  }
}
