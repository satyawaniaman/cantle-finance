import { describe, expect, it } from "bun:test"

import type { PositionLeg } from "@/lib/markets/types"
import {
  legsAfter,
  liquidationAfter,
  networkFeeLamports,
  oursHealth,
  previewLines,
  rentLabel,
  rentLamports,
  venueFeeLine,
} from "@/lib/markets/preview"

const ONE = 10n ** 15n

function leg(
  assetId: string,
  amountAtomic: bigint,
  priceScaled: bigint,
  weightBps: bigint,
  decimals = 6
): PositionLeg {
  return {
    assetId,
    registered: true,
    token: {
      symbol: assetId,
      name: assetId,
      mint: "So11111111111111111111111111111111111111112",
      decimals,
      tokenProgram: "token",
      logo: null,
    },
    amountAtomic,
    priceScaled,
    liquidationPriceScaled: priceScaled,
    priceValid: true,
    weightBps,
    maxLtvBps: weightBps,
  }
}

describe("network fee and rent", () => {
  it("adds the signature fee and the priority fee on the requested limit", () => {
    expect(networkFeeLamports(10_000n, 1_000_000)).toBe(5_000n + 10_000n)
    expect(networkFeeLamports(0n, 400_000, 2)).toBe(10_000n)
  })

  it("derives rent from the owner's simulated balance change", () => {
    expect(rentLamports(-2_050_000n, 15_000n, 0n)).toBe(2_035_000n)
    expect(rentLamports(-15_000n, 15_000n, 0n)).toBe(0n)
    expect(rentLamports(null, 15_000n, 0n)).toBeNull()
    // SOL deposited as the asset is not rent.
    expect(rentLamports(-1_015_000n, 15_000n, 1_000_000n)).toBe(0n)
  })

  it("labels rent for a partial simulation and a referral account", () => {
    expect(
      rentLabel({ complete: false, referralAccount: true, refundable: true })
    ).toBe("Account rent (setup only)")
    expect(
      rentLabel({ complete: true, referralAccount: true, refundable: true })
    ).toBe("Account rent (includes a Kamino referral account)")
    expect(
      rentLabel({ complete: true, referralAccount: false, refundable: false })
    ).toBe("Account rent (not refunded)")
  })
})

describe("previewLines", () => {
  it("orders Cantle fee, venue fee, network fee, rent and drops zero rent", () => {
    const lines = previewLines({
      origination: {
        kind: "cantle_origination",
        label: "Cantle origination fee",
        amountAtomic: 1_000n,
        mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        decimals: 6,
        bps: 10,
      },
      venueFee: venueFeeLine({
        venue: "Jupiter Lend",
        amountAtomic: 50n,
        bps: 5,
        mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        decimals: 6,
      }),
      networkFeeLamports: 15_000n,
      rent: { lamports: 0n, label: "Account rent (refunded when closed)" },
    })
    expect(lines.map((l) => l.kind)).toEqual([
      "cantle_origination",
      "venue",
      "priority",
    ])
    expect(lines[1].label).toBe("Jupiter Lend borrow fee (added to debt)")
  })

  it("has no venue line at 0", () => {
    expect(
      venueFeeLine({
        venue: "Kamino",
        amountAtomic: 0n,
        bps: 0,
        mint: "x",
        decimals: 6,
      })
    ).toBeNull()
  })
})

describe("legsAfter and health", () => {
  const sol = leg("m:sol", 10n * 10n ** 9n, 150n * ONE, 8_000n, 9)
  const usdcBase = leg("m:usdc", 500n * 10n ** 6n, ONE, 10_000n)
  const usdc: PositionLeg = {
    ...usdcBase,
    token: {
      ...usdcBase.token,
      mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    },
  }

  it("adds a borrow and lowers HF; a full repay clears the debt", () => {
    const before = { deposits: [sol], borrows: [usdc] }
    const hfBefore = oursHealth(before)
    const more = legsAfter(before.deposits, before.borrows, [
      {
        action: "borrow",
        template: usdc,
        amountAtomic: 100n * 10n ** 6n,
        max: false,
      },
    ])
    expect(more.borrows[0].amountAtomic).toBe(600n * 10n ** 6n)
    expect(oursHealth(more)! < hfBefore!).toBe(true)
    const repaid = legsAfter(before.deposits, before.borrows, [
      { action: "repay", template: usdc, amountAtomic: 0n, max: true },
    ])
    expect(repaid.borrows).toEqual([])
    expect(oursHealth(repaid)).toBeNull()
  })

  it("adds a new deposit leg from its template and keeps other legs", () => {
    const eth = leg("m:eth", 0n, 3_000n * ONE, 7_500n, 8)
    const after = legsAfter(
      [sol],
      [usdc],
      [
        {
          action: "deposit",
          template: eth,
          amountAtomic: 10n ** 8n,
          max: false,
        },
        {
          action: "borrow",
          template: usdc,
          amountAtomic: 10n ** 6n,
          max: false,
        },
      ]
    )
    expect(after.deposits.map((l) => l.assetId)).toEqual(["m:sol", "m:eth"])
    expect(after.deposits[1].amountAtomic).toBe(10n ** 8n)
  })

  it("never takes a leg below zero", () => {
    const after = legsAfter(
      [sol],
      [],
      [
        {
          action: "withdraw",
          template: sol,
          amountAtomic: 99n * 10n ** 9n,
          max: false,
        },
      ]
    )
    expect(after.deposits).toEqual([])
  })

  it("gives the liquidation price of the touched collateral", () => {
    const liq = liquidationAfter({ deposits: [sol], borrows: [usdc] }, "m:sol")
    expect(liq.assetId).toBe("m:sol")
    // 500 USDC / (10 SOL × 0.8) = 62.5 USD
    expect(liq.priceScaled).toBe(62_500_000_000_000_000n)
    expect(
      liquidationAfter({ deposits: [], borrows: [] }, null).priceScaled
    ).toBeNull()
  })
})
