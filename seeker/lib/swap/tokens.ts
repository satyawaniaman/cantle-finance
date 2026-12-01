// The curated swap token list (design §13.2). Users pick from this list and
// never type a mint. Decimals and token programs are checked against chain
// by `sim:launch`. xStock entries are hidden and refused for
// xStock-restricted visitors (§16.2); $CANTLE joins when
// NEXT_PUBLIC_CANTLE_MINT is set.
import { softBase58 } from "@/lib/fees/env-parse"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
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
  xstock: boolean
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
  return { symbol, name, mint, decimals, tokenProgram, logo, xstock: false }
}

const XSTOCK_TOKENS: readonly SwapToken[] = XSTOCKS.map((x) => ({
  symbol: x.symbol,
  name: x.name,
  mint: x.mint,
  decimals: x.decimals,
  tokenProgram: x.tokenProgram,
  logo: x.logo,
  xstock: true,
}))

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
    xstock: false,
  }
}

export function swapTokens(): SwapToken[] {
  const cantle = cantleToken()
  return [...BASE_TOKENS, ...XSTOCK_TOKENS, ...(cantle ? [cantle] : [])]
}

export function swapTokenByMint(mint: string): SwapToken | undefined {
  return swapTokens().find((x) => x.mint === mint)
}

/** The list a visitor may use: no xStocks when restricted. */
export function visibleSwapTokens(xstockRestricted: boolean): SwapToken[] {
  return swapTokens().filter((x) => !xstockRestricted || !x.xstock)
}
