import { describe, expect, test } from "bun:test"

import {
  FULL_BLOCK_COUNTRIES,
  FULL_BLOCK_UA_REGIONS,
  XSTOCK_BLOCK_COUNTRIES,
  geoPolicy,
  geoPolicyFromHeaders,
} from "./geo"

describe("geoPolicy", () => {
  test.each([...FULL_BLOCK_COUNTRIES])("%s is blocked", (country) => {
    expect(geoPolicy(country, null)).toBe("blocked")
  })

  test.each([...XSTOCK_BLOCK_COUNTRIES])(
    "%s is xstock_restricted",
    (country) => {
      expect(geoPolicy(country, null)).toBe("xstock_restricted")
    }
  )

  test("the lists match the steering", () => {
    expect([...FULL_BLOCK_COUNTRIES]).toEqual([
      "CU",
      "IR",
      "KP",
      "SY",
      "RU",
      "BY",
    ])
    expect([...FULL_BLOCK_UA_REGIONS]).toEqual(["43", "40", "14", "09"])
    expect([...XSTOCK_BLOCK_COUNTRIES]).toEqual([
      "US",
      "CA",
      "GB",
      "AU",
      "PR",
      "GU",
      "VI",
      "AS",
      "MP",
      "UM",
    ])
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

  test("lowercase and whitespace are normalised", () => {
    expect(geoPolicy("ir", null)).toBe("blocked")
    expect(geoPolicy("  ru ", null)).toBe("blocked")
    expect(geoPolicy(" us", null)).toBe("xstock_restricted")
    expect(geoPolicy("gb\n", null)).toBe("xstock_restricted")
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
    ).toBe("xstock_restricted")
    expect(
      geoPolicyFromHeaders(new Headers({ "x-vercel-ip-country": "FR" }))
    ).toBe("allowed")
  })

  test("missing headers are allowed", () => {
    expect(geoPolicyFromHeaders(new Headers())).toBe("allowed")
  })
})
