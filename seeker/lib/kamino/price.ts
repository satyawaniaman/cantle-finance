// Kamino oracle price → the integer price scale every Cantle limit and
// health computation uses (USD × 1e15, PRICE_SCALE in lib/borrow/limit.ts).
// Pure: imports decimal.js only (design §9.5).
//
// klend hands prices around as Decimal. This is the one place a Kamino price
// becomes a bigint, so the rounding (floor) is decided once. `Decimal.clone`
// gives a private constructor with 40 significant digits, so the global
// Decimal config (and klend's) is left untouched.
import Decimal from "decimal.js"

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_FLOOR })

/** USD price (Decimal string) → USD × 1e15, floored. Throws RangeError on a negative or non-finite value. */
export function oraclePriceToScaled(price: string): bigint {
  // "NaN" parses to NaN; a malformed string throws.
  const v = new D(price)
  if (!v.isFinite() || v.isNegative()) {
    throw new RangeError("invalid oracle price")
  }
  return BigInt(v.mul("1e15").floor().toFixed(0))
}
