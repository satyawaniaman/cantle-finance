import "server-only"

// Server half of the mobile JSON-RPC relay. Validation lives in
// lib/mobile/json-rpc.ts; this module owns the secret-bearing upstream URL,
// the upstream timeout, and the stricter mutation/simulation rate bucket.
import { serverEnv } from "@/lib/env/server"
import { ApiError } from "@/lib/errors/messages"
import { logWarn, registerSecretStrings } from "@/lib/errors/redact"
import { clientIpKey, createLimiter } from "@/lib/http/rate-limit"
import {
  redactMobileRpcErrors,
  type ValidatedMobileRpcRequest,
} from "@/lib/mobile/json-rpc"
import { rpcUrlSecretCandidates } from "@/lib/mobile/redact"
import { getServerRpcFetch } from "@/lib/solana/connection.server"

const UPSTREAM_TIMEOUT_MS = 10_000
const UPSTREAM_MAX_RESPONSE_BYTES = 4 * 1024 * 1024
const mutationLimiter = createLimiter()

// Central env registration covers the whole RPC URL and its query string;
// these candidates cover a bare credential echoed without that context.
registerSecretStrings(rpcUrlSecretCandidates(serverEnv.SOLANA_RPC_URL))

/**
 * The compliance wrapper applies the ordinary read bucket before the body is
 * parsed. Once parsed, each send/simulate entry also consumes the smaller
 * build bucket so the two expensive methods cannot hide behind read traffic.
 */
export function enforceMobileRpcMutationLimit(
  headers: Headers,
  requests: readonly ValidatedMobileRpcRequest[]
): void {
  const expensive = requests.filter(
    (request) =>
      request.method === "sendTransaction" ||
      request.method === "simulateTransaction"
  )
  if (expensive.length === 0) return

  const ip = clientIpKey(headers)
  for (let i = 0; i < expensive.length; i += 1) {
    const hit = mutationLimiter.hit("build", { ip }, "api/rpc:mutating")
    if (!hit.ok) {
      throw new ApiError("rate_limited", 429, undefined, {
        "retry-after": String(hit.retryAfterSeconds),
      })
    }
  }
}

async function readLimitedText(response: Response): Promise<string> {
  const declared = response.headers.get("content-length")
  if (declared !== null && Number(declared) > UPSTREAM_MAX_RESPONSE_BYTES) {
    throw new Error("upstream RPC response exceeds the mobile relay cap")
  }
  if (!response.body) {
    const text = await response.text()
    if (
      new TextEncoder().encode(text).byteLength > UPSTREAM_MAX_RESPONSE_BYTES
    ) {
      throw new Error("upstream RPC response exceeds the mobile relay cap")
    }
    return text
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > UPSTREAM_MAX_RESPONSE_BYTES) {
      await reader.cancel().catch(() => {})
      throw new Error("upstream RPC response exceeds the mobile relay cap")
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

/**
 * Posts the exact validated JSON-RPC payload to the server RPC URL. No
 * request headers are forwarded upstream, and non-200 upstream responses are
 * collapsed into Cantle's fixed `rpc_unavailable` error rather than leaking
 * infrastructure text. JSON-RPC errors returned with HTTP 200 pass through
 * after secret redaction: they are part of the relay contract.
 */
export async function relayMobileRpc(payload: unknown): Promise<unknown> {
  let upstream: Response
  try {
    upstream = await getServerRpcFetch()(serverEnv.SOLANA_RPC_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  } catch (err) {
    logWarn("mobile/rpc", "upstream RPC request failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }

  if (!upstream.ok) {
    logWarn("mobile/rpc", "upstream RPC HTTP status", upstream.status)
    throw new ApiError("rpc_unavailable", 503)
  }

  let text: string
  try {
    text = await readLimitedText(upstream)
  } catch (err) {
    logWarn("mobile/rpc", "upstream RPC response read failed:", err)
    throw new ApiError("rpc_unavailable", 503)
  }

  try {
    return redactMobileRpcErrors(JSON.parse(text) as unknown)
  } catch {
    logWarn("mobile/rpc", "upstream RPC returned non-JSON with HTTP 200")
    throw new ApiError("rpc_unavailable", 503)
  }
}
