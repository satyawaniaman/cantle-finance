import { describe, expect, test } from "bun:test"

import {
  STOCK_SWAP_ISSUER_POLICY,
  issuerActionAllowed,
  issuerRestrictionFor,
} from "./issuer-policy"
import {
  FULL_BLOCK_COUNTRIES,
  FULL_BLOCK_UA_REGIONS,
  geoPolicy,
  geoPolicyFromHeaders,
} from "./geo"

describe("geoPolicy", () => {
  test.each([...FULL_BLOCK_COUNTRIES])("%s is blocked", (country) => {
    expect(geoPolicy(country, null)).toBe("blocked")
  })

  test("the lists match the whole-app sanctions policy", () => {
    expect([...FULL_BLOCK_COUNTRIES]).toEqual([
      "CU",
      "IR",
      "KP",
      "SY",
      "RU",
      "BY",
    ])
    expect([...FULL_BLOCK_UA_REGIONS]).toEqual(["43", "40", "14", "09"])
  })

  test.each([...FULL_BLOCK_UA_REGIONS])(
    "UA region %s is blocked with and without the UA- prefix",
    (region) => {
      expect(geoPolicy("UA", region)).toBe("blocked")
      expect(geoPolicy("UA", `UA-${region}`)).toBe("blocked")
      expect(geoPolicy("ua", `ua-${region}`)).toBe("blocked")
    }
  )

  test("UA-43 and 43 give the same answer", () => {
    expect(geoPolicy("UA", "UA-43")).toBe(geoPolicy("UA", "43"))
  })

  test("other UA regions and UA without a region are allowed", () => {
    expect(geoPolicy("UA", "30")).toBe("allowed")
    expect(geoPolicy("UA", "UA-30")).toBe("allowed")
    expect(geoPolicy("UA", null)).toBe("allowed")
    expect(geoPolicy("UA", "")).toBe("allowed")
  })

  test("a blocked region code outside UA does not block", () => {
    expect(geoPolicy("DE", "43")).toBe("allowed")
  })

  test("stock issuer geography is not country-blocked", () => {
    for (const country of ["US", "CA", "GB", "AU", "PR", "GU", "VI"]) {
      expect(geoPolicy(country, null)).toBe("allowed")
    }
  })

  test("lowercase and whitespace are normalised", () => {
    expect(geoPolicy("ir", null)).toBe("blocked")
    expect(geoPolicy("  ru ", null)).toBe("blocked")
    expect(geoPolicy(" Ua ", " ua-09 ")).toBe("blocked")
  })

  test("missing or empty country is allowed", () => {
    expect(geoPolicy(null, null)).toBe("allowed")
    expect(geoPolicy("", null)).toBe("allowed")
    expect(geoPolicy("   ", "43")).toBe("allowed")
  })

  test("an ordinary country is allowed", () => {
    expect(geoPolicy("DE", null)).toBe("allowed")
    expect(geoPolicy("SG", "01")).toBe("allowed")
  })
})

describe("geoPolicyFromHeaders", () => {
  test("reads the Vercel headers", () => {
    expect(
      geoPolicyFromHeaders(new Headers({ "x-vercel-ip-country": "KP" }))
    ).toBe("blocked")
    expect(
      geoPolicyFromHeaders(
        new Headers({
          "x-vercel-ip-country": "UA",
          "x-vercel-ip-country-region": "14",
        })
      )
    ).toBe("blocked")
    expect(
      geoPolicyFromHeaders(new Headers({ "x-vercel-ip-country": "CA" }))
    ).toBe("allowed")
    expect(
      geoPolicyFromHeaders(new Headers({ "x-vercel-ip-country": "FR" }))
    ).toBe("allowed")
  })

  test("missing headers are allowed", () => {
    expect(geoPolicyFromHeaders(new Headers())).toBe("allowed")
  })
})

describe("issuer policy", () => {
  test("the launch stock-swap restriction set is empty", () => {
    expect(STOCK_SWAP_ISSUER_POLICY.rules).toEqual([])
    expect(
      issuerActionAllowed(STOCK_SWAP_ISSUER_POLICY, {
        issuer: "xstocks",
        action: "stock_swap",
        country: "US",
      })
    ).toBe(true)
  })

  test("the matcher keeps restrictions configurable for a future policy", () => {
    const rule = {
      issuer: "xstocks",
      actions: ["stock_swap"] as const,
      countries: ["US"],
      enabled: true,
      reason: "test",
    }
    const policy = { rules: [rule] }
    expect(
      issuerRestrictionFor(policy, {
        issuer: "xstocks",
        action: "stock_swap",
        country: "us",
      })
    ).toBe(rule)
    expect(
      issuerRestrictionFor(policy, {
        issuer: "ondo",
        action: "stock_swap",
        country: "US",
      })
    ).toBeNull()
    expect(
      issuerRestrictionFor(policy, {
        issuer: "xstocks",
        action: "stock_swap",
        country: null,
      })
    ).toBeNull()
    expect(
      issuerRestrictionFor(
        { rules: [{ ...rule, enabled: false }] },
        { issuer: "xstocks", action: "stock_swap", country: "US" }
      )
    ).toBeNull()
  })
})
