// Metered kit RPC factories, one per kit major.
//
// - `createMeteredRpcV5`: app-level `@solana/kit` 5.x (lend-read, Privy).
// - `createMeteredRpcV2`: the `@solana/kit-v2` alias (kit 2.3.0), whose types
//   line up with klend-sdk's nested kit. This file and `lib/kamino/sdk.ts` are
//   the only modules allowed to import `@solana/kit-v2`.
//
// Both wrap `createDefaultRpcTransport({ url })` in a transport that records
// each JSON-RPC method on the meter under `route()` before delegating, then
// build the RPC with `createSolanaRpcFromTransport`. The wrapper sits outside
// the default transport's same-tick coalescing, so identical calls coalesced
// into one request are still counted per call (a slight overcount, never an
// undercount).

import {
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  type Rpc,
  type RpcTransport,
  type SolanaRpcApi,
} from "@solana/kit"
import {
  createDefaultRpcTransport as createDefaultRpcTransportV2,
  createSolanaRpcFromTransport as createSolanaRpcFromTransportV2,
  type Rpc as RpcV2,
  type RpcTransport as RpcTransportV2,
  type SolanaRpcApi as SolanaRpcApiV2,
} from "@solana/kit-v2"

import {
  methodsFromJsonRpcBody,
  type RpcMeter,
} from "@/lib/analytics/rpc-meter"

type TransportConfig = Parameters<RpcTransport>[0]

// Metering is best-effort: it never throws into the request path.
function record(meter: RpcMeter, route: () => string, payload: unknown) {
  try {
    const methods = methodsFromJsonRpcBody(payload)
    if (methods.length === 0) return
    const r = route()
    for (const method of methods) meter.record(method, r)
  } catch {
    // ignore
  }
}

export function createMeteredRpcV5(
  url: string,
  meter: RpcMeter,
  route: () => string
): Rpc<SolanaRpcApi> {
  const inner = createDefaultRpcTransport({ url })
  const transport: RpcTransport = <TResponse>(config: TransportConfig) => {
    record(meter, route, config.payload)
    return inner<TResponse>(config)
  }
  return createSolanaRpcFromTransport(transport)
}

export function createMeteredRpcV2(
  url: string,
  meter: RpcMeter,
  route: () => string
): RpcV2<SolanaRpcApiV2> {
  const inner = createDefaultRpcTransportV2({ url })
  const transport: RpcTransportV2 = <TResponse>(
    config: Parameters<RpcTransportV2>[0]
  ) => {
    record(meter, route, config.payload)
    return inner<TResponse>(config)
  }
  return createSolanaRpcFromTransportV2(transport)
}
