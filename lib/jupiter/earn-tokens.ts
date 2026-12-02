// Jupiter Lend Earn tokens Cantle lists (design §9.4). Pure. Verified on
// 2026-10-29 against GET https://api.jup.ag/lend/v1/earn/tokens. jlWSOL is
// left out at launch (wrap/unwrap is a second code path; fast-follow).
import { USDC_MINT } from "@/lib/solana/constants"

export interface JupiterEarnToken {
  symbol: "USDC" | "USDT"
  name: string
  /** The jlToken (share) mint. */
  jlToken: string
  /** The underlying asset mint. */
  asset: string
  decimals: number
  tokenProgram: "token"
  logo: string | null
}

export const JUPITER_EARN_TOKENS: readonly JupiterEarnToken[] = [
  {
    symbol: "USDC",
    name: "USD Coin",
    jlToken: "9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D",
    asset: USDC_MINT,
    decimals: 6,
    tokenProgram: "token",
    logo: "/logos/usdc.png",
  },
  {
    symbol: "USDT",
    name: "Tether USD",
    jlToken: "Cmn4v2wipYV41dkakDvCgFJpxhtaaKt11NyWV8pjSE8A",
    asset: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    decimals: 6,
    tokenProgram: "token",
    logo: "/logos/usdt.png",
  },
] as const

export function earnTokenByJlToken(
  jlToken: string
): JupiterEarnToken | undefined {
  return JUPITER_EARN_TOKENS.find((t) => t.jlToken === jlToken)
}

/**
 * Earn APY from the nominal total rate (supply + rewards) in bps, on the one
 * APY basis: `Math.expm1(bps / 1e4)` (solana-tx-rules.md).
 */
export function earnApyFromBps(totalRateBps: number): number {
  return Math.expm1(totalRateBps / 10_000)
}
