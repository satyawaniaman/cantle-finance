import { describe, expect, it } from "bun:test"
import {
  Keypair,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js"

import { web3ComputeBudgetIxs } from "@/lib/solana/compute-budget"
import {
  assertFeePayer,
  assertRequiredSigner,
  base64ToBytes,
  bytesToBase64,
  inspectWireTx,
  MAX_TX_BYTES,
  toTxBytes,
} from "@/lib/solana/tx-bytes"

// Offline fixtures: no RPC. A random 32-byte public key doubles as a valid
// base58 blockhash.
const payer = Keypair.generate()
const recipient = Keypair.generate().publicKey
const other = Keypair.generate().publicKey
const blockhash = Keypair.generate().publicKey.toBase58()

function transferIx() {
  return SystemProgram.transfer({
    fromPubkey: payer.publicKey,
    toPubkey: recipient,
    lamports: 1_000,
  })
}

function buildV0Tx(): Uint8Array {
  const message = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: blockhash,
    instructions: [
      ...web3ComputeBudgetIxs({ units: 200_000, microLamports: 10_000n }),
      transferIx(),
    ],
  }).compileToV0Message()
  return new VersionedTransaction(message).serialize()
}

function buildLegacyTx(): Uint8Array {
  const tx = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: blockhash,
  }).add(transferIx())
  return new Uint8Array(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false })
  )
}

describe("assertFeePayer", () => {
  it("passes when the fee payer matches", () => {
    const bytes = buildV0Tx()
    expect(() =>
      assertFeePayer(bytes, payer.publicKey.toBase58())
    ).not.toThrow()
  })

  it("throws when the fee payer is a different key", () => {
    const bytes = buildV0Tx()
    expect(() => assertFeePayer(bytes, other.toBase58())).toThrow(
      /does not match the active wallet/
    )
  })

  it("checks legacy transactions too", () => {
    const bytes = buildLegacyTx()
    expect(() =>
      assertFeePayer(bytes, payer.publicKey.toBase58())
    ).not.toThrow()
    expect(() => assertFeePayer(bytes, other.toBase58())).toThrow()
  })
})

describe("assertRequiredSigner", () => {
  it("passes when the wallet is a required signer even if fee payer checks differ", () => {
    const bytes = buildV0Tx()
    expect(() =>
      assertRequiredSigner(bytes, payer.publicKey.toBase58())
    ).not.toThrow()
  })

  it("throws when the wallet is not a required signer", () => {
    const bytes = buildV0Tx()
    expect(() => assertRequiredSigner(bytes, other.toBase58())).toThrow(
      /does not require a signature/
    )
  })
})

describe("inspectWireTx", () => {
  it("reads the fields of a v0 transaction", () => {
    const bytes = buildV0Tx()
    expect(inspectWireTx(bytes)).toEqual({
      version: 0,
      feePayer: payer.publicKey.toBase58(),
      recentBlockhash: blockhash,
      numRequiredSignatures: 1,
      instructionCount: 3,
      byteLength: bytes.length,
    })
    expect(bytes.length).toBeLessThanOrEqual(MAX_TX_BYTES)
  })

  it("reads the fields of a legacy transaction", () => {
    const bytes = buildLegacyTx()
    expect(inspectWireTx(bytes)).toEqual({
      version: "legacy",
      feePayer: payer.publicKey.toBase58(),
      recentBlockhash: blockhash,
      numRequiredSignatures: 1,
      instructionCount: 1,
      byteLength: bytes.length,
    })
  })
})

describe("base64 helpers", () => {
  it("round-trips wire bytes through base64", () => {
    const bytes = buildV0Tx()
    const b64 = bytesToBase64(bytes)
    expect(b64).toBe(Buffer.from(bytes).toString("base64"))
    expect(base64ToBytes(b64)).toEqual(bytes)
  })

  it("round-trips inputs larger than one encoding chunk", () => {
    const bytes = new Uint8Array(0x8000 * 2 + 7).map((_, i) => i % 256)
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
  })

  it("round-trips empty input", () => {
    expect(bytesToBase64(new Uint8Array(0))).toBe("")
    expect(base64ToBytes("")).toEqual(new Uint8Array(0))
  })
})

describe("toTxBytes", () => {
  it("decodes a base64 string", () => {
    const bytes = buildV0Tx()
    expect(toTxBytes(bytesToBase64(bytes))).toEqual(bytes)
  })

  it("returns bytes unchanged", () => {
    const bytes = buildV0Tx()
    expect(toTxBytes(bytes)).toBe(bytes)
  })
})
