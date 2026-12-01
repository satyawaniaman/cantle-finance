// Shared helpers for the ops scripts (design §19.2). They only build:
// nothing here signs or sends. Output is base64 for a Squads proposal (or,
// for referrer-init, for the ops wallet named on the command line).
import {
  Connection,
  PublicKey,
  TransactionMessage,
  type AddressLookupTableAccount,
  type TransactionInstruction,
} from "@solana/web3.js"

import { logError, registerSecretStrings } from "@/lib/errors/redact"

export const UNSIGNED_HEADER =
  "UNSIGNED — import into Squads; this script never sends"

export function header(signer: string): void {
  console.log(UNSIGNED_HEADER)
  console.log(`Required signer: ${signer}`)
}

export function fail(message: string): never {
  logError("ops", message)
  process.exit(1)
}

export function rpcConnection(): Connection {
  const url = process.env.CHECK_RPC_URL || process.env.SOLANA_RPC_URL
  registerSecretStrings([process.env.SOLANA_RPC_URL, process.env.CHECK_RPC_URL])
  if (!url) fail("SOLANA_RPC_URL is not set")
  return new Connection(url, "confirmed")
}

/** `--name value` from argv, or undefined. */
export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function requireAddress(
  value: string | undefined,
  name: string
): string {
  if (!value || !BASE58.test(value))
    fail(`${name} is not set or not a base58 address`)
  return value
}

export function requireAtomic(value: string | undefined, name: string): bigint {
  if (!value || !/^\d{1,20}$/.test(value) || BigInt(value) <= 0n)
    fail(`--${name} must be a positive atomic amount`)
  return BigInt(value)
}

/**
 * A v0 message for a Squads vault transaction (payer = the vault), base64.
 * No compute-budget ixs: the Squads proposal and execute txs carry their
 * own priority fee.
 */
export async function vaultMessageBase64(
  connection: Connection,
  vault: string,
  ixs: readonly TransactionInstruction[],
  luts: readonly AddressLookupTableAccount[] = []
): Promise<string> {
  const { blockhash } = await connection.getLatestBlockhash("confirmed")
  const message = new TransactionMessage({
    payerKey: new PublicKey(vault),
    recentBlockhash: blockhash,
    instructions: [...ixs],
  }).compileToV0Message([...luts])
  return Buffer.from(message.serialize()).toString("base64")
}
