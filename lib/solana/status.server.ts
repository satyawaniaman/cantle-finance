import "server-only"

// Network status for the shell (design §3.4, §7): TPS from the most recent
// performance samples, the current slot, and whether the RPC answered.
// Cached in memory per instance for 30 s (plan P7, addendum M3); concurrent
// misses share one in-flight read. Never throws: a failed read is
// `rpcOk: false` with null figures.
//
// `tvlUsd` is Σ pool TVL from the 20 s markets cache (lib/markets), null
// when no market reads. A failed TVL read never fails the status.
import { logWarn } from "@/lib/errors/redact"
import { totalTvlUsd } from "@/lib/markets/registry.server"
import { getServerConnection } from "@/lib/solana/connection.server"

export interface NetworkStatus {
  tps: number | null
  slot: number | null
  tvlUsd: number | null
  rpcOk: boolean
}

export const STATUS_TTL_MS = 30_000

/** Samples averaged for TPS; each covers ~60 s. */
const TPS_SAMPLES = 3

let cached: { at: number; value: NetworkStatus } | null = null
let inFlight: Promise<NetworkStatus> | null = null

async function readTvl(): Promise<number | null> {
  try {
    return await totalTvlUsd()
  } catch (error) {
    logWarn("status", "tvl read failed:", error)
    return null
  }
}

async function readStatus(): Promise<NetworkStatus> {
  const tvl = readTvl()
  try {
    const connection = getServerConnection()
    const [samples, slot] = await Promise.all([
      connection.getRecentPerformanceSamples(TPS_SAMPLES),
      connection.getSlot("confirmed"),
    ])
    let txs = 0
    let secs = 0
    for (const s of samples) {
      txs += s.numTransactions
      secs += s.samplePeriodSecs
    }
    return {
      tps: secs > 0 ? Math.round(txs / secs) : null,
      slot,
      tvlUsd: await tvl,
      rpcOk: true,
    }
  } catch (error) {
    logWarn("status", "network status read failed:", error)
    return { tps: null, slot: null, tvlUsd: await tvl, rpcOk: false }
  }
}

export async function getNetworkStatus(
  now: number = Date.now()
): Promise<NetworkStatus> {
  if (cached && now - cached.at < STATUS_TTL_MS) return cached.value
  inFlight ??= readStatus().then((value) => {
    cached = { at: Date.now(), value }
    inFlight = null
    return value
  })
  return inFlight
}
