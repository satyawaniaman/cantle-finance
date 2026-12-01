// Terms gate contract (design §16.4). Pure: read by the client gate and by
// the build routes, which refuse a stale or missing version with 428
// `terms_required`.

/** Bump when the Terms, Privacy Policy, or Risk Disclosures change materially. */
export const TERMS_VERSION = "2026-10-30"

/** localStorage key holding a `TermsAcceptance` (the `seeker:` prefix is kept). */
export const TERMS_STORAGE_KEY = "seeker:terms"

export interface TermsAcceptance {
  version: string
  /** ISO timestamp. */
  acceptedAt: string
  /** The xStock attestation (not a US person, not in US/CA/GB/AU) was given. */
  xstockAttested: boolean
}
