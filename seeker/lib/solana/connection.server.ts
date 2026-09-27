import "server-only"

// Server-side web3.js Connection on the server Helius key, metered.
//
// Route attribution: the meter records every call under the module-level
// current route, which defaults to "server". `withServerMetrics` (or any
// handler) calls `setServerRpcRoute(route)` at the start of an invocation and
// drains the meter at the end. This is deliberately simple: if one instance
// serves overlapping invocations, calls are attributed to whichever route set
// it last. Totals stay exact; only the per-route split is best-effort.

import { Connection } from "@solana/web3.js"

import {
  createRpcMeter,
  meteredFetch,
  type RpcMeter,
} from "@/lib/analytics/rpc-meter"
import { serverEnv } from "@/lib/env/server"

const DEFAULT_ROUTE = "server"

let currentRoute = DEFAULT_ROUTE
let meter: RpcMeter | null = null
let rpcFetch: typeof fetch | null = null
let connection: Connection | null = null

/** Set the route string that subsequent server RPC calls are recorded under. */
export function setServerRpcRoute(route: string | null | undefined): void {
  currentRoute = route || DEFAULT_ROUTE
}

/** The route server RPC calls are currently recorded under. */
export function getServerRpcRoute(): string {
  return currentRoute
}

/** The server RPC meter (singleton). Drained once per invocation. */
export function getServerMeter(): RpcMeter {
  meter ??= createRpcMeter("server")
  return meter
}

/**
 * The metered fetch used by `getServerConnection()`. Pass it to direct
 * JSON-RPC calls (e.g. `resolvePriorityFee({ fetch })`) so they are counted.
 */
export function getServerRpcFetch(): typeof fetch {
  rpcFetch ??= meteredFetch(getServerMeter(), getServerRpcRoute)
  return rpcFetch
}

export function getServerConnection(): Connection {
  connection ??= new Connection(serverEnv.SOLANA_RPC_URL, {
    commitment: "confirmed",
    fetch: getServerRpcFetch(),
  })
  return connection
}
