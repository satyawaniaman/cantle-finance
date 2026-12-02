// Points eligibility and classification of one confirmed transaction
// (design §14.1 step 5, §14.2, §14.3). Pure: the server builds the parsed
// tx and the `VenueAccounts` snapshot (verify.server.ts); this module never
// imports klend or web3. Amounts come from the venue side of the tx (the
// reserve supply vault, the Jupiter liquidity authority, the stake vault),
// capped by the wallet side when the wallet's account is visible on both
// sides. The client influences nothing but the wallet and the signature.
import type { GeoPolicy } from "@/lib/compliance/geo"
import {
  ATA_PROGRAM,
  COMPUTE_BUDGET_PROGRAM_ID,
  JUPITER_EARN_ACTIONS,
  JUPITER_OPERATE,
  JUPITER_VAULT_COMPANIONS,
  JUPITER_VAULTS_PROGRAM,
  JUPITER_EARN_PROGRAM,
  KAMINO_ACTIONS,
  KLEND_PROGRAM,
  SYSTEM_PROGRAM,
  TOKEN_2022_PROGRAM,
  TOKEN_IX,
  TOKEN_PROGRAM,
  VENUE_PROGRAMS,
  type KaminoAction,
  type VenueFamily,
} from "@/lib/points/programs"

export const CLAIM_MAX_AGE_SECONDS = 7 * 24 * 3600

export interface TokenBalance {
  accountIndex: number
  mint: string
  owner: string | null
  /** `uiTokenAmount.amount`, atomic, as a decimal string. */
  amount: string
}

export interface ParsedIx {
  programIdIndex: number
  accounts: number[]
  data: Uint8Array
}

/** A confirmed transaction as `getTransaction` returns it, reduced to what points read. */
export interface ParsedTx {
  slot: number
  blockTime: number | null
  err: unknown
  /** staticAccountKeys ++ loadedAddresses.writable ++ loadedAddresses.readonly */
  accountKeys: string[]
  numRequiredSignatures: number
  /** Top-level instructions only. */
  instructions: ParsedIx[]
  preTokenBalances: TokenBalance[]
  postTokenBalances: TokenBalance[]
}

export interface KaminoMarketAccounts {
  marketId: "kamino-xstocks" | "kamino-main"
  /** The wallet's vanilla obligation PDA in this market. */
  walletObligation: string
  reserves: readonly { reserve: string; mint: string; supplyVault: string }[]
}

export interface VaultPosition {
  address: string
  vaultId: number
  nftId: number
  positionMint: string
  /** The wallet holds `positionMint` now. */
  walletHolds: boolean
}

export interface VenueAccounts {
  kamino: readonly KaminoMarketAccounts[]
  /** Kamino obligation accounts found in the tx (any market, any type). */
  kaminoObligationsInTx: readonly string[]
  vaults: readonly { vaultId: number; collateralMint: string }[]
  /** Position accounts decoded from the tx. */
  positions: readonly VaultPosition[]
  liquidityAuthority: string
  usdcMint: string
  wsolMint: string
  /** The wallet's wSOL ATA (the only System transfer target allowed). */
  walletWsolAta: string
  earn: readonly { jlToken: string; asset: string }[]
  stake: { pool: string; vault: string; mint: string } | null
  swapMints: ReadonlySet<string>
  xstockMints: ReadonlySet<string>
  /** Treasury fee ATA of a borrowed mint, or null when the fee is off for it. */
  borrowFeeAta(mint: string): string | null
  /** Treasury fee ATA of a swap output mint, or null when the fee is off. */
  swapFeeAta(mint: string): string | null
  /** Every treasury fee ATA (TransferChecked destinations allowed). */
  treasuryAtas: ReadonlySet<string>
}

export type LegKind =
  "deposit" | "withdraw" | "borrow" | "repay" | "stake" | "unstake" | "swap"

export interface ClassifiedLeg {
  kind: LegKind
  /** null for swaps. */
  positionKey: string | null
  mint: string
  amountAtomic: bigint
  nft?: { vaultId: number; nftId: number; positionMint: string }
  /** Swaps only: the other mint of the pair. */
  pairMint?: string
}

export type RejectReason =
  | "tx_failed"
  | "stale"
  | "wrong_signer"
  | "disallowed_instruction"
  | "unregistered_market"
  | "unsupported_obligation"
  | "missing_cantle_fee"

export type ClassifyResult =
  | { ok: true; family: VenueFamily; legs: ClassifiedLeg[] }
  | { ok: false; reason: RejectReason }

const reject = (reason: RejectReason): ClassifyResult => ({ ok: false, reason })

