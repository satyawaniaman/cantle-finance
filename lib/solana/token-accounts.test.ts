import { describe, expect, it } from "bun:test"

import {
  mergeByMint,
  nftMintsOf,
  parseTokenAccounts,
  type ParsedTokenAccountLike,
} from "@/lib/solana/token-accounts"

const TSLAX = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

function account(
  mint: string,
  amount: string,
  decimals: number
): ParsedTokenAccountLike {
  return {
    account: {
      data: {
        parsed: { info: { mint, tokenAmount: { amount, decimals } } },
      },
    },
  }
}

describe("parseTokenAccounts", () => {
  it("reads a Token-2022 xStock balance exactly, tagged with its program", () => {
    // 1.23456789 TSLAx from the Token-2022 read.
    const [a] = parseTokenAccounts(
      [account(TSLAX, "123456789", 8)],
      "token-2022"
    )
    expect(a).toEqual({
      mint: TSLAX,
      amountAtomic: 123_456_789n,
      decimals: 8,
      tokenProgram: "token-2022",
    })
  })

  it("keeps amounts beyond float precision", () => {
    const [a] = parseTokenAccounts(
      [account(USDC, "18446744073709551615", 6)],
      "token"
    )
    expect(a.amountAtomic).toBe(18_446_744_073_709_551_615n)
  })

  it("skips malformed entries", () => {
    const bad: ParsedTokenAccountLike[] = [
      { account: { data: new Uint8Array(165) } },
      { account: { data: {} } },
      account(USDC, "1.5", 6),
      account("", "1", 6),
    ]
    expect(parseTokenAccounts(bad, "token")).toEqual([])
  })
})

describe("mergeByMint", () => {
  it("sums accounts of one mint and program", () => {
    const merged = mergeByMint([
      ...parseTokenAccounts(
        [account(USDC, "100", 6), account(USDC, "50", 6)],
        "token"
      ),
      ...parseTokenAccounts([account(TSLAX, "7", 8)], "token-2022"),
    ])
    expect(merged).toHaveLength(2)
    expect(merged.find((m) => m.mint === USDC)?.amountAtomic).toBe(150n)
    expect(merged.find((m) => m.mint === TSLAX)?.tokenProgram).toBe(
      "token-2022"
    )
  })
})

describe("nftMintsOf", () => {
  it("keeps only amount-1, 0-decimal mints", () => {
    const accounts = parseTokenAccounts(
      [
        account("NftMint1111111111111111111111111111111111", "1", 0),
        account("Fungible11111111111111111111111111111111", "1", 6),
        account("Empty1111111111111111111111111111111111111", "0", 0),
      ],
      "token"
    )
    expect([...nftMintsOf(accounts)]).toEqual([
      "NftMint1111111111111111111111111111111111",
    ])
  })
})
