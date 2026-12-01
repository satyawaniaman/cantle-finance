import { describe, expect, it } from "bun:test"

import {
  jupiterVenueFeeAtomic,
  operateDeltas,
  parseBorrowFeeBps,
  parseLiveVault,
  type RawVault,
} from "@/lib/jupiter/borrow"
import { earnApyFromBps } from "@/lib/jupiter/earn-tokens"

// Vault 77 (TSLAx/USDC) as the live API returned it on 2026-10-30, trimmed.
function vault77(overrides: Partial<RawVault> = {}): RawVault {
  return {
    id: 77,
    oraclePrice: "396784999999999970",
    oraclePriceOperate: "396784999999999970",
    oraclePriceLiquidate: "396784999999999970",
    collateralFactor: "650",
    liquidationThreshold: "750",
    minimumBorrowing: "1024530",
    borrowRate: "1413",
    supplyRate: "0",
    borrowFee: "0",
    borrowable: "3256867888856",
    totalSupply: "269542983619",
    totalBorrow: "332843766214",
    supplyToken: { decimals: 8, price: "396.397363450828" },
    borrowToken: { decimals: 6, price: "0.999050349447" },
    ...overrides,
  }
}

describe("parseLiveVault rate basis", () => {
  it("converts nominal bps to APY with Math.expm1", () => {
    const v = parseLiveVault(vault77({ borrowRate: "418" }))
    expect(v.borrowRateAnnual).toBeCloseTo(Math.expm1(0.0418), 12)
    // The compounded figure is above the nominal one.
    expect(v.borrowRateAnnual).toBeGreaterThan(0.0418)
  })

  it("matches Jupiter's own UI figures", () => {
    // supplyRate 3.00% renders as 3.05%, 2.00% as 2.02%.
    expect(
      parseLiveVault(vault77({ borrowRate: "300" })).borrowRateAnnual
    ).toBeCloseTo(0.0305, 4)
    expect(
      parseLiveVault(vault77({ borrowRate: "200" })).borrowRateAnnual
    ).toBeCloseTo(0.0202, 4)
  })

  it("puts Earn on the same basis", () => {
    expect(earnApyFromBps(590)).toBeCloseTo(Math.expm1(0.059), 12)
    expect(earnApyFromBps(0)).toBe(0)
  })

  it("reads the collateral supply rate on the same basis", () => {
    expect(
      parseLiveVault(vault77({ supplyRate: "100" })).supplyRateAnnual
    ).toBeCloseTo(Math.expm1(0.01), 12)
    expect(
      parseLiveVault(vault77({ supplyRate: undefined })).supplyRateAnnual
    ).toBe(0)
  })
})

describe("parseLiveVault oracle prices", () => {
  it("keeps the operate and liquidate prices apart", () => {
    const v = parseLiveVault(
      vault77({
        oraclePriceOperate: "400000000000000000",
        oraclePriceLiquidate: "390000000000000000",
      })
    )
    expect(v.oraclePriceOperateScaled).toBe("400000000000000000")
    expect(v.oraclePriceLiquidateScaled).toBe("390000000000000000")
  })

  it("falls back to the operate price when liquidate is absent", () => {
    const v = parseLiveVault(
      vault77({
        oraclePriceOperate: "400000000000000000",
        oraclePriceLiquidate: undefined,
      })
    )
    expect(v.oraclePriceLiquidateScaled).toBe("400000000000000000")
  })

  it("falls back to the plain price when both are absent", () => {
    const v = parseLiveVault(
      vault77({
        oraclePrice: "123000000000000000",
        oraclePriceOperate: undefined,
        oraclePriceLiquidate: undefined,
      })
    )
    expect(v.oraclePriceOperateScaled).toBe("123000000000000000")
    expect(v.oraclePriceLiquidateScaled).toBe("123000000000000000")
  })
})

describe("borrowFee parsing", () => {
  it("reads integer bps", () => {
    expect(parseBorrowFeeBps("0", 77)).toBe(0)
    expect(parseBorrowFeeBps("25", 77)).toBe(25)
    expect(parseBorrowFeeBps("10000", 77)).toBe(10_000)
  })

  it("treats an absent fee as 0", () => {
    expect(parseBorrowFeeBps(undefined, 77)).toBe(0)
    expect(
      parseLiveVault(vault77({ borrowFee: undefined })).venueBorrowFeeBps
    ).toBe(0)
  })

  it("treats anything else as 0", () => {
    expect(parseBorrowFeeBps("0.5", 78)).toBe(0)
    expect(parseBorrowFeeBps("-1", 78)).toBe(0)
    expect(parseBorrowFeeBps("123456", 78)).toBe(0)
    expect(parseBorrowFeeBps("abc", 78)).toBe(0)
  })

  it("lands in the live vault state", () => {
    expect(parseLiveVault(vault77({ borrowFee: "15" })).venueBorrowFeeBps).toBe(
      15
    )
  })
})

describe("jupiterVenueFeeAtomic", () => {
  it("rounds up and is 0 when there is no fee", () => {
    expect(jupiterVenueFeeAtomic(1_000_000n, 10)).toBe(1_000n)
    expect(jupiterVenueFeeAtomic(1n, 1)).toBe(1n)
    expect(jupiterVenueFeeAtomic(9_999n, 1)).toBe(1n)
    expect(jupiterVenueFeeAtomic(1_000_000n, 0)).toBe(0n)
    expect(jupiterVenueFeeAtomic(0n, 25)).toBe(0n)
  })
})

describe("operateDeltas", () => {
  it("maps legs onto signed deltas with the SDK sentinels for max", async () => {
    const { MAX_REPAY_AMOUNT, MAX_WITHDRAW_AMOUNT } =
      await import("@jup-ag/lend/borrow")
    const pair = await operateDeltas([
      { action: "deposit", amountAtomic: 5n, max: false },
      { action: "borrow", amountAtomic: 7n, max: false },
    ])
    expect(pair.collateral.toString()).toBe("5")
    expect(pair.debt.toString()).toBe("7")
    const close = await operateDeltas([
      { action: "repay", amountAtomic: 0n, max: true },
      { action: "withdraw", amountAtomic: 0n, max: true },
    ])
    expect(close.debt.eq(MAX_REPAY_AMOUNT)).toBe(true)
    expect(close.collateral.eq(MAX_WITHDRAW_AMOUNT)).toBe(true)
    const partial = await operateDeltas([
      { action: "repay", amountAtomic: 3n, max: false },
    ])
    expect(partial.debt.toString()).toBe("-3")
    expect(partial.collateral.toString()).toBe("0")
  })
})