function hex(data: Uint8Array, n = 8): string {
  return Buffer.from(data.subarray(0, n)).toString("hex")
}

function u32(data: Uint8Array): number | null {
  if (data.length < 4) return null
  return new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true)
}

/** post − pre of one token account (absent = 0). */
function delta(tx: ParsedTx, index: number, mint: string): bigint {
  const pick = (list: TokenBalance[]) =>
    list.find((b) => b.accountIndex === index && b.mint === mint)
  const pre = pick(tx.preTokenBalances)
  const post = pick(tx.postTokenBalances)
  return BigInt(post?.amount ?? "0") - BigInt(pre?.amount ?? "0")
}

/** Σ delta over the balances of `mint` owned by `owner`. */
function ownerDelta(tx: ParsedTx, owner: string, mint: string): bigint {
  const indexes = new Set<number>()
  for (const b of [...tx.preTokenBalances, ...tx.postTokenBalances]) {
    if (b.owner === owner && b.mint === mint) indexes.add(b.accountIndex)
  }
  let d = 0n
  for (const i of indexes) d += delta(tx, i, mint)
  return d
}

/** The wallet's own delta of `mint`, only when its account is in pre and post. */
function walletSideDelta(
  tx: ParsedTx,
  wallet: string,
  mint: string
): bigint | null {
  const inPre = tx.preTokenBalances.filter(
    (b) => b.owner === wallet && b.mint === mint
  )
  const inPost = tx.postTokenBalances.filter(
    (b) => b.owner === wallet && b.mint === mint
  )
  if (inPre.length === 0 || inPost.length === 0) return null
  const indexes = new Set(inPre.map((b) => b.accountIndex))
  if (!inPost.every((b) => indexes.has(b.accountIndex))) return null
  return ownerDelta(tx, wallet, mint)
}

function abs(v: bigint): bigint {
  return v < 0n ? -v : v
}

function capped(
  tx: ParsedTx,
  wallet: string,
  mint: string,
  venueAmount: bigint
): bigint {
  const w = walletSideDelta(tx, wallet, mint)
  if (w === null) return venueAmount
  const a = abs(w)
  return a < venueAmount ? a : venueAmount
}

function movedInto(tx: ParsedTx, ata: string, mint: string): boolean {
  const index = tx.accountKeys.indexOf(ata)
  return index >= 0 && delta(tx, index, mint) > 0n
}

/** §14.2 allowlist; returns the single venue family, or a rejection. */
function topLevelFamily(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts
): VenueFamily | RejectReason {
  const families = new Set<VenueFamily>()
  for (const ix of tx.instructions) {
    const program = tx.accountKeys[ix.programIdIndex]
    const acc = (n: number) => tx.accountKeys[ix.accounts[n]] ?? null
    if (program === COMPUTE_BUDGET_PROGRAM_ID) continue
    if (program === ATA_PROGRAM) {
      if (ix.data.length === 0 || (ix.data.length === 1 && ix.data[0] <= 1))
        continue
      return "disallowed_instruction"
    }
    if (program === TOKEN_PROGRAM || program === TOKEN_2022_PROGRAM) {
      const tag = ix.data[0]
      if (tag === TOKEN_IX.syncNative) continue
      if (
        tag === TOKEN_IX.closeAccount &&
        acc(1) === wallet &&
        acc(2) === wallet
      )
        continue
      if (tag === TOKEN_IX.transferChecked && v.treasuryAtas.has(acc(2) ?? ""))
        continue
      return "disallowed_instruction"
    }
    if (program === SYSTEM_PROGRAM) {
      if (u32(ix.data) === 2 && acc(0) === wallet && acc(1) === v.walletWsolAta)
        continue
      return "disallowed_instruction"
    }
    const family = VENUE_PROGRAMS[program]
    if (!family) return "disallowed_instruction"
    families.add(family)
  }
  if (families.size !== 1) return "disallowed_instruction"
  return [...families][0]
}

function ixsOf(tx: ParsedTx, program: string): ParsedIx[] {
  return tx.instructions.filter(
    (ix) => tx.accountKeys[ix.programIdIndex] === program
  )
}

