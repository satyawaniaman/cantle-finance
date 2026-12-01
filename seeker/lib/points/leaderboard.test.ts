import { describe, expect, it } from "bun:test"
import fc from "fast-check"

import { toLeaderboardRow, truncateWallet } from "@/lib/points/leaderboard"

const WALLET = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"

describe("truncateWallet", () => {
  it("keeps the first and last four characters", () => {
    expect(truncateWallet(WALLET)).toBe("7xKX…gAsU")
  })

  it("leaves a string too short to shorten unchanged", () => {
    expect(truncateWallet("abcdefghi")).toBe("abcdefghi")
    expect(truncateWallet("")).toBe("")
  })

  it("never returns the full address for any base58 wallet", () => {
    fc.assert(
      fc.property(
        fc.string({
          unit: fc.constantFrom(...BASE58.split("")),
          minLength: 32,
          maxLength: 44,
        }),
        (wallet) => {
          const short = truncateWallet(wallet)
          expect(short).not.toBe(wallet)
          expect(short.length).toBe(9)
          expect(wallet.startsWith(short.slice(0, 4))).toBe(true)
          expect(wallet.endsWith(short.slice(-4))).toBe(true)
        }
      )
    )
  })
})

describe("toLeaderboardRow", () => {
  it("carries the rank, the truncated wallet and points as a string", () => {
    expect(toLeaderboardRow({ wallet: WALLET, points: 1234n }, 7)).toEqual({
      rank: 7,
      wallet: "7xKX…gAsU",
      points: "1234",
    })
  })

  it("keeps points beyond Number.MAX_SAFE_INTEGER exact", () => {
    const row = toLeaderboardRow({ wallet: WALLET, points: 2n ** 70n }, 1)
    expect(row.points).toBe("1180591620717411303424")
  })

  it("drops a contaminated extra column instead of serializing it", () => {
    // What a `select *` plus a spread would have leaked.
    const contaminated = {
      wallet: WALLET,
      points: 100n,
      email: "a@b.co",
    } as unknown as { wallet: string; points: bigint }

    const row = toLeaderboardRow(contaminated, 1)
    const json = JSON.stringify(row)
    expect(json).not.toMatch(/@/)
    expect(json).not.toContain(WALLET)
    expect(Object.keys(row)).toEqual(["rank", "wallet", "points"])
  })
})
