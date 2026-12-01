// The Cantle fee transfer as a neutral instruction (design §10.1). Pure.
// lib/kamino/sdk.ts converts NeutralIx to a kit-v2 Instruction;
// lib/solana/compose.ts and lib/jupiter/* convert it to a web3.js
// TransactionInstruction.
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/lib/solana/constants"

export interface NeutralIx {
  programAddress: string
  accounts: { address: string; signer: boolean; writable: boolean }[]
  data: Uint8Array
}

const TRANSFER_CHECKED = 12
const U64_MAX = (1n << 64n) - 1n

/**
 * SPL Token / Token-2022 TransferChecked (instruction 12).
 * data = [12, u64 LE amount, decimals]; accounts = [source w, mint r,
 * destination w, owner s]. Only the four base accounts: no transfer-hook
 * extra accounts and no transfer-fee variant. Callers get a destination only
 * from FeeConfig.feeAtaFor, which returns null for Token-2022 mints with a
 * hook, a non-zero transfer fee, a pause, or non-transferability (§12.2).
 *
 * @throws RangeError for amount ≤ 0 or above u64, decimals outside 0..255,
 *   or a token program that is neither SPL Token nor Token-2022.
 */
export function transferCheckedIx(args: {
  tokenProgram: string
  source: string
  mint: string
  destination: string
  owner: string
  amountAtomic: bigint
  decimals: number
}): NeutralIx {
  if (args.amountAtomic <= 0n || args.amountAtomic > U64_MAX) {
    throw new RangeError(
      `amountAtomic must be in (0, 2^64), got ${args.amountAtomic.toString()}`
    )
  }
  if (
    !Number.isInteger(args.decimals) ||
    args.decimals < 0 ||
    args.decimals > 255
  ) {
    throw new RangeError(`decimals must be 0..255, got ${args.decimals}`)
  }
  if (
    args.tokenProgram !== TOKEN_PROGRAM_ID &&
    args.tokenProgram !== TOKEN_2022_PROGRAM_ID
  ) {
    throw new RangeError(`unknown token program ${args.tokenProgram}`)
  }

  const data = new Uint8Array(10)
  data[0] = TRANSFER_CHECKED
  new DataView(data.buffer).setBigUint64(1, args.amountAtomic, true)
  data[9] = args.decimals

  return {
    programAddress: args.tokenProgram,
    accounts: [
      { address: args.source, signer: false, writable: true },
      { address: args.mint, signer: false, writable: false },
      { address: args.destination, signer: false, writable: true },
      { address: args.owner, signer: true, writable: false },
    ],
    data,
  }
}

/** PublicKey.findProgramAddressSync([owner, tokenProgram, mint], ATA program). */
export function associatedTokenAddress(
  owner: string,
  mint: string,
  tokenProgram: string
): string {
  return getAssociatedTokenAddress(owner, mint, tokenProgram)
}
