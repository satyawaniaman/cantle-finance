import { describe, expect, it } from "bun:test"

import {
  createWithCompliance,
  type ComplianceCtx,
} from "@/lib/compliance/pipeline"
import type { ScreeningResult } from "@/lib/compliance/sanctions"
import { TERMS_VERSION } from "@/lib/compliance/terms"
import { ApiError } from "@/lib/errors/messages"
import { createLimiter } from "@/lib/http/rate-limit"

const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"

function setup(
  screen: () => Promise<ScreeningResult> = async () => "clear",
  issuerPolicies?: Parameters<typeof createWithCompliance>[0]["issuerPolicies"]
) {
  const screened: string[] = []
  const withCompliance = createWithCompliance({
    limiter: createLimiter(() => 1_700_000_040_000),
    screenWallet: async (address) => {
      screened.push(address)
      return screen()
    },
    issuerPolicies,
  })
  return { withCompliance, screened }
}

function req(headers: Record<string, string> = {}, path = "/api/test") {
  return new Request(`http://localhost${path}`, {
    headers: { "x-real-ip": "1.1.1.1", ...headers },
  })
}

async function body(res: Response) {
  return (await res.json()) as { error: string; message: string }
}

const ok = async () => Response.json({ ok: true })

describe("withCompliance: request stage", () => {
  it("passes an allowed request to the handler with its geo policy", async () => {
    const { withCompliance } = setup()
    const seen: { ctx?: ComplianceCtx } = {}
    const route = withCompliance("read", async (_r, ctx) => {
      seen.ctx = ctx
      return ok()
    })
    const res = await route(req({ "x-vercel-ip-country": "US" }))
    expect(res.status).toBe(200)
    expect(seen.ctx?.geo).toBe("allowed")
  })

  it("returns 451 geo_blocked for a blocked country on every kind", async () => {
    const { withCompliance } = setup()
    for (const kind of ["read", "build"] as const) {
      let called = false
      const route = withCompliance(kind, async () => {
        called = true
        return ok()
      })
      const res = await route(req({ "x-vercel-ip-country": "IR" }))
      expect(res.status).toBe(451)
      expect((await body(res)).error).toBe("geo_blocked")
      expect(called).toBe(false)
    }
  })

  it("rate limits per IP before geo, with retry-after", async () => {
    const { withCompliance } = setup()
    const route = withCompliance("build", ok)
    for (let i = 0; i < 20; i++) expect((await route(req())).status).toBe(200)
    const res = await route(req({ "x-vercel-ip-country": "IR" }))
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("60")
    expect((await body(res)).error).toBe("rate_limited")
    // Another IP is unaffected.
    expect((await route(req({ "x-real-ip": "2.2.2.2" }))).status).toBe(200)
  })

  it("counts routes sharing a limit row separately by path", async () => {
    const { withCompliance } = setup()
    const route = withCompliance("build", ok)
    for (let i = 0; i < 20; i++) await route(req({}, "/api/lend/build"))
    expect((await route(req({}, "/api/lend/build"))).status).toBe(429)
    expect((await route(req({}, "/api/swap/build"))).status).toBe(200)
  })

  it("maps an ApiError thrown by the handler to its response", async () => {
    const { withCompliance } = setup()
    const route = withCompliance("read", async () => {
      throw new ApiError("exceeds_limit", 422)
    })
    const res = await route(req())
    expect(res.status).toBe(422)
    expect(await body(res)).toEqual({
      error: "exceeds_limit",
      message: "The amount is above what you can do right now.",
    })
  })
})

