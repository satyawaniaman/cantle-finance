import { describe, expect, it } from "bun:test"

import {
  healthBand,
  healthFactorBps,
  kaminoPositionHealth,
  liquidationPriceScaled,
  lowerHealth,
  toHealthLegs,
  toLimitLegs,
  weightedCollateralScaled,
  weightedDebtScaled,
  type HealthLeg,
} from "@/lib/borrow/health"
import {
  availableToBorrowAtomic,
  borrowLimitWeightedScaled,
  maxWithdrawAtomic,
} from "@/lib/borrow/limit"
import type { PositionLeg, VenuePosition } from "@/lib/markets/types"

const USD = 10n ** 15n // $1 at PRICE_SCALE

function usd(dollars: number | bigint): bigint {
  return BigInt(dollars) * USD
}

function leg(
  symbol: string,
  decimals: number,
  amountAtomic: bigint,
  price: bigint,
  weightBps: bigint,
  opts: {
    maxLtvBps?: bigint
    liquidationPrice?: bigint
    registered?: boolean
    mint?: string
  } = {}
): PositionLeg {
  return {
    assetId: `kamino-main:${symbol}reserve`,
    registered: opts.registered ?? true,
    token: {
      symbol,
      name: symbol,
      mint: opts.mint ?? `${symbol}mint`,
      decimals,
      tokenProgram: "token",
      logo: null,
    },
    amountAtomic,
    priceScaled: price,
    liquidationPriceScaled: opts.liquidationPrice ?? price,
    priceValid: true,
    weightBps,
    maxLtvBps: opts.maxLtvBps ?? 0n,
  }
}

function position(
  deposits: PositionLeg[],
  borrows: PositionLeg[]
): Pick<VenuePosition, "deposits" | "borrows"> {
  return { deposits, borrows }
}

// One TSLAx in a Jupiter vault: operate $400, liquidate $380, LT 75%, max
// LTV 65%; 200 USDC of debt (USDC is the vault's own price unit, $1).
function jupiterVault(debtUsdc = 200n) {
  return position(
    [
      leg("TSLAx", 8, 100_000_000n, usd(400), 7_500n, {
        maxLtvBps: 6_500n,
        liquidationPrice: usd(380),
      }),
    ],
    [leg("USDC", 6, debtUsdc * 1_000_000n, USD, 10_000n)]
  )
}

// A Kamino Main obligation: 1,000 USDC (LT 90%) and 10 JITOSOL at $110
// (LT 73%) against 5 SOL at $100 with SOL's 125% borrow factor.
function kaminoMulti(extraBorrows: PositionLeg[] = []) {
  return position(
    [
      leg("USDC", 6, 1_000_000_000n, USD, 9_000n, { maxLtvBps: 8_000n }),
      leg("JITOSOL", 9, 10_000_000_000n, usd(110), 7_300n, {
        maxLtvBps: 6_500n,
      }),
    ],
    [leg("SOL", 9, 5_000_000_000n, usd(100), 12_500n), ...extraBorrows]
  )
}

