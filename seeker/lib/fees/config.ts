// The pure half of the treasury fee config (design §12.2): given the parsed
// env and a snapshot of the treasury ATAs and Token-2022 mints, decide per
// mint whether the fee is on. lib/fees/config.server.ts fetches the snapshot
// and caches it; this module is what the tests exercise.
import { mintFeeBlockers, type FeeBlocker } from "@/lib/fees/mint-extensions"
import type { FeeConfig } from "@/lib/fees/types"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { TOKEN_2022_PROGRAM_ID } from "@/lib/solana/constants"

export type FeeDisabledReason =
  "ata_missing" | "ata_frozen" | "mint_unknown" | FeeBlocker

/** A fee mint and the program its treasury ATA is derived with. */
export interface FeeMint {
  mint: string
  tokenProgram: string
}

export interface FeeSnapshot {
  /** Treasury ATA address → its state; absent = not fetched or missing. */
  atas: ReadonlyMap<string, { exists: boolean; frozen: boolean }>
  /** Token-2022 mint address → raw account data; absent = not fetched. */
  mints: ReadonlyMap<string, Uint8Array>
  currentEpoch: bigint
}

export const EMPTY_FEE_SNAPSHOT: FeeSnapshot = {
  atas: new Map(),
  mints: new Map(),
  currentEpoch: 0n,
}

/** Why the fee is off for `mint`, or null when it can be charged. */
export function feeDisabledReason(
  treasury: string,
  mint: string,
  tokenProgram: string,
  snapshot: FeeSnapshot
): { ata: string; reason: FeeDisabledReason | null } {
  const ata = getAssociatedTokenAddress(treasury, mint, tokenProgram)
  const state = snapshot.atas.get(ata)
  if (!state?.exists) return { ata, reason: "ata_missing" }
  if (state.frozen) return { ata, reason: "ata_frozen" }
  if (tokenProgram === TOKEN_2022_PROGRAM_ID) {
    const data = snapshot.mints.get(mint)
    if (!data) return { ata, reason: "mint_unknown" }
    const blockers = mintFeeBlockers(data, snapshot.currentEpoch)
    if (blockers.length > 0) return { ata, reason: blockers[0] }
  }
  return { ata, reason: null }
}

/**
 * Builds the FeeConfig. A null treasury turns everything off: both bps are 0
 * and `feeAtaFor` is null for every mint. `onDisabled` is called each time a
 * mint is refused (the server de-duplicates its warnings).
 */
export function buildFeeConfig(args: {
  treasury: string | null
  borrowFeeBps: number
  swapFeeBps: number
  snapshot: FeeSnapshot
  onDisabled?: (mint: string, reason: FeeDisabledReason) => void
}): FeeConfig {
  const { treasury, snapshot, onDisabled } = args
  if (treasury === null) {
    return {
      treasury: null,
      borrowFeeBps: 0,
      swapFeeBps: 0,
      feeAtaFor: () => null,
    }
  }
  return {
    treasury,
    borrowFeeBps: args.borrowFeeBps,
    swapFeeBps: args.swapFeeBps,
    feeAtaFor(mint, tokenProgram) {
      const { ata, reason } = feeDisabledReason(
        treasury,
        mint,
        tokenProgram,
        snapshot
      )
      if (reason === null) return ata
      onDisabled?.(mint, reason)
      return null
    },
  }
}
