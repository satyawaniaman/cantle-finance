// Recorded-fixture coverage for the Jupiter Data API fair-value adapter.
import { describe, expect, it } from "bun:test"

import closedDetailJson from "@/lib/stocks/__fixtures__/jupiter-rwas-closed-detail.json"
import nvdaDetailJson from "@/lib/stocks/__fixtures__/jupiter-rwas-nvda-detail.json"
import stocks24hJson from "@/lib/stocks/__fixtures__/jupiter-rwas-stocks24h.json"
import {
  adaptStockMarketData,
  adaptVariantMarketData,
  normalizeMarketSession,
  type RwaDetailInput,
  type Stock24hInput,
} from "@/lib/stocks/fair-value.server"

const NOW = Date.parse("2026-12-01T19:10:00.000Z")
const nvdaDetail = nvdaDetailJson as RwaDetailInput
const closedDetail = closedDetailJson as RwaDetailInput
const stocks24h = stocks24hJson.assets as Stock24hInput[]

describe("normalizeMarketSession", () => {
  it("maps Jupiter market-session states without assuming unknown means open", () => {
    expect(normalizeMarketSession("open")).toBe("regular")
    expect(normalizeMarketSession("pre")).toBe("extended")
    expect(normalizeMarketSession("post")).toBe("extended")
    expect(normalizeMarketSession("closed")).toBe("closed")
    expect(normalizeMarketSession("unexpected")).toBeNull()
    expect(normalizeMarketSession(null)).toBeNull()
  })
})

describe("adaptStockMarketData", () => {
  it("exposes fair value, session, token market data, execution kind, and redemption metadata", () => {
    const data = adaptStockMarketData(nvdaDetail, stocks24h, NOW)

    expect(data.ticker).toBe("NVDA")
    expect(data.fairValueUsd).toBe(155.935)
    expect(data.fairValueAt).toBe("2026-12-01T19:07:23.462Z")
    expect(data.marketSession).toBe("regular")
    expect(data.change24hPct).toBeCloseTo(2.218944608325133)
    expect(data.reasons).toEqual([])

    const xstocks = data.variants.find(
      (v) => v.mint === "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh"
    )
    expect(xstocks).toMatchObject({
      issuer: "xstocks",
      executionKind: "pool",
      priceUsdPerToken: 156.17275482835794,
      depthUsd: 2887423.834077513,
      observedAt: "2026-12-01T19:09:01.000Z",
      reasons: [],
    })
    expect(xstocks?.scaledUi?.multiplier).toBe(1)

    const ondo = data.variants.find(
      (v) => v.mint === "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo"
    )
    expect(ondo).toMatchObject({
      issuer: "ondo",
      executionKind: "rfq",
      tradingStatus: "active",
      priceUsdPerToken: 156.3754598658389,
      depthUsd: 2442.462461230636,
      reasons: [],
    })
    expect(ondo?.redemption).toEqual({ supported: true, method: "cash" })
  })

  it("keeps closed-market rows closed rather than treating them as regular", () => {
    const data = adaptStockMarketData(closedDetail, [], NOW)
    expect(data.marketSession).toBe("closed")
    expect(data.fairValueUsd).toBe(241.2)
  })

  it("turns a missing stocks24h row into null display data with missing_data and retains rwas fallback values", () => {
    const data = adaptStockMarketData(closedDetail, stocks24h, NOW)
    const variant = data.variants[0]

    expect(variant.priceUsdPerToken).toBeNull()
    expect(variant.depthUsd).toBeNull()
    expect(variant.observedAt).toBeNull()
    expect(variant.reasons).toEqual(["missing_data"])
    expect(variant.fallbackPriceUsdPerToken).toBe(241.1)
    expect(variant.fallbackDepthUsd).toBe(10234.5)
  })

  it("turns rows older than fifteen minutes into null display data with stale_price", () => {
    const data = adaptStockMarketData(nvdaDetail, stocks24h, NOW)
    const backpack = data.variants.find(
      (v) => v.mint === "NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv"
    )

    expect(backpack?.priceUsdPerToken).toBeNull()
    expect(backpack?.depthUsd).toBeNull()
    expect(backpack?.observedAt).toBeNull()
    expect(backpack?.reasons).toEqual(["stale_price"])
    expect(backpack?.fallbackPriceUsdPerToken).toBe(156.27188050666751)
  })

  it("treats a null token price as missing even when the row is fresh", () => {
    const row = {
      ...stocks24h[0],
      usdPrice: null,
    }
    const variant = adaptVariantMarketData(
      nvdaDetail.variants?.[2] ?? { mint: row.id },
      row,
      NOW
    )

    expect(variant.priceUsdPerToken).toBeNull()
    expect(variant.depthUsd).toBe(row.liquidity ?? null)
    expect(variant.reasons).toEqual(["missing_data"])
  })

  it("treats missing or malformed detail timestamps as missing fair-value data", () => {
    const missing = adaptStockMarketData(
      { ...nvdaDetail, updatedAt: null },
      stocks24h,
      NOW
    )
    expect(missing.fairValueUsd).toBeNull()
    expect(missing.reasons).toEqual(["missing_data"])

    const malformed = adaptStockMarketData(
      { ...nvdaDetail, updatedAt: "not-a-date" },
      stocks24h,
      NOW
    )
    expect(malformed.fairValueUsd).toBeNull()
    expect(malformed.reasons).toEqual(["missing_data"])
  })

  it("treats detail prices older than fifteen minutes as stale", () => {
    const stale = adaptStockMarketData(
      { ...nvdaDetail, updatedAt: "2026-12-01T18:54:59.000Z" },
      stocks24h,
      NOW
    )
    expect(stale.fairValueUsd).toBeNull()
    expect(stale.fairValueAt).toBeNull()
    expect(stale.reasons).toEqual(["stale_price"])
  })
})
