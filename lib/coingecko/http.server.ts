import "server-only"

import { CoinGeckoError } from "@/lib/coingecko/client"
import { ApiError } from "@/lib/errors/messages"
import { logWarn } from "@/lib/errors/redact"

export function cgCacheControl(
  maxAgeSeconds: number,
  options: { personal?: boolean } = {}
): string {
  if (options.personal) {
    return `private, max-age=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 2}`
  }
  return `public, max-age=${maxAgeSeconds}, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 2}`
}

export function rethrowCoinGeckoError(
  err: unknown,
  route: string,
  subject: string,
  options: { notFoundOn404?: boolean } = {}
): never {
  if (err instanceof ApiError) throw err
  if (
    options.notFoundOn404 &&
    err instanceof CoinGeckoError &&
    err.status === 404
  ) {
    throw new ApiError("not_found", 404)
  }
  logWarn("coingecko", `${route} ${subject} failed:`, err)
  throw new ApiError("venue_error", 502)
}
