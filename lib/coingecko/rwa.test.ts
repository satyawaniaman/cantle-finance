import { describe, expect, it } from "bun:test"

import {
  mapTickersToRwaIds,
  RWA_ID_OVERRIDES,
  type RwaRegistryAsset,
} from "@/lib/coingecko/rwa"
import type { CgRwaAssetType, CgRwaListItem } from "@/lib/coingecko/upstream"

function row(
  id: string,
  symbol: string,
  name: string,
  assetType: CgRwaAssetType
): CgRwaListItem {
  return { id, symbol, name, asset_type: assetType }
}

function asset(
  ticker: string,
  name: string,
  kind: RwaRegistryAsset["kind"] = "stock"
): RwaRegistryAsset {
  return { ticker, name, kind }
}

describe("mapTickersToRwaIds", () => {
  it("matches exact symbols case-insensitively", () => {
    const result = mapTickersToRwaIds(
      [asset("AAPL", "Apple Inc")],
      [row("apple", "aapl", "Apple", "stock")]
    )
    expect(result.byTicker.AAPL).toBe("apple")
    expect(result.entries[0]?.matchMethod).toBe("symbol")
    expect(result.unmatchedTickers).toEqual([])
  })

  it("uses asset type compatibility to disambiguate repeated symbols", () => {
    const result = mapTickersToRwaIds(
      [asset("BZ", "KANZHUN LIMITED American Depositary Shares")],
      [
        row("crude-oil", "bz", "Crude Oil", "commodity"),
        row("kanzhun", "bz", "Kanzhun", "stock"),
      ]
    )
    expect(result.byTicker.BZ).toBe("kanzhun")
  })

  it("matches dotted tickers exactly without substring matching", () => {
    const result = mapTickersToRwaIds(
      [asset("BRK.B", "Berkshire Hathaway Inc Class B")],
      [
        row("rbrk", "rbrk", "RBRK Asset", "stock"),
        row("berkshire-hathaway", "brk.b", "Berkshire Hathaway", "stock"),
        row("brkr", "brkr", "BRKR Asset", "stock"),
      ]
    )
    expect(result.byTicker["BRK.B"]).toBe("berkshire-hathaway")
  })

  it("lets commodity registry entries match tokenized commodity ETFs", () => {
    const result = mapTickersToRwaIds(
      [asset("GLD", "SPDR Gold Trust", "commodity")],
      [row("spdr-gold-shares", "gld", "SPDR Gold Shares", "etf")]
    )
    expect(result.byTicker.GLD).toBe("spdr-gold-shares")
  })

  it("matches an exact normalized name when symbols differ", () => {
    const result = mapTickersToRwaIds(
      [asset("ACME", "Acme Holdings Inc")],
      [row("acme", "xacme", "Acme", "stock")]
    )
    expect(result.byTicker.ACME).toBe("acme")
    expect(result.entries[0]?.matchMethod).toBe("name")
  })

  it("checked-in overrides win over every other match", () => {
    const result = mapTickersToRwaIds(
      [asset("XIAO", "Xiaomi Corp")],
      [
        row("wrong-xiao", "xiao", "Wrong Xiao", "stock"),
        row("xiaomi", "1810.hk", "Xiaomi", "stock"),
      ],
      RWA_ID_OVERRIDES
    )
    expect(result.byTicker.XIAO).toBe("xiaomi")
    expect(result.entries[0]?.matchMethod).toBe("override")
  })

  it("does not fuzzy-match preferred-share names to common equity", () => {
    const result = mapTickersToRwaIds(
      [
        asset(
          "CHAD",
          "DeFi Development Corp Variable Rate Series C Perpetual Preferred Stock"
        ),
      ],
      [row("defi-development-corp", "dfdv", "DeFi Development Corp", "stock")]
    )
    expect(result.byTicker.CHAD).toBeNull()
    expect(result.unmatchedTickers).toEqual(["CHAD"])
  })

  it("does not choose between ambiguous exact normalized names", () => {
    const result = mapTickersToRwaIds(
      [asset("XYZ", "Example Corp")],
      [
        row("example-a", "exa", "Example", "stock"),
        row("example-b", "exb", "Example Inc", "stock"),
      ]
    )
    expect(result.byTicker.XYZ).toBeNull()
    expect(result.entries[0]?.matchMethod).toBe("unmatched")
  })
})