describe("healthFactorBps", () => {
  it("is null with no debt", () => {
    const p = position(
      [leg("USDC", 6, 1_000_000n, USD, 9_000n)],
      [leg("SOL", 9, 0n, usd(100), 12_500n)]
    )
    const { deposits, borrows } = toHealthLegs(p)
    expect(healthFactorBps(deposits, borrows)).toBeNull()
    expect(healthFactorBps(deposits, [])).toBeNull()
  })

  it("prices a Jupiter vault at the liquidation price", () => {
    // 1 × $380 × 75% = $285 against $200 of debt → 1.425.
    const { deposits, borrows } = toHealthLegs(jupiterVault())
    expect(weightedCollateralScaled(deposits)).toBe(usd(285))
    expect(weightedDebtScaled(borrows)).toBe(usd(200))
    expect(healthFactorBps(deposits, borrows)).toBe(14_250n)
  })

  it("sizes the same vault's borrow limit at the operate price", () => {
    // 1 × $400 × 65% = $260 of limit, $200 drawn → 60 USDC left.
    const limits = toLimitLegs(jupiterVault())
    expect(borrowLimitWeightedScaled(limits.deposits)).toBe(usd(260))
    const available = availableToBorrowAtomic({
      pools: limits.deposits.map((d) => ({
        atomic: d.amountAtomic,
        decimals: d.decimals,
        priceScaled: d.priceScaled,
        ltvBps: d.weightBps,
      })),
      borrowDecimals: 6,
      debtAtomic: 0n,
      debtLegs: limits.borrows,
      debtPriceScaled: USD,
      borrowFactorBps: 10_000n,
    })
    expect(available).toBe(60_000_000n)
  })

  it("weights a multi-collateral Kamino obligation and SOL's borrow factor", () => {
    // $900 + $803 = $1,703 against 5 × $100 × 1.25 = $625 → 2.7248.
    const { deposits, borrows } = toHealthLegs(kaminoMulti())
    expect(weightedCollateralScaled(deposits)).toBe(usd(1_703))
    expect(weightedDebtScaled(borrows)).toBe(usd(625))
    expect(healthFactorBps(deposits, borrows)).toBe(27_248n)
  })

  it("counts an unregistered borrow leg: lower HF and a lower borrow limit", () => {
    const without = kaminoMulti()
    const withLeg = kaminoMulti([
      leg("JLP", 6, 50_000_000n, usd(4), 10_000n, { registered: false }),
    ])
    const hfWithout = healthFactorBps(
      toHealthLegs(without).deposits,
      toHealthLegs(without).borrows
    )
    const hfWith = healthFactorBps(
      toHealthLegs(withLeg).deposits,
      toHealthLegs(withLeg).borrows
    )
    expect(hfWith).not.toBeNull()
    expect(hfWith! < hfWithout!).toBe(true)

    const available = (p: Pick<VenuePosition, "deposits" | "borrows">) => {
      const l = toLimitLegs(p)
      return availableToBorrowAtomic({
        pools: l.deposits.map((d) => ({
          atomic: d.amountAtomic,
          decimals: d.decimals,
          priceScaled: d.priceScaled,
          ltvBps: d.weightBps,
        })),
        borrowDecimals: 6,
        debtAtomic: 0n,
        debtLegs: l.borrows,
        debtPriceScaled: USD,
        borrowFactorBps: 10_000n,
      })
    }
    // Limit $800 + $715 = $1,515, debt $625 → 890 USDC; the $200 JLP leg
    // takes it to 690.
    expect(available(without)).toBe(890_000_000n)
    expect(available(withLeg)).toBe(690_000_000n)
  })
})

describe("toHealthLegs / toLimitLegs", () => {
  it("keeps every leg, registered or not", () => {
    const p = kaminoMulti([
      leg("JLP", 6, 1n, usd(4), 10_000n, { registered: false }),
    ])
    const h = toHealthLegs(p)
    expect(h.deposits).toHaveLength(p.deposits.length)
    expect(h.borrows).toHaveLength(p.borrows.length)
    const l = toLimitLegs(p)
    expect(l.deposits).toHaveLength(p.deposits.length)
    expect(l.borrows).toHaveLength(p.borrows.length)
  })

  it("picks the liquidation price for health and the operate price for limits", () => {
    const p = jupiterVault()
    expect(toHealthLegs(p).deposits[0].priceScaled).toBe(usd(380))
    expect(toHealthLegs(p).deposits[0].weightBps).toBe(7_500n)
    expect(toLimitLegs(p).deposits[0].priceScaled).toBe(usd(400))
    expect(toLimitLegs(p).deposits[0].weightBps).toBe(6_500n)
  })
})

describe("lowerHealth", () => {
  it("follows the truth table", () => {
    expect(lowerHealth(null, null)).toBeNull()
    expect(lowerHealth(null, 12_000n)).toBe(12_000n)
    expect(lowerHealth(12_000n, null)).toBe(12_000n)
    expect(lowerHealth(12_000n, 11_000n)).toBe(11_000n)
    expect(lowerHealth(11_000n, 12_000n)).toBe(11_000n)
  })
})

