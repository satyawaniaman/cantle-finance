import { describe, expect, it } from "bun:test"

import {
  CHAINALYSIS_ADDRESS_URL,
  CLEAR_TTL_MS,
  createScreeningCache,
  FLAGGED_TTL_MS,
  parseScreeningResponse,
  screenAddress,
  ScreeningUnavailableError,
} from "@/lib/compliance/sanctions"

const WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"

describe("parseScreeningResponse", () => {
  it("is clear for an empty identifications array", () => {
    expect(parseScreeningResponse(200, { identifications: [] })).toBe("clear")
  })

  it("is flagged for a non-empty array", () => {
    expect(
      parseScreeningResponse(200, {
        identifications: [{ category: "sanctions", name: "SANCTIONS: OFAC" }],
      })
    ).toBe("flagged")
  })

  it("is unavailable for a bad body or status", () => {
    expect(parseScreeningResponse(200, {})).toBe("unavailable")
    expect(parseScreeningResponse(200, null)).toBe("unavailable")
    expect(parseScreeningResponse(200, "ok")).toBe("unavailable")
    expect(parseScreeningResponse(200, { identifications: "none" })).toBe(
      "unavailable"
    )
    expect(parseScreeningResponse(403, { identifications: [] })).toBe(
      "unavailable"
    )
    expect(parseScreeningResponse(500, null)).toBe("unavailable")
  })
})

function fakeFetch(
  respond: () => Response | Promise<Response>,
  calls: { url: string; init?: RequestInit }[] = []
): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    return respond()
  }) as typeof fetch
}

describe("screenAddress", () => {
  it("sends the key header to the address endpoint and returns clear", async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const result = await screenAddress(WALLET, {
      apiKey: "fake-key",
      fetch: fakeFetch(() => Response.json({ identifications: [] }), calls),
      cache: createScreeningCache(),
    })
    expect(result).toBe("clear")
    expect(calls[0].url).toBe(`${CHAINALYSIS_ADDRESS_URL}${WALLET}`)
    const headers = calls[0].init?.headers as Record<string, string>
    expect(headers["X-API-Key"]).toBe("fake-key")
    expect(headers.Accept).toBe("application/json")
  })

  it("returns flagged", async () => {
    const result = await screenAddress(WALLET, {
      apiKey: "k",
      fetch: fakeFetch(() =>
        Response.json({ identifications: [{ category: "sanctions" }] })
      ),
      cache: createScreeningCache(),
    })
    expect(result).toBe("flagged")
  })

  it("fails closed on a non-200, a bad body, a network error, or a timeout", async () => {
    const cases: (() => Response | Promise<Response>)[] = [
      () => new Response("forbidden", { status: 403 }),
      () => new Response("oops", { status: 500 }),
      () => Response.json({ unexpected: true }),
      () => new Response("not json", { status: 200 }),
      () => {
        throw new TypeError("fetch failed")
      },
    ]
    for (const respond of cases) {
      const p = screenAddress(WALLET, {
        apiKey: "k",
        fetch: fakeFetch(respond),
        cache: createScreeningCache(),
      })
      await expect(p).rejects.toBeInstanceOf(ScreeningUnavailableError)
    }

    const hanging = ((_: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("timed out", "TimeoutError"))
        )
      })) as unknown as typeof fetch
    const timedOut = screenAddress(WALLET, {
      apiKey: "k",
      fetch: hanging,
      cache: createScreeningCache(),
      timeoutMs: 20,
    })
    await expect(timedOut).rejects.toBeInstanceOf(ScreeningUnavailableError)
  })

  it("caches results and never caches errors", async () => {
    const cache = createScreeningCache()
    let n = 0
    const counting = fakeFetch(() => {
      n += 1
      return n === 1
        ? new Response("down", { status: 503 })
        : Response.json({ identifications: [] })
    })
    await screenAddress(WALLET, { apiKey: "k", fetch: counting, cache }).catch(
      () => {}
    )
    expect(cache.size()).toBe(0)
    expect(
      await screenAddress(WALLET, { apiKey: "k", fetch: counting, cache })
    ).toBe("clear")
    expect(
      await screenAddress(WALLET, { apiKey: "k", fetch: counting, cache })
    ).toBe("clear")
    expect(n).toBe(2)
  })
})

describe("createScreeningCache", () => {
  it("keeps clear for 6 h and flagged for 24 h", () => {
    let t = 0
    const cache = createScreeningCache(() => t)
    cache.set("clear-wallet", "clear")
    cache.set("flagged-wallet", "flagged")
    t = CLEAR_TTL_MS - 1
    expect(cache.get("clear-wallet")).toBe("clear")
    t = CLEAR_TTL_MS
    expect(cache.get("clear-wallet")).toBeUndefined()
    expect(cache.get("flagged-wallet")).toBe("flagged")
    t = FLAGGED_TTL_MS
    expect(cache.get("flagged-wallet")).toBeUndefined()
  })

  it("evicts the oldest entry past the cap", () => {
    const cache = createScreeningCache(() => 0, 3)
    cache.set("a", "clear")
    cache.set("b", "clear")
    cache.set("c", "clear")
    cache.set("d", "clear")
    expect(cache.size()).toBe(3)
    expect(cache.get("a")).toBeUndefined()
    expect(cache.get("d")).toBe("clear")
  })
})
