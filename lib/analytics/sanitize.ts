// PII scrubbing applied inside every capture path (Req 8.8). Base58 wallet
// addresses are intentionally kept: they are not PII for this app.

const PII_KEY = /email|private|secret|seed|mnemonic|keypair/i
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/

export const REDACTED = "[redacted]"

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function sanitizeValue(value: unknown): unknown {
  if (typeof value === "string") {
    return EMAIL_LIKE.test(value) ? REDACTED : value
  }
  if (Array.isArray(value)) return value.map(sanitizeValue)
  if (isPlainObject(value)) return sanitizeObject(value)
  return value
}

function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (PII_KEY.test(key)) continue
    out[key] = sanitizeValue(value)
  }
  return out
}

/**
 * Returns a copy of `props` with PII-looking keys dropped (recursively) and
 * email-looking string values replaced by `"[redacted]"`. Never mutates input.
 */
export function sanitizeProps<T extends object>(
  props: T
): Record<string, unknown> {
  return sanitizeObject(props as Record<string, unknown>)
}
