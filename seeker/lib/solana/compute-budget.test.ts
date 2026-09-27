import { describe, expect, it } from "bun:test"
import { ComputeBudgetProgram } from "@solana/web3.js"

import {
  decodeComputeBudgetIx,
  encodeSetComputeUnitLimit,
  encodeSetComputeUnitPrice,
  kitComputeBudgetIxs,
  web3ComputeBudgetIxs,
} from "@/lib/solana/compute-budget"
import { COMPUTE_BUDGET_PROGRAM_ID } from "@/lib/solana/constants"

const U64_MAX = (1n << 64n) - 1n
const U32_MAX = 0xffff_ffff

const PRICES = [0n, 1n, 10_000n, 123_456_789_012n, U64_MAX]
const LIMITS = [0, 1, 200_000, 1_400_000, U32_MAX]

describe("encodeSetComputeUnitPrice", () => {
  for (const microLamports of PRICES) {
    it(`matches web3.js for ${microLamports.toString()}`, () => {
      const expected = ComputeBudgetProgram.setComputeUnitPrice({
        microLamports,
      }).data
      expect(encodeSetComputeUnitPrice(microLamports)).toEqual(
        new Uint8Array(expected)
      )
    })
  }

  it("round-trips through decode", () => {
    for (const microLamports of PRICES) {
      expect(
        decodeComputeBudgetIx(encodeSetComputeUnitPrice(microLamports))
      ).toEqual({ kind: "price", microLamports })
    }
  })

  it("rejects values outside u64", () => {
    expect(() => encodeSetComputeUnitPrice(-1n)).toThrow(RangeError)
    expect(() => encodeSetComputeUnitPrice(U64_MAX + 1n)).toThrow(RangeError)
  })
})

describe("encodeSetComputeUnitLimit", () => {
  for (const units of LIMITS) {
    it(`matches web3.js for ${units}`, () => {
      const expected = ComputeBudgetProgram.setComputeUnitLimit({ units }).data
      expect(encodeSetComputeUnitLimit(units)).toEqual(new Uint8Array(expected))
    })
  }

  it("round-trips through decode", () => {
    for (const units of LIMITS) {
      expect(decodeComputeBudgetIx(encodeSetComputeUnitLimit(units))).toEqual({
        kind: "limit",
        units,
      })
    }
  })

  it("rejects values outside u32 and non-integers", () => {
    expect(() => encodeSetComputeUnitLimit(-1)).toThrow(RangeError)
    expect(() => encodeSetComputeUnitLimit(U32_MAX + 1)).toThrow(RangeError)
    expect(() => encodeSetComputeUnitLimit(1.5)).toThrow(RangeError)
    expect(() => encodeSetComputeUnitLimit(Number.NaN)).toThrow(RangeError)
  })
})

describe("decodeComputeBudgetIx", () => {
  it("rejects unknown discriminators and wrong lengths", () => {
    expect(() =>
      decodeComputeBudgetIx(new Uint8Array([1, 0, 0, 0, 0]))
    ).toThrow()
    expect(() => decodeComputeBudgetIx(new Uint8Array([3, 0, 0]))).toThrow()
    expect(() => decodeComputeBudgetIx(new Uint8Array(0))).toThrow()
  })

  it("decodes a subarray with a non-zero byte offset", () => {
    const buf = new Uint8Array(12)
    buf.set(encodeSetComputeUnitPrice(10_000n), 3)
    expect(decodeComputeBudgetIx(buf.subarray(3))).toEqual({
      kind: "price",
      microLamports: 10_000n,
    })
  })
})

describe("web3ComputeBudgetIxs", () => {
  it("returns limit then price on the compute-budget program", () => {
    const ixs = web3ComputeBudgetIxs({ units: 200_000, microLamports: 10_000n })
    expect(ixs).toHaveLength(2)
    for (const ix of ixs) {
      expect(ix.programId.toBase58()).toBe(COMPUTE_BUDGET_PROGRAM_ID)
      expect(ix.keys).toHaveLength(0)
    }
    expect(decodeComputeBudgetIx(new Uint8Array(ixs[0]!.data))).toEqual({
      kind: "limit",
      units: 200_000,
    })
    expect(decodeComputeBudgetIx(new Uint8Array(ixs[1]!.data))).toEqual({
      kind: "price",
      microLamports: 10_000n,
    })
  })

  it("rejects out-of-range inputs", () => {
    expect(() =>
      web3ComputeBudgetIxs({ units: -1, microLamports: 1n })
    ).toThrow(RangeError)
    expect(() =>
      web3ComputeBudgetIxs({ units: 200_000, microLamports: -1n })
    ).toThrow(RangeError)
  })
})

describe("kitComputeBudgetIxs", () => {
  it("returns limit then price on the compute-budget program", () => {
    const ixs = kitComputeBudgetIxs({ units: 1_400_000, microLamports: 1n })
    expect(ixs).toEqual([
      {
        programAddress: COMPUTE_BUDGET_PROGRAM_ID,
        accounts: [],
        data: encodeSetComputeUnitLimit(1_400_000),
      },
      {
        programAddress: COMPUTE_BUDGET_PROGRAM_ID,
        accounts: [],
        data: encodeSetComputeUnitPrice(1n),
      },
    ])
  })

  it("produces the same data as the web3.js variant", () => {
    const p = { units: 200_000, microLamports: 10_000n }
    const kit = kitComputeBudgetIxs(p).map((ix) => ix.data)
    const web3 = web3ComputeBudgetIxs(p).map((ix) => new Uint8Array(ix.data))
    expect(kit).toEqual(web3)
  })
})
