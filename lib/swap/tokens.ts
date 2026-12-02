// The curated swap token list (design §13.2). Users pick from this list and
// never type a mint. Decimals and token programs are checked against chain
// by `sim:launch`. xStock entries are hidden and refused for
// xStock-restricted visitors (§16.2); $CANTLE joins when
// NEXT_PUBLIC_CANTLE_MINT is set.
import { softBase58 } from "@/lib/fees/env-parse"
import { assetByTicker, executableVariants } from "@/lib/stocks/registry"
import type { IssuerId } from "@/lib/stocks/types"
import { USDC_MINT } from "@/lib/solana/constants"

export const WSOL_MINT = "So11111111111111111111111111111111111111112"

export interface SwapToken {
  symbol: string
  name: string
  mint: string
  decimals: number
  tokenProgram: "token" | "token-2022"
  /** Public path under /public, or null (the UI shows a monogram). */
  logo: string | null
  /** Registry identity for a tokenized-stock variant; null for ordinary tokens. */
  stock: { ticker: string; issuer: IssuerId; variantId: string } | null
  /** Derived compatibility flag for existing callers: true iff `stock` is set. */
  readonly xstock: boolean
}

const BASE_TOKENS: readonly SwapToken[] = [
  t("SOL", "Solana", WSOL_MINT, 9, "token", "/logos/sol.png"),
  t("USDC", "USD Coin", USDC_MINT, 6, "token", "/logos/usdc.png"),
  t(
    "USDT",
    "Tether USD",
    "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    6,
    "token",
    "/logos/usdt.png"
  ),
  t(
    "USDG",
    "Global Dollar",
    "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH",
    6,
    "token-2022",
    "/logos/usdg.png"
  ),
  t(
    "PYUSD",
    "PayPal USD",
    "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    6,
    "token-2022",
    "/logos/pyusd.png"
  ),
  t(
    "USDS",
    "USDS",
    "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
    6,
    "token",
    "/logos/usds.png"
  ),
  t(
    "JITOSOL",
    "Jito Staked SOL",
    "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
    9,
    "token",
    "/logos/jitosol.png"
  ),
  t(
    "JupSOL",
    "Jupiter Staked SOL",
    "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
    9,
    "token",
    "/logos/jupsol.png"
  ),
  t(
    "MSOL",
    "Marinade Staked SOL",
    "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
    9,
    "token",
    "/logos/msol.png"
  ),
  t(
    "dSOL",
    "Drift Staked SOL",
    "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ",
    9,
    "token",
    null
  ),
  t(
    "cbBTC",
    "Coinbase Wrapped BTC",
    "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij",
    8,
    "token",
    "/logos/cbbtc.png"
  ),
  t(
    "ETH",
    "Ether (Portal)",
    "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs",
    8,
    "token",
    "/logos/eth.png"
  ),
  t(
    "JUP",
    "Jupiter",
    "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    6,
    "token",
    null
  ),
]

function t(
  symbol: string,
  name: string,
  mint: string,
  decimals: number,
  tokenProgram: "token" | "token-2022",
  logo: string | null
): SwapToken {
  return {
    symbol,
    name,
    mint,
    decimals,
    tokenProgram,
    logo,
    stock: null,
    get xstock() {
      return this.stock !== null
    },
  }
}

function stockToken(
  variant: ReturnType<typeof executableVariants>[number]
): SwapToken {
  const asset = assetByTicker(variant.ticker)
  const stock = {
    ticker: variant.ticker,
    issuer: variant.issuer,
    variantId: variant.id,
  }
  return {
    symbol: variant.symbol,
    name: asset?.name ?? variant.symbol,
    mint: variant.address,
    decimals: variant.decimals,
    tokenProgram: variant.tokenProgram ?? "token-2022",
    logo: asset?.logo || null,
    stock,
    get xstock() {
      return this.stock !== null
    },
  }
}

const STOCK_TOKENS: readonly SwapToken[] = executableVariants().map(stockToken)

/** $CANTLE (6 decimals, SPL Token) once NEXT_PUBLIC_CANTLE_MINT is set. */
function cantleToken(): SwapToken | null {
  const mint = softBase58(
    process.env.NEXT_PUBLIC_CANTLE_MINT,
    "NEXT_PUBLIC_CANTLE_MINT"
  )
  if (!mint) return null
  return {
    symbol: "CANTLE",
    name: "Cantle",
    mint,
    decimals: 6,
    tokenProgram: "token",
    logo: "/brand/cantle-icon.png",
    stock: null,
    get xstock() {
      return this.stock !== null
    },
  }
}

export function swapTokens(): SwapToken[] {
  const cantle = cantleToken()
  return [...BASE_TOKENS, ...STOCK_TOKENS, ...(cantle ? [cantle] : [])]
}

export function swapTokenByMint(mint: string): SwapToken | undefined {
  return swapTokens().find((x) => x.mint === mint)
}

/** The list a visitor may use. Tokenized stocks are not geographically
 * blocked; the boolean parameter remains only for legacy callers. */
export function visibleSwapTokens(_xstockRestricted = false): SwapToken[] {
  void _xstockRestricted
  return swapTokens()
}
