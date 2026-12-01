import { describe, expect, it } from "bun:test"
import {
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
} from "@solana/web3.js"

import { transferCheckedIx } from "@/lib/fees/transfer"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import {
  composeV0,
  toWeb3Ix,
  v0TransactionByteLength,
} from "@/lib/solana/compose"
import { decodeComputeBudgetIx } from "@/lib/solana/compute-budget"
import {
  COMPUTE_BUDGET_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@/lib/solana/constants"
import {
  base64ToBytes,
  inspectWireTx,
  MAX_TX_BYTES,
} from "@/lib/solana/tx-bytes"
import { TxTooLargeError } from "@/lib/solana/tx-too-large"

const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
const TREASURY = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua"
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const WINDOW = {
  blockhash: "11111111111111111111111111111111",
  lastValidBlockHeight: 300_000_000,
}
// composeV0 never touches the connection when a window and a fixed price are given.
const NO_RPC = {} as Connection

function feeIx(amount = 1_000n) {
  return transferCheckedIx({
    tokenProgram: TOKEN_PROGRAM_ID,
    source: getAssociatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID),
    mint: USDC,
    destination: getAssociatedTokenAddress(TREASURY, USDC, TOKEN_PROGRAM_ID),
    owner: OWNER,
    amountAtomic: amount,
    decimals: 6,
  })
}

describe("v0TransactionByteLength", () => {
  it("matches web3.js serialization", () => {
    const message = new TransactionMessage({
      payerKey: new PublicKey(OWNER),
      recentBlockhash: WINDOW.blockhash,
      instructions: [toWeb3Ix(feeIx()), toWeb3Ix(feeIx(2n))],
    }).compileToV0Message()
    expect(v0TransactionByteLength(message)).toBe(
      new VersionedTransaction(message).serialize().length
    )
  })
})

describe("composeV0", () => {
  it("puts [CU limit, CU price] first and the owner as fee payer", async () => {
    const { tx, bytes, priorityMicroLamports } = await composeV0({
      owner: OWNER,
      ixs: [feeIx()],
      cuLimit: 200_000,
      priority: 12_345n,
      connection: NO_RPC,
      window: WINDOW,
      builder: "test",
      protocol: "jupiter",
      label: "operate",
    })
    const wire = base64ToBytes(tx.transaction)
    expect(bytes).toBe(wire.length)
    expect(bytes).toBeLessThanOrEqual(MAX_TX_BYTES)
    expect(priorityMicroLamports).toBe(12_345n)
    expect(tx).toMatchObject({
      ...WINDOW,
      protocol: "jupiter",
      label: "operate",
    })

    const info = inspectWireTx(wire)
    expect(info.feePayer).toBe(OWNER)
    expect(info.instructionCount).toBe(3)

    const { message } = VersionedTransaction.deserialize(wire)
    const keys = message.staticAccountKeys.map((k) => k.toBase58())
    const [limit, price, fee] = message.compiledInstructions
    expect(keys[limit.programIdIndex]).toBe(COMPUTE_BUDGET_PROGRAM_ID)
    expect(decodeComputeBudgetIx(limit.data)).toEqual({
      kind: "limit",
      units: 200_000,
    })
    expect(decodeComputeBudgetIx(price.data)).toEqual({
      kind: "price",
      microLamports: 12_345n,
    })
    expect(keys[fee.programIdIndex]).toBe(TOKEN_PROGRAM_ID)
  })

  it("passes the writable keys and the limit to a priority callback", async () => {
    const seen: { keys?: string[]; limit?: number } = {}
    await composeV0({
      owner: OWNER,
      ixs: [feeIx()],
      cuLimit: 50_000,
      priority: async (keys, limit) => {
        seen.keys = keys
        seen.limit = limit
        return 10_000n
      },
      connection: NO_RPC,
      window: WINDOW,
      builder: "test",
    })
    expect(seen).toEqual({
      keys: [
        getAssociatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID),
        getAssociatedTokenAddress(TREASURY, USDC, TOKEN_PROGRAM_ID),
      ],
      limit: 50_000,
    })
  })

  it("throws TxTooLargeError over 1232 bytes", async () => {
    // Each fee ix with a fresh destination adds a 32-byte key plus the ix.
    const many = Array.from({ length: 40 }, (_, i) =>
      transferCheckedIx({
        tokenProgram: TOKEN_PROGRAM_ID,
        source: getAssociatedTokenAddress(OWNER, USDC, TOKEN_PROGRAM_ID),
        mint: USDC,
        destination: PublicKey.unique().toBase58(),
        owner: OWNER,
        amountAtomic: BigInt(i + 1),
        decimals: 6,
      })
    )
    const p = composeV0({
      owner: OWNER,
      ixs: many,
      cuLimit: 200_000,
      priority: 1n,
      connection: NO_RPC,
      window: WINDOW,
      builder: "test:many",
      venueUrl: "https://example.com",
    })
    await expect(p).rejects.toBeInstanceOf(TxTooLargeError)
    const err = (await p.catch((e: unknown) => e)) as TxTooLargeError
    expect(err.stepMode).toBe(false)
    expect(err.builder).toBe("test:many")
    expect(err.venueUrl).toBe("https://example.com")
    expect(err.bytes).toBeGreaterThan(MAX_TX_BYTES)
  })

  it("refuses caller-supplied compute-budget instructions", async () => {
    const p = composeV0({
      owner: OWNER,
      ixs: [
        {
          programAddress: COMPUTE_BUDGET_PROGRAM_ID,
          accounts: [],
          data: new Uint8Array([2, 0, 0, 0, 0]),
        },
      ],
      cuLimit: 1,
      priority: 1n,
      connection: NO_RPC,
      window: WINDOW,
      builder: "test",
    })
    await expect(p).rejects.toThrow("compute-budget")
  })
})
