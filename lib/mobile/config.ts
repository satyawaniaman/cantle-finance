// Pure response shaping for `/api/m/config`. The route parses env vars; this
// module decides what the APK may learn from them. It never returns an RPC
// URL or any other secret-bearing value.
import { TERMS_VERSION } from "@/lib/compliance/terms"

export const MOBILE_API_VERSION = 1
export const MIN_MOBILE_APP_VERSION = "1.0.0"

export type MobileCluster = "mainnet-beta" | "devnet" | "testnet"

export interface MobileConfigInput {
  serverRpcUrl: string
  treasuryConfigured: boolean
  borrowFeeBps: number
  swapFeeBps: number
  stakingConfigured: boolean
  now?: Date
}

export interface MobileConfig {
  apiVersion: number
  cluster: MobileCluster
  commitment: "confirmed"
  minAppVersion: string
  termsVersion: string
  fees: {
    enabled: boolean
    borrowFeeBps: number
    swapFeeBps: number
  }
  features: {
    markets: true
    portfolio: true
    trade: true
    lending: true
    alerts: true
    coingecko: true
    rfqSwaps: true
    staking: boolean
  }
  serverTime: string
}

export function inferMobileCluster(serverRpcUrl: string): MobileCluster {
  try {
    const host = new URL(serverRpcUrl).hostname.toLowerCase()
    if (host.includes("devnet")) return "devnet"
    if (host.includes("testnet")) return "testnet"
  } catch {
    // A malformed URL fails env validation before the route is reachable.
  }
  return "mainnet-beta"
}

export function buildMobileConfig(input: MobileConfigInput): MobileConfig {
  const feesEnabled = input.treasuryConfigured
  return {
    apiVersion: MOBILE_API_VERSION,
    cluster: inferMobileCluster(input.serverRpcUrl),
    commitment: "confirmed",
    minAppVersion: MIN_MOBILE_APP_VERSION,
    termsVersion: TERMS_VERSION,
    fees: {
      enabled: feesEnabled,
      borrowFeeBps: feesEnabled ? input.borrowFeeBps : 0,
      swapFeeBps: feesEnabled ? input.swapFeeBps : 0,
    },
    features: {
      markets: true,
      portfolio: true,
      trade: true,
      lending: true,
      alerts: true,
      coingecko: true,
      rfqSwaps: true,
      staking: input.stakingConfigured,
    },
    serverTime: (input.now ?? new Date()).toISOString(),
  }
}
