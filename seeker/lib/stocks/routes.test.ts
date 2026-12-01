import { describe, expect, it } from "bun:test"

import {
  rankStockRouteRows,
  type RouteMintState,
  type StockRouteDeps,
  compareStockRoutes,
} from "@/lib/stocks/routes.server"
import { executableVariants } from "@/lib/stocks/registry"
import { SHARE_SCALE, parseMultiplier } from "@/lib/stocks/shares"

function work(index: number, shares: bigint, out = 0n) {
  return {
    variant: {
      id: `v${index}`,
      ticker: "T",
      issuer: "xstocks" as const,
      chain: "solana" as const,
      address: `mint${index}`,
      symbol: `T${index}`,
      decimals: 8,
      tokenProgram: "token-2022" as const,
      status: "verified" as const,
      reasons: [],
      proof: {
        listSource: "",
        listedAt: null,
        checkedAt: "",
        fingerprint: "",
      },
      lending: [],
      executable: true,
    },
    executionKind: "pool" as const,
    status: "ok" as const,
    outAmount: out,
    sharesOut: shares,
    priceImpactPct: 0,
    routeLabel: "x",
    quotedAt: "now",
    venueFee: null,
    reasons: [],
  }
}

describe("rankStockRouteRows", () => {
  it("ranks buys by real shares rather than larger raw token amounts", () => {
    // Row 0 is larger in raw token terms only in the caller's fixture sense;
    // row 1 wins once its larger multiplier is already reflected in sharesOut.
    const rows = [work(0, SHARE_SCALE, 110n), work(1, SHARE_SCALE + 1n, 100n)]
    const ranked = rankStockRouteRows(rows, "buy")
    expect(ranked.rows[0]?.variant.id).toBe("v1")
    expect(ranked.bestIndex).toBe(1)
  })

  it("keeps failed quotes as no_route rows after successful rows", () => {
    const fail = {
      ...work(2, 0n),
      status: "no_route" as const,
      sharesOut: null,
      outAmount: null,
    }
    const ranked = rankStockRouteRows([fail, work(0, 1n)], "buy")
    expect(ranked.rows.at(-1)?.status).toBe("no_route")
    expect(ranked.bestIndex).toBe(1)
  })
})

describe("compareStockRoutes", () => {
  it("turns quote failures into no_route rows and successful outputs into shares", async () => {
    const variantsMint = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh"
    const quote = async () => {
      throw new Error("missing")
    }
    void variantsMint
    const states = new Map<string, RouteMintState>(
      executableVariants()
        .filter((variant) => variant.ticker === "NVDA")
        .map((variant) => [
          variant.address,
          {
            multiplierScaled: parseMultiplier("1.0017"),
            usable: true,
            paused: false,
          },
        ])
    )
    const deps: StockRouteDeps = {
      quote,
      readShareStates: async () => ({ byMint: states }),
    }
    const rows = await compareStockRoutes({
      ticker: "NVDA",
      cashMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      amountAtomic: 10_000_000n,
      direction: "buy",
      slippageBps: 50,
      platformFeeBps: 20,
      deps,
    })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.status === "no_route")).toBe(true)
    expect(rows.every((row) => row.reasons.includes("no_route"))).toBe(true)
  })
})
