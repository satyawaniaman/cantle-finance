import { VersionedTransaction } from "@solana/web3.js"

// Pure wire-transaction helpers shared by the Signing_Path, the spike, and
// tests. Both protocol builders return base64 wire transactions, so nothing
// here branches on which SDK produced the bytes.

/** Solana packet size limit for a serialized transaction. */
export const MAX_TX_BYTES = 1232

/** A wire transaction as raw bytes or a base64 string. */
export type TxInput = Uint8Array | string

export interface WireTxInfo {
  version: 0 | "legacy"
  feePayer: string
  recentBlockhash: string
  numRequiredSignatures: number
  instructionCount: number
  byteLength: number
}

// Chunk size for String.fromCharCode spreading, to stay under engine
// argument limits on large inputs.
const CHUNK = 0x8000

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

/** Identity on bytes; decodes base64 strings. */
export function toTxBytes(input: TxInput): Uint8Array {
  return typeof input === "string" ? base64ToBytes(input) : input
}

function deserialize(bytes: Uint8Array): VersionedTransaction {
  // Handles both v0 and legacy messages: web3.js checks the version prefix.
  return VersionedTransaction.deserialize(bytes)
}

export function inspectWireTx(bytes: Uint8Array): WireTxInfo {
  const { message } = deserialize(bytes)
  const feePayer = message.staticAccountKeys[0]
  if (!feePayer) {
    throw new Error("Wire transaction has no account keys")
  }
  return {
    version: message.version,
    feePayer: feePayer.toBase58(),
    recentBlockhash: message.recentBlockhash,
    numRequiredSignatures: message.header.numRequiredSignatures,
    instructionCount: message.compiledInstructions.length,
    byteLength: bytes.length,
  }
}

/**
 * Throws if the transaction's fee payer (first static account key) is not
 * `expected`. Runs before every signature request so a mismatched builder
 * never reaches the wallet prompt.
 */
export function assertFeePayer(bytes: Uint8Array, expected: string): void {
  const actual = deserialize(bytes).message.staticAccountKeys[0]?.toBase58()
  if (actual !== expected) {
    throw new Error(
      `Transaction fee payer ${actual ?? "(none)"} does not match the active wallet ${expected}.`
    )
  }
}

/** Required signer addresses: the first `numRequiredSignatures` static keys. */
export function requiredSigners(bytes: Uint8Array): string[] {
  const { message } = deserialize(bytes)
  return message.staticAccountKeys
    .slice(0, message.header.numRequiredSignatures)
    .map((key) => key.toBase58())
}

/**
 * Throws if `expected` is not one of the transaction's required signers.
 * Managed RFQ transactions can be gasless, so their fee payer may be a market
 * maker or Jupiter gas wallet; for that path the invariant is user-as-signer,
 * not user-as-fee-payer.
 */
export function assertRequiredSigner(
  bytes: Uint8Array,
  expected: string
): void {
  if (!requiredSigners(bytes).includes(expected)) {
    throw new Error(
      `Transaction does not require a signature from the active wallet ${expected}.`
    )
  }
}
