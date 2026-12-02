// Terms gate contract (design §16.4). Pure: read by the client gate and by
// the build routes, which refuse a stale or missing version with 428
// `terms_required`.

/** Bump when the Terms, Privacy Policy, or Risk Disclosures change materially. */
export const TERMS_VERSION = "2026-12-01"

/** localStorage key holding a `TermsAcceptance` (the `cantle:` prefix is kept). */
export const TERMS_STORAGE_KEY = "cantle:terms"

export interface TermsAcceptance {
  version: string
  /** ISO timestamp. */
  acceptedAt: string
  /** The tokenized-stock issuer eligibility/redemption acknowledgement was given. */
  stockTermsAcknowledged: boolean
}
