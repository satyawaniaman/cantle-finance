// Configurable issuer restriction policy for tokenized stocks. Zero imports
// and proxy-safe. The launch policy is deliberately empty: Cantle does not
// use issuer or country rules to block wallet-native secondary-market stock
// swaps, but the rule shape and matcher stay in place so a future policy can
// be re-enabled without rewriting the compliance pipeline.

export type ComplianceAction =
  "stock_swap" | "lending" | "staking" | "points" | "other"

export interface IssuerRestrictionRule {
  /** Exact issuer id, or `"*"` for every issuer. */
  issuer: string
  actions: readonly ComplianceAction[]
  /** ISO 3166-1 alpha-2 country codes, uppercase. */
  countries: readonly string[]
  /** Disabled rules are retained as configuration history and never enforced. */
  enabled: boolean
  /** Short machine-safe reason for diagnostics, never a user-facing legal claim. */
  reason: string
}

export interface IssuerPolicy {
  rules: readonly IssuerRestrictionRule[]
}

/** Empty by product decision: secondary-market stock swaps are not geo/issuer blocked. */
export const STOCK_SWAP_ISSUER_POLICY: IssuerPolicy = { rules: [] }

/**
 * Lending policy decision: lending follows the same unrestricted wallet-native
 * posture. Whether a token can be supplied or borrowed is a venue/registry
 * fact, not a user-geography fact. This keeps lending and swapping consistent.
 */
export const LENDING_ISSUER_POLICY: IssuerPolicy = { rules: [] }

export interface IssuerPolicyInput {
  issuer: string | null
  action: ComplianceAction
  country: string | null
}

function normalizeCountry(country: string | null): string | null {
  if (country == null) return null
  const value = country.trim().toUpperCase()
  return value === "" ? null : value
}

/** Returns the enabled rule that denies this action, or null when allowed. */
export function issuerRestrictionFor(
  policy: IssuerPolicy,
  input: IssuerPolicyInput
): IssuerRestrictionRule | null {
  const country = normalizeCountry(input.country)
  if (country == null) return null
  for (const rule of policy.rules) {
    if (!rule.enabled) continue
    if (rule.issuer !== "*" && rule.issuer !== input.issuer) continue
    if (!rule.actions.includes(input.action)) continue
    if (!rule.countries.includes(country)) continue
    return rule
  }
  return null
}

export function issuerActionAllowed(
  policy: IssuerPolicy,
  input: IssuerPolicyInput
): boolean {
  return issuerRestrictionFor(policy, input) == null
}
