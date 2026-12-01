import { describe, expect, test } from "bun:test"

import type { LiveLeg } from "@/lib/points/net"
import {
  applyExit,
  legUsdMicro,
  pendingPoints,
  referralPoints,
  settleKey,
  settleWalletPure,
  SWAP_DAILY_CAP,
  swapPoints,
  type KeyState,
  type PendingRow,
} from "@/lib/points/rules"

const M = 1_000_000n
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const row = (
  id: number,
  amount: bigint,
  points: bigint,
  unlockAt = id
): PendingRow => ({
  id: BigInt(id),
  amountAtomic: amount,
  points,
  unlockAt,
})
const empty: KeyState = { creditedAtomic: 0n, creditedPoints: 0n }

describe("pricing and rates", () => {
  test("legUsdMicro floors 1 USDC at $1 to 1e6", () => {
    expect(legUsdMicro(M, 6, 10n ** 15n)).toBe(M)
    expect(legUsdMicro(1n, 6, 10n ** 15n - 1n)).toBe(0n)
  })
  test("pending points per $ by kind", () => {
    expect(pendingPoints("deposit", 100n * M)).toBe(100n)
    expect(pendingPoints("borrow", 100n * M)).toBe(200n)
    expect(pendingPoints("stake", 999_999n)).toBe(0n)
  })
  test("swap cap at the boundary", () => {
    expect(swapPoints(100n * M, 0n)).toBe(10n)
    expect(swapPoints(100n * M, SWAP_DAILY_CAP - 3n)).toBe(3n)
    expect(swapPoints(100n * M, SWAP_DAILY_CAP)).toBe(0n)
    expect(swapPoints(100n * M, SWAP_DAILY_CAP + 5n)).toBe(0n)
  })
  test("referral share truncates toward zero, negative in negative out", () => {
    expect(referralPoints(19n)).toBe(1n)
    expect(referralPoints(9n)).toBe(0n)
    expect(referralPoints(-19n)).toBe(-1n)
  })
})

describe("applyExit", () => {
  test("reduces pending rows newest first, scaling points down", () => {
    const r = applyExit(empty, [row(1, 100n, 10n), row(2, 100n, 10n)], 150n)
    expect(r.pendingUpdates).toEqual([
      { id: 2n, amountAtomic: 0n, points: 0n, status: "void" },
      { id: 1n, amountAtomic: 50n, points: 5n, status: "pending" },
    ])
    expect(r.debit).toBeNull()
  })
  test("debits the credited amount at the average rate, with ceil", () => {
    const state = { creditedAtomic: 3n, creditedPoints: 10n }
    const r = applyExit(state, [], 1n)
    expect(r.debit).toEqual({ atomic: 1n, points: 4n })
    expect(r.next).toEqual({ creditedAtomic: 2n, creditedPoints: 6n })
  })
  test("never debits more than credited", () => {
    const r = applyExit({ creditedAtomic: 5n, creditedPoints: 7n }, [], 99n)
    expect(r.debit).toEqual({ atomic: 5n, points: 7n })
    expect(r.next).toEqual(empty)
  })
})

describe("settleKey", () => {
  const due = [row(1, 100n, 50n)]
  test("L above the pending amount settles the row, never beyond it", () => {
    const r = settleKey(empty, due, 150n)
    expect(r.settled).toEqual([
      { id: 1n, settledAtomic: 100n, points: 50n, status: "settled" },
    ])
    expect(r.next).toEqual({ creditedAtomic: 100n, creditedPoints: 50n })
  })
  test("L equal settles fully; L below settles partially", () => {
    expect(settleKey(empty, due, 100n).settled[0].points).toBe(50n)
    const r = settleKey(empty, due, 40n)
    expect(r.settled[0]).toEqual({
      id: 1n,
      settledAtomic: 40n,
      points: 20n,
      status: "settled",
    })
  })
  test("withheld exit then re-deposit voids the new row", () => {
    const credited = { creditedAtomic: 100n, creditedPoints: 100n }
    const r = settleKey(credited, [row(2, 100n, 100n)], 100n)
    expect(r.settled[0].status).toBe("void")
    expect(r.next).toEqual(credited)
    expect(r.reconcile).toBeNull()
  })
  test("NFT transferred away (L = 0) debits everything", () => {
    const r = settleKey({ creditedAtomic: 100n, creditedPoints: 80n }, [], 0n)
    expect(r.reconcile).toEqual({ atomic: 100n, points: 80n })
    expect(r.next).toEqual(empty)
  })
  test("reconcile after a liquidation debits the difference", () => {
    const r = settleKey({ creditedAtomic: 100n, creditedPoints: 100n }, [], 60n)
    expect(r.reconcile).toEqual({ atomic: 40n, points: 40n })
  })
})

describe("settleWalletPure (rotation)", () => {
  const leg = (key: string, live: bigint): LiveLeg => ({
    positionKey: key,
    side: "supply",
    mint: USDC,
    liveAtomic: live,
    usdMicro: live,
  })
  test("capital moved from key A to key B: A is debited when B settles", () => {
    const keys = new Map([
      ["A", { state: { creditedAtomic: 100n, creditedPoints: 100n }, due: [] }],
      ["B", { state: empty, due: [row(1, 100n, 100n)] }],
    ])
    const out = settleWalletPure(keys, [leg("A", 0n), leg("B", 100n)])
    expect(out.get("A")!.reconcile).toEqual({ atomic: 100n, points: 100n })
    expect(out.get("B")!.next).toEqual({
      creditedAtomic: 100n,
      creditedPoints: 100n,
    })
  })
  test("a key with nothing credited and nothing due is skipped", () => {
    const keys = new Map([["C", { state: empty, due: [] }]])
    expect(settleWalletPure(keys, []).size).toBe(0)
  })
})
