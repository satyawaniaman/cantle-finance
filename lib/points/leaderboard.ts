// The pseudonymous leaderboard row (kept from the retired waitlist, now keyed
// by wallet). Pure, testable.
//
// `toLeaderboardRow`'s parameter type admits a wallet and a points amount
// and nothing else, and the returned object is built key by key -- never by
// spreading a database row, which is the mistake that would leak a column
// someone adds later. The full wallet never leaves this function.

export interface LeaderboardRow {
  rank: number
  /** Truncated wallet, e.g. "7xKX…gAsU". Never the full address. */
  wallet: string
  /** Settled points as a decimal string (bigint never crosses JSON). */
  points: string
}

const HEAD = 4
const TAIL = 4

/** First 4 and last 4 characters joined by "…"; short strings unchanged. */
export function truncateWallet(wallet: string): string {
  if (wallet.length <= HEAD + TAIL + 1) return wallet
  return `${wallet.slice(0, HEAD)}…${wallet.slice(-TAIL)}`
}

export function toLeaderboardRow(
  row: { wallet: string; points: bigint },
  rank: number
): LeaderboardRow {
  return {
    rank,
    wallet: truncateWallet(row.wallet),
    points: row.points.toString(),
  }
}
