// Allowed top-level instructions and venue programs for points (design
// §14.2). Pure (node:crypto only, for Anchor discriminators). Every program
// a Cantle builder emits at top level is listed here; classify.test.ts
// fails when a sim:launch fixture contains a program or a venue action this
// file does not know.
import { createHash } from "node:crypto"

import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"

export const SYSTEM_PROGRAM = "11111111111111111111111111111111"
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
export { COMPUTE_BUDGET_PROGRAM_ID }

export const KLEND_PROGRAM = "KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD"
/** Kamino farms: refreshes emitted by klend builders for farm-enabled reserves. */
export const KAMINO_FARMS_PROGRAM =
  "FarmsPZpWu9i7Kky8tPN37rs2TpmMrAZrC7S7vJa91Hr"
export const JUPITER_VAULTS_PROGRAM =
  "jupr81YtYssSyPt8jbnGuiWon5f6x9TcDEFxYe3Bdzi"
/** Jupiter Lend Earn (the jlToken lending program, from the sim fixtures). */
export const JUPITER_EARN_PROGRAM =
  "jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9"
/** Jupiter aggregator v6 (Metis `/swap-instructions`). */
export const JUPITER_SWAP_PROGRAM =
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
export const STREAMFLOW_STAKE_PROGRAM =
  "STAKEvGqQTtzJZH6BWDcbpzXXn2BBerPAgQ3EGLN2GH"
export const STREAMFLOW_REWARD_PROGRAM =
  "RWRDdfRbi3339VgKxTAXg4cjyniF7cbhNbMxZWiSKmj"

export type VenueFamily =
  "kamino" | "jupiter-vault" | "jupiter-earn" | "swap" | "staking"

/** Program → family. A tx mixing two families is refused. */
export const VENUE_PROGRAMS: Readonly<Record<string, VenueFamily>> = {
  [KLEND_PROGRAM]: "kamino",
  [KAMINO_FARMS_PROGRAM]: "kamino",
  [JUPITER_VAULTS_PROGRAM]: "jupiter-vault",
  [JUPITER_EARN_PROGRAM]: "jupiter-earn",
  [JUPITER_SWAP_PROGRAM]: "swap",
  [STREAMFLOW_STAKE_PROGRAM]: "staking",
  [STREAMFLOW_REWARD_PROGRAM]: "staking",
}

/** `sha256("global:<name>")[0..8]` as hex. */
export function anchorDiscriminator(name: string): string {
  return createHash("sha256")
    .update(`global:${name}`)
    .digest()
    .subarray(0, 8)
    .toString("hex")
}

export type KaminoAction = "deposit" | "withdraw" | "borrow" | "repay"

const KAMINO_ACTION_NAMES: Record<KaminoAction, readonly string[]> = {
  deposit: [
    "deposit_reserve_liquidity_and_obligation_collateral",
    "deposit_reserve_liquidity_and_obligation_collateral_v2",
  ],
  withdraw: [
    "withdraw_obligation_collateral_and_redeem_reserve_collateral",
    "withdraw_obligation_collateral_and_redeem_reserve_collateral_v2",
  ],
  borrow: ["borrow_obligation_liquidity", "borrow_obligation_liquidity_v2"],
  repay: ["repay_obligation_liquidity", "repay_obligation_liquidity_v2"],
}

/** klend action discriminator (hex) → action. */
export const KAMINO_ACTIONS: ReadonlyMap<string, KaminoAction> = new Map(
  (
    Object.entries(KAMINO_ACTION_NAMES) as [KaminoAction, readonly string[]][]
  ).flatMap(([action, names]) =>
    names.map((n) => [anchorDiscriminator(n), action] as const)
  )
)

/** The vaults program's one action instruction. */
export const JUPITER_OPERATE = anchorDiscriminator("operate")
/** Other vaults-program instructions Cantle's builder emits (new position). */
export const JUPITER_VAULT_COMPANIONS: ReadonlySet<string> = new Set([
  anchorDiscriminator("init_position"),
])

/** Earn action discriminators (pinned from the sim fixtures). */
export const JUPITER_EARN_ACTIONS: ReadonlyMap<string, "deposit" | "withdraw"> =
  new Map([
    [anchorDiscriminator("deposit"), "deposit"],
    [anchorDiscriminator("withdraw"), "withdraw"],
    [anchorDiscriminator("mint"), "deposit"],
    [anchorDiscriminator("redeem"), "withdraw"],
  ])

/** Byte 0 of SPL Token instructions Cantle's builders emit at top level. */
export const TOKEN_IX = {
  closeAccount: 9,
  transferChecked: 12,
  syncNative: 17,
} as const
