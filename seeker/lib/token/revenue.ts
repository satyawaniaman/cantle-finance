// Revenue classification for the $CANTLE page (design §17). Pure. An
// inflow into a treasury fee ATA counts as revenue only when the tx has a
// top-level venue instruction (klend, Jupiter Lend vaults, or the Jupiter
// aggregator), does not include the Squads v4 program anywhere (the vault
// acts only through Squads, so this excludes buybacks, burns, reward
// funding and moves between vault ATAs), and the source account is not
// owned by the treasury.
import {
  JUPITER_SWAP_PROGRAM,
  JUPITER_VAULTS_PROGRAM,
  KLEND_PROGRAM,
} from "@/lib/points/programs"

export const SQUADS_V4_PROGRAM = "SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf"

export type RevenueSource = "origination" | "swap"

export interface InflowTx {
  /** Every account key of the tx (static + loaded). */
  accountKeys: readonly string[]
  /** Program ids of the top-level instructions. */
  topLevelPrograms: readonly string[]
  preTokenBalances: readonly TokenBal[]
  postTokenBalances: readonly TokenBal[]
}

export interface TokenBal {
  accountIndex: number
  mint: string
  owner: string | null
  amount: string
}

export type InflowVerdict =
  | { revenue: true; source: RevenueSource; amountAtomic: bigint }
  | {
      revenue: false
      reason: "no_inflow" | "no_venue_ix" | "squads" | "treasury_source"
    }

function balanceOf(
  list: readonly TokenBal[],
  index: number,
  mint: string
): bigint {
  const b = list.find((x) => x.accountIndex === index && x.mint === mint)
  return BigInt(b?.amount ?? "0")
}

export function classifyInflow(
  tx: InflowTx,
  ata: string,
  mint: string,
  treasury: string
): InflowVerdict {
  const index = tx.accountKeys.indexOf(ata)
  const delta =
    index < 0
      ? 0n
      : balanceOf(tx.postTokenBalances, index, mint) -
        balanceOf(tx.preTokenBalances, index, mint)
  if (delta <= 0n) return { revenue: false, reason: "no_inflow" }
  if (tx.accountKeys.includes(SQUADS_V4_PROGRAM))
    return { revenue: false, reason: "squads" }
  const venue = tx.topLevelPrograms.some(
    (p) =>
      p === KLEND_PROGRAM ||
      p === JUPITER_VAULTS_PROGRAM ||
      p === JUPITER_SWAP_PROGRAM
  )
  if (!venue) return { revenue: false, reason: "no_venue_ix" }
  // The account whose balance fell (same mint) must not be the treasury's.
  const indexes = new Set(
    [...tx.preTokenBalances, ...tx.postTokenBalances]
      .filter((b) => b.mint === mint && b.accountIndex !== index)
      .map((b) => b.accountIndex)
  )
  for (const i of indexes) {
    const d =
      balanceOf(tx.postTokenBalances, i, mint) -
      balanceOf(tx.preTokenBalances, i, mint)
    if (d >= 0n) continue
    const owner =
      tx.preTokenBalances.find((b) => b.accountIndex === i)?.owner ??
      tx.postTokenBalances.find((b) => b.accountIndex === i)?.owner ??
      null
    if (owner === treasury) return { revenue: false, reason: "treasury_source" }
  }
  return {
    revenue: true,
    source: tx.topLevelPrograms.includes(JUPITER_SWAP_PROGRAM)
      ? "swap"
      : "origination",
    amountAtomic: delta,
  }
}

/** Annualized revenue: last 30 days × 365 / 30. */
export function annualize(last30dUsd: number): number {
  return (last30dUsd * 365) / 30
}

/** UTC calendar day of a unix time, YYYY-MM-DD. */
export function utcDay(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10)
}
