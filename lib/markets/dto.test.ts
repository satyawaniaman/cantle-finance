import { describe, expect, it } from "bun:test"

import {
  assetIdSchema,
  assetMarketDtoSchema,
  assetMarketFromDto,
  assetMarketToDto,
  atomicString,
  buildRequestFromDto,
  buildRequestToDto,
  lendBuildRequest,
  positionFromDto,
  positionToDto,
  previewFromDto,
  previewToDto,
  txPreviewDtoSchema,
  U64_MAX,
  venuePositionDtoSchema,
} from "@/lib/markets/dto"
import { assetId, MARKET_IDS, parseAssetId } from "@/lib/markets/ids"
import { sortRows, nextSort } from "@/lib/markets/sort"
import type {
  AssetMarket,
  TokenRef,
  TxPreview,
  VenuePosition,
} from "@/lib/markets/types"

const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
const TSLAX_RESERVE = "5iTiczqgUegqA3PpoNpotizMbY9n1sRWr3oL6igKvWuf"
const USDC_RESERVE = "97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"

const USDC: TokenRef = {
  symbol: "USDC",
  name: "USD Coin",
  mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  decimals: 6,
  tokenProgram: "token",
  logo: null,
}

const TSLAX: TokenRef = {
  symbol: "TSLAx",
  name: "Tesla",
  mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  decimals: 8,
  tokenProgram: "token-2022",
  logo: "/logos/tslax.png",
}

const MARKET: AssetMarket = {
  id: assetId("kamino-xstocks", TSLAX_RESERVE),
  marketId: "kamino-xstocks",
  venue: "kamino",
  venueLabel: "Kamino",
  kind: "kamino-reserve",
  ref: TSLAX_RESERVE,
  group: "xstocks",
  token: TSLAX,
  debtToken: null,
  isXStock: true,
  kaminoOnly: false,
  // $250,000 per token × 1e15 is above u64: prices are not bounded by u64.
  priceScaled: 250_000n * 10n ** 15n,
  liquidationPriceScaled: 249_000n * 10n ** 15n,
  priceValid: true,
  debtPriceScaled: null,
  totalDepositsAtomic: U64_MAX,
  totalBorrowsAtomic: 0n,
  depositsUsd: 1234.5,
  borrowsUsd: 0,
  maxLtvBps: 5_500n,
  liquidationThresholdBps: 6_500n,
  borrowFactorBps: 10_000n,
  depositApy: 0.0123,
  borrowApy: null,
  canDeposit: true,
  canBorrow: false,
  depositCapRemainingAtomic: 0n,
  borrowCapRemainingAtomic: null,
  availableLiquidityAtomic: 42n,
  minimumBorrowAtomic: null,
  cantleBorrowFeeBps: 10,
  venueBorrowFeeBps: 0,
}

const POSITION: VenuePosition = {
  id: "kamino-xstocks:ObLiGaTioN1111111111111111111111111111111",
  marketId: "kamino-xstocks",
  venue: "kamino",
  venueLabel: "Kamino",
  handle: "ObLiGaTioN1111111111111111111111111111111",
  deposits: [
    {
      assetId: MARKET.id,
      registered: true,
      token: TSLAX,
      amountAtomic: 123_456_789n,
      priceScaled: MARKET.priceScaled,
      liquidationPriceScaled: MARKET.liquidationPriceScaled,
      priceValid: true,
      weightBps: 6_500n,
      maxLtvBps: 5_500n,
    },
  ],
  borrows: [
    {
      assetId: assetId("kamino-xstocks", USDC_RESERVE),
      registered: false,
      token: USDC,
      amountAtomic: 1_000_000n,
      priceScaled: 10n ** 15n,
      liquidationPriceScaled: 10n ** 15n,
      priceValid: true,
      weightBps: 10_000n,
      maxLtvBps: 0n,
    },
  ],
  healthFactorBps: 987_654_321_000_000_000_000_000n,
  hasUnregisteredLegs: true,
  netValueUsd: 99.5,
  restricted: false,
}

const PREVIEW: TxPreview = {
  lines: [
    {
      kind: "cantle_origination",
      label: "Cantle origination fee",
      amountAtomic: 1_000n,
      mint: USDC.mint,
      decimals: 6,
      bps: 10,
    },
    {
      kind: "priority",
      label: "Network fee",
      amountAtomic: 9_000n,
      mint: null,
      decimals: 9,
      bps: null,
    },
  ],
  healthBeforeBps: null,
  healthAfterBps: 15_000n,
  liquidationPriceAfterScaled: 120n * 10n ** 15n,
  liquidationPriceAssetId: MARKET.id,
  borrowApyBefore: 0.05,
  borrowApyAfter: 0.051,
  netReceivedAtomic: 999_000n,
  simulation: { ok: true, unitsConsumed: 210_000, error: null, complete: true },
  txBytes: [731],
}

