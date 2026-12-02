import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, test } from "bun:test"

import {
  classifyTx,
  filterRestrictedLegs,
  type ParsedTx,
  type TokenBalance,
  type VenueAccounts,
} from "@/lib/points/classify"
import {
  anchorDiscriminator,
  ATA_PROGRAM,
  COMPUTE_BUDGET_PROGRAM_ID,
  JUPITER_EARN_ACTIONS,
  JUPITER_EARN_PROGRAM,
  JUPITER_OPERATE,
  JUPITER_SWAP_PROGRAM,
  JUPITER_VAULT_COMPANIONS,
  JUPITER_VAULTS_PROGRAM,
  KAMINO_ACTIONS,
  KLEND_PROGRAM,
  SYSTEM_PROGRAM,
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  VENUE_PROGRAMS,
} from "@/lib/points/programs"

// Addresses are labels: classify compares strings and never decodes them.
const W = "Wallet1111111111111111111111111111111111111"
const OTHER = "Other11111111111111111111111111111111111111"
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const WSOL = "So11111111111111111111111111111111111111112"
const TSLAX = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"
const OBL = "Obligation111111111111111111111111111111111"
const FOREIGN_OBL = "ForeignObligation11111111111111111111111111"
const R_USDC = "ReserveUsdc1111111111111111111111111111111"
const R_SOL = "ReserveSol11111111111111111111111111111111"
const R_TSLA = "ReserveTsla1111111111111111111111111111111"
const V_USDC = "VaultUsdc11111111111111111111111111111111"
const V_SOL = "VaultSol111111111111111111111111111111111"
const V_TSLA = "VaultTsla11111111111111111111111111111111"
const W_USDC = "WalletUsdcAta1111111111111111111111111111"
const W_TSLA = "WalletTslaAta1111111111111111111111111111"
const W_WSOL = "WalletWsolAta1111111111111111111111111111"
const FEE_USDC = "TreasuryUsdcAta11111111111111111111111111"
const FEE_SOL = "TreasurySolAta111111111111111111111111111"
const AUTH = "LiquidityAuthority111111111111111111111111"
const AUTH_USDC = "AuthUsdc111111111111111111111111111111111"
const AUTH_TSLA = "AuthTsla111111111111111111111111111111111"
const POS77 = "Position7711111111111111111111111111111111"
const POS78 = "Position7811111111111111111111111111111111"
const JLUSDC = "9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D"
const NOW = 2_000_000_000

const disc = (name: string) => [
  ...Buffer.from(anchorDiscriminator(name), "hex"),
]
const DEPOSIT = disc("deposit_reserve_liquidity_and_obligation_collateral_v2")
const BORROW = disc("borrow_obligation_liquidity_v2")
const REPAY = disc("repay_obligation_liquidity_v2")
const REFRESH = disc("refresh_reserve")
const OPERATE = disc("operate")
const INIT_POSITION = disc("init_position")
const EARN_DEPOSIT = disc("deposit")

function venue(over: Partial<VenueAccounts> = {}): VenueAccounts {
  return {
    kamino: [
      {
        marketId: "kamino-main",
        walletObligation: OBL,
        reserves: [
          { reserve: R_USDC, mint: USDC, supplyVault: V_USDC },
          { reserve: R_SOL, mint: WSOL, supplyVault: V_SOL },
          { reserve: R_TSLA, mint: TSLAX, supplyVault: V_TSLA },
        ],
      },
    ],
    kaminoObligationsInTx: [],
    vaults: [{ vaultId: 77, collateralMint: TSLAX }],
    positions: [
      {
        address: POS77,
        vaultId: 77,
        nftId: 5,
        positionMint: "PosMint",
        walletHolds: true,
      },
      {
        address: POS78,
        vaultId: 77,
        nftId: 6,
        positionMint: "PosMint2",
        walletHolds: true,
      },
    ],
    liquidityAuthority: AUTH,
    usdcMint: USDC,
    wsolMint: WSOL,
    walletWsolAta: W_WSOL,
    earn: [{ jlToken: JLUSDC, asset: USDC }],
    stake: null,
    swapMints: new Set([USDC, WSOL, TSLAX]),
    xstockMints: new Set([TSLAX]),
    borrowFeeAta: () => null,
    swapFeeAta: () => null,
    treasuryAtas: new Set([FEE_USDC, FEE_SOL]),
    ...over,
  }
}

