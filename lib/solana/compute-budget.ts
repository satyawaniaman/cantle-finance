import {
  ComputeBudgetProgram,
  type TransactionInstruction,
} from "@solana/web3.js"

import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"

// Version-agnostic compute-budget instruction encoding. Every transaction gets
// a priority fee (a limit ix and a price ix), and neither kit major needs
// `@solana-program/compute-budget` (its latest release requires kit 8).
//
// Wire layout (matches web3.js `ComputeBudgetProgram`):
//   SetComputeUnitLimit: [2, u32 LE units]
//   SetComputeUnitPrice: [3, u64 LE microLamports]

const SET_COMPUTE_UNIT_LIMIT = 2
const SET_COMPUTE_UNIT_PRICE = 3

// BigInt() calls instead of literals: tsconfig targets < ES2020.
const ZERO = BigInt(0)
const U32_MAX = 0xffff_ffff
const U64_MAX = (BigInt(1) << BigInt(64)) - BigInt(1)

export function encodeSetComputeUnitPrice(microLamports: bigint): Uint8Array {
  if (microLamports < ZERO || microLamports > U64_MAX) {
    throw new RangeError(
      `microLamports must be in [0, 2^64), got ${microLamports.toString()}`
    )
  }
  const data = new Uint8Array(9)
  data[0] = SET_COMPUTE_UNIT_PRICE
  new DataView(data.buffer).setBigUint64(1, microLamports, true)
  return data
}

export function encodeSetComputeUnitLimit(units: number): Uint8Array {
  if (!Number.isInteger(units) || units < 0 || units > U32_MAX) {
    throw new RangeError(
      `units must be an integer in [0, 2^32), got ${String(units)}`
    )
  }
  const data = new Uint8Array(5)
  data[0] = SET_COMPUTE_UNIT_LIMIT
  new DataView(data.buffer).setUint32(1, units, true)
  return data
}

export function decodeComputeBudgetIx(
  data: Uint8Array
): { kind: "price"; microLamports: bigint } | { kind: "limit"; units: number } {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const discriminator = data[0]
  if (discriminator === SET_COMPUTE_UNIT_PRICE && data.length === 9) {
    return { kind: "price", microLamports: view.getBigUint64(1, true) }
  }
  if (discriminator === SET_COMPUTE_UNIT_LIMIT && data.length === 5) {
    return { kind: "limit", units: view.getUint32(1, true) }
  }
  throw new Error(
    `Not a SetComputeUnitPrice/SetComputeUnitLimit instruction (discriminator ${String(discriminator)}, ${data.length} bytes)`
  )
}

/** Limit ix first, then price ix, as web3.js TransactionInstructions. */
export function web3ComputeBudgetIxs(p: {
  units: number
  microLamports: bigint
}): TransactionInstruction[] {
  // Validate through the shared encoders so both paths reject the same inputs.
  encodeSetComputeUnitLimit(p.units)
  encodeSetComputeUnitPrice(p.microLamports)
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: p.units }),
    ComputeBudgetProgram.setComputeUnitPrice({
      microLamports: p.microLamports,
    }),
  ]
}

/** Limit ix first, then price ix, as plain kit-shaped instruction objects. */
export function kitComputeBudgetIxs(p: {
  units: number
  microLamports: bigint
}): Array<{ programAddress: string; accounts: []; data: Uint8Array }> {
  return [
    {
      programAddress: COMPUTE_BUDGET_PROGRAM_ID,
      accounts: [],
      data: encodeSetComputeUnitLimit(p.units),
    },
    {
      programAddress: COMPUTE_BUDGET_PROGRAM_ID,
      accounts: [],
      data: encodeSetComputeUnitPrice(p.microLamports),
    },
  ]
}