function classifyKamino(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts
): ClassifyResult {
  const keys = new Set(tx.accountKeys)
  const markets = v.kamino.filter((m) => keys.has(m.walletObligation))
  if (markets.length !== 1) {
    return reject(
      v.kaminoObligationsInTx.length > 0
        ? "unsupported_obligation"
        : "unregistered_market"
    )
  }
  const market = markets[0]
  const byReserve = new Map(market.reserves.map((r) => [r.reserve, r]))
  const actions = new Map<string, KaminoAction>()
  for (const ix of ixsOf(tx, KLEND_PROGRAM)) {
    const action = KAMINO_ACTIONS.get(hex(ix.data))
    if (!action) continue
    const reserve = ix.accounts
      .map((i) => tx.accountKeys[i])
      .find((k) => byReserve.has(k))
    if (!reserve) return reject("unregistered_market")
    // One action per reserve: two would net out on its supply vault.
    if (actions.has(reserve)) return reject("disallowed_instruction")
    actions.set(reserve, action)
  }
  const legs: ClassifiedLeg[] = []
  for (const [reserveAddress, action] of actions) {
    const r = byReserve.get(reserveAddress)!
    const index = tx.accountKeys.indexOf(r.supplyVault)
    const d = index >= 0 ? delta(tx, index, r.mint) : 0n
    const into = action === "deposit" || action === "repay"
    if (into ? d <= 0n : d >= 0n) continue
    if (action === "borrow") {
      const ata = v.borrowFeeAta(r.mint)
      if (ata !== null && !movedInto(tx, ata, r.mint))
        return reject("missing_cantle_fee")
    }
    const side =
      action === "deposit" || action === "withdraw" ? "supply" : "debt"
    legs.push({
      kind: action,
      positionKey: `${market.marketId}:${market.walletObligation}:${r.reserve}:${side}`,
      mint: r.mint,
      amountAtomic: capped(tx, wallet, r.mint, abs(d)),
    })
  }
  return { ok: true, family: "kamino", legs }
}

function classifyVault(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts
): ClassifyResult {
  const ixs = ixsOf(tx, JUPITER_VAULTS_PROGRAM)
  const operate = ixs.filter((ix) => hex(ix.data) === JUPITER_OPERATE)
  if (operate.length !== 1) return reject("disallowed_instruction")
  if (
    ixs.some(
      (ix) =>
        hex(ix.data) !== JUPITER_OPERATE &&
        !JUPITER_VAULT_COMPANIONS.has(hex(ix.data))
    )
  )
    return reject("disallowed_instruction")
  const opKeys = new Set(operate[0].accounts.map((i) => tx.accountKeys[i]))
  const position = v.positions.find(
    (p) =>
      opKeys.has(p.address) &&
      p.walletHolds &&
      v.vaults.some((x) => x.vaultId === p.vaultId)
  )
  if (!position) return reject("unregistered_market")
  const vault = v.vaults.find((x) => x.vaultId === position.vaultId)!
  const nft = {
    vaultId: position.vaultId,
    nftId: position.nftId,
    positionMint: position.positionMint,
  }
  const legs: ClassifiedLeg[] = []
  const base = `jupiter-lend:vault:${vault.vaultId}:${wallet}`
  const col = ownerDelta(tx, v.liquidityAuthority, vault.collateralMint)
  if (col !== 0n) {
    legs.push({
      kind: col > 0n ? "deposit" : "withdraw",
      positionKey: `${base}:supply`,
      mint: vault.collateralMint,
      amountAtomic: capped(tx, wallet, vault.collateralMint, abs(col)),
      nft,
    })
  }
  const usdc = ownerDelta(tx, v.liquidityAuthority, v.usdcMint)
  if (usdc !== 0n) {
    if (usdc < 0n) {
      const ata = v.borrowFeeAta(v.usdcMint)
      if (ata !== null && !movedInto(tx, ata, v.usdcMint))
        return reject("missing_cantle_fee")
    }
    legs.push({
      kind: usdc < 0n ? "borrow" : "repay",
      positionKey: `${base}:debt`,
      mint: v.usdcMint,
      amountAtomic: capped(tx, wallet, v.usdcMint, abs(usdc)),
      nft,
    })
  }
  return { ok: true, family: "jupiter-vault", legs }
}

function classifyEarn(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts
): ClassifyResult {
  const ixs = ixsOf(tx, JUPITER_EARN_PROGRAM)
  const actions = ixs.filter((ix) => JUPITER_EARN_ACTIONS.has(hex(ix.data)))
  if (actions.length !== 1 || ixs.length !== 1)
    return reject("disallowed_instruction")
  const keys = new Set(tx.accountKeys)
  const token = v.earn.find((t) => keys.has(t.jlToken))
  if (!token) return reject("unregistered_market")
  const d = ownerDelta(tx, v.liquidityAuthority, token.asset)
  if (d === 0n) return { ok: true, family: "jupiter-earn", legs: [] }
  return {
    ok: true,
    family: "jupiter-earn",
    legs: [
      {
        kind: d > 0n ? "deposit" : "withdraw",
        positionKey: `jupiter-lend:earn:${token.jlToken}:${wallet}:supply`,
        mint: token.asset,
        amountAtomic: capped(tx, wallet, token.asset, abs(d)),
      },
    ],
  }
}

