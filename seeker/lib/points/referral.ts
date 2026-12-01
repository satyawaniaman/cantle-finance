// Referral codes and the binding message (design §14.6). Pure.

export const REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
export const REFERRAL_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/
export const REFERRAL_STORAGE_KEY = "seeker:ref"
export const BIND_MAX_AGE_MS = 10 * 60 * 1000

/** 8 chars from the alphabet; `random` fills a byte array (crypto.getRandomValues). */
export function newReferralCode(
  random: (bytes: Uint8Array) => Uint8Array = (b) => crypto.getRandomValues(b)
): string {
  const bytes = random(new Uint8Array(8))
  // 256 is a multiple of 32, so `% 32` is unbiased.
  return [...bytes].map((b) => REFERRAL_ALPHABET[b % 32]).join("")
}

export function isReferralCode(value: unknown): value is string {
  return typeof value === "string" && REFERRAL_CODE_RE.test(value)
}

export function referralMessage(
  wallet: string,
  code: string,
  issuedAt: string
): string {
  return `Cantle referral\nWallet: ${wallet}\nCode: ${code}\nIssued: ${issuedAt}`
}

/** The issued time is within 10 minutes of now (and not in the future by more than a minute). */
export function issuedAtFresh(issuedAt: string, nowMs: number): boolean {
  const t = Date.parse(issuedAt)
  if (!Number.isFinite(t)) return false
  return nowMs - t <= BIND_MAX_AGE_MS && t - nowMs <= 60_000
}
