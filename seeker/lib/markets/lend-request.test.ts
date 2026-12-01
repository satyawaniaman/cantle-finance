import { describe, expect, it } from "bun:test"

import {
  registeredLegAsset,
  resolveRequestAssets,
  touchesXStock,
} from "@/lib/markets/lend-request"
import type { BuildRequest } from "@/lib/markets/types"

const TSLAX_RESERVE =
  "kamino-xstocks:5iTiczqgUegqA3PpoNpotizMbY9n1sRWr3oL6igKvWuf"
const XS_USDC = "kamino-xstocks:97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E"
const MAIN_SOL = "kamino-main:d4A2prbA2whesmvHaL88BH6Ewn5N4bTSU2Ze8P6Bc4Q"
const EARN_USDC = "jupiter-lend:9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D"
const OWNER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"

function req(partial: Partial<BuildRequest>): BuildRequest {
  return {
    owner: OWNER,
    marketId: "kamino-main",
    primary: {
      action: "deposit",
      assetId: MAIN_SOL,
      amountAtomic: 1n,
      max: false,
    },
    ...partial,
  }
}

describe("registeredLegAsset", () => {
  it("resolves Kamino reserves, vaults and Earn tokens", () => {
    expect(registeredLegAsset("kamino-main", MAIN_SOL)?.kind).toBe("kamino")
    expect(registeredLegAsset("jupiter-lend", "jupiter-lend:77")?.kind).toBe(
      "vault"
    )
    expect(registeredLegAsset("jupiter-lend", EARN_USDC)?.kind).toBe("earn")
  })

  it("refuses unregistered reserves, unknown vaults and the wrong market", () => {
    expect(
      registeredLegAsset(
        "kamino-main",
        "kamino-main:11111111111111111111111111111111"
      )
    ).toBeNull()
    expect(registeredLegAsset("jupiter-lend", "jupiter-lend:999")).toBeNull()
    expect(registeredLegAsset("kamino-main", TSLAX_RESERVE)).toBeNull()
  })
})

describe("resolveRequestAssets and touchesXStock", () => {
  it("flags every leg on the xStocks market and xStock vaults", () => {
    const x = req({
      marketId: "kamino-xstocks",
      primary: {
        action: "deposit",
        assetId: XS_USDC,
        amountAtomic: 1n,
        max: false,
      },
    })
    const assets = resolveRequestAssets(x)
    expect(assets).not.toBeNull()
    expect(touchesXStock(x.marketId, assets!)).toBe(true)

    const v = req({
      marketId: "jupiter-lend",
      primary: {
        action: "borrow",
        assetId: "jupiter-lend:78",
        amountAtomic: 1n,
        max: false,
      },
    })
    expect(touchesXStock(v.marketId, resolveRequestAssets(v)!)).toBe(true)

    const main = req({})
    expect(touchesXStock(main.marketId, resolveRequestAssets(main)!)).toBe(
      false
    )
  })

  it("refuses an Earn borrow and a pair across two vaults", () => {
    expect(
      resolveRequestAssets(
        req({
          marketId: "jupiter-lend",
          primary: {
            action: "borrow",
            assetId: EARN_USDC,
            amountAtomic: 1n,
            max: false,
          },
        })
      )
    ).toBeNull()
    expect(
      resolveRequestAssets(
        req({
          marketId: "jupiter-lend",
          primary: {
            action: "deposit",
            assetId: "jupiter-lend:77",
            amountAtomic: 1n,
            max: false,
          },
          secondary: {
            action: "borrow",
            assetId: "jupiter-lend:78",
            amountAtomic: 1n,
            max: false,
          },
        })
      )
    ).toBeNull()
  })
})
