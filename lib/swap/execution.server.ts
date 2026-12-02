import "server-only"

// Chooses the execution path for an exact mint pair. Live Jupiter market
// metadata is primary; the Wave-0 issuer classification is only a degradation
// fallback when that metadata source is unavailable. Registry mints remain
// the only mint source.
import { logWarn } from "@/lib/errors/redact"
import { fetchRwaDetail } from "@/lib/stocks/jupiter-data.server"
import type { SwapToken } from "@/lib/swap/tokens"

// Verified Wave-0 fact: every current Ondo row is rfq and every current
// xStocks/Backpack/Shift row is pool. Dynamic metadata wins whenever present.
function fallbackExecutionKind(token: SwapToken): "pool" | "rfq" | null {
  if (!token.stock) return null
  return token.stock.issuer === "ondo" ? "rfq" : "pool"
}

export async function stockExecutionKind(
  token: SwapToken
): Promise<"pool" | "rfq" | null> {
  if (!token.stock) return null
  try {
    // One cached detail read is enough for executionKind; deliberately avoid
    // the whole-registry snapshot (chain multipliers, prices, liquidity) on
    // every quote polling refresh.
    const detail = await fetchRwaDetail(token.stock.ticker)
    const variant = detail.variants?.find(
      (row) => row.mint === token.stock?.variantId.split(":").at(-1)
    )
    const kind = variant?.executionKind
    return kind === "rfq" || kind === "pool"
      ? kind
      : fallbackExecutionKind(token)
  } catch (err) {
    logWarn(
      "swap",
      `execution-kind read failed for ${token.stock.variantId}; using issuer fallback:`,
      err
    )
    return fallbackExecutionKind(token)
  }
}

export async function swapExecutionKind(args: {
  input: SwapToken
  output: SwapToken
}): Promise<"pool" | "rfq"> {
  const [inputKind, outputKind] = await Promise.all([
    stockExecutionKind(args.input),
    stockExecutionKind(args.output),
  ])
  return inputKind === "rfq" || outputKind === "rfq" ? "rfq" : "pool"
}