interface IxSpec {
  program: string
  accounts?: string[]
  data: number[]
}
type Bal = [account: string, mint: string, owner: string | null, amount: number]

function build(spec: {
  ixs: IxSpec[]
  pre?: Bal[]
  post?: Bal[]
  signers?: string[]
  err?: unknown
  blockTime?: number | null
}): ParsedTx {
  const signers = spec.signers ?? [W]
  const keys = [...signers]
  const idx = (k: string) => {
    let i = keys.indexOf(k)
    if (i < 0) {
      keys.push(k)
      i = keys.length - 1
    }
    return i
  }
  const instructions = spec.ixs.map((ix) => ({
    programIdIndex: idx(ix.program),
    accounts: (ix.accounts ?? []).map(idx),
    data: Uint8Array.from(ix.data),
  }))
  const bal = (b: Bal): TokenBalance => ({
    accountIndex: idx(b[0]),
    mint: b[1],
    owner: b[2],
    amount: String(b[3]),
  })
  const preTokenBalances = (spec.pre ?? []).map(bal)
  const postTokenBalances = (spec.post ?? []).map(bal)
  return {
    slot: 1,
    blockTime: spec.blockTime === undefined ? NOW - 60 : spec.blockTime,
    err: spec.err ?? null,
    accountKeys: keys,
    numRequiredSignatures: signers.length,
    instructions,
    preTokenBalances,
    postTokenBalances,
  }
}

const CB: IxSpec = { program: COMPUTE_BUDGET_PROGRAM_ID, data: [2, 0, 0, 0, 0] }

/** A plain Kamino Main USDC deposit of `amount`. */
function usdcDeposit(amount = 1_000_000, extra: IxSpec[] = []): ParsedTx {
  return build({
    ixs: [
      CB,
      { program: KLEND_PROGRAM, accounts: [R_USDC], data: REFRESH },
      {
        program: KLEND_PROGRAM,
        accounts: [W, OBL, R_USDC, V_USDC, W_USDC],
        data: DEPOSIT,
      },
      ...extra,
    ],
    pre: [
      [V_USDC, USDC, R_USDC, 50_000_000],
      [W_USDC, USDC, W, 9_000_000],
    ],
    post: [
      [V_USDC, USDC, R_USDC, 50_000_000 + amount],
      [W_USDC, USDC, W, 9_000_000 - amount],
    ],
  })
}

