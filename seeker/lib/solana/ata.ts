// Associated token accounts. Pure (web3.js PublicKey only).
import { PublicKey } from "@solana/web3.js"

import type { NeutralIx } from "@/lib/fees/transfer"
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/lib/solana/constants"

export const ASSOCIATED_TOKEN_PROGRAM_ID =
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111"

/** The token program id for a registry `tokenProgram` field. */
export function tokenProgramId(kind: "token" | "token-2022"): string {
  return kind === "token-2022" ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID
}

/**
 * The ATA of `owner` for `mint` under `tokenProgram` (a program id).
 * `allowOwnerOffCurve` is implied: a Squads vault owner is a PDA.
 */
export function getAssociatedTokenAddress(
  owner: string,
  mint: string,
  tokenProgram: string
): string {
  const [ata] = PublicKey.findProgramAddressSync(
    [
      new PublicKey(owner).toBuffer(),
      new PublicKey(tokenProgram).toBuffer(),
      new PublicKey(mint).toBuffer(),
    ],
    new PublicKey(ASSOCIATED_TOKEN_PROGRAM_ID)
  )
  return ata.toBase58()
}

/**
 * Associated Token Account program `CreateIdempotent` (instruction 1): a
 * no-op when the ATA already exists. Accounts: [payer ws, ata w, owner r,
 * mint r, system program r, token program r].
 */
export function createAtaIdempotentIx(args: {
  payer: string
  owner: string
  mint: string
  tokenProgram: string
}): NeutralIx {
  const ata = getAssociatedTokenAddress(
    args.owner,
    args.mint,
    args.tokenProgram
  )
  return {
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ID,
    accounts: [
      { address: args.payer, signer: true, writable: true },
      { address: ata, signer: false, writable: true },
      { address: args.owner, signer: false, writable: false },
      { address: args.mint, signer: false, writable: false },
      { address: SYSTEM_PROGRAM_ID, signer: false, writable: false },
      { address: args.tokenProgram, signer: false, writable: false },
    ],
    data: new Uint8Array([1]),
  }
}