describe("withCompliance: checkBuild", () => {
  function buildRoute(
    s: ReturnType<typeof setup>,
    input: {
      termsVersion?: string
      touchesXStock?: boolean
      issuer?: string | null
      action?: "stock_swap" | "lending" | "staking" | "points" | "other"
    } = {}
  ) {
    return s.withCompliance("build", async (_r, ctx) => {
      await ctx.checkBuild({
        owner: OWNER,
        termsVersion: input.termsVersion ?? TERMS_VERSION,
        touchesXStock: input.touchesXStock ?? false,
        issuer: input.issuer,
        action: input.action,
      })
      return ok()
    })
  }

  it("passes and screens the owner", async () => {
    const s = setup()
    expect((await buildRoute(s)(req())).status).toBe(200)
    expect(s.screened).toEqual([OWNER])
  })

  it("returns 428 terms_required before anything else", async () => {
    const s = setup(async () => "flagged")
    const res = await buildRoute(s, {
      termsVersion: "2020-01-01",
      touchesXStock: true,
    })(req({ "x-vercel-ip-country": "US" }))
    expect(res.status).toBe(428)
    expect((await body(res)).error).toBe("terms_required")
    expect(s.screened).toEqual([])
  })

  it("does not refuse a stock action because of issuer geography", async () => {
    const s = setup()
    for (const country of ["US", "CA", "GB", "AU"]) {
      const res = await buildRoute(s, { touchesXStock: true })(
        req({ "x-vercel-ip-country": country })
      )
      expect(res.status).toBe(200)
    }
    expect(s.screened).toEqual([OWNER, OWNER, OWNER, OWNER])
  })

  it("lets a US visitor build a non-stock action", async () => {
    const s = setup()
    const res = await buildRoute(s)(req({ "x-vercel-ip-country": "US" }))
    expect(res.status).toBe(200)
  })

  it("keeps issuer restrictions enforceable when configured", async () => {
    const rule = {
      issuer: "xstocks",
      actions: ["stock_swap"] as const,
      countries: ["US"],
      enabled: true,
      reason: "test",
    }
    const s = setup(async () => "clear", {
      stockSwap: { rules: [rule] },
    })
    const res = await buildRoute(s, {
      touchesXStock: true,
      issuer: "xstocks",
      action: "stock_swap",
    })(req({ "x-vercel-ip-country": "US" }))
    expect(res.status).toBe(451)
    expect((await body(res)).error).toBe("xstock_restricted")
    expect(s.screened).toEqual([])

    const allowed = await buildRoute(s, {
      touchesXStock: true,
      issuer: "xstocks",
      action: "stock_swap",
    })(req({ "x-vercel-ip-country": "DE" }))
    expect(allowed.status).toBe(200)
  })

  it("returns 403 sanctioned for a flagged wallet", async () => {
    const res = await buildRoute(setup(async () => "flagged"))(req())
    expect(res.status).toBe(403)
    expect((await body(res)).error).toBe("sanctioned")
  })

  it("returns 503 screening_unavailable when screening throws", async () => {
    const res = await buildRoute(
      setup(async () => {
        throw new Error("down")
      })
    )(req())
    expect(res.status).toBe(503)
    expect((await body(res)).error).toBe("screening_unavailable")
  })

  it("passes when screening is skipped", async () => {
    const res = await buildRoute(setup(async () => "skipped"))(req())
    expect(res.status).toBe(200)
  })
})

describe("withCompliance: screen", () => {
  it("applies the wallet axis, then screening", async () => {
    const s = setup()
    const route = s.withCompliance(
      "read",
      async (_r, ctx) => {
        await ctx.screen(OWNER)
        return ok()
      },
      { limit: "points_settle" }
    )
    // 5 / min per IP and 6 / hour per wallet: rotate IPs to reach the wallet cap.
    for (let i = 0; i < 6; i++) {
      expect((await route(req({ "x-real-ip": `10.0.0.${i}` }))).status).toBe(
        200
      )
    }
    const res = await route(req({ "x-real-ip": "10.0.0.99" }))
    expect(res.status).toBe(429)
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(60)
    expect(s.screened.length).toBe(6)
  })

  it("returns 403 for a flagged wallet", async () => {
    const s = setup(async () => "flagged")
    const route = s.withCompliance("read", async (_r, ctx) => {
      await ctx.screen(OWNER)
      return ok()
    })
    expect((await route(req())).status).toBe(403)
  })
})