function classifySwap(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts
): ClassifyResult {
  const mints = new Set<string>()
  for (const b of [...tx.preTokenBalances, ...tx.postTokenBalances]) {
    if (b.owner === wallet) mints.add(b.mint)
  }
  let input: { mint: string; d: bigint } | null = null
  let output: { mint: string; d: bigint } | null = null
  for (const mint of mints) {
    const d = ownerDelta(tx, wallet, mint)
    if (d < 0n && (!input || mint !== v.wsolMint)) input = { mint, d }
    if (d > 0n && (!output || mint !== v.wsolMint)) output = { mint, d }
  }
  // SOL in: Metis wraps into a temporary wSOL account, so value the output.
  const inMint = input?.mint ?? v.wsolMint
  if (!output && !input) return { ok: true, family: "swap", legs: [] }
  const outMint = output?.mint ?? v.wsolMint
  if (outMint === inMint) return { ok: true, family: "swap", legs: [] }
  const ata = v.swapFeeAta(outMint)
  if (ata !== null && !movedInto(tx, ata, outMint))
    return reject("missing_cantle_fee")
  if (!v.swapMints.has(inMint) || !v.swapMints.has(outMint))
    return { ok: true, family: "swap", legs: [] }
  const solIn = inMint === v.wsolMint || !input
  const leg: ClassifiedLeg =
    solIn && output
      ? {
          kind: "swap",
          positionKey: null,
          mint: outMint,
          amountAtomic: output.d,
          pairMint: inMint,
        }
      : {
          kind: "swap",
          positionKey: null,
          mint: inMint,
          amountAtomic: abs(input!.d),
          pairMint: outMint,
        }
  return { ok: true, family: "swap", legs: leg.amountAtomic > 0n ? [leg] : [] }
}

function classifyStaking(tx: ParsedTx, wallet: string, v: VenueAccounts) {
  if (!v.stake || !tx.accountKeys.includes(v.stake.pool))
    return reject("unregistered_market")
  const index = tx.accountKeys.indexOf(v.stake.vault)
  const d = index >= 0 ? delta(tx, index, v.stake.mint) : 0n
  const legs: ClassifiedLeg[] =
    d === 0n
      ? []
      : [
          {
            kind: d > 0n ? "stake" : "unstake",
            positionKey: `streamflow:${v.stake.pool}:${wallet}:stake`,
            mint: v.stake.mint,
            amountAtomic: capped(tx, wallet, v.stake.mint, abs(d)),
          },
        ]
  return { ok: true as const, family: "staking" as const, legs }
}

export function classifyTx(
  tx: ParsedTx,
  wallet: string,
  v: VenueAccounts,
  nowSeconds: number
): ClassifyResult {
  if (tx.err !== null && tx.err !== undefined) return reject("tx_failed")
  if (
    tx.blockTime === null ||
    nowSeconds - tx.blockTime > CLAIM_MAX_AGE_SECONDS
  )
    return reject("stale")
  const signers = tx.accountKeys.slice(0, tx.numRequiredSignatures)
  if (!signers.includes(wallet)) return reject("wrong_signer")

  const family = topLevelFamily(tx, wallet, v)
  if (
    family !== "kamino" &&
    family !== "jupiter-vault" &&
    family !== "jupiter-earn" &&
    family !== "swap" &&
    family !== "staking"
  )
    return reject(family)

  const result =
    family === "kamino"
      ? classifyKamino(tx, wallet, v)
      : family === "jupiter-vault"
        ? classifyVault(tx, wallet, v)
        : family === "jupiter-earn"
          ? classifyEarn(tx, wallet, v)
          : family === "swap"
            ? classifySwap(tx, wallet, v)
            : classifyStaking(tx, wallet, v)
  if (!result.ok) return result
  return { ...result, legs: result.legs.filter((l) => l.amountAtomic > 0n) }
}

/**
 * Addendum M2: no xStock points for xStock-restricted visitors. Drops every
 * leg in an xStock mint and every swap leg where either mint is an xStock.
 */
export function filterRestrictedLegs(
  legs: readonly ClassifiedLeg[],
  geo: GeoPolicy,
  xstockMints: ReadonlySet<string>
): ClassifiedLeg[] {
  if (geo !== "xstock_restricted") return [...legs]
  return legs.filter(
    (l) =>
      !xstockMints.has(l.mint) &&
      !(l.pairMint !== undefined && xstockMints.has(l.pairMint))
  )
}
