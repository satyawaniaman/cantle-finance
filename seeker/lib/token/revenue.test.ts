import { describe, expect, test } from "bun:test"

import {
  JUPITER_SWAP_PROGRAM,
  KLEND_PROGRAM,
  TOKEN_PROGRAM,
} from "@/lib/points/programs"
import {
  annualize,
  classifyInflow,
  SQUADS_V4_PROGRAM,
  utcDay,
  type InflowTx,
} from "@/lib/token/revenue"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const TREASURY = "Treasury1111111111111111111111111111111111"
const ATA = "TreasuryUsdcAta11111111111111111111111111"
const USER = "User111111111111111111111111111111111111111"
const USER_ATA = "UserUsdcAta111111111111111111111111111111"
const VAULT_ATA = "TreasuryOtherAta1111111111111111111111111"

function tx(
  programs: string[],
  opts: { extraKeys?: string[]; sourceOwner?: string; source?: string } = {}
): InflowTx {
  const source = opts.source ?? USER_ATA
  return {
    accountKeys: [USER, ATA, source, ...programs, ...(opts.extraKeys ?? [])],
    topLevelPrograms: programs,
    preTokenBalances: [
      { accountIndex: 1, mint: USDC, owner: TREASURY, amount: "0" },
      {
        accountIndex: 2,
        mint: USDC,
        owner: opts.sourceOwner ?? USER,
        amount: "5000",
      },
    ],
    postTokenBalances: [
      { accountIndex: 1, mint: USDC, owner: TREASURY, amount: "2000" },
      {
        accountIndex: 2,
        mint: USDC,
        owner: opts.sourceOwner ?? USER,
        amount: "3000",
      },
    ],
  }
}

describe("classifyInflow", () => {
  test("a borrow-fee inflow counts as origination", () => {
    expect(
      classifyInflow(tx([KLEND_PROGRAM, TOKEN_PROGRAM]), ATA, USDC, TREASURY)
    ).toEqual({
      revenue: true,
      source: "origination",
      amountAtomic: 2000n,
    })
  })
  test("a swap platform fee counts as swap", () => {
    const v = classifyInflow(tx([JUPITER_SWAP_PROGRAM]), ATA, USDC, TREASURY)
    expect(v).toMatchObject({ revenue: true, source: "swap" })
  })
  test("a Squads execute moving USDC into the vault ATA is excluded", () => {
    const v = classifyInflow(
      tx([JUPITER_SWAP_PROGRAM], { extraKeys: [SQUADS_V4_PROGRAM] }),
      ATA,
      USDC,
      TREASURY
    )
    expect(v).toEqual({ revenue: false, reason: "squads" })
  })
  test("an inflow from a treasury-owned source is excluded", () => {
    const v = classifyInflow(
      tx([KLEND_PROGRAM], { sourceOwner: TREASURY, source: VAULT_ATA }),
      ATA,
      USDC,
      TREASURY
    )
    expect(v).toEqual({ revenue: false, reason: "treasury_source" })
  })
  test("a plain transfer with no venue ix is excluded", () => {
    expect(classifyInflow(tx([TOKEN_PROGRAM]), ATA, USDC, TREASURY)).toEqual({
      revenue: false,
      reason: "no_venue_ix",
    })
  })
  test("no inflow is not revenue", () => {
    const t = tx([KLEND_PROGRAM])
    expect(classifyInflow(t, "Elsewhere", USDC, TREASURY)).toEqual({
      revenue: false,
      reason: "no_inflow",
    })
  })
})

describe("helpers", () => {
  test("annualize 30 days to a year", () => {
    expect(annualize(30)).toBe(365)
  })
  test("utcDay", () => {
    expect(utcDay(0)).toBe("1970-01-01")
  })
})
