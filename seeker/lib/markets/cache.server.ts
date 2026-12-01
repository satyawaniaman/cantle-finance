import "server-only"

// Per-instance TTL caches for the read routes (design §9.5, plan P7,
// addendum M3). In memory only: no route exports `revalidate`, and nothing
// is read at build time. Concurrent misses share one in-flight load; a
// failed load is not cached.
import type { AssetMarket, MarketId } from "@/lib/markets/types"

export const MARKETS_TTL_MS = 20_000

export interface TtlCache<K, V> {
  /** The cached value when fresh, else the in-flight load, else a new `load()`. */
  get(key: K, load: () => Promise<V>): Promise<V>
  /** The cached value when fresh; never loads. */
  peek(key: K): V | undefined
}

export function createTtlCache<K, V>(
  ttlMs: number,
  now: () => number = Date.now
): TtlCache<K, V> {
  const values = new Map<K, { at: number; value: V }>()
  const inFlight = new Map<K, Promise<V>>()
  return {
    get(key, load) {
      const hit = values.get(key)
      if (hit && now() - hit.at < ttlMs) return Promise.resolve(hit.value)
      const pending = inFlight.get(key)
      if (pending) return pending
      const promise = load()
        .then((value) => {
          values.set(key, { at: now(), value })
          return value
        })
        .finally(() => {
          inFlight.delete(key)
        })
      inFlight.set(key, promise)
      return promise
    },
    peek(key) {
      const hit = values.get(key)
      return hit && now() - hit.at < ttlMs ? hit.value : undefined
    },
  }
}

/** `listMarkets` results: 20 s per market per instance. */
export const marketsCache = createTtlCache<MarketId, AssetMarket[]>(
  MARKETS_TTL_MS
)
