import { describe, expect, it } from "bun:test"

import { TERMS_VERSION } from "@/lib/compliance/terms"
import {
  buildMobileConfig,
  inferMobileCluster,
  MIN_MOBILE_APP_VERSION,
  MOBILE_API_VERSION,
} from "@/lib/mobile/config"

describe("inferMobileCluster", () => {
  it("infers devnet and testnet from the RPC host", () => {
    expect(inferMobileCluster("https://devnet.helius-rpc.com/?api-key=x")).toBe(
      "devnet"
    )
    expect(inferMobileCluster("https://api.testnet.solana.com")).toBe("testnet")
  })

  it("defaults to mainnet-beta for mainnet or malformed input", () => {
    expect(
      inferMobileCluster("https://mainnet.helius-rpc.com/?api-key=x")
    ).toBe("mainnet-beta")
    expect(inferMobileCluster("not a url")).toBe("mainnet-beta")
  })
})

describe("buildMobileConfig", () => {
  const now = new Date("2026-12-11T12:00:00.000Z")

  it("returns startup flags, terms, and display fee bps", () => {
    expect(
      buildMobileConfig({
        serverRpcUrl: "https://mainnet.helius-rpc.com/?api-key=x",
        treasuryConfigured: true,
        borrowFeeBps: 10,
        swapFeeBps: 20,
        stakingConfigured: true,
        now,
      })
    ).toEqual({
      apiVersion: MOBILE_API_VERSION,
      cluster: "mainnet-beta",
      commitment: "confirmed",
      minAppVersion: MIN_MOBILE_APP_VERSION,
      termsVersion: TERMS_VERSION,
      fees: { enabled: true, borrowFeeBps: 10, swapFeeBps: 20 },
      features: {
        markets: true,
        portfolio: true,
        trade: true,
        lending: true,
        alerts: true,
        coingecko: true,
        rfqSwaps: true,
        staking: true,
      },
      serverTime: now.toISOString(),
    })
  })

  it("reports zero fee bps when the treasury is not configured", () => {
    const config = buildMobileConfig({
      serverRpcUrl: "https://devnet.helius-rpc.com/?api-key=x",
      treasuryConfigured: false,
      borrowFeeBps: 10,
      swapFeeBps: 20,
      stakingConfigured: false,
      now,
    })
    expect(config.cluster).toBe("devnet")
    expect(config.fees).toEqual({
      enabled: false,
      borrowFeeBps: 0,
      swapFeeBps: 0,
    })
    expect(config.features.staking).toBe(false)
  })
})
