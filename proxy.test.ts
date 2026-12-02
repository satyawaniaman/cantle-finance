import { describe, expect, test } from "bun:test"

// Loading next/server patches the global console methods for Next's
// request-scoped storage, which then throws in every later test file that
// logs (bun runs all files in one process). Keep the originals and put them
// back once the Next modules are loaded; these tests don't need the patch.
const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug"] as const
const originalConsole = CONSOLE_METHODS.map((m) => [m, console[m]] as const)

const { unstable_doesMiddlewareMatch } =
  await import("next/experimental/testing/server")
const { NextRequest } = await import("next/server")
const { config, proxy } = await import("./proxy")

for (const [m, fn] of originalConsole) console[m] = fn

type NextRequest = InstanceType<typeof NextRequest>

function request(
  url: string,
  host: string,
  geo: Record<string, string> = {}
): NextRequest {
  return new NextRequest(url, { headers: { host, ...geo } })
}

describe("proxy host redirects", () => {
  test.each([
    "www.cantlefinance.xyz",
    "app.cantlefinance.xyz",
    "waitlist.cantlefinance.xyz",
  ])("%s 308-redirects to the apex keeping path and query", (host) => {
    const res = proxy(request(`https://${host}/pools?x=1&y=two`, host))
    expect(res.status).toBe(308)
    expect(res.headers.get("location")).toBe(
      "https://cantlefinance.xyz/pools?x=1&y=two"
    )
  })

  test("a redirect host with a port and mixed case still redirects", () => {
    const res = proxy(
      request("http://localhost:3000/rewards", "App.CantleFinance.xyz:3000")
    )
    expect(res.status).toBe(308)
    expect(res.headers.get("location")).toBe(
      "https://cantlefinance.xyz/rewards"
    )
  })

  test("the redirect runs before the geo check", () => {
    const res = proxy(
      request("https://www.cantlefinance.xyz/", "www.cantlefinance.xyz", {
        "x-vercel-ip-country": "IR",
      })
    )
    expect(res.status).toBe(308)
  })
})

describe("proxy geo block", () => {
  test("IR gets the 451 restricted page", async () => {
    const res = proxy(
      request("https://cantlefinance.xyz/", "cantlefinance.xyz", {
        "x-vercel-ip-country": "IR",
      })
    )
    expect(res.status).toBe(451)
    expect(res.headers.get("content-type")).toContain("text/html")
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.text()).toContain("Cantle isn't available in your region")
  })

  test("an occupied UA region gets 451", () => {
    const res = proxy(
      request("https://cantlefinance.xyz/docs", "cantlefinance.xyz", {
        "x-vercel-ip-country": "UA",
        "x-vercel-ip-country-region": "43",
      })
    )
    expect(res.status).toBe(451)
  })

  test("an xStock-restricted country passes the proxy", () => {
    const res = proxy(
      request("https://cantlefinance.xyz/", "cantlefinance.xyz", {
        "x-vercel-ip-country": "US",
      })
    )
    expect(res.status).toBe(200)
    expect(res.headers.get("x-middleware-next")).toBe("1")
  })
})

describe("proxy stock ticker 404", () => {
  test("an unknown stock ticker rewrites to the real not-found route", () => {
    const res = proxy(
      request(
        "https://cantlefinance.xyz/stocks/NOTAREALTICKER",
        "cantlefinance.xyz"
      )
    )
    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "https://cantlefinance.xyz/_not-found"
    )
  })

  test("a registry stock ticker passes through", () => {
    const res = proxy(
      request("https://cantlefinance.xyz/stocks/NVDA", "cantlefinance.xyz")
    )
    expect(res.headers.get("x-middleware-next")).toBe("1")
    expect(res.headers.get("x-middleware-rewrite")).toBeNull()
  })
})

describe("proxy pass-through", () => {
  test.each([
    "cantlefinance.xyz",
    "localhost:3000",
    "cantle-git-foundation.vercel.app",
  ])("%s passes through", (host) => {
    const res = proxy(request(`https://${host}/pools?x=1`, host))
    expect(res.status).toBe(200)
    expect(res.headers.get("x-middleware-next")).toBe("1")
    expect(res.headers.get("location")).toBeNull()
  })
})

describe("proxy matcher", () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url })

  test("runs on pages, including dotted route paths", () => {
    expect(matches("/")).toBe(true)
    expect(matches("/pools")).toBe(true)
    expect(matches("/blog/v1.2")).toBe(true)
  })

  test("skips /ingest and /api", () => {
    expect(matches("/ingest")).toBe(false)
    expect(matches("/ingest/decide")).toBe(false)
    expect(matches("/api")).toBe(false)
    expect(matches("/api/markets")).toBe(false)
  })

  test("does not skip paths that only share the ingest or api prefix", () => {
    expect(matches("/ingestion")).toBe(true)
    expect(matches("/apis")).toBe(true)
  })

  test("skips Next internals and known static files", () => {
    expect(matches("/_next/static/chunk.js")).toBe(false)
    expect(matches("/_next/image")).toBe(false)
    expect(matches("/logos/tslax.png")).toBe(false)
    expect(matches("/brand/cantle-mark.svg")).toBe(false)
    expect(matches("/robots.txt")).toBe(false)
    expect(matches("/sitemap.xml")).toBe(false)
    expect(matches("/favicon.ico")).toBe(false)
  })
})
