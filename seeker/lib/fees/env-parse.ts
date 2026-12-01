// Soft env parsing for fee, treasury, and token variables (design §12.3,
// §22). Pure: tested directly, used by lib/fees/config.server.ts and any
// module that reads a soft variable. A bad value disables its feature with
// one warning naming the variable, never its value, and never throws.
import bs58 from "bs58"

import { logWarn } from "@/lib/errors/redact"

/** Highest fee Cantle accepts from env, in bps (1%). */
export const MAX_FEE_BPS = 100

const warned = new Set<string>()

function warnOnce(name: string, message: string): void {
  if (warned.has(name)) return
  warned.add(name)
  logWarn("env", message)
}

/**
 * Unset (or empty) → `fallback`. Otherwise the value must be 1–3 digits and
 * at most 100; anything else ("abc", "1.5", "-1", "500") disables the fee
 * (returns 0) and warns once.
 */
export function parseFeeBps(
  raw: string | undefined,
  fallback: number,
  name: string
): number {
  if (raw === undefined || raw === "") return fallback
  if (/^\d{1,3}$/.test(raw)) {
    const bps = Number(raw)
    if (bps <= MAX_FEE_BPS) return bps
  }
  warnOnce(
    name,
    `${name} must be an integer from 0 to ${MAX_FEE_BPS}; the fee is disabled`
  )
  return 0
}

/** True when `value` is base58 that decodes to exactly 32 bytes. */
export function isBase58Address(value: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false
  try {
    return bs58.decode(value).length === 32
  } catch {
    return false
  }
}

/**
 * Unset (or empty) → undefined, silently. A value that is not a 32-byte
 * base58 address → undefined with one warning. No on-curve check: a Squads
 * vault is a PDA.
 */
export function softBase58(
  value: string | undefined,
  name: string
): string | undefined {
  if (value === undefined || value === "") return undefined
  if (isBase58Address(value)) return value
  warnOnce(name, `${name} is not a valid base58 address; it is ignored`)
  return undefined
}