// Through JSON, the way the route and the hook see it.
function wire<T>(value: T): unknown {
  return JSON.parse(JSON.stringify(value))
}

describe("bigint round-trips", () => {
  it("AssetMarket survives JSON and the schema", () => {
    const parsed = assetMarketDtoSchema.parse(wire(assetMarketToDto(MARKET)))
    expect(assetMarketFromDto(parsed)).toEqual(MARKET)
  })

  it("VenuePosition survives JSON and the schema", () => {
    const parsed = venuePositionDtoSchema.parse(wire(positionToDto(POSITION)))
    expect(positionFromDto(parsed)).toEqual(POSITION)
  })

  it("TxPreview survives JSON and the schema", () => {
    const parsed = txPreviewDtoSchema.parse(wire(previewToDto(PREVIEW)))
    expect(previewFromDto(parsed)).toEqual(PREVIEW)
  })

  it("never puts a bigint on the wire", () => {
    expect(() => JSON.stringify(assetMarketToDto(MARKET))).not.toThrow()
    expect(() => JSON.stringify(positionToDto(POSITION))).not.toThrow()
    expect(() => JSON.stringify(previewToDto(PREVIEW))).not.toThrow()
  })
})

describe("atomicString", () => {
  it("accepts 0 and u64 max", () => {
    expect(atomicString.safeParse("0").success).toBe(true)
    expect(atomicString.safeParse(U64_MAX.toString()).success).toBe(true)
  })

  it("rejects u64 max + 1, negatives, decimals, and 21 digits", () => {
    expect(atomicString.safeParse((U64_MAX + 1n).toString()).success).toBe(
      false
    )
    expect(atomicString.safeParse("-1").success).toBe(false)
    expect(atomicString.safeParse("1.5").success).toBe(false)
    expect(atomicString.safeParse("1".repeat(21)).success).toBe(false)
    expect(atomicString.safeParse("").success).toBe(false)
  })

  it("rejects a market DTO carrying an amount above u64", () => {
    const dto = {
      ...assetMarketToDto(MARKET),
      totalDepositsAtomic: (U64_MAX + 1n).toString(),
    }
    expect(assetMarketDtoSchema.safeParse(dto).success).toBe(false)
  })
})

describe("ids", () => {
  it("encodes and parses asset ids", () => {
    expect(MARKET_IDS).toEqual([
      "kamino-xstocks",
      "kamino-main",
      "jupiter-lend",
    ])
    expect(parseAssetId("jupiter-lend:77")).toEqual({
      marketId: "jupiter-lend",
      ref: "77",
    })
    expect(parseAssetId(MARKET.id)).toEqual({
      marketId: "kamino-xstocks",
      ref: TSLAX_RESERVE,
    })
    expect(parseAssetId("solend:abc")).toBeNull()
    expect(parseAssetId("kamino-main:")).toBeNull()
    expect(parseAssetId("nocolon")).toBeNull()
  })

  it("assetIdSchema rejects an unknown market prefix", () => {
    expect(assetIdSchema.safeParse("jupiter-lend:77").success).toBe(true)
    expect(assetIdSchema.safeParse("solend:77").success).toBe(false)
  })
})

function request(over: Record<string, unknown> = {}) {
  return {
    owner: OWNER,
    marketId: "kamino-xstocks",
    primary: {
      action: "deposit",
      assetId: MARKET.id,
      amountAtomic: "100000000",
    },
    termsVersion: "2026-10-30",
    ...over,
  }
}

function issues(input: unknown): string[] {
  const r = lendBuildRequest.safeParse(input)
  return r.success ? [] : r.error.issues.map((i) => i.message)
}

