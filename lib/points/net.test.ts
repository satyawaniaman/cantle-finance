import { describe, expect, test } from "bun:test"

import {
  effectiveLive,
  groupOf,
  MissingPriceError,
  type LiveLeg,
} from "@/lib/points/net"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
const SOL = "So11111111111111111111111111111111111111112"
const JITOSOL = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn"
const TSLAX = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"

const leg = (
  key: string,
  side: LiveLeg["side"],
  mint: string,
  live: bigint,
  usd: bigint | null = live
): LiveLeg => ({
  positionKey: key,
  side,
  mint,
  liveAtomic: live,
  usdMicro: usd,
})

describe("groupOf", () => {
  test("stables, SOL and its LSTs, and every other mint alone", () => {
    expect(groupOf(USDC)).toBe("stables")
    expect(groupOf(USDT)).toBe("stables")
    expect(groupOf(JITOSOL)).toBe("sol")
    expect(groupOf(TSLAX)).toBe(`mint:${TSLAX}`)
  })
})

describe("effectiveLive", () => {
  test("a 5-loop USDC position earns supply on netS only and no debt", () => {
    const e = effectiveLive([
      leg("s", "supply", USDC, 336n),
      leg("d", "debt", USDC, 269n),
    ])
    expect(e.get("s")).toBe((336n * 67n) / 336n)
    expect(e.get("d")).toBe(0n)
  })
  test("a USDT ↔ USDC cross loop nets through the stables group", () => {
    const e = effectiveLive([
      leg("s", "supply", USDT, 100n),
      leg("d", "debt", USDC, 80n),
    ])
    expect(e.get("s")).toBe(20n)
    expect(e.get("d")).toBe(0n)
  })
  test("a JITOSOL deposit with a SOL borrow nets through the SOL group", () => {
    const e = effectiveLive([
      leg("s", "supply", JITOSOL, 10n, 1_000n),
      leg("d", "debt", SOL, 5n, 400n),
    ])
    expect(e.get("s")).toBe(6n)
    expect(e.get("d")).toBe(0n)
  })
  test("a SOL deposit with a spent USDC borrow is unchanged", () => {
    const e = effectiveLive([
      leg("s", "supply", SOL, 10n, null),
      leg("d", "debt", USDC, 5n, null),
    ])
    expect(e.get("s")).toBe(10n)
    expect(e.get("d")).toBe(5n)
  })
  test("a USDC borrow parked in Earn USDC nets to 0 on both sides", () => {
    const e = effectiveLive([
      leg("earn", "supply", USDC, 100n),
      leg("d", "debt", USDC, 100n),
    ])
    expect(e.get("earn")).toBe(0n)
    expect(e.get("d")).toBe(0n)
  })
  test("a group with both sides and a missing price throws", () => {
    expect(() =>
      effectiveLive([
        leg("s", "supply", USDC, 100n, null),
        leg("d", "debt", USDC, 50n),
      ])
    ).toThrow(MissingPriceError)
  })
  test("floors never exceed the raw live amount; stakes pass through", () => {
    const e = effectiveLive([
      leg("s", "supply", USDC, 7n, 3n),
      leg("d", "debt", USDT, 1n, 1n),
      leg("k", "stake", "Cantle", 42n, null),
    ])
    expect(e.get("s")! <= 7n).toBe(true)
    expect(e.get("k")).toBe(42n)
  })
})
