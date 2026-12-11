// Exact base58 byte-length checks for mobile route inputs. The regex shape
// alone is not enough: a long run of `1` characters is valid base58 text but
// decodes to the wrong number of bytes, and the upstream RPC then rejects it
// as `WrongSize` instead of the route rejecting the request locally.
import bs58 from "bs58"

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const BASE58_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{86,88}$/

export function isBase58Address(value: unknown): value is string {
  if (typeof value !== "string" || !BASE58_ADDRESS.test(value)) return false
  try {
    return bs58.decode(value).length === 32
  } catch {
    return false
  }
}

export function isBase58Signature(value: unknown): value is string {
  if (typeof value !== "string" || !BASE58_SIGNATURE.test(value)) return false
  try {
    return bs58.decode(value).length === 64
  } catch {
    return false
  }
}
