import { describe, expect, it } from "bun:test"

import { variantByMint } from "@/lib/stocks/registry"
import { swapTokenByMint } from "@/lib/swap/tokens"

describe("multi-issuer stock swap tokens", () => {
  it("exposes Ondo and Backpack executable variants with registry metadata", () => {
    for (const ticker of ["NVDAon", "NVDA"]) {
      const token = swapTokenByMint(
        ticker === "NVDAon"
          ? "gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo"
          : "NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv"
      )
      expect(token?.stock).not.toBeNull()
      expect(token?.xstock).toBe(true)
      const variant = variantByMint(token!.mint)
      expect(token?.stock?.variantId).toBe(variant?.id)
      expect(token?.stock?.issuer).toBe(variant?.issuer)
      expect(token?.decimals).toBe(variant?.decimals)
    }
  })

  it("derives the legacy xstock flag and keeps ordinary tokens stockless", () => {
    const usdc = swapTokenByMint("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")
    expect(usdc?.stock).toBeNull()
    expect(usdc?.xstock).toBe(false)
  })
})