describe("eligibility", () => {
  test("a failed tx", () => {
    const tx = { ...usdcDeposit(), err: { InstructionError: [2, 1] } }
    expect(classifyTx(tx, W, venue(), NOW)).toEqual({
      ok: false,
      reason: "tx_failed",
    })
  })
  test("a stale tx and a tx with no block time", () => {
    const old = { ...usdcDeposit(), blockTime: NOW - 8 * 24 * 3600 }
    expect(classifyTx(old, W, venue(), NOW)).toMatchObject({ reason: "stale" })
    const none = { ...usdcDeposit(), blockTime: null }
    expect(classifyTx(none, W, venue(), NOW)).toMatchObject({ reason: "stale" })
  })
  test("the wallet is not a signer", () => {
    expect(classifyTx(usdcDeposit(), OTHER, venue(), NOW)).toMatchObject({
      reason: "wrong_signer",
    })
  })
  test("a required signer that is not the fee payer is accepted", () => {
    const tx = build({
      signers: [OTHER, W],
      ixs: [
        {
          program: KLEND_PROGRAM,
          accounts: [W, OBL, R_USDC, V_USDC],
          data: DEPOSIT,
        },
      ],
      pre: [[V_USDC, USDC, R_USDC, 10]],
      post: [[V_USDC, USDC, R_USDC, 20]],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok).toBe(true)
  })
  test("a foreign SPL Transfer next to a 1-atomic deposit is refused", () => {
    const transfer: IxSpec = {
      program: TOKEN_PROGRAM,
      accounts: [W_USDC, "Elsewhere", W],
      data: [3, 1, 0, 0, 0, 0, 0, 0, 0],
    }
    expect(classifyTx(usdcDeposit(1, [transfer]), W, venue(), NOW)).toEqual({
      ok: false,
      reason: "disallowed_instruction",
    })
  })
  test("klend on an unregistered market", () => {
    const v = venue({ kamino: [] })
    expect(classifyTx(usdcDeposit(), W, v, NOW)).toMatchObject({
      reason: "unregistered_market",
    })
  })
  test("klend on a non-vanilla obligation", () => {
    const v = venue({
      kamino: [{ ...venue().kamino[0], walletObligation: FOREIGN_OBL }],
      kaminoObligationsInTx: [OBL],
    })
    expect(classifyTx(usdcDeposit(), W, v, NOW)).toMatchObject({
      reason: "unsupported_obligation",
    })
  })
  test("Kamino and a swap in one tx", () => {
    const swap: IxSpec = { program: JUPITER_SWAP_PROGRAM, data: [1] }
    expect(
      classifyTx(usdcDeposit(1000, [swap]), W, venue(), NOW)
    ).toMatchObject({ reason: "disallowed_instruction" })
  })
  test("an unknown top-level program", () => {
    const odd: IxSpec = {
      program: "UnknownProgram111111111111111111111111111",
      data: [],
    }
    expect(classifyTx(usdcDeposit(1000, [odd]), W, venue(), NOW)).toMatchObject(
      {
        reason: "disallowed_instruction",
      }
    )
  })
})

function usdcBorrow(withFee: boolean): ParsedTx {
  const ixs: IxSpec[] = [
    {
      program: KLEND_PROGRAM,
      accounts: [W, OBL, R_USDC, V_USDC, W_USDC],
      data: BORROW,
    },
  ]
  if (withFee)
    ixs.push({
      program: TOKEN_PROGRAM,
      accounts: [W_USDC, USDC, FEE_USDC, W],
      data: [12, 0xe8, 3, 0, 0, 0, 0, 0, 0, 6],
    })
  return build({
    ixs,
    pre: [
      [V_USDC, USDC, R_USDC, 50_000_000],
      [W_USDC, USDC, W, 0],
      [FEE_USDC, USDC, "Treasury", 0],
    ],
    post: [
      [V_USDC, USDC, R_USDC, 49_000_000],
      [W_USDC, USDC, W, withFee ? 999_000 : 1_000_000],
      [FEE_USDC, USDC, "Treasury", withFee ? 1_000 : 0],
    ],
  })
}

describe("Cantle fee", () => {
  const feeOn = venue({ borrowFeeAta: (m) => (m === USDC ? FEE_USDC : null) })
  test("a borrow without the fee while it is enabled", () => {
    expect(classifyTx(usdcBorrow(false), W, feeOn, NOW)).toMatchObject({
      reason: "missing_cantle_fee",
    })
  })
  test("a borrow with the fee earns on the net received (wallet cap)", () => {
    const r = classifyTx(usdcBorrow(true), W, feeOn, NOW)
    expect(r).toMatchObject({ ok: true, family: "kamino" })
    if (!r.ok) return
    expect(r.legs).toEqual([
      {
        kind: "borrow",
        positionKey: `kamino-main:${OBL}:${R_USDC}:debt`,
        mint: USDC,
        amountAtomic: 999_000n,
      },
    ])
  })
  test("a disabled fee needs no transfer", () => {
    expect(classifyTx(usdcBorrow(false), W, venue(), NOW).ok).toBe(true)
  })
})

describe("amounts", () => {
  test("a SOL deposit with a temporary wSOL account uses the vault delta", () => {
    const tx = build({
      ixs: [
        {
          program: SYSTEM_PROGRAM,
          accounts: [W, W_WSOL],
          data: [2, 0, 0, 0, 0, 0xe1, 0xf5, 5, 0, 0, 0, 0],
        },
        { program: TOKEN_PROGRAM, accounts: [W_WSOL], data: [17] },
        {
          program: KLEND_PROGRAM,
          accounts: [W, OBL, R_SOL, V_SOL, W_WSOL],
          data: DEPOSIT,
        },
        { program: TOKEN_PROGRAM, accounts: [W_WSOL, W, W], data: [9] },
      ],
      pre: [[V_SOL, WSOL, R_SOL, 5_000_000_000]],
      post: [[V_SOL, WSOL, R_SOL, 5_100_000_000]],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs[0]).toMatchObject({
      kind: "deposit",
      mint: WSOL,
      amountAtomic: 100_000_000n,
    })
  })
  test("deposit vs repay is decided by the discriminator", () => {
    const repay = build({
      ixs: [
        {
          program: KLEND_PROGRAM,
          accounts: [W, OBL, R_USDC, V_USDC],
          data: REPAY,
        },
      ],
      pre: [[V_USDC, USDC, R_USDC, 10]],
      post: [[V_USDC, USDC, R_USDC, 510]],
    })
    const r = classifyTx(repay, W, venue(), NOW)
    expect(r.ok && r.legs[0].kind).toBe("repay")
    expect(r.ok && r.legs[0].positionKey).toBe(
      `kamino-main:${OBL}:${R_USDC}:debt`
    )
  })
  test("the wallet-side cap takes the smaller amount", () => {
    const tx = build({
      ixs: [
        {
          program: KLEND_PROGRAM,
          accounts: [W, OBL, R_USDC, V_USDC, W_USDC],
          data: DEPOSIT,
        },
      ],
      pre: [
        [V_USDC, USDC, R_USDC, 0],
        [W_USDC, USDC, W, 1_000],
      ],
      post: [
        [V_USDC, USDC, R_USDC, 900],
        [W_USDC, USDC, W, 600],
      ],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs[0].amountAtomic).toBe(400n)
  })
  test("a swap with SOL input is valued by the output increase", () => {
    const tx = build({
      ixs: [{ program: JUPITER_SWAP_PROGRAM, data: [1] }],
      pre: [[W_USDC, USDC, W, 0]],
      post: [[W_USDC, USDC, W, 1_500_000]],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs).toEqual([
      {
        kind: "swap",
        positionKey: null,
        mint: USDC,
        amountAtomic: 1_500_000n,
        pairMint: WSOL,
      },
    ])
  })
  test("a swap with SOL output is valued by the input decrease", () => {
    const tx = build({
      ixs: [{ program: JUPITER_SWAP_PROGRAM, data: [1] }],
      pre: [[W_USDC, USDC, W, 3_000_000]],
      post: [[W_USDC, USDC, W, 1_000_000]],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs[0]).toMatchObject({
      mint: USDC,
      amountAtomic: 2_000_000n,
      pairMint: WSOL,
    })
  })
  test("a swap missing the platform fee while it is enabled", () => {
    const tx = build({
      ixs: [{ program: JUPITER_SWAP_PROGRAM, data: [1] }],
      pre: [[W_USDC, USDC, W, 0]],
      post: [[W_USDC, USDC, W, 1_500_000]],
    })
    const v = venue({ swapFeeAta: (m) => (m === USDC ? FEE_USDC : null) })
    expect(classifyTx(tx, W, v, NOW)).toMatchObject({
      reason: "missing_cantle_fee",
    })
  })
})

function vaultTx(ixs: IxSpec[]): ParsedTx {
  return build({
    ixs,
    pre: [
      [AUTH_TSLA, TSLAX, AUTH, 1_000],
      [W_TSLA, TSLAX, W, 500],
    ],
    post: [
      [AUTH_TSLA, TSLAX, AUTH, 1_300],
      [W_TSLA, TSLAX, W, 200],
    ],
  })
}

describe("attribution", () => {
  test("two operate instructions are refused", () => {
    const tx = vaultTx([
      { program: JUPITER_VAULTS_PROGRAM, accounts: [POS77], data: OPERATE },
      { program: JUPITER_VAULTS_PROGRAM, accounts: [POS78], data: OPERATE },
    ])
    expect(classifyTx(tx, W, venue(), NOW)).toMatchObject({
      reason: "disallowed_instruction",
    })
  })
  test("init_position plus one operate is accepted", () => {
    const tx = vaultTx([
      {
        program: JUPITER_VAULTS_PROGRAM,
        accounts: [POS77],
        data: INIT_POSITION,
      },
      {
        program: JUPITER_VAULTS_PROGRAM,
        accounts: [POS77, AUTH],
        data: OPERATE,
      },
    ])
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs).toEqual([
      {
        kind: "deposit",
        positionKey: `jupiter-lend:vault:77:${W}:supply`,
        mint: TSLAX,
        amountAtomic: 300n,
        nft: { vaultId: 77, nftId: 5, positionMint: "PosMint" },
      },
    ])
  })
  test("a position the wallet no longer holds is unregistered", () => {
    const v = venue({
      positions: venue().positions.map((p) => ({ ...p, walletHolds: false })),
    })
    const tx = vaultTx([
      { program: JUPITER_VAULTS_PROGRAM, accounts: [POS77], data: OPERATE },
    ])
    expect(classifyTx(tx, W, v, NOW)).toMatchObject({
      reason: "unregistered_market",
    })
  })
  test("two Earn deposits are refused; one is a deposit leg", () => {
    const one: IxSpec = {
      program: JUPITER_EARN_PROGRAM,
      accounts: [JLUSDC],
      data: EARN_DEPOSIT,
    }
    const bal = {
      pre: [[AUTH_USDC, USDC, AUTH, 0]] as Bal[],
      post: [[AUTH_USDC, USDC, AUTH, 2_000_000]] as Bal[],
    }
    expect(
      classifyTx(build({ ixs: [one, one], ...bal }), W, venue(), NOW)
    ).toMatchObject({ reason: "disallowed_instruction" })
    const r = classifyTx(build({ ixs: [one], ...bal }), W, venue(), NOW)
    expect(r.ok && r.legs[0]).toMatchObject({
      kind: "deposit",
      positionKey: `jupiter-lend:earn:${JLUSDC}:${W}:supply`,
      amountAtomic: 2_000_000n,
    })
  })
  test("a Kamino deposit and borrow on the same reserve are refused", () => {
    const tx = build({
      ixs: [
        { program: KLEND_PROGRAM, accounts: [OBL, R_USDC], data: DEPOSIT },
        { program: KLEND_PROGRAM, accounts: [OBL, R_USDC], data: BORROW },
      ],
    })
    expect(classifyTx(tx, W, venue(), NOW)).toMatchObject({
      reason: "disallowed_instruction",
    })
  })
  test("a deposit-and-borrow over two reserves gives two legs", () => {
    const tx = build({
      ixs: [
        {
          program: KLEND_PROGRAM,
          accounts: [OBL, R_TSLA, V_TSLA],
          data: DEPOSIT,
        },
        {
          program: KLEND_PROGRAM,
          accounts: [OBL, R_USDC, V_USDC],
          data: BORROW,
        },
      ],
      pre: [
        [V_TSLA, TSLAX, R_TSLA, 0],
        [V_USDC, USDC, R_USDC, 10_000_000],
      ],
      post: [
        [V_TSLA, TSLAX, R_TSLA, 100_000_000],
        [V_USDC, USDC, R_USDC, 8_000_000],
      ],
    })
    const r = classifyTx(tx, W, venue(), NOW)
    expect(r.ok && r.legs.map((l) => [l.kind, l.amountAtomic])).toEqual([
      ["deposit", 100_000_000n],
      ["borrow", 2_000_000n],
    ])
  })
})

describe("M2: no xStock points for restricted visitors", () => {
  const tslaDeposit = build({
    ixs: [
      {
        program: KLEND_PROGRAM,
        accounts: [OBL, R_TSLA, V_TSLA],
        data: DEPOSIT,
      },
    ],
    pre: [[V_TSLA, TSLAX, R_TSLA, 0]],
    post: [[V_TSLA, TSLAX, R_TSLA, 100_000_000]],
  })
  test("a US-header TSLAx deposit credits nothing", () => {
    const r = classifyTx(tslaDeposit, W, venue(), NOW)
    expect(r.ok && r.legs.length).toBe(1)
    if (!r.ok) return
    const xs = venue().xstockMints
    expect(filterRestrictedLegs(r.legs, "xstock_restricted", xs)).toEqual([])
    expect(filterRestrictedLegs(r.legs, "allowed", xs)).toHaveLength(1)
  })
  test("a swap with an xStock on either side is dropped", () => {
    const leg = {
      kind: "swap" as const,
      positionKey: null,
      mint: USDC,
      amountAtomic: 1n,
      pairMint: TSLAX,
    }
    expect(
      filterRestrictedLegs([leg], "xstock_restricted", new Set([TSLAX]))
    ).toEqual([])
  })
})

describe("sim:launch fixtures", () => {
  const dir = join(import.meta.dir, "__fixtures__")
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"))
  const BASE = new Set([
    COMPUTE_BUDGET_PROGRAM_ID,
    ATA_PROGRAM,
    TOKEN_PROGRAM,
    TOKEN_2022_PROGRAM,
    SYSTEM_PROGRAM,
  ])

  test("there are lending and swap fixtures", () => {
    expect(files.some((f) => f.startsWith("kamino-"))).toBe(true)
    expect(files.some((f) => f.startsWith("jupiter-"))).toBe(true)
  })

  for (const file of files) {
    test(`${file}: every top-level program is allowed and the venue action is known`, () => {
      const fx = JSON.parse(readFileSync(join(dir, file), "utf8")) as {
        transactions: {
          label: string
          instructions: { programId: string; discriminator: string }[]
        }[]
      }
      const actions: string[] = []
      for (const t of fx.transactions) {
        const families = new Set<string>()
        for (const ix of t.instructions) {
          const family = VENUE_PROGRAMS[ix.programId]
          expect(BASE.has(ix.programId) || family !== undefined).toBe(true)
          if (family) families.add(family)
          if (
            ix.programId === KLEND_PROGRAM &&
            KAMINO_ACTIONS.has(ix.discriminator)
          )
            actions.push(ix.discriminator)
          if (ix.programId === JUPITER_VAULTS_PROGRAM) {
            expect(
              ix.discriminator === JUPITER_OPERATE ||
                JUPITER_VAULT_COMPANIONS.has(ix.discriminator)
            ).toBe(true)
            if (ix.discriminator === JUPITER_OPERATE) actions.push("operate")
          }
          if (ix.programId === JUPITER_EARN_PROGRAM) {
            expect(JUPITER_EARN_ACTIONS.has(ix.discriminator)).toBe(true)
            actions.push(ix.discriminator)
          }
          if (ix.programId === JUPITER_SWAP_PROGRAM) actions.push("swap")
        }
        expect(families.size).toBeLessThanOrEqual(1)
      }
      expect(actions.length).toBeGreaterThan(0)
    })
  }
})
