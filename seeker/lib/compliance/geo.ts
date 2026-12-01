// Jurisdiction rules (.kiro/steering/single-app.md, "Compliance"). This is
// the one shared list: proxy.ts and every API route read the policy from
// here. Zero imports, so the proxy bundle stays tiny.

/** Comprehensive US (OFAC) and EU/UK sanctions programmes: the whole app. */
export const FULL_BLOCK_COUNTRIES = [
  "CU",
  "IR",
  "KP",
  "SY",
  "RU",
  "BY",
] as const

/**
 * Occupied Ukrainian regions: ISO 3166-2 subdivision codes without the
 * "UA-" prefix. Crimea, Sevastopol, Donetsk, Luhansk.
 */
export const FULL_BLOCK_UA_REGIONS = ["43", "40", "14", "09"] as const

/**
 * xStocks are not offered to US persons, Canada, the UK, or Australia
 * (Backed's terms). The US territories count as the US (Regulation S).
 */
export const XSTOCK_BLOCK_COUNTRIES = [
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
] as const

export type GeoPolicy = "allowed" | "xstock_restricted" | "blocked"

const FULL_BLOCK = new Set<string>(FULL_BLOCK_COUNTRIES)
const UA_REGIONS = new Set<string>(FULL_BLOCK_UA_REGIONS)
const XSTOCK_BLOCK = new Set<string>(XSTOCK_BLOCK_COUNTRIES)

function normalize(value: string | null): string | null {
  if (value == null) return null
  const v = value.trim().toUpperCase()
  return v === "" ? null : v
}

/**
 * Uppercases and trims both inputs; strips a "UA-" prefix from the region;
 * an empty value counts as missing. A missing country is allowed
 * (localhost, tests, `vercel dev`).
 */
export function geoPolicy(
  country: string | null,
  region: string | null
): GeoPolicy {
  const c = normalize(country)
  if (c == null) return "allowed"
  if (FULL_BLOCK.has(c)) return "blocked"
  if (c === "UA") {
    let r = normalize(region)
    if (r != null && r.startsWith("UA-")) r = r.slice(3)
    if (r != null && UA_REGIONS.has(r)) return "blocked"
    return "allowed"
  }
  if (XSTOCK_BLOCK.has(c)) return "xstock_restricted"
  return "allowed"
}

/** Reads Vercel's `x-vercel-ip-country` and `x-vercel-ip-country-region`. */
export function geoPolicyFromHeaders(headers: Pick<Headers, "get">): GeoPolicy {
  return geoPolicy(
    headers.get("x-vercel-ip-country"),
    headers.get("x-vercel-ip-country-region")
  )
}