describe("kaminoPositionHealth", () => {
  it("takes the lower of ours and klend's when every price is valid", () => {
    expect(kaminoPositionHealth(15_000n, 14_999n, true)).toBe(14_999n)
    expect(kaminoPositionHealth(null, 14_999n, true)).toBe(14_999n)
  })

  it("takes klend's alone when a leg's price is invalid", () => {
    expect(kaminoPositionHealth(9_000n, 14_999n, false)).toBe(14_999n)
    expect(kaminoPositionHealth(9_000n, null, false)).toBeNull()
  })
})

describe("rounding direction", () => {
  it("floors collateral", () => {
    const d: HealthLeg = {
      amountAtomic: 1n,
      decimals: 8,
      priceScaled: 333_333_333_333_333_333n,
      weightBps: 6_000n,
    }
    // 1999999999.999999998 → 1999999999
    expect(weightedCollateralScaled([d])).toBe(1_999_999_999n)
  })

  it("ceils debt", () => {
    const b: HealthLeg = {
      amountAtomic: 1n,
      decimals: 8,
      priceScaled: 333_333_333_333_333_333n,
      weightBps: 10_000n,
    }
    // 3333333333.33333333 → 3333333334
    expect(weightedDebtScaled([b])).toBe(3_333_333_334n)
  })

  it("never overstates HF with 1-atomic legs", () => {
    const d: HealthLeg = {
      amountAtomic: 1n,
      decimals: 6,
      priceScaled: 999_999_999_999_999n,
      weightBps: 9_999n,
    }
    const b: HealthLeg = {
      amountAtomic: 1n,
      decimals: 6,
      priceScaled: 1_000_000_000_000_001n,
      weightBps: 10_001n,
    }
    const exact =
      (999_999_999_999_999 * 9_999) / (1_000_000_000_000_001 * 10_001)
    const hf = healthFactorBps([d], [b])!
    expect(Number(hf) / 10_000 <= exact).toBe(true)
  })
})

describe("healthBand", () => {
  it("draws the boundaries at 1.00, 1.20 and 1.50", () => {
    expect(healthBand(9_999n)).toBe("liquidatable")
    expect(healthBand(10_000n)).toBe("at_risk")
    expect(healthBand(11_999n)).toBe("at_risk")
    expect(healthBand(12_000n)).toBe("caution")
    expect(healthBand(14_999n)).toBe("caution")
    expect(healthBand(15_000n)).toBe("safe")
  })
})

describe("liquidationPriceScaled", () => {
  it("finds the price at which HF reaches exactly 1.00", () => {
    const { deposits, borrows } = toHealthLegs(jupiterVault())
    // ceil($200 / 0.75) = $266.666…667
    const p = liquidationPriceScaled(0, deposits, borrows)
    expect(p).toBe(266_666_666_666_666_667n)
    const at = [{ ...deposits[0], priceScaled: p! }]
    const below = [{ ...deposits[0], priceScaled: p! - 1n }]
    expect(healthFactorBps(at, borrows)).toBe(10_000n)
    expect(healthFactorBps(below, borrows)! < 10_000n).toBe(true)
  })

  it("counts the other collateral", () => {
    const { deposits, borrows } = toHealthLegs(kaminoMulti())
    // JITOSOL: ($625 − $900) < 0 → USDC alone covers the debt.
    expect(liquidationPriceScaled(1, deposits, borrows)).toBeNull()
  })

  it("is null in the degenerate cases", () => {
    const { deposits, borrows } = toHealthLegs(jupiterVault())
    expect(liquidationPriceScaled(0, deposits, [])).toBeNull()
    expect(liquidationPriceScaled(5, deposits, borrows)).toBeNull()
    expect(
      liquidationPriceScaled(0, [{ ...deposits[0], amountAtomic: 0n }], borrows)
    ).toBeNull()
    expect(
      liquidationPriceScaled(0, [{ ...deposits[0], weightBps: 0n }], borrows)
    ).toBeNull()
  })

  it("is null when the deposited asset is also the borrowed one", () => {
    const p = position(
      [leg("USDC", 6, 1_000_000_000n, USD, 9_000n, { mint: "same" })],
      [leg("USDC", 6, 500_000_000n, USD, 10_000n, { mint: "same" })]
    )
    const { deposits, borrows } = toHealthLegs(p)
    expect(liquidationPriceScaled(0, deposits, borrows)).toBeNull()
  })
})

