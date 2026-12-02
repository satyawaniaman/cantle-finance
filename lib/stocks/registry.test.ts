import { describe, expect, it } from "bun:test"

import { XSTOCKS } from "@/lib/jupiter/xstocks"
import {
  ASSETS,
  VARIANTS,
  assetByTicker,
  executableVariants,
  issuerCoverage,
  variantById,
  variantByMint,
  variantsFor,
} from "@/lib/stocks/registry"
import { parseVariantId } from "@/lib/stocks/ids"

describe("stock registry data", () => {
  it("has unique asset tickers, variant ids, and mints", () => {
    expect(new Set(ASSETS.map((a) => a.ticker)).size).toBe(ASSETS.length)
    expect(new Set(VARIANTS.map((v) => v.id)).size).toBe(VARIANTS.length)
    expect(new Set(VARIANTS.map((v) => v.address)).size).toBe(VARIANTS.length)
  })

  it("every asset has at least one variant and every variant ticker exists", () => {
    for (const asset of ASSETS) {
      expect(variantsFor(asset.ticker).length).toBeGreaterThan(0)
    }
    for (const variant of VARIANTS) {
      expect(assetByTicker(variant.ticker)).not.toBeNull()
    }
  })

  it("every variant id is well formed and round-trips", () => {
    for (const variant of VARIANTS) {
      const parsed = parseVariantId(variant.id)
      expect(parsed).toEqual({
        issuer: variant.issuer,
        chain: variant.chain,
        address: variant.address,
      })
      expect(variantById(variant.id)).toBe(variant)
      expect(variantByMint(variant.address)).toBe(variant)
    }
  })

  it("every executable variant is Solana + verified + token-2022 with chain decimals", () => {
    for (const variant of executableVariants()) {
      expect(variant.chain).toBe("solana")
      expect(variant.status).toBe("verified")
      expect(variant.tokenProgram).toBe("token-2022")
      expect(variant.decimals).toBeGreaterThan(0)
      expect(variant.proof.fingerprint).toMatch(/^[0-9a-f]{64}$/)
      expect(variant.reasons).toEqual([])
    }
  })

  it("unverified variants carry explicit reasons", () => {
    for (const variant of VARIANTS) {
      if (variant.status === "unverified") {
        expect(variant.reasons.length).toBeGreaterThan(0)
        expect(variant.executable).toBe(false)
      }
    }
  })

  it("the current ten xStocks mints are present unchanged", () => {
    for (const xstock of XSTOCKS) {
      const variant = variantByMint(xstock.mint)
      expect(variant).toBeDefined()
      expect(variant?.issuer).toBe("xstocks")
      expect(variant?.symbol).toBe(xstock.symbol)
      expect(variant?.decimals).toBe(xstock.decimals)
      expect(variant?.tokenProgram).toBe("token-2022")
    }
  })

  it("issuer coverage counts variants per issuer", () => {
    const nvda = issuerCoverage("NVDA")
    expect(nvda.xstocks).toBeGreaterThanOrEqual(1)
    expect(nvda.ondo).toBeGreaterThanOrEqual(1)
    expect(nvda.backpack).toBeGreaterThanOrEqual(1)
    expect(Object.values(nvda).reduce((a, b) => a + b, 0)).toBe(
      variantsFor("NVDA").length
    )
  })
})
