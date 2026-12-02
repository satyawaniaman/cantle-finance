// Errors the Kamino builders throw that the build route maps to a fixed
// response (design §24). Pure, so lib/markets/build-errors.ts can map them
// in a unit test without importing the server-only SDK module.

/**
 * A reserve the action touches, or any reserve in the owner's obligation,
 * has no valid oracle price (`!hasValidOraclePrice()`, design §9.5). The
 * route answers 503 `price_unavailable`.
 */
export class PriceUnavailableError extends Error {
  /** Reserve addresses without a valid price (public data). */
  readonly reserves: readonly string[]

  constructor(reserves: readonly string[]) {
    super(`Kamino price unavailable for ${reserves.join(", ")}`)
    this.name = "PriceUnavailableError"
    this.reserves = reserves
  }
}