describe("maxWithdrawAtomic", () => {
  it("returns the whole deposit with no debt", () => {
    const l = toLimitLegs(position([leg("USDC", 6, 5n, USD, 9_000n)], []))
    expect(maxWithdrawAtomic(0, l.deposits, l.borrows)).toBe(5n)
  })

  it("sizes a vault withdrawal to the max-LTV boundary", () => {
    // Keep ceil($200 / ($400 × 65%)) = 0.76923077 TSLAx.
    const l = toLimitLegs(jupiterVault())
    expect(maxWithdrawAtomic(0, l.deposits, l.borrows)).toBe(23_076_923n)
  })

  it("keeps the borrow limit at or above the debt, and one more unit breaks it", () => {
    for (const p of [kaminoMulti(), jupiterVault(), jupiterVault(259n)])
      checkBoundary(toLimitLegs(p))
  })

  function checkBoundary(l: { deposits: HealthLeg[]; borrows: HealthLeg[] }) {
    for (let i = 0; i < l.deposits.length; i++) {
      const max = maxWithdrawAtomic(i, l.deposits, l.borrows)
      const debt = weightedDebtScaled(l.borrows)
      const after = l.deposits.map((d, k) =>
        k === i ? { ...d, amountAtomic: d.amountAtomic - max } : d
      )
      expect(borrowLimitWeightedScaled(after) >= debt).toBe(true)
      if (max < l.deposits[i].amountAtomic) {
        const over = l.deposits.map((d, k) =>
          k === i ? { ...d, amountAtomic: d.amountAtomic - max - 1n } : d
        )
        expect(borrowLimitWeightedScaled(over) < debt).toBe(true)
      }
    }
  }

  it("is 0 when the position is already over its limit", () => {
    const l = toLimitLegs(jupiterVault(300n))
    expect(maxWithdrawAtomic(0, l.deposits, l.borrows)).toBe(0n)
  })
})

describe("property: collateral never lowers HF, debt never raises it", () => {
  // mulberry32: a small seeded PRNG, so failures reproduce.
  function rng(seed: number) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  function randomLeg(r: () => number, debt: boolean): HealthLeg {
    const decimals = [6, 8, 9][Math.floor(r() * 3)]
    return {
      amountAtomic: BigInt(Math.floor(r() * 1e12)) + 1n,
      decimals,
      priceScaled: BigInt(Math.floor(r() * 1e6)) * 10n ** 12n + 1n,
      weightBps: debt
        ? 10_000n + BigInt(Math.floor(r() * 5_000))
        : BigInt(Math.floor(r() * 9_500)),
    }
  }

  it("holds over 2,000 seeded random positions", () => {
    const r = rng(20261030)
    for (let i = 0; i < 2_000; i++) {
      const deposits = Array.from({ length: 1 + Math.floor(r() * 4) }, () =>
        randomLeg(r, false)
      )
      const borrows = Array.from({ length: 1 + Math.floor(r() * 3) }, () =>
        randomLeg(r, true)
      )
      const hf = healthFactorBps(deposits, borrows)!
      const moreCollateral = healthFactorBps(
        [...deposits, randomLeg(r, false)],
        borrows
      )!
      const moreDebt = healthFactorBps(deposits, [
        ...borrows,
        randomLeg(r, true),
      ])!
      expect(moreCollateral >= hf).toBe(true)
      expect(moreDebt <= hf).toBe(true)
    }
  })
})
