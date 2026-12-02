// Sanctions screening: the pure half (design §16.3, plan P2). Response
// parsing and the result cache live here so the fail-closed rules are
// tested; lib/compliance/sanctions.server.ts does the fetch.

export type ScreeningResult = "clear" | "flagged" | "skipped"

/** Chainalysis failed, timed out, or answered in an unexpected shape. */
export class ScreeningUnavailableError extends Error {
  constructor(reason: string) {
    super(`sanctions screening unavailable: ${reason}`)
    this.name = "ScreeningUnavailableError"
  }
}

/**
 * 200 with `identifications: []` → clear; a non-empty array → flagged.
 * Any other status, or a body without an `identifications` array, is
 * `unavailable`: the caller fails closed.
 */
export function parseScreeningResponse(
  status: number,
  body: unknown
): "clear" | "flagged" | "unavailable" {
  if (status !== 200) return "unavailable"
  if (typeof body !== "object" || body === null) return "unavailable"
  const ids = (body as { identifications?: unknown }).identifications
  if (!Array.isArray(ids)) return "unavailable"
  return ids.length === 0 ? "clear" : "flagged"
}

export const CHAINALYSIS_ADDRESS_URL =
  "https://public.chainalysis.com/api/v1/address/"
export const SCREENING_TIMEOUT_MS = 3000

/**
 * One screening call with an injected fetch and cache. Returns clear or
 * flagged (cached), or throws `ScreeningUnavailableError` for any status
 * other than 200, a timeout, a network error, or an unexpected body. Never
 * reads env: the server wrapper passes the key.
 */
export async function screenAddress(
  address: string,
  deps: {
    apiKey: string
    fetch: typeof fetch
    cache: ScreeningCache
    timeoutMs?: number
  }
): Promise<"clear" | "flagged"> {
  const cached = deps.cache.get(address)
  if (cached) return cached

  let status: number
  let body: unknown
  try {
    const res = await deps.fetch(
      `${CHAINALYSIS_ADDRESS_URL}${encodeURIComponent(address)}`,
      {
        method: "GET",
        headers: { "X-API-Key": deps.apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(deps.timeoutMs ?? SCREENING_TIMEOUT_MS),
      }
    )
    status = res.status
    body = res.ok ? await res.json() : null
  } catch (err) {
    throw new ScreeningUnavailableError(String(err))
  }

  const result = parseScreeningResponse(status, body)
  if (result === "unavailable") {
    throw new ScreeningUnavailableError(`status ${status}`)
  }
  deps.cache.set(address, result)
  return result
}

export const CLEAR_TTL_MS = 6 * 60 * 60 * 1000
export const FLAGGED_TTL_MS = 24 * 60 * 60 * 1000
export const MAX_SCREENING_ENTRIES = 5_000

export interface ScreeningCache {
  get(address: string): "clear" | "flagged" | undefined
  set(address: string, result: "clear" | "flagged"): void
  size(): number
}

/**
 * Per-instance cache: clear results for 6 h, flagged for 24 h, at most 5,000
 * entries with insertion-order eviction. Errors are never cached.
 */
export function createScreeningCache(
  now: () => number = Date.now,
  max: number = MAX_SCREENING_ENTRIES
): ScreeningCache {
  const entries = new Map<
    string,
    { result: "clear" | "flagged"; expiresAt: number }
  >()
  return {
    get(address) {
      const entry = entries.get(address)
      if (!entry) return undefined
      if (now() >= entry.expiresAt) {
        entries.delete(address)
        return undefined
      }
      return entry.result
    },
    set(address, result) {
      entries.delete(address)
      while (entries.size >= max) {
        const oldest = entries.keys().next().value
        if (oldest === undefined) break
        entries.delete(oldest)
      }
      const ttl = result === "clear" ? CLEAR_TTL_MS : FLAGGED_TTL_MS
      entries.set(address, { result, expiresAt: now() + ttl })
    },
    size() {
      return entries.size
    },
  }
}
