import "server-only"

import { serverEnv } from "@/lib/env/server"

export type CoinGeckoErrorKind =
  "missing_key" | "timeout" | "network" | "http" | "invalid_response"

export class CoinGeckoError extends Error {
  readonly kind: CoinGeckoErrorKind
  readonly path: string
  readonly status: number | null
  readonly retryAfterSeconds: number | null

  constructor(
    kind: CoinGeckoErrorKind,
    message: string,
    options: {
      path: string
      status?: number | null
      retryAfterSeconds?: number | null
      cause?: unknown
    }
  ) {
    super(message, { cause: options.cause })
    this.name = "CoinGeckoError"
    this.kind = kind
    this.path = options.path
    this.status = options.status ?? null
    this.retryAfterSeconds = options.retryAfterSeconds ?? null
  }
}

export type CgQueryValue = string | number | boolean | null | undefined
export type CgQueryParams = Record<string, CgQueryValue>

export interface CgFetchOptions {
  revalidate: number | false
  timeoutMs?: number
}

const DEFAULT_TIMEOUT_MS = 10_000

function serializeQueryValue(value: string | number | boolean): string {
  return String(value)
}

function retryAfterSeconds(headers: Headers): number | null {
  const raw = headers.get("retry-after")
  if (!raw) return null
  const seconds = Number(raw)
  return Number.isFinite(seconds) ? seconds : null
}

function isTimeoutError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  )
}

export async function cgFetch<T>(
  path: string,
  params: CgQueryParams = {},
  options: CgFetchOptions
): Promise<T> {
  const apiKey = serverEnv.COINGECKO_API_KEY
  if (!apiKey) {
    throw new CoinGeckoError(
      "missing_key",
      "CoinGecko API key is not configured",
      { path }
    )
  }

  const base = serverEnv.COINGECKO_API_BASE_URL.replace(/\/+$/, "")
  const url = new URL(`${base}${path}`)
  for (const key of Object.keys(params).sort()) {
    const value = params[key]
    if (value === null || value === undefined) continue
    url.searchParams.set(key, serializeQueryValue(value))
  }

  let response: Response
  try {
    response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
      ...(options.revalidate === false || options.revalidate === 0
        ? { cache: "no-store" as const }
        : {
            cache: "force-cache" as const,
            next: { revalidate: options.revalidate },
          }),
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
  } catch (error) {
    throw new CoinGeckoError(
      isTimeoutError(error) ? "timeout" : "network",
      `CoinGecko request failed for ${path}`,
      { path, cause: error }
    )
  }

  if (!response.ok) {
    throw new CoinGeckoError(
      "http",
      `CoinGecko HTTP ${response.status} for ${path}`,
      {
        path,
        status: response.status,
        retryAfterSeconds: retryAfterSeconds(response.headers),
      }
    )
  }

  try {
    return (await response.json()) as T
  } catch (error) {
    throw new CoinGeckoError(
      "invalid_response",
      `CoinGecko returned invalid JSON for ${path}`,
      { path, status: response.status, cause: error }
    )
  }
}
