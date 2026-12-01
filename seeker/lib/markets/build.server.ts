import "server-only"

// Server pieces every lend adapter's `build()` shares (design §10.1, §10.6,
// §12): the priority-fee callback, the Cantle origination fee instruction
// and line, and the simulate-before-prompt rule.
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"
import {
  originationFeeAtomic,
  originationFeeLine,
} from "@/lib/fees/origination"
import {
  associatedTokenAddress,
  transferCheckedIx,
  type NeutralIx,
} from "@/lib/fees/transfer"
import type { FeeConfig } from "@/lib/fees/types"
import type { FeeLine, SimulationResult } from "@/lib/markets/types"
import {
  getServerConnection,
  getServerRpcFetch,
} from "@/lib/solana/connection.server"
import { resolvePriorityFee } from "@/lib/solana/priority-fee"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { simulateFirst } from "@/lib/solana/simulate.server"

const MAX_PRIORITY_KEYS = 32

/** One estimate per build, on the venue ixs' writable keys (≤ 32). */
export function serverPriority(): (
  writableKeys: string[],
  computeUnitLimit: number
) => Promise<bigint> {
  let resolved: Promise<bigint> | null = null
  return (keys, computeUnitLimit) => {
    resolved ??= resolvePriorityFee(getServerConnection(), {
      accountKeys: keys.slice(0, MAX_PRIORITY_KEYS),
      computeUnitLimit,
      fetch: getServerRpcFetch(),
    })
    return resolved
  }
}

export interface CantleFee {
  ix: NeutralIx | null
  line: FeeLine | null
  feeAtomic: bigint
}

const NO_FEE: CantleFee = { ix: null, line: null, feeAtomic: 0n }

/**
 * The origination fee for a borrow (solana-tx-rules.md "Origination fee"):
 * a transferChecked of floor(borrow × bps / 10_000) from the owner's ATA to
 * the treasury ATA, in the borrowed mint. No ix and no line when the fee
 * rounds to 0 or `feeAtaFor` disables it for the mint.
 */
export function cantleFee(args: {
  fees: FeeConfig
  owner: string
  mint: string
  /** Token program id. */
  tokenProgram: string
  decimals: number
  symbol: string
  borrowAtomic: bigint
}): CantleFee {
  const bps = args.fees.borrowFeeBps
  const feeAtomic = originationFeeAtomic(args.borrowAtomic, bps)
  if (feeAtomic === 0n) return NO_FEE
  const destination = args.fees.feeAtaFor(args.mint, args.tokenProgram)
  if (destination === null) return NO_FEE
  return {
    ix: transferCheckedIx({
      tokenProgram: args.tokenProgram,
      source: associatedTokenAddress(args.owner, args.mint, args.tokenProgram),
      mint: args.mint,
      destination,
      owner: args.owner,
      amountAtomic: feeAtomic,
      decimals: args.decimals,
    }),
    line: originationFeeLine({
      borrowAtomic: args.borrowAtomic,
      bps,
      mint: args.mint,
      decimals: args.decimals,
      symbol: args.symbol,
    }),
    feeAtomic,
  }
}

/**
 * Simulates txs[0] (§10.6). A failed simulation ends the build with 422
 * `simulation_failed` carrying the first failing log line, so the wallet
 * prompt never opens.
 */
export async function simulateOrThrow(
  txs: BuiltTransaction[],
  owner: string,
  route: string
): Promise<SimulationResult & { ownerLamportsDelta: bigint | null }> {
  const sim = await simulateFirst(txs, owner, getServerConnection())
  if (!sim.ok) {
    logWarn(route, "simulation failed:", sim.error ?? "unknown")
    throw new ApiError("simulation_failed", 422, {
      detail: sim.error ?? undefined,
    })
  }
  return sim
}
