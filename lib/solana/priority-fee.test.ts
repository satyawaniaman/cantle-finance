import { describe, expect, it } from "bun:test"

import {
  clampPriorityFee,
  FLOOR_MICRO_LAMPORTS_PER_CU,
  heliusEstimate,
  MAX_PRIORITY_FEE_LAMPORTS,
} from "@/lib/solana/priority-fee"

const FLOOR = BigInt(FLOOR_MICRO_LAMPORTS_PER_CU)
const BUDGET_MICRO_LAMPORTS = BigInt(MAX_PRIORITY_FEE_LAMPORTS) * 1_000_000n
const LIMIT = 200_000
const CAP_AT_LIMIT = BUDGET_MICRO_LAMPORTS / BigInt(LIMIT) // 10_000_000

describe("clampPriorityFee", () => {
  it("bids the floor for a missing, NaN, zero, or negative estimate", () => {
    for (const estimate of [null, undefined, Number.NaN, 0, -1, -1e12]) {
      expect(clampPriorityFee(estimate, LIMIT)).toBe(FLOOR)
    }
  })

  it("bids the floor for an estimate below the floor", () => {
    expect(clampPriorityFee(1, LIMIT)).toBe(FLOOR)
    expect(clampPriorityFee(FLOOR_MICRO_LAMPORTS_PER_CU - 1, LIMIT)).toBe(FLOOR)
  })

  it("passes a normal estimate through, floored to an integer", () => {
    expect(clampPriorityFee(180_000, LIMIT)).toBe(180_000n)
    expect(clampPriorityFee(180_000.9, LIMIT)).toBe(180_000n)
    expect(clampPriorityFee(FLOOR_MICRO_LAMPORTS_PER_CU, LIMIT)).toBe(FLOOR)
  })

  it("caps a huge or infinite estimate", () => {
    expect(clampPriorityFee(5e10, LIMIT)).toBe(CAP_AT_LIMIT)
    expect(clampPriorityFee(Number.MAX_VALUE, LIMIT)).toBe(CAP_AT_LIMIT)
    expect(clampPriorityFee(Number.POSITIVE_INFINITY, LIMIT)).toBe(CAP_AT_LIMIT)
  })

  it("keeps result · limit within the lamport budget", () => {
    const estimates = [null, 0, 10_000, 180_000, 5e10, Number.POSITIVE_INFINITY]
    for (const limit of [200_000, 400_000, 1_400_000]) {
      for (const estimate of estimates) {
        const bid = clampPriorityFee(estimate, limit)
        expect(bid * BigInt(limit)).toBeLessThanOrEqual(BUDGET_MICRO_LAMPORTS)
      }
    }
  })

  it("lets the cap win when it is below the floor", () => {
    // Budget 2e12 micro-lamports / 1e9 units = 2000 per CU, below the floor.
    const limit = 1_000_000_000
    const cap = BUDGET_MICRO_LAMPORTS / BigInt(limit)
    expect(cap).toBeLessThan(FLOOR)
    expect(clampPriorityFee(null, limit)).toBe(cap)
    expect(clampPriorityFee(180_000, limit)).toBe(cap)
  })

  it("throws RangeError for a non-positive or non-integer limit", () => {
    for (const limit of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => clampPriorityFee(10_000, limit)).toThrow(RangeError)
    }
  })
})

function fakeFetch(respond: () => Response | Promise<Response>): {
  fetch: typeof fetch
  calls: Array<{ url: string; body: unknown }>
} {
  const calls: Array<{ url: string; body: unknown }> = []
  const impl = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) })
    return respond()
  }
  return { fetch: impl as typeof fetch, calls }
}

function levels(high: number) {
  return {
    min: 0,
    low: 100,
    medium: 9394,
    high,
    veryHigh: high * 2,
    unsafeMax: 5e10,
  }
}

const ENDPOINT = "https://rpc.example.test"
const KEYS = ["97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"]

describe("heliusEstimate", () => {
  it("returns the rounded `high` level and sends getPriorityFeeEstimate", async () => {
    const { fetch, calls } = fakeFetch(() =>
      Response.json({
        jsonrpc: "2.0",
        result: { priorityFeeLevels: levels(180_000.6) },
      })
    )
    expect(await heliusEstimate(ENDPOINT, KEYS, fetch)).toBe(180_001)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(ENDPOINT)
    expect(calls[0]!.body).toMatchObject({
      method: "getPriorityFeeEstimate",
      params: [{ accountKeys: KEYS }],
    })
  })

  it("returns null on a non-ok response", async () => {
    const { fetch } = fakeFetch(
      () => new Response("rate limited", { status: 429 })
    )
    expect(await heliusEstimate(ENDPOINT, KEYS, fetch)).toBeNull()
  })

  it("returns null on a JSON-RPC error payload", async () => {
    const { fetch } = fakeFetch(() =>
      Response.json({
        jsonrpc: "2.0",
        error: { code: -32601, message: "Method not found" },
      })
    )
    expect(await heliusEstimate(ENDPOINT, KEYS, fetch)).toBeNull()
  })

  it("returns null when fetch throws", async () => {
    const { fetch } = fakeFetch(() => {
      throw new TypeError("network down")
    })
    expect(await heliusEstimate(ENDPOINT, KEYS, fetch)).toBeNull()
  })
})
