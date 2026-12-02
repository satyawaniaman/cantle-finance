// v0 transaction composition for the non-Kamino builders (Jupiter Lend,
// Earn, Metis swap, Streamflow), design §10.1. Pure (web3.js only; the
// connection is passed in).
//
// Every transaction is [CU limit, CU price] from web3ComputeBudgetIxs, then
// the caller's instructions in order. Fee payer = owner. The compiled size
// is measured, and a transaction over MAX_TX_BYTES throws TxTooLargeError
// (stepMode false; a pair builder catches it and decides about step mode).
import {
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type AddressLookupTableAccount,
  type Connection,
  type MessageV0,
} from "@solana/web3.js"

import type { Protocol } from "@/lib/analytics/events"
import type { NeutralIx } from "@/lib/fees/transfer"
import { web3ComputeBudgetIxs } from "@/lib/solana/compute-budget"
import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"
import type { BuiltTransaction, ConfirmWindow } from "@/lib/solana/send-confirm"
import { bytesToBase64, MAX_TX_BYTES } from "@/lib/solana/tx-bytes"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

/**
 * The compute-unit price in micro-lamports, or a callback that resolves it
 * once the instructions exist (design §10.1 rule 2), e.g.
 * `(keys, limit) => resolvePriorityFee(conn, { accountKeys: keys.slice(0, 32), computeUnitLimit: limit, fetch })`.
 */
export type PriorityInput =
  | bigint
  | ((writableKeys: string[], computeUnitLimit: number) => Promise<bigint>)

export function toWeb3Ix(ix: NeutralIx | TransactionInstruction) {
  if (ix instanceof TransactionInstruction) return ix
  return new TransactionInstruction({
    programId: new PublicKey(ix.programAddress),
    keys: ix.accounts.map((a) => ({
      pubkey: new PublicKey(a.address),
      isSigner: a.signer,
      isWritable: a.writable,
    })),
    data: Buffer.from(ix.data),
  })
}

/** Writable account keys of the instructions, de-duplicated, in order. */
export function writableKeys(ixs: readonly TransactionInstruction[]): string[] {
  const out = new Set<string>()
  for (const ix of ixs) {
    for (const k of ix.keys) if (k.isWritable) out.add(k.pubkey.toBase58())
  }
  return [...out]
}

function compactLen(n: number): number {
  return n < 0x80 ? 1 : n < 0x4000 ? 2 : 3
}

/**
 * Serialized size of a v0 transaction with `numRequiredSignatures` empty
 * signatures, computed from the message fields. web3.js serializes into a
 * 1232-byte buffer and throws past it, so an oversized message can only be
 * measured this way.
 */
export function v0TransactionByteLength(message: MessageV0): number {
  let size = 1 + 3 // version prefix + header
  const keys = message.staticAccountKeys.length
  size += compactLen(keys) + 32 * keys + 32 // keys + recent blockhash
  size += compactLen(message.compiledInstructions.length)
  for (const ix of message.compiledInstructions) {
    const n = ix.accountKeyIndexes.length
    size += 1 + compactLen(n) + n + compactLen(ix.data.length) + ix.data.length
  }
  size += compactLen(message.addressTableLookups.length)
  for (const l of message.addressTableLookups) {
    size +=
      32 +
      compactLen(l.writableIndexes.length) +
      l.writableIndexes.length +
      compactLen(l.readonlyIndexes.length) +
      l.readonlyIndexes.length
  }
  const sigs = message.header.numRequiredSignatures
  return compactLen(sigs) + 64 * sigs + size
}

export interface ComposeV0Args {
  owner: string
  /** Venue instructions only: compute-budget ixs are added here. */
  ixs: readonly (NeutralIx | TransactionInstruction)[]
  cuLimit: number
  priority: PriorityInput
  luts?: readonly AddressLookupTableAccount[]
  connection: Connection
  /** Pass the same window to every tx of a split; fetched when omitted. */
  window?: ConfirmWindow
  /** For TxTooLargeError and logs, e.g. "jupiter:operate". */
  builder: string
  venueUrl?: string
  protocol?: Protocol
  label?: string
}

export interface ComposeV0Result {
  tx: BuiltTransaction
  /** Serialized length, ≤ MAX_TX_BYTES. */
  bytes: number
  priorityMicroLamports: bigint
}

export async function composeV0(args: ComposeV0Args): Promise<ComposeV0Result> {
  const venueIxs = args.ixs.map(toWeb3Ix)
  if (
    venueIxs.some((ix) => ix.programId.toBase58() === COMPUTE_BUDGET_PROGRAM_ID)
  ) {
    throw new Error(
      "composeV0 adds the compute-budget instructions; do not pass your own"
    )
  }

  const priorityMicroLamports =
    typeof args.priority === "bigint"
      ? args.priority
      : await args.priority(writableKeys(venueIxs), args.cuLimit)

  const window =
    args.window ?? (await args.connection.getLatestBlockhash("confirmed"))

  const message = new TransactionMessage({
    payerKey: new PublicKey(args.owner),
    recentBlockhash: window.blockhash,
    instructions: [
      ...web3ComputeBudgetIxs({
        units: args.cuLimit,
        microLamports: priorityMicroLamports,
      }),
      ...venueIxs,
    ],
  }).compileToV0Message(args.luts ? [...args.luts] : undefined)

  const bytes = v0TransactionByteLength(message)
  if (bytes > MAX_TX_BYTES) {
    throw new TxTooLargeError({
      stepMode: false,
      venueUrl: args.venueUrl,
      bytes,
      builder: args.builder,
    })
  }

  const serialized = new VersionedTransaction(message).serialize()
  return {
    tx: {
      transaction: bytesToBase64(serialized),
      blockhash: window.blockhash,
      lastValidBlockHeight: window.lastValidBlockHeight,
      ...(args.protocol ? { protocol: args.protocol } : {}),
      ...(args.label ? { label: args.label } : {}),
    },
    bytes: serialized.length,
    priorityMicroLamports,
  }
}