describe("lendBuildRequest", () => {
  it("accepts a deposit → borrow pair and defaults max to false", () => {
    const r = lendBuildRequest.parse(
      request({
        secondary: {
          action: "borrow",
          assetId: assetId("kamino-xstocks", USDC_RESERVE),
          amountAtomic: "1000000",
        },
      })
    )
    expect(r.primary.max).toBe(false)
    const built = buildRequestFromDto(r)
    expect(built.primary.amountAtomic).toBe(100_000_000n)
    expect(built.secondary?.amountAtomic).toBe(1_000_000n)
    expect(buildRequestToDto(built, r.termsVersion)).toEqual(
      wire(r) as ReturnType<typeof buildRequestToDto>
    )
  })

  it("accepts a max repay → max withdraw pair with zero amounts", () => {
    const r = lendBuildRequest.safeParse(
      request({
        primary: {
          action: "repay",
          assetId: assetId("kamino-xstocks", USDC_RESERVE),
          amountAtomic: "0",
          max: true,
        },
        secondary: {
          action: "withdraw",
          assetId: MARKET.id,
          amountAtomic: "0",
          max: true,
        },
      })
    )
    expect(r.success).toBe(true)
  })

  it("rejects a secondary leg that is not an allowed pair", () => {
    for (const [a, b] of [
      ["borrow", "deposit"],
      ["deposit", "withdraw"],
      ["withdraw", "repay"],
      ["deposit", "deposit"],
    ]) {
      expect(
        issues(
          request({
            primary: { action: a, assetId: MARKET.id, amountAtomic: "1" },
            secondary: { action: b, assetId: MARKET.id, amountAtomic: "1" },
          })
        )
      ).toContain("only deposit→borrow or repay→withdraw pairs are allowed")
    }
  })

  it("rejects max on a deposit or a borrow", () => {
    for (const action of ["deposit", "borrow"]) {
      expect(
        issues(
          request({
            primary: {
              action,
              assetId: MARKET.id,
              amountAtomic: "5",
              max: true,
            },
          })
        )
      ).toContain("max is only allowed on withdraw or repay")
    }
  })

  it("rejects a zero amount without max", () => {
    expect(
      issues(
        request({
          primary: { action: "deposit", assetId: MARKET.id, amountAtomic: "0" },
        })
      )
    ).toContain("amount must be greater than 0")
  })

  it("rejects an assetId from another market", () => {
    expect(
      issues(
        request({
          primary: {
            action: "deposit",
            assetId: assetId("kamino-main", TSLAX_RESERVE),
            amountAtomic: "1",
          },
        })
      )
    ).toContain("assetId does not belong to marketId")
    expect(
      issues(
        request({
          marketId: "jupiter-lend",
          primary: { action: "deposit", assetId: MARKET.id, amountAtomic: "1" },
        })
      )
    ).toContain("assetId does not belong to marketId")
  })

  it("rejects an amount above u64, a bad owner, and a missing terms version", () => {
    expect(
      lendBuildRequest.safeParse(
        request({
          primary: {
            action: "deposit",
            assetId: MARKET.id,
            amountAtomic: (U64_MAX + 1n).toString(),
          },
        })
      ).success
    ).toBe(false)
    expect(
      lendBuildRequest.safeParse(request({ owner: "0x123" })).success
    ).toBe(false)
    expect(
      lendBuildRequest.safeParse(request({ termsVersion: "" })).success
    ).toBe(false)
  })
})

describe("sortRows", () => {
  const rows = [
    { name: "b", apy: 0.05 as number | null, tvl: 10n },
    { name: "a", apy: null, tvl: 30n },
    { name: "c", apy: 0.02, tvl: 20n },
    { name: "d", apy: 0.05, tvl: 5n },
  ]
  const accessors = {
    apy: (r: (typeof rows)[number]) => r.apy,
    tvl: (r: (typeof rows)[number]) => r.tvl,
  }
  const names = (rs: typeof rows) => rs.map((r) => r.name).join("")

  it("sorts numbers both ways with nulls last and a stable tie-break", () => {
    const byName = (r: (typeof rows)[number]) => r.name
    expect(
      names(
        sortRows(rows, { key: "apy", direction: "desc" }, accessors, byName)
      )
    ).toBe("bdca")
    expect(
      names(sortRows(rows, { key: "apy", direction: "asc" }, accessors, byName))
    ).toBe("cbda")
  })

  it("sorts bigints exactly and keeps the input order without a state", () => {
    expect(
      names(sortRows(rows, { key: "tvl", direction: "desc" }, accessors))
    ).toBe("acbd")
    expect(names(sortRows(rows, null, accessors))).toBe("bacd")
  })

  it("flips the same column and opens a new one in its default", () => {
    expect(nextSort(null, "apy")).toEqual({ key: "apy", direction: "desc" })
    expect(nextSort({ key: "apy", direction: "desc" }, "apy")).toEqual({
      key: "apy",
      direction: "asc",
    })
    expect(nextSort({ key: "apy", direction: "asc" }, "tvl", "asc")).toEqual({
      key: "tvl",
      direction: "asc",
    })
  })
})
