// In-memory RPC call counter. One PostHog event per RPC call would cost more
// than the RPC itself, so calls are counted here and flushed as one aggregated
// `rpc_usage` event per route/window via `drain()`. Pure: no posthog import.

import type { EventMap } from "@/lib/analytics/events"

export type RpcSurface = "client" | "server"

export interface RpcMeter {
  record(method: string, route: string): void
  /** One entry per route with calls since the last drain; resets counts. */
  drain(): Array<EventMap["rpc_usage"]>
}

export function createRpcMeter(
  surface: RpcSurface,
  now: () => number = Date.now
): RpcMeter {
  let windowStart = now()
  let counts = new Map<string, Map<string, number>>()

  return {
    record(method, route) {
      let byMethod = counts.get(route)
      if (!byMethod) {
        byMethod = new Map()
        counts.set(route, byMethod)
      }
      byMethod.set(method, (byMethod.get(method) ?? 0) + 1)
    },
    drain() {
      const end = now()
      const window_ms = Math.max(0, end - windowStart)
      const out: Array<EventMap["rpc_usage"]> = []
      for (const [route, byMethod] of counts) {
        const calls_by_method: Record<string, number> = {}
        let total_calls = 0
        for (const [method, n] of byMethod) {
          calls_by_method[method] = n
          total_calls += n
        }
        if (total_calls === 0) continue
        out.push({ surface, route, window_ms, total_calls, calls_by_method })
      }
      counts = new Map()
      windowStart = end
      return out
    },
  }
}

function methodOf(payload: unknown): string | null {
  if (payload === null || typeof payload !== "object") return null
  const method = (payload as { method?: unknown }).method
  return typeof method === "string" && method.length > 0 ? method : null
}

/**
 * Extracts JSON-RPC method names from a request body. Accepts a single or
 * batch payload, either already parsed or as a string / bytes. Never throws;
 * unparseable bodies yield `[]`.
 */
export function methodsFromJsonRpcBody(body: unknown): string[] {
  let parsed = body
  if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
    try {
      parsed = new TextDecoder().decode(body)
    } catch {
      return []
    }
  }
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed)
    } catch {
      return []
    }
  }
  const payloads = Array.isArray(parsed) ? parsed : [parsed]
  const methods: string[] = []
  for (const payload of payloads) {
    const method = methodOf(payload)
    if (method) methods.push(method)
  }
  return methods
}

/**
 * Wraps `fetch` so each JSON-RPC method in the request body is recorded on
 * `meter` under `route()`. The request is passed through to `inner`
 * unchanged. Metering never breaks the request: any error in it is swallowed.
 */
export function meteredFetch(
  meter: RpcMeter,
  route: () => string,
  inner?: typeof fetch
): typeof fetch {
  const metered = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const methods = methodsFromJsonRpcBody(init?.body)
      if (methods.length > 0) {
        const r = route()
        for (const method of methods) meter.record(method, r)
      }
    } catch {
      // Metering is best-effort.
    }
    return (inner ?? globalThis.fetch)(input, init)
  }
  return metered as typeof fetch
}
