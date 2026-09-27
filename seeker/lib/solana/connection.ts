// Client-side web3.js Connection on the browser Helius key, metered.
//
// One Connection for the whole client: a fresh one per call opens its own
// WebSocket and pays the handshake again, inside the window a confirmation has
// to complete in. Every JSON-RPC call through it is counted on the client
// meter under `location.pathname`.
//
// This module never imports `lib/analytics/client`. Flushing the meter into
// `rpc_usage` events (every 60 s and on `visibilitychange → hidden`) is wired
// by the analytics runtime, which reads it via `getClientMeter()`.

import { Connection } from "@solana/web3.js"

import {
  createRpcMeter,
  meteredFetch,
  type RpcMeter,
} from "@/lib/analytics/rpc-meter"
import { clientEnv } from "@/lib/env/client"

let meter: RpcMeter | null = null
let rpcFetch: typeof fetch | null = null
let connection: Connection | null = null

function clientRoute(): string {
  return typeof location !== "undefined" && location.pathname
    ? location.pathname
    : "unknown"
}

/** The client RPC meter (singleton). Drained by the analytics runtime. */
export function getClientMeter(): RpcMeter {
  meter ??= createRpcMeter("client")
  return meter
}

/**
 * The metered fetch used by `getConnection()`. Pass it to direct JSON-RPC
 * calls (e.g. `resolvePriorityFee({ fetch })`) so they are counted too.
 */
export function getClientRpcFetch(): typeof fetch {
  rpcFetch ??= meteredFetch(getClientMeter(), clientRoute)
  return rpcFetch
}

export function getConnection(): Connection {
  connection ??= new Connection(clientEnv.NEXT_PUBLIC_SOLANA_RPC_URL, {
    commitment: "confirmed",
    fetch: getClientRpcFetch(),
  })
  return connection
}
