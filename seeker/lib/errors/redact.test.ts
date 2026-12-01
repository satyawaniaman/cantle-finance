import { afterAll, afterEach, describe, expect, it, spyOn } from "bun:test"

import {
  logError,
  logWarn,
  redactSecrets,
  registerSecretStrings,
} from "@/lib/errors/redact"

// Fake values only. None of these is a real key.
const FAKE_KEY = "00000000-fake-0000-key0-000000000000"
const FAKE_HELIUS = `https://mainnet.helius-rpc.com/?api-key=${FAKE_KEY}`

registerSecretStrings([FAKE_HELIUS, undefined, "short"])

describe("redactSecrets", () => {
  it("removes a registered Helius URL from a fetch-error message", () => {
    const message = `FetchError: request to ${FAKE_HELIUS} failed, reason: socket hang up`
    const out = redactSecrets(message)
    expect(out).not.toContain(FAKE_KEY)
    expect(out).not.toContain("helius-rpc.com/?api-key")
    expect(out).toContain("[redacted]")
    expect(out).toContain("socket hang up")
  })

  it("removes the registered query string when quoted on its own", () => {
    const out = redactSecrets(`retrying with api-key=${FAKE_KEY}`)
    expect(out).not.toContain(FAKE_KEY)
  })

  it("redacts an api key echoed in a JSON body", () => {
    const body = JSON.stringify({
      request: { headers: { "X-API-Key": "chainalysis-fake-123456" } },
      authorization: "Bearer fake-bearer-token-987",
    })
    const out = redactSecrets(body)
    expect(out).not.toContain("chainalysis-fake-123456")
    expect(out).not.toContain("fake-bearer-token-987")
    expect(out).toContain('"X-API-Key":"[redacted]"')
  })

  it("redacts a plain header echo", () => {
    const out = redactSecrets(
      "sent X-API-Key: abc123secret and Authorization: Bearer tok_456"
    )
    expect(out).not.toContain("abc123secret")
    expect(out).not.toContain("tok_456")
  })

  it("redacts ?api-key= on an unregistered URL", () => {
    const out = redactSecrets(
      "GET https://rpc.example.com/v1?api-key=unregistered999&x=1 failed"
    )
    expect(out).not.toContain("unregistered999")
    expect(out).toContain("&x=1")
  })

  it("redacts the other secret query names, case-insensitive", () => {
    const out = redactSecrets(
      "https://a.example/?apikey=one1 https://b.example/?API_KEY=two2 https://c.example/?x=1&Token=three3 https://d.example/?key=four4"
    )
    for (const s of ["one1", "two2", "three3", "four4"]) {
      expect(out).not.toContain(s)
    }
  })

  it("truncates to 300 characters", () => {
    const out = redactSecrets("x".repeat(1000))
    expect(out.length).toBe(300)
  })

  it("leaves ordinary text alone", () => {
    expect(redactSecrets("simulation failed: insufficient funds")).toBe(
      "simulation failed: insufficient funds"
    )
  })
})

describe("logWarn / logError", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {})
  const error = spyOn(console, "error").mockImplementation(() => {})

  afterEach(() => {
    warn.mockClear()
    error.mockClear()
  })

  afterAll(() => {
    warn.mockRestore()
    error.mockRestore()
  })

  it("prefixes and redacts every part, including Error objects", () => {
    logWarn("route", "failed", new Error(`request to ${FAKE_HELIUS}`), 42)
    expect(warn).toHaveBeenCalledTimes(1)
    const args = warn.mock.calls[0]
    expect(args[0]).toBe("[route]")
    expect(args[1]).toBe("failed")
    expect(String(args[2])).not.toContain(FAKE_KEY)
    expect(args[3]).toBe(42)
  })

  it("redacts objects through JSON", () => {
    logError("route", { url: FAKE_HELIUS, amount: 5n })
    const out = String(error.mock.calls[0][1])
    expect(out).not.toContain(FAKE_KEY)
    expect(out).toContain('"amount":"5"')
  })
})
