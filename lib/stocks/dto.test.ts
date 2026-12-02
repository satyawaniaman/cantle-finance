import { describe, expect, it } from "bun:test"

import {
  multiplierStringSchema,
  stockAssetDetailDtoSchema,
  stockAssetSummaryFromDetail,
  stockAssetSummaryDtoSchema,
  stocksIndexResponseSchema,
  type StockAssetDetailDto,
  type StockVariantDto,
} from "@/lib/stocks/dto"

const variant: StockVariantDto = {
  variantId: "xstocks:solana:Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  ticker: "NVDA",
  issuer: "xstocks",
  chain: "solana",
  address: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  symbol: "NVDAx",
  decimals: 8,
  tokenProgram: "token-2022",
  status: "verified",
  executable: true,
  lending: ["kamino", "jupiter"],
  multiplier: "1.001701196801074",
  priceUsdPerToken: 156.17,
  pricePerRealShareUsd: 155.9,
  premiumBps: -5.2,
  depthUsd: 2_887_423.8,
  observedAt: "2026-12-01T19:10:00.000Z",
  reasons: [],
  executionKind: "pool",
  tradingStatus: "active",
  redemption: { supported: true, method: "cash" },
  fallbackPriceUsdPerToken: null,
  fallbackDepthUsd: null,
  proof: {
    listSource: "https://api.xstocks.fi/api/v2/public/assets",
    listedAt: null,
    checkedAt: "2026-12-01",
    fingerprint: "abc123",
  },
  issuerDisclosure: {
    id: "xstocks",
    name: "xStocks by Backed",
    short: "xStocks",
    docs: "https://docs.xstocks.fi/docs/product-legal-overview",
    eligibility: {
      text: "Issuer eligibility terms apply.",
      source:
        "https://assets.backed.fi/legal-documentation/restricted-countries",
      checkedAt: "2026-12-01",
    },
    blockedCountries: ["United States"],
  },
}

const detail: StockAssetDetailDto = {
  ticker: "NVDA",
  name: "NVIDIA Corporation",
  kind: "stock",
  isin: "US67066G1040",
  logo: "https://static.datapi.jup.ag/rwas/icons/nvda",
  links: {},
  coverage: [
    { issuer: "backpack", count: 1 },
    { issuer: "ondo", count: 1 },
    { issuer: "xstocks", count: 1 },
  ],
  variantCount: 3,
  executableVariantCount: 3,
  fairValueUsd: 155.935,
  fairValueAt: "2026-12-01T19:07:23.462Z",
  marketSession: "regular",
  change24hPct: 2.2,
  spark7d: [150.1, 151.2, 155.9],
  reasons: [],
  updatedAt: "2026-12-01T19:10:00.000Z",
  variants: [variant],
}

describe("stock DTO schemas", () => {
  it("accepts a complete detail snapshot without bigint fields", () => {
    const parsed = stockAssetDetailDtoSchema.parse(detail)
    expect(parsed.variants[0]?.multiplier).toBe(variant.multiplier)
    expect(typeof parsed.variants[0]?.multiplier).toBe("string")
  })

  it("accepts multiplier precision needed by issuer scaled-ui configs", () => {
    expect(multiplierStringSchema.parse("1")).toBe("1")
    expect(multiplierStringSchema.parse("1.001701196801074")).toBe(
      "1.001701196801074"
    )
  })

  it("rejects unsafe multiplier strings", () => {
    for (const value of ["", "-1", "NaN", "1e6", "1000001", "1."])
      expect(multiplierStringSchema.safeParse(value).success).toBe(false)
  })

  it("derives a summary by omitting only the variant rows", () => {
    const summary = stockAssetSummaryFromDetail(detail)
    expect(stockAssetSummaryDtoSchema.parse(summary)).toEqual(summary)
    expect("variants" in summary).toBe(false)
    expect(summary.coverage.map((row) => row.issuer)).toEqual([
      "backpack",
      "ondo",
      "xstocks",
    ])
  })

  it("parses the index response shape used by the hooks", () => {
    const parsed = stocksIndexResponseSchema.parse({
      assets: [stockAssetSummaryFromDetail(detail)],
      degraded: ["liquidity"],
      updatedAt: detail.updatedAt,
    })
    expect(parsed.assets).toHaveLength(1)
    expect(parsed.degraded).toEqual(["liquidity"])
  })
})
