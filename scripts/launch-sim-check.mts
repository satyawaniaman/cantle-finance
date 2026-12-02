#!/usr/bin/env bun
// Mainnet launch simulation for every lending builder (design §25.3,
// AC-8.4, addendum M1). Run with `bun run sim:launch` (the script imports
// server-only modules, so package.json passes `--conditions=react-server`).
//
// Every transaction is built by the same builders the API uses, then
// simulated with `sigVerify: false, replaceRecentBlockhash: true`. Nothing
// is signed or sent. Wallets are public mainnet wallets discovered on the
// fly (token holders, sampled Kamino obligations, Jupiter positions); a
// scenario with no suitable wallet after 20 candidates is SKIPPED with the
// reason. The run exits non-zero when any scenario FAILED.
//
// Per broadcast scenario: compute-budget ixs at index 0 and 1, every tx ≤
// 1232 bytes, unitsConsumed ≤ 90% of the CU limit, the Cantle fee transfer
// exactly once with the expected amount where a fee is charged, fee payer =
// owner. RFQ managed orders are shape-checked instead: Jupiter assembles the
// transaction and managed execution cannot be fully simulated locally before
// maker execution. The fee destination is a stand-in for the treasury ATA (an
// existing token account of the fee mint: the Kamino reserve's supply
// vault, or the Jupiter liquidity authority's USDC account), because the
// simulation never depends on CANTLE_TREASURY.
//
// Writes top-level program ids, venue ix discriminators and the unsigned
// wire txs (public data) to lib/points/__fixtures__/<scenario>.json for the
// points classifier tests.
//
// RPC: SIM_RPC_URL, else CHECK_RPC_URL, else SOLANA_RPC_URL. The URL is
// never printed.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import bs58 from "bs58"
import {
  Connection,
  PublicKey,
  SystemProgram,
  VersionedTransaction,
} from "@solana/web3.js"

import { createRpcMeter } from "@/lib/analytics/rpc-meter"
import { healthFactorBps, toHealthLegs } from "@/lib/borrow/health"
import { ApiError } from "@/lib/errors/messages"
import { redactSecrets, registerSecretStrings } from "@/lib/errors/redact"
import { softBase58 } from "@/lib/fees/env-parse"
import { mintFeeBlockers } from "@/lib/fees/mint-extensions"
import { originationFeeAtomic } from "@/lib/fees/origination"
import { transferCheckedIx, type NeutralIx } from "@/lib/fees/transfer"
import {
  buildVaultAction,
  fetchPositionState,
  findExistingNftId,
  parseLiveVault,
  XSTOCK_BORROW_VAULTS,
  type RawVault,
  type VaultLeg,
  type XStockBorrowVault,
} from "@/lib/jupiter/borrow"
import { buildEarnTx } from "@/lib/jupiter/earn"
import { JUPITER_EARN_TOKENS } from "@/lib/jupiter/earn-tokens"
import { JUPITER_LIQUIDITY_AUTHORITY } from "@/lib/jupiter/liquidity"
import {
  KAMINO_MARKETS,
  kaminoReserveEntry,
  type KaminoMarketKey,
} from "@/lib/kamino/reserves"
import {
  buildKaminoAction,
  isKaminoInitReferrerTokenStateIx,
  kaminoUserMetadataPda,
  readKaminoMarket,
  readKaminoObligation,
  referrerStateMissing,
  sampleKaminoObligationsMany,
  TxTooLargeError,
  type KaminoActionLeg,
  type KaminoBuildOutput,
  type KaminoReadDeps,
  type KaminoReserveSnapshot,
  type SampledObligation,
} from "@/lib/kamino/sdk"
import type { PositionLeg } from "@/lib/markets/types"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { decodeComputeBudgetIx } from "@/lib/solana/compute-budget"
import {
  COMPUTE_BUDGET_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_DECIMALS,
  USDC_MINT,
} from "@/lib/solana/constants"
import { clampPriorityFee } from "@/lib/solana/priority-fee"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import {
  assertRequiredSigner,
  base64ToBytes,
  MAX_TX_BYTES,
} from "@/lib/solana/tx-bytes"
import { variantsFor } from "@/lib/stocks/registry"
import type { TokenVariant } from "@/lib/stocks/types"
import { buildSwapTx } from "@/lib/swap/metis.server"
import { rfqVenueFee } from "@/lib/swap/rfq"
import { fetchSwapV2Order } from "@/lib/swap/rfq.server"
import { swapTokens } from "@/lib/swap/tokens"

import { check, finish } from "./lib/check.mjs"

// ---------------------------------------------------------------------------
// Setup

const rpcUrl =
  process.env.SIM_RPC_URL ||
  process.env.CHECK_RPC_URL ||
  process.env.SOLANA_RPC_URL
registerSecretStrings([
  process.env.SIM_RPC_URL,
  process.env.CHECK_RPC_URL,
  process.env.SOLANA_RPC_URL,
  process.env.JUPITER_API_KEY,
])
if (
  !check(
    "an RPC URL is set (SIM_RPC_URL, CHECK_RPC_URL or SOLANA_RPC_URL)",
    !!rpcUrl
  )
) {
  finish()
}
const RPC = rpcUrl as string
const connection = new Connection(RPC, "confirmed")
const deps: KaminoReadDeps = {
  rpcUrl: RPC,
  meter: createRpcMeter("server"),
  route: "scripts/launch-sim-check",
}

const FEE_BPS = 10
const WSOL_MINT = "So11111111111111111111111111111111111111112"
const MIN_SOL_LAMPORTS = 50_000_000 // 0.05 SOL
const CU_HEADROOM = 0.9
const MAX_CANDIDATES = 20
const SIM_ATTEMPTS = 5
const ONE = 10n ** 15n
const FIXTURE_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "lib",
  "points",
  "__fixtures__"
)

// Cantle's referrer when configured; otherwise a stand-in is discovered.
const ENV_REFERRER =
  softBase58(
    process.env.NEXT_PUBLIC_KAMINO_REFERRER,
    "NEXT_PUBLIC_KAMINO_REFERRER"
  ) ?? null

type Status = "PASS" | "SKIPPED" | "FAILED" | "NO_ROUTE"
interface Row {
  scenario: string
  status: Status
  txs: number
  bytes: number[]
  cu: string
  detail: string
}
const rows: Row[] = []

function record(row: Row): void {
  rows.push(row)
  const ok = row.status !== "FAILED"
  check(`${row.scenario}: ${row.status}`, ok, row.detail)
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function errText(err: unknown): string {
  return redactSecrets(err instanceof Error ? err.message : String(err)).slice(
    0,
    300
  )
}

/** Retries an RPC-heavy step on rate limits and transient network errors. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await fn()
    } catch (err) {
      last = err
      const text = String(err)
      if (
        !/429|Too Many|fetch failed|ETIMEDOUT|ECONNRESET|socket|8100002|timed out/i.test(
          text
        )
      ) {
        throw err
      }
      await sleep(6_000 * (attempt + 1))
    }
  }
  throw last
}

const priority = async (_keys: string[], limit: number) =>
  clampPriorityFee(null, limit)

// ---------------------------------------------------------------------------
// Account helpers (public data only)

async function accountsInfo(keys: string[]) {
  const out: ({ owner: string; lamports: number; data: Buffer } | null)[] = []
  for (let i = 0; i < keys.length; i += 100) {
    const batch = keys.slice(i, i + 100).map((k) => new PublicKey(k))
    const infos = await withRetry(() =>
      connection.getMultipleAccountsInfo(batch)
    )
    for (const info of infos) {
      out.push(
        info
          ? {
              owner: info.owner.toBase58(),
              lamports: info.lamports,
              data: info.data,
            }
          : null
      )
    }
  }
  return out
}

function tokenAmount(data: Buffer | undefined): bigint {
  if (!data || data.length < 72) return 0n
  return data.readBigUInt64LE(64)
}

function tokenOwner(data: Buffer): string {
  return new PublicKey(data.subarray(32, 64)).toBase58()
}

/** System-owned wallets with at least `minLamports`, in input order. */
async function fundedWallets(
  owners: string[],
  minLamports: number
): Promise<string[]> {
  const unique = [...new Set(owners)]
  const infos = await accountsInfo(unique)
  return unique.filter((o, i) => {
    const info = infos[i]
    return (
      info !== null &&
      info.owner === SystemProgram.programId.toBase58() &&
      info.lamports >= minLamports
    )
  })
}

/** Token balance of each owner's ATA for `mint`. */
async function ataBalances(
  owners: string[],
  mint: string,
  program: string
): Promise<Map<string, bigint>> {
  const atas = owners.map((o) => getAssociatedTokenAddress(o, mint, program))
  const infos = await accountsInfo(atas)
  return new Map(owners.map((o, i) => [o, tokenAmount(infos[i]?.data)]))
}

/** Owners of the mint's largest token accounts holding ≥ minAtomic, funded with SOL. */
async function holders(mint: string, minAtomic: bigint): Promise<string[]> {
  const largest = await withRetry(() =>
    connection.getTokenLargestAccounts(new PublicKey(mint))
  )
  const accounts = largest.value
    .filter((a) => BigInt(a.amount) >= minAtomic)
    .map((a) => a.address.toBase58())
  const infos = await accountsInfo(accounts)
  const owners = infos
    .filter((i): i is NonNullable<typeof i> => i !== null)
    .map((i) => tokenOwner(i.data))
  return (await fundedWallets(owners, MIN_SOL_LAMPORTS)).slice(
    0,
    MAX_CANDIDATES
  )
}

/**
 * Owners that held `mint` after recent successful transactions touching
 * it (getSignaturesForAddress on the mint, then parsed post balances).
 * Cheaper on a public RPC than getTokenLargestAccounts.
 */
async function recentHolders(
  mint: string,
  minAtomic: bigint,
  maxTxs = 20
): Promise<string[]> {
  const owners: string[] = []
  try {
    const sigs = await withRetry(() =>
      connection.getSignaturesForAddress(new PublicKey(mint), { limit: 60 })
    )
    let read = 0
    for (const s of sigs) {
      if (s.err || read >= maxTxs) continue
      read++
      const tx = await withRetry(() =>
        connection.getParsedTransaction(s.signature, {
          maxSupportedTransactionVersion: 0,
        })
      ).catch(() => null)
      for (const b of tx?.meta?.postTokenBalances ?? []) {
        if (
          b.mint === mint &&
          b.owner &&
          BigInt(b.uiTokenAmount.amount) >= minAtomic
        ) {
          owners.push(b.owner)
        }
      }
    }
  } catch (err) {
    console.log(
      `ℹ recent holders of ${mint.slice(0, 6)}… unavailable: ${errText(err)}`
    )
  }
  return [...new Set(owners)]
}

/** Wallets without a klend UserMetadata (first-time users). */
async function withoutKaminoMetadata(owners: string[]): Promise<string[]> {
  const pdas = await Promise.all(owners.map((o) => kaminoUserMetadataPda(o)))
  const infos = await accountsInfo(pdas)
  return owners.filter((_, i) => infos[i] === null)
}

// ---------------------------------------------------------------------------
// Transaction assertions

interface FeeExpectation {
  mint: string
  destination: string
  amountAtomic: bigint
}

interface DecodedTx {
  label: string
  base64: string
  bytes: number
  feePayer: string
  programIds: string[]
  instructions: { programId: string; discriminator: string }[]
  cuLimit: number | null
  cbFirst: boolean
  feeCount: number
  feeIndex: number
  closeIndex: number
  referrerInit: boolean
}

function hex(data: Uint8Array): string {
  return Buffer.from(data).toString("hex")
}

const lutCache = new Map<string, string[]>()

/** Static keys, then every LUT's writable keys, then readonly keys (v0 order). */
async function accountKeysOf(vtx: VersionedTransaction): Promise<string[]> {
  const keys = vtx.message.staticAccountKeys.map((k) => k.toBase58())
  const lookups = vtx.message.addressTableLookups
  const tables: string[][] = []
  for (const l of lookups) {
    const id = l.accountKey.toBase58()
    let addrs = lutCache.get(id)
    if (!addrs) {
      const res = await withRetry(() =>
        connection.getAddressLookupTable(l.accountKey)
      )
      addrs = res.value?.state.addresses.map((a) => a.toBase58()) ?? []
      lutCache.set(id, addrs)
    }
    tables.push(addrs)
  }
  lookups.forEach((l, i) => {
    for (const idx of l.writableIndexes) keys.push(tables[i][idx] ?? "?")
  })
  lookups.forEach((l, i) => {
    for (const idx of l.readonlyIndexes) keys.push(tables[i][idx] ?? "?")
  })
  return keys
}

async function decodeTx(
  tx: BuiltTransaction,
  fee: FeeExpectation | null,
  closeAccount: string | null
): Promise<DecodedTx> {
  const raw = base64ToBytes(tx.transaction)
  const vtx = VersionedTransaction.deserialize(raw)
  const keys = await accountKeysOf(vtx)
  const ixs = vtx.message.compiledInstructions
  const programOf = (i: number) => keys[ixs[i].programIdIndex]
  let cuLimit: number | null = null
  let cbFirst = false
  if (
    ixs.length >= 2 &&
    programOf(0) === COMPUTE_BUDGET_PROGRAM_ID &&
    programOf(1) === COMPUTE_BUDGET_PROGRAM_ID
  ) {
    const a = decodeComputeBudgetIx(ixs[0].data)
    const b = decodeComputeBudgetIx(ixs[1].data)
    cbFirst = a.kind === "limit" && b.kind === "price"
    if (a.kind === "limit") cuLimit = a.units
  }
  let feeCount = 0
  let feeIndex = -1
  let closeIndex = -1
  let referrerInit = false
  ixs.forEach((ix, i) => {
    const program = programOf(i)
    const data = ix.data
    if (isKaminoInitReferrerTokenStateIx(program, data)) referrerInit = true
    if (program !== TOKEN_PROGRAM_ID && program !== TOKEN_2022_PROGRAM_ID)
      return
    const account = (n: number) => keys[ix.accountKeyIndexes[n]] ?? null
    if (fee && data[0] === 12 && data.length === 10) {
      const amount = Buffer.from(data).readBigUInt64LE(1)
      if (account(2) === fee.destination && amount === fee.amountAtomic) {
        feeCount++
        feeIndex = i
      }
    }
    if (closeAccount && data[0] === 9 && account(0) === closeAccount) {
      closeIndex = i
    }
  })
  const programIds = [...new Set(ixs.map((_, i) => programOf(i)))]
  return {
    label: tx.label ?? "tx",
    base64: tx.transaction,
    bytes: raw.length,
    feePayer: keys[0],
    programIds,
    instructions: ixs.map((ix, i) => ({
      programId: programOf(i),
      discriminator: hex(ix.data.slice(0, 8)),
    })),
    cuLimit,
    cbFirst,
    feeCount,
    feeIndex,
    closeIndex,
    referrerInit,
  }
}

async function simulate(
  tx: BuiltTransaction,
  fee: FeeExpectation | null = null
): Promise<{
  ok: boolean
  units: number | null
  error: string | null
  feeTransfers: number
}> {
  const vtx = VersionedTransaction.deserialize(base64ToBytes(tx.transaction))
  const sim = await withRetry(() =>
    connection.simulateTransaction(vtx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
      innerInstructions: true,
    })
  )
  let feeTransfers = 0
  if (fee) {
    for (const group of sim.value.innerInstructions ?? []) {
      for (const ix of group.instructions) {
        const program = String(ix.programId)
        if (program !== TOKEN_PROGRAM_ID && program !== TOKEN_2022_PROGRAM_ID)
          continue
        if ("parsed" in ix) {
          const type = ix.parsed?.type
          const info = ix.parsed?.info
          const amount = info?.tokenAmount?.amount ?? info?.amount
          if (
            (type === "transfer" || type === "transferChecked") &&
            info?.destination === fee.destination &&
            typeof amount === "string" &&
            BigInt(amount) > 0n
          ) {
            feeTransfers++
          }
          continue
        }
        const data = bs58.decode(ix.data)
        const account = (n: number) =>
          ix.accounts[n] ? String(ix.accounts[n]) : null
        if (data[0] === 3 && data.length === 9) {
          const amount = Buffer.from(data).readBigUInt64LE(1)
          if (account(1) === fee.destination && amount > 0n) feeTransfers++
        }
        if (data[0] === 12 && data.length === 10) {
          const amount = Buffer.from(data).readBigUInt64LE(1)
          if (account(2) === fee.destination && amount > 0n) feeTransfers++
        }
      }
    }
  }
  const logs = sim.value.logs ?? []
  const failing = logs.find((l) => /(error|failed|insufficient)/i.test(l))
  return {
    ok: sim.value.err === null,
    units: sim.value.unitsConsumed ?? null,
    error:
      sim.value.err === null
        ? null
        : redactSecrets(failing ?? JSON.stringify(sim.value.err)).slice(0, 200),
    feeTransfers,
  }
}

interface Verdict {
  ok: boolean
  problems: string[]
  decoded: DecodedTx[]
  sim: {
    ok: boolean
    units: number | null
    error: string | null
    feeTransfers: number
  }
}

/** Shape checks on every tx plus a simulation of txs[0]. */
async function verify(
  txs: BuiltTransaction[],
  owner: string,
  fee: FeeExpectation | null,
  opts: { closeAccount?: string; feeBeforeClose?: boolean } = {}
): Promise<Verdict> {
  const decoded: DecodedTx[] = []
  for (const t of txs)
    decoded.push(await decodeTx(t, fee, opts.closeAccount ?? null))
  const problems: string[] = []
  decoded.forEach((d, i) => {
    if (d.bytes > MAX_TX_BYTES)
      problems.push(`tx${i} ${d.bytes} B > ${MAX_TX_BYTES}`)
    if (!d.cbFirst) problems.push(`tx${i} compute-budget ixs not at 0/1`)
    if (d.feePayer !== owner) problems.push(`tx${i} fee payer ${d.feePayer}`)
  })
  const sim = await simulate(txs[0], fee)
  if (fee) {
    const topLevel = decoded.reduce((a, d) => a + d.feeCount, 0)
    const total = topLevel + sim.feeTransfers
    const last = decoded[decoded.length - 1]
    if (total !== 1 || (topLevel > 0 && last.feeCount !== 1)) {
      problems.push(
        `fee transfer count ${total} (top-level ${topLevel}, inner ${sim.feeTransfers}, last tx ${last.feeCount})`
      )
    }
    if (opts.feeBeforeClose) {
      if (last.closeIndex < 0) problems.push("no wSOL close found")
      else if (last.feeIndex > last.closeIndex) {
        problems.push("fee transfer after the wSOL close")
      }
    }
  } else if (decoded.some((d) => d.feeCount > 0)) {
    problems.push("unexpected fee transfer")
  }
  const limit = decoded[0].cuLimit
  if (!sim.ok) problems.push(`simulation failed: ${sim.error}`)
  if (
    sim.ok &&
    sim.units !== null &&
    limit !== null &&
    sim.units > limit * CU_HEADROOM
  ) {
    problems.push(`unitsConsumed ${sim.units} > 90% of ${limit}`)
  }
  return { ok: problems.length === 0, problems, decoded, sim }
}

function cuText(v: Verdict, txCount: number): string {
  const limit = v.decoded[0]?.cuLimit
  const used = v.sim.units === null ? "?" : String(v.sim.units)
  return `${used}/${limit ?? "?"}${txCount > 1 ? " (tx0)" : ""}`
}

function writeFixture(
  scenario: string,
  meta: Record<string, unknown>,
  v: Verdict
): void {
  mkdirSync(FIXTURE_DIR, { recursive: true })
  const body = {
    scenario,
    ...meta,
    simulatedTx0: { ok: v.sim.ok, unitsConsumed: v.sim.units },
    transactions: v.decoded.map((d) => ({
      label: d.label,
      bytes: d.bytes,
      feePayer: d.feePayer,
      programIds: d.programIds,
      instructions: d.instructions,
      transaction: d.base64,
    })),
  }
  writeFileSync(
    join(FIXTURE_DIR, `${scenario}.json`),
    `${JSON.stringify(body, null, 2)}\n`
  )
}

// ---------------------------------------------------------------------------
// Kamino helpers

function reserveOf(market: KaminoMarketKey, symbol: string): string {
  const r = KAMINO_MARKETS[market].reserves.find((e) => e.symbol === symbol)
  if (!r) throw new Error(`no ${symbol} reserve in ${market}`)
  return r.reserve
}

const snapshotCache = new Map<KaminoMarketKey, KaminoReserveSnapshot[]>()
async function snapshots(market: KaminoMarketKey) {
  const hit = snapshotCache.get(market)
  if (hit) return hit
  const s = await withRetry(() => readKaminoMarket(market, deps))
  snapshotCache.set(market, s)
  return s
}

async function snapshotOf(market: KaminoMarketKey, reserve: string) {
  const s = (await snapshots(market)).find((r) => r.reserve === reserve)
  if (!s) throw new Error(`reserve ${reserve} not loaded`)
  return s
}

/** Fee ix + expectation for a Kamino borrow of `amount` on `reserve`. */
async function kaminoFee(
  market: KaminoMarketKey,
  owner: string,
  reserve: string,
  amount: bigint
): Promise<{
  ix: NeutralIx | null
  expect: FeeExpectation | null
  note: string
}> {
  const s = await snapshotOf(market, reserve)
  const program =
    s.tokenProgram === "token-2022" ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID
  if (program === TOKEN_2022_PROGRAM_ID) {
    const [mintInfo] = await accountsInfo([s.mint])
    const epoch = await withRetry(() => connection.getEpochInfo())
    const blockers = mintInfo
      ? mintFeeBlockers(new Uint8Array(mintInfo.data), BigInt(epoch.epoch))
      : ["malformed"]
    if (blockers.length > 0) {
      return {
        ix: null,
        expect: null,
        note: `fee disabled: ${blockers.join(",")}`,
      }
    }
  }
  const fee = originationFeeAtomic(amount, FEE_BPS)
  if (fee === 0n) return { ix: null, expect: null, note: "fee rounds to 0" }
  // Stand-in treasury ATA: the reserve's supply vault (an existing account of the mint).
  const destination = s.supplyVault
  return {
    ix: transferCheckedIx({
      tokenProgram: program,
      source: getAssociatedTokenAddress(owner, s.mint, program),
      mint: s.mint,
      destination,
      owner,
      amountAtomic: fee,
      decimals: s.decimals,
    }),
    expect: { mint: s.mint, destination, amountAtomic: fee },
    note: `fee ${fee} atomic`,
  }
}

interface KaminoAttempt {
  owner: string
  legs: KaminoActionLeg[]
  referrer?: string | null
  feeReserve?: string
  feeAmount?: bigint
  feeBeforeClose?: boolean
}

/**
 * Builds and verifies on each candidate until one simulates; returns the
 * verdict for the last one tried.
 */
async function kaminoScenario(
  scenario: string,
  market: KaminoMarketKey,
  attempts: KaminoAttempt[],
  extra?: (out: KaminoBuildOutput, v: Verdict, a: KaminoAttempt) => string[]
): Promise<void> {
  if (attempts.length === 0) {
    record({
      scenario,
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: "no suitable public wallet after sampling",
    })
    return
  }
  let lastDetail = ""
  for (const a of attempts.slice(0, SIM_ATTEMPTS)) {
    try {
      const fee =
        a.feeReserve && a.feeAmount !== undefined
          ? await kaminoFee(market, a.owner, a.feeReserve, a.feeAmount)
          : { ix: null, expect: null, note: "no fee" }
      const out = await withRetry(() =>
        buildKaminoAction({
          market,
          owner: a.owner,
          legs: a.legs,
          referrer: a.referrer ?? null,
          fee: fee.ix,
          rpcUrl: RPC,
          meter: deps.meter!,
          route: "scripts/launch-sim-check",
          priority,
        })
      )
      const closeAccount = a.feeBeforeClose
        ? getAssociatedTokenAddress(a.owner, WSOL_MINT, TOKEN_PROGRAM_ID)
        : undefined
      const v = await verify(out.txs, a.owner, fee.expect, {
        closeAccount,
        feeBeforeClose: a.feeBeforeClose,
      })
      const more = extra ? extra(out, v, a) : []
      const problems = [...v.problems, ...more]
      if (out.setupInitsReferrerState && !out.foreignReferrerInit) {
        problems.push("setup initialises Cantle's ReferrerTokenState")
      }
      if (
        a.referrer &&
        v.decoded.some((d) => d.referrerInit) &&
        out.effectiveReferrer === a.referrer
      ) {
        problems.push("initReferrerTokenState for the configured referrer")
      }
      const detail = `${a.owner.slice(0, 6)}… ${fee.note}; referrerUsed=${out.referrerUsed ? out.referrerUsed.slice(0, 6) + "…" : "none"}${problems.length ? `; ${problems.join("; ")}` : ""}${out.txs.length > 1 ? "; tx1 not simulated (depends on tx0)" : ""}`
      lastDetail = detail
      // A simulation failure on one wallet tries the next; shape problems fail at once.
      const onlySim =
        problems.length > 0 &&
        problems.every((p) => p.startsWith("simulation failed"))
      if (problems.length === 0) {
        record({
          scenario,
          status: "PASS",
          txs: out.txs.length,
          bytes: v.decoded.map((d) => d.bytes),
          cu: cuText(v, out.txs.length),
          detail,
        })
        writeFixture(
          scenario,
          {
            venue: "kamino",
            market,
            legs: a.legs.map((l) => ({
              ...l,
              amountAtomic: l.amountAtomic.toString(),
            })),
          },
          v
        )
        return
      }
      if (!onlySim) {
        record({
          scenario,
          status: "FAILED",
          txs: out.txs.length,
          bytes: v.decoded.map((d) => d.bytes),
          cu: cuText(v, out.txs.length),
          detail,
        })
        return
      }
    } catch (err) {
      if (err instanceof TxTooLargeError) {
        lastDetail = `TxTooLargeError stepMode=${err.stepMode} ${err.bytes} B`
        record({
          scenario,
          status: "FAILED",
          txs: 0,
          bytes: [err.bytes],
          cu: "-",
          detail: lastDetail,
        })
        return
      }
      lastDetail = `${a.owner.slice(0, 6)}… ${errText(err)}`
    }
  }
  record({
    scenario,
    status: "FAILED",
    txs: 0,
    bytes: [],
    cu: "-",
    detail: `no candidate simulated ok; last: ${lastDetail}`,
  })
}

function healthy(o: SampledObligation, marginUsd: number): boolean {
  return (
    o.depositedValueUsd >= marginUsd &&
    o.allowedBorrowValueUsd - o.borrowFactorAdjustedDebtValueUsd >= marginUsd
  )
}

function hasLeg(
  o: SampledObligation,
  reserve: string,
  side: "supply" | "debt"
) {
  return o.legs.some((l) => l.reserve === reserve && l.side === side)
}

function registeredSupply(
  market: KaminoMarketKey,
  o: SampledObligation
): string | null {
  const leg = o.legs.find(
    (l) => l.side === "supply" && kaminoReserveEntry(market, l.reserve)
  )
  return leg ? leg.reserve : null
}

async function depositAmount(
  market: KaminoMarketKey,
  owner: string,
  reserve: string
): Promise<bigint> {
  const snap = await withRetry(() => readKaminoObligation(market, owner, deps))
  return snap?.deposits.find((d) => d.reserve === reserve)?.amountAtomic ?? 0n
}

function toLeg(
  l: {
    reserve: string
    mint: string
    symbol: string
    decimals: number
    tokenProgram: "token" | "token-2022"
    registered: boolean
    amountAtomic: bigint
    priceScaled: bigint
    priceValid: boolean
    liquidationThresholdBps: bigint
    maxLtvBps: bigint
    borrowFactorBps: bigint
  },
  side: "deposit" | "borrow"
): PositionLeg {
  return {
    assetId: `kamino-main:${l.reserve}`,
    registered: l.registered,
    token: {
      symbol: l.symbol,
      name: l.symbol,
      mint: l.mint,
      decimals: l.decimals,
      tokenProgram: l.tokenProgram,
      logo: null,
    },
    amountAtomic: l.amountAtomic,
    priceScaled: l.priceScaled,
    liquidationPriceScaled: l.priceScaled,
    priceValid: l.priceValid,
    weightBps:
      side === "deposit" ? l.liquidationThresholdBps : l.borrowFactorBps,
    maxLtvBps: side === "deposit" ? l.maxLtvBps : 0n,
  }
}

/** Our HF vs klend's refreshedStats, from one market load (§11.4). */
async function hfAgreement(
  market: KaminoMarketKey,
  owner: string
): Promise<{
  ours: bigint | null
  sdk: bigint | null
  diff: bigint | null
  unregistered: number
}> {
  const snap = await withRetry(() => readKaminoObligation(market, owner, deps))
  if (!snap) return { ours: null, sdk: null, diff: null, unregistered: 0 }
  const deposits = snap.deposits.map((l) => toLeg(l, "deposit"))
  const borrows = snap.borrows.map((l) => toLeg(l, "borrow"))
  const h = toHealthLegs({ deposits, borrows })
  const ours = healthFactorBps(h.deposits, h.borrows)
  const sdk = snap.sdkHealthFactorBps
  const diff =
    ours !== null && sdk !== null
      ? ours > sdk
        ? ours - sdk
        : sdk - ours
      : null
  return {
    ours,
    sdk,
    diff,
    unregistered: [...snap.deposits, ...snap.borrows].filter(
      (l) => !l.registered
    ).length,
  }
}

// ---------------------------------------------------------------------------
// Scenarios

console.log("── Kamino wallet discovery")
const pools: Partial<Record<KaminoMarketKey, SampledObligation[]>> = {}
for (const market of ["kamino-xstocks", "kamino-main"] as const) {
  try {
    pools[market] = await withRetry(() =>
      sampleKaminoObligationsMany(market, (o) => o.legs.length > 0, deps, 400)
    )
    console.log(`ℹ ${market}: ${pools[market]!.length} sampled obligations`)
  } catch (err) {
    console.log(`ℹ ${market}: obligation sampling failed: ${errText(err)}`)
    pools[market] = []
  }
}

const xUsdc = reserveOf("kamino-xstocks", "USDC")
const xTsla = reserveOf("kamino-xstocks", "TSLAx")
const mUsdc = reserveOf("kamino-main", "USDC")
const mSol = reserveOf("kamino-main", "SOL")
const mPyusd = reserveOf("kamino-main", "PYUSD")
const TSLAX_MINT = KAMINO_MARKETS["kamino-xstocks"].reserves.find(
  (r) => r.symbol === "TSLAx"
)!.mint

// Wallet pools (public wallets only).
async function safe<T>(
  label: string,
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    console.log(`ℹ ${label} unavailable: ${errText(err)}`)
    return fallback
  }
}
const xsOwners = (pools["kamino-xstocks"] ?? [])
  .map((o) => o.owner)
  .slice(0, 200)
const tslaCandidates = [
  ...(await recentHolders(TSLAX_MINT, 100_000n)),
  ...(await safe(
    "TSLAx largest holders",
    () => holders(TSLAX_MINT, 100_000n),
    [] as string[]
  )),
  ...xsOwners,
]
const tslaFunded = await safe(
  "TSLAx wallets",
  () => fundedWallets(tslaCandidates, MIN_SOL_LAMPORTS),
  [] as string[]
)
const tslaBalances = await safe(
  "TSLAx balances",
  () => ataBalances(tslaFunded, TSLAX_MINT, TOKEN_2022_PROGRAM_ID),
  new Map<string, bigint>()
)
const tslaxHolders = tslaFunded
  .filter((o) => (tslaBalances.get(o) ?? 0n) >= 100_000n)
  .slice(0, MAX_CANDIDATES)
console.log(`ℹ funded TSLAx holders: ${tslaxHolders.length}`)

const mainOwners = (pools["kamino-main"] ?? [])
  .map((o) => o.owner)
  .slice(0, 200)
const usdcCandidates = [
  ...new Set([...mainOwners, ...(await recentHolders(USDC_MINT, 2_000_000n))]),
]
const usdcByOwner = await safe(
  "USDC balances",
  () => ataBalances(usdcCandidates, USDC_MINT, TOKEN_PROGRAM_ID),
  new Map<string, bigint>()
)
const fundedMainOwners = new Set(
  await safe(
    "funded wallets",
    () => fundedWallets(usdcCandidates, MIN_SOL_LAMPORTS),
    [] as string[]
  )
)
const usdcWallets = [...usdcByOwner]
  .filter(([o, b]) => b >= 2_000_000n && fundedMainOwners.has(o))
  .map(([o]) => o)
console.log(`ℹ funded wallets with ≥ 2 USDC: ${usdcWallets.length}`)

// First-time wallets: SOL-funded wallets with no klend UserMetadata.
const jlUsdc = JUPITER_EARN_TOKENS.find((t) => t.symbol === "USDC")!
const jlHolders = await safe(
  "jlUSDC holders",
  async () =>
    fundedWallets(
      await recentHolders(jlUsdc.jlToken, 1_000_000n),
      MIN_SOL_LAMPORTS
    ),
  [] as string[]
)
const firstTimeSol = await safe(
  "first-time SOL wallets",
  async () =>
    withoutKaminoMetadata(
      await fundedWallets(
        [...usdcCandidates, ...tslaCandidates, ...jlHolders],
        250_000_000
      )
    ),
  [] as string[]
)
const firstTimeTsla = await safe(
  "first-time TSLAx wallets",
  () => withoutKaminoMetadata(tslaFunded),
  [] as string[]
)
console.log(
  `ℹ first-time wallets: SOL ${firstTimeSol.length}, TSLAx ${firstTimeTsla.length}`
)

/** A Main borrow reserve with at least `units` whole tokens borrowable now. */
async function liquidBorrow(
  symbols: string[],
  units: bigint
): Promise<{ reserve: string; amount: bigint; symbol: string } | null> {
  for (const symbol of symbols) {
    const reserve = reserveOf("kamino-main", symbol)
    const s = await snapshotOf("kamino-main", reserve)
    const amount = units * 10n ** BigInt(s.decimals)
    if (s.borrowableAtomic >= amount * 2n) return { reserve, amount, symbol }
  }
  return null
}
const mainBorrow = await safe(
  "Main borrow reserve",
  () => liquidBorrow(["USDC", "USDT", "USDG", "USDS", "PYUSD"], 2n),
  null
)
console.log(
  `ℹ Main stable borrow reserve with liquidity: ${mainBorrow?.symbol ?? "none"}`
)

// ---- Kamino xStocks ----
console.log("\n── Kamino xStocks")
{
  await kaminoScenario(
    "kamino-xstocks-deposit",
    "kamino-xstocks",
    tslaxHolders.map((owner) => ({
      owner,
      legs: [
        {
          action: "deposit",
          reserve: xTsla,
          amountAtomic: 100_000n,
          max: false,
        },
      ],
    }))
  )
  const xs = pools["kamino-xstocks"] ?? []
  await kaminoScenario(
    "kamino-xstocks-borrow-fee",
    "kamino-xstocks",
    xs
      .filter((o) => healthy(o, 10))
      .map((o) => ({
        owner: o.owner,
        legs: [
          {
            action: "borrow",
            reserve: xUsdc,
            amountAtomic: 2_000_000n,
            max: false,
          },
        ],
        feeReserve: xUsdc,
        feeAmount: 2_000_000n,
      }))
  )
  const xsDebt = xs.filter((o) => hasLeg(o, xUsdc, "debt"))
  const xsUsdc = await ataBalances(
    xsDebt.map((o) => o.owner),
    USDC_MINT,
    TOKEN_PROGRAM_ID
  ).catch(() => new Map<string, bigint>())
  await kaminoScenario(
    "kamino-xstocks-repay",
    "kamino-xstocks",
    xsDebt
      .filter((o) => (xsUsdc.get(o.owner) ?? 0n) >= 500_000n)
      .map((o) => ({
        owner: o.owner,
        legs: [
          {
            action: "repay",
            reserve: xUsdc,
            amountAtomic: 500_000n,
            max: false,
          },
        ],
      }))
  )
  const xsWithdraw: KaminoAttempt[] = []
  for (const o of xs
    .filter((c) => healthy(c, 10) && registeredSupply("kamino-xstocks", c))
    .slice(0, SIM_ATTEMPTS)) {
    const reserve = registeredSupply("kamino-xstocks", o)!
    const dep = await depositAmount("kamino-xstocks", o.owner, reserve).catch(
      () => 0n
    )
    const amount = dep / 1000n
    if (amount > 0n)
      xsWithdraw.push({
        owner: o.owner,
        legs: [
          { action: "withdraw", reserve, amountAtomic: amount, max: false },
        ],
      })
  }
  await kaminoScenario("kamino-xstocks-withdraw", "kamino-xstocks", xsWithdraw)
  await kaminoScenario(
    "kamino-xstocks-deposit-borrow-first-time",
    "kamino-xstocks",
    firstTimeTsla
      .filter((o) => (tslaBalances.get(o) ?? 0n) >= 3_000_000n)
      .map((owner) => ({
        owner,
        legs: [
          {
            action: "deposit",
            reserve: xTsla,
            amountAtomic: 3_000_000n,
            max: false,
          },
          {
            action: "borrow",
            reserve: xUsdc,
            amountAtomic: 2_000_000n,
            max: false,
          },
        ],
        feeReserve: xUsdc,
        feeAmount: 2_000_000n,
      }))
  )
}

// ---- Kamino Main ----
console.log("\n── Kamino Main")
const main = pools["kamino-main"] ?? []
const mainHealthy = main.filter(
  (o) => healthy(o, 25) && fundedMainOwners.has(o.owner)
)
// The stable borrowed in Main scenarios: the first with liquidity (USDC sits
// near 100% utilisation at times).
const mB = mainBorrow?.reserve ?? mUsdc
const mBAmt = mainBorrow?.amount ?? 2_000_000n
{
  await kaminoScenario(
    "kamino-main-deposit",
    "kamino-main",
    usdcWallets.map((owner) => ({
      owner,
      legs: [
        {
          action: "deposit",
          reserve: mUsdc,
          amountAtomic: 1_000_000n,
          max: false,
        },
      ],
    }))
  )
  await kaminoScenario(
    "kamino-main-borrow-fee",
    "kamino-main",
    mainHealthy.map((o) => ({
      owner: o.owner,
      legs: [
        { action: "borrow", reserve: mB, amountAtomic: mBAmt, max: false },
      ],
      feeReserve: mB,
      feeAmount: mBAmt,
    }))
  )
  // Repay: an obligation with stable debt whose owner holds that stable.
  const repayAttempts: KaminoAttempt[] = []
  {
    const stableSymbols = ["USDC", "USDT", "USDG", "USDS", "PYUSD"]
    const stableReserves = new Set(
      stableSymbols.map((s) => reserveOf("kamino-main", s))
    )
    const debtors = [
      ...main,
      ...(await safe(
        "Main stable debtors",
        () =>
          sampleKaminoObligationsMany(
            "kamino-main",
            (o) =>
              o.legs.some(
                (l) => l.side === "debt" && stableReserves.has(l.reserve)
              ),
            deps,
            80
          ),
        [] as SampledObligation[]
      )),
    ].filter((o) =>
      o.legs.some((l) => l.side === "debt" && stableReserves.has(l.reserve))
    )
    const funded = new Set(
      await safe(
        "debtor wallets",
        () =>
          fundedWallets(
            debtors.map((o) => o.owner),
            MIN_SOL_LAMPORTS
          ),
        [] as string[]
      )
    )
    for (const reserve of stableReserves) {
      const s = await snapshotOf("kamino-main", reserve)
      const program =
        s.tokenProgram === "token-2022"
          ? TOKEN_2022_PROGRAM_ID
          : TOKEN_PROGRAM_ID
      const owners = debtors
        .filter((o) => funded.has(o.owner) && hasLeg(o, reserve, "debt"))
        .map((o) => o.owner)
      if (owners.length === 0) continue
      const amount = 5n * 10n ** BigInt(s.decimals - 1) // 0.5 units
      const balances = await safe(
        "debtor balances",
        () => ataBalances(owners, s.mint, program),
        new Map<string, bigint>()
      )
      for (const owner of owners) {
        if ((balances.get(owner) ?? 0n) >= amount) {
          repayAttempts.push({
            owner,
            legs: [
              { action: "repay", reserve, amountAtomic: amount, max: false },
            ],
          })
        }
      }
      if (repayAttempts.length >= SIM_ATTEMPTS) break
    }
  }
  await kaminoScenario("kamino-main-repay", "kamino-main", repayAttempts)
  const mWithdraw: KaminoAttempt[] = []
  for (const o of mainHealthy
    .filter((c) => registeredSupply("kamino-main", c))
    .slice(0, SIM_ATTEMPTS)) {
    const reserve = registeredSupply("kamino-main", o)!
    const dep = await depositAmount("kamino-main", o.owner, reserve).catch(
      () => 0n
    )
    const amount = dep / 1000n
    if (amount > 0n)
      mWithdraw.push({
        owner: o.owner,
        legs: [
          { action: "withdraw", reserve, amountAtomic: amount, max: false },
        ],
      })
  }
  await kaminoScenario("kamino-main-withdraw", "kamino-main", mWithdraw)
  await kaminoScenario(
    "kamino-main-deposit-borrow-first-time",
    "kamino-main",
    firstTimeSol.map((owner) => ({
      owner,
      legs: [
        {
          action: "deposit",
          reserve: mSol,
          amountAtomic: 100_000_000n,
          max: false,
        },
        { action: "borrow", reserve: mB, amountAtomic: mBAmt, max: false },
      ],
      feeReserve: mB,
      feeAmount: mBAmt,
    }))
  )

  // SOL borrow with the fee: the fee transfer precedes klend's wSOL close.
  const solSnap = await snapshotOf("kamino-main", mSol)
  const solAmount = 10_000_000n // 0.01 SOL
  if (solSnap.borrowableAtomic < solAmount) {
    record({
      scenario: "kamino-main-sol-borrow-fee",
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: `SOL reserve borrowable ${solSnap.borrowableAtomic} lamports < ${solAmount} (utilisation cap)`,
    })
  } else {
    await kaminoScenario(
      "kamino-main-sol-borrow-fee",
      "kamino-main",
      mainHealthy.map((o) => ({
        owner: o.owner,
        legs: [
          {
            action: "borrow",
            reserve: mSol,
            amountAtomic: solAmount,
            max: false,
          },
        ],
        feeReserve: mSol,
        feeAmount: solAmount,
        feeBeforeClose: true,
      }))
    )
  }

  // PYUSD (Token-2022) borrow: fee ix only when mintFeeBlockers allows it.
  const pySnap = await snapshotOf("kamino-main", mPyusd)
  const pyAmount = 2_000_000n
  if (pySnap.borrowableAtomic < pyAmount) {
    record({
      scenario: "kamino-main-pyusd-borrow-fee",
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: `PYUSD reserve borrowable ${pySnap.borrowableAtomic} < ${pyAmount}`,
    })
  } else {
    await kaminoScenario(
      "kamino-main-pyusd-borrow-fee",
      "kamino-main",
      mainHealthy.map((o) => ({
        owner: o.owner,
        legs: [
          {
            action: "borrow",
            reserve: mPyusd,
            amountAtomic: pyAmount,
            max: false,
          },
        ],
        feeReserve: mPyusd,
        feeAmount: pyAmount,
      }))
    )
  }

  // First-time borrow with a referrer configured (M1): states present →
  // passed, no init; a referrer without states → omitted, no init.
  let referrer = ENV_REFERRER
  let referrerSource = referrer ? "NEXT_PUBLIC_KAMINO_REFERRER" : ""
  // Obligations with a stored referrer: stand-in referrers and the M1 case.
  const referred = await safe(
    "referred obligations",
    () =>
      sampleKaminoObligationsMany(
        "kamino-main",
        (o) =>
          o.referrer !== null &&
          o.depositedValueUsd >= 3 &&
          o.allowedBorrowValueUsd - o.borrowFactorAdjustedDebtValueUsd >= 3,
        deps,
        60
      ),
    [] as SampledObligation[]
  )
  console.log(`ℹ sampled referred Main obligations: ${referred.length}`)
  // The first-time legs: deposit SOL, borrow a liquid stable whose
  // referrer state exists (a stand-in referrer may only have some states).
  let refBorrow = { reserve: mB, amount: mBAmt }
  let refDeposit = { reserve: mSol, amount: 100_000_000n, owners: firstTimeSol }
  if (!referrer) {
    const counts = new Map<string, number>()
    for (const o of [...main, ...referred])
      if (o.referrer) counts.set(o.referrer, (counts.get(o.referrer) ?? 0) + 1)
    const stables = ["USDC", "USDT", "USDG", "USDS", "PYUSD"].map((s) =>
      reserveOf("kamino-main", s)
    )
    // First-time wallets holding USDC, for a USDC deposit leg.
    const firstTimeUsdc = await safe(
      "first-time USDC wallets",
      () => withoutKaminoMetadata(usdcWallets),
      [] as string[]
    )
    for (const [candidate] of [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)) {
      const missing = new Set(
        await withRetry(() =>
          referrerStateMissing(
            "kamino-main",
            candidate,
            [mSol, ...stables],
            deps
          )
        ).catch(() => [mSol, ...stables])
      )
      const present = [mSol, ...stables].filter((r) => !missing.has(r))
      console.log(
        `ℹ referrer ${candidate.slice(0, 6)}… has states on ${present.length} of ${stables.length + 1} SOL/stable reserves`
      )
      const deposit =
        !missing.has(mSol) && firstTimeSol.length > 0
          ? { reserve: mSol, amount: 100_000_000n, owners: firstTimeSol }
          : !missing.has(mUsdc) && firstTimeUsdc.length > 0
            ? { reserve: mUsdc, amount: 10_000_000n, owners: firstTimeUsdc }
            : null
      if (!deposit) continue
      let found: { reserve: string; amount: bigint } | null = null
      for (const reserve of stables) {
        if (missing.has(reserve) || reserve === deposit.reserve) continue
        const s = await snapshotOf("kamino-main", reserve)
        const amount = 2n * 10n ** BigInt(s.decimals)
        if (s.borrowableAtomic >= amount * 2n) {
          found = { reserve, amount }
          break
        }
      }
      if (found) {
        referrer = candidate
        refBorrow = found
        refDeposit = deposit
        referrerSource =
          "stand-in public referrer whose ReferrerTokenStates exist for both legs"
        break
      }
    }
  }
  if (!referrer) {
    record({
      scenario: "kamino-main-first-time-referrer",
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail:
        "no configured referrer and no public referrer with SOL+USDC ReferrerTokenStates found",
    })
  } else {
    const ref = referrer
    console.log(
      `ℹ referrer for M1 scenarios: ${ref.slice(0, 6)}… (${referrerSource})`
    )
    await kaminoScenario(
      "kamino-main-first-time-referrer",
      "kamino-main",
      refDeposit.owners.map((owner) => ({
        owner,
        referrer: ref,
        legs: [
          {
            action: "deposit",
            reserve: refDeposit.reserve,
            amountAtomic: refDeposit.amount,
            max: false,
          },
          {
            action: "borrow",
            reserve: refBorrow.reserve,
            amountAtomic: refBorrow.amount,
            max: false,
          },
        ],
        feeReserve: refBorrow.reserve,
        feeAmount: refBorrow.amount,
      })),
      (out, v) => {
        const p: string[] = []
        if (out.referrerUsed !== ref)
          p.push(`referrerUsed ${out.referrerUsed} ≠ configured`)
        if (v.decoded.some((d) => d.referrerInit))
          p.push("setup has initReferrerTokenState")
        return p
      }
    )
    // A referrer with no states at all: the market address is never a referrer.
    const stateless = KAMINO_MARKETS["kamino-main"].address
    await kaminoScenario(
      "kamino-main-first-time-referrer-missing-state",
      "kamino-main",
      firstTimeSol.map((owner) => ({
        owner,
        referrer: stateless,
        legs: [
          {
            action: "deposit",
            reserve: mSol,
            amountAtomic: 100_000_000n,
            max: false,
          },
          { action: "borrow", reserve: mB, amountAtomic: mBAmt, max: false },
        ],
        feeReserve: mB,
        feeAmount: mBAmt,
      })),
      (out, v) => {
        const p: string[] = []
        if (out.referrerUsed !== null)
          p.push("referrer passed although its state is missing")
        if (v.decoded.some((d) => d.referrerInit))
          p.push("setup has initReferrerTokenState")
        return p
      }
    )
  }

  {
    // M1: an obligation whose stored referrer is someone else's. Cantle's
    // referrer is the configured one, or a stand-in address when unset.
    const ref = referrer ?? KAMINO_MARKETS["kamino-main"].address
    // A borrow needs only the network fee and maybe one ATA's rent: 0.01 SOL.
    const referredFunded = new Set(
      await safe(
        "referred owners",
        () =>
          fundedWallets(
            referred.map((o) => o.owner),
            10_000_000
          ),
        [] as string[]
      )
    )
    const referredHealthy = referred.filter((o) => healthy(o, 3))
    const foreign = [
      ...mainHealthy,
      ...referredHealthy.filter((o) => referredFunded.has(o.owner)),
    ].filter((o) => o.referrer !== null && o.referrer !== ref)
    console.log(
      `ℹ foreign-referrer candidates: ${foreign.length} (referred ${referred.length}, healthy ${referredHealthy.length}, funded ${referredFunded.size})`
    )
    await kaminoScenario(
      "kamino-main-foreign-referrer",
      "kamino-main",
      foreign.map((o) => ({
        owner: o.owner,
        referrer: ref,
        legs: [
          { action: "borrow", reserve: mB, amountAtomic: mBAmt, max: false },
        ],
        feeReserve: mB,
        feeAmount: mBAmt,
      })),
      (out, v, a) => {
        const p: string[] = []
        const stored =
          foreign.find((f) => f.owner === a.owner)?.referrer ?? null
        if (out.referrerUsed !== null)
          p.push("Cantle's referrer was passed (must be none())")
        if (out.effectiveReferrer !== stored)
          p.push(
            `effective referrer ${out.effectiveReferrer} ≠ stored ${stored}`
          )
        if (v.decoded.some((d) => d.referrerInit) && !out.foreignReferrerInit)
          p.push("init for Cantle's referrer")
        return p
      }
    )
  }

  // ≥ 5 reserves: fits after the split, or stepMode:false (both pass).
  const wide = await withRetry(() =>
    sampleKaminoObligationsMany(
      "kamino-main",
      (o) =>
        o.legs.length >= 5 &&
        o.legs.some(
          (l) =>
            l.side === "supply" &&
            !!kaminoReserveEntry("kamino-main", l.reserve)
        ),
      deps,
      3
    )
  ).catch(() => [] as SampledObligation[])
  if (wide.length === 0) {
    record({
      scenario: "kamino-main-five-reserves",
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: "no ≥5-reserve obligation in 20 batches",
    })
  } else {
    const o = wide[0]
    const reserve = registeredSupply("kamino-main", o)!
    const dep = await depositAmount("kamino-main", o.owner, reserve).catch(
      () => 0n
    )
    const amount = dep / 1000n > 0n ? dep / 1000n : 1n
    try {
      const out = await withRetry(() =>
        buildKaminoAction({
          market: "kamino-main",
          owner: o.owner,
          legs: [
            { action: "withdraw", reserve, amountAtomic: amount, max: false },
          ],
          referrer: null,
          fee: null,
          rpcUrl: RPC,
          meter: deps.meter!,
          route: "scripts/launch-sim-check",
          priority,
        })
      )
      const v = await verify(out.txs, o.owner, null)
      const shape = v.problems.filter((p) => !p.startsWith("simulation failed"))
      record({
        scenario: "kamino-main-five-reserves",
        status: shape.length === 0 ? "PASS" : "FAILED",
        txs: out.txs.length,
        bytes: v.decoded.map((d) => d.bytes),
        cu: cuText(v, out.txs.length),
        detail: `${o.legs.length} legs; withdraw ${amount}; sim ${v.sim.ok ? "ok" : `not ok (${v.sim.error})`}${shape.length ? `; ${shape.join("; ")}` : ""}`,
      })
      if (shape.length === 0)
        writeFixture(
          "kamino-main-five-reserves",
          { venue: "kamino", market: "kamino-main", legs: o.legs.length },
          v
        )
    } catch (err) {
      if (err instanceof TxTooLargeError && !err.stepMode) {
        record({
          scenario: "kamino-main-five-reserves",
          status: "PASS",
          txs: 0,
          bytes: [err.bytes],
          cu: "-",
          detail: `${o.legs.length} legs; TxTooLargeError stepMode:false venueUrl=${err.venueUrl}`,
        })
      } else {
        record({
          scenario: "kamino-main-five-reserves",
          status: "FAILED",
          txs: 0,
          bytes: [],
          cu: "-",
          detail: errText(err),
        })
      }
    }
  }

  // Unregistered leg: our HF within 1 bp of refreshedStats, one market load.
  // Dust obligations (a few hundred atomic units) are excluded: Cantle floors
  // deposits and ceils debt to whole atomic units, which moves a dust HF by
  // several bp while klend keeps the fractions.
  const unregistered = await withRetry(() =>
    sampleKaminoObligationsMany(
      "kamino-main",
      (o) =>
        o.depositedValueUsd >= 10 &&
        o.legs.some((l) => l.side === "debt") &&
        o.legs.some((l) => !kaminoReserveEntry("kamino-main", l.reserve)),
      deps,
      1
    )
  ).catch(() => [] as SampledObligation[])
  if (unregistered.length === 0) {
    record({
      scenario: "kamino-main-unregistered-leg-hf",
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: "no obligation with an unregistered leg and debt in 20 batches",
    })
  } else {
    const r = await hfAgreement("kamino-main", unregistered[0].owner)
    record({
      scenario: "kamino-main-unregistered-leg-hf",
      // 1 bp, or 1/10,000 of the HF for a near-debt-free obligation (HF in
      // the hundreds), where ceiling the debt to whole atomic units alone
      // moves the ratio by a few bp.
      status:
        r.diff !== null &&
        r.sdk !== null &&
        (r.diff <= 1n || r.diff * 10_000n <= r.sdk) &&
        r.unregistered > 0
          ? "PASS"
          : "FAILED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: `ours ${r.ours} sdk ${r.sdk} diff ${r.diff} bp; ${r.unregistered} unregistered leg(s)`,
    })
  }
  const registeredOnly = mainHealthy.find(
    (o) =>
      o.legs.some((l) => l.side === "debt") &&
      o.legs.every((l) => kaminoReserveEntry("kamino-main", l.reserve))
  )
  if (registeredOnly) {
    const r = await hfAgreement("kamino-main", registeredOnly.owner)
    record({
      scenario: "kamino-main-registered-legs-hf",
      status: r.diff !== null && r.diff <= 1n ? "PASS" : "FAILED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: `ours ${r.ours} sdk ${r.sdk} diff ${r.diff} bp`,
    })
  }
}

// ---- Jupiter Lend vaults ----
console.log("\n── Jupiter Lend vaults")
const JUPITER_LEND_PROGRAM = new PublicKey(
  "jupr81YtYssSyPt8jbnGuiWon5f6x9TcDEFxYe3Bdzi"
)
const POSITION_DISCRIMINATOR = Buffer.from([
  170, 188, 143, 228, 122, 64, 247, 208,
])

async function liveVaults(): Promise<
  Map<number, RawVault & { address?: string }>
> {
  const headers: Record<string, string> = { accept: "application/json" }
  if (process.env.JUPITER_API_KEY)
    headers["x-api-key"] = process.env.JUPITER_API_KEY
  const res = await withRetry(async () => {
    const r = await fetch("https://api.jup.ag/lend/v1/borrow/vaults", {
      headers,
    })
    if (!r.ok) throw new Error(`vaults API ${r.status}`)
    return r
  })
  const list = (await res.json()) as (RawVault & { address?: string })[]
  return new Map(list.map((v) => [v.id, v]))
}

interface VaultPosition {
  vault: XStockBorrowVault
  nftId: number
  owner: string
  collateral: bigint
  debt: bigint
}

/** Sampled live positions of a vault with their NFT holders (public data). */
async function vaultPositions(
  vault: XStockBorrowVault,
  max: number
): Promise<VaultPosition[]> {
  const idBytes = Buffer.alloc(2)
  idBytes.writeUInt16LE(vault.vaultId)
  const accounts = await withRetry(() =>
    connection.getProgramAccounts(JUPITER_LEND_PROGRAM, {
      dataSlice: { offset: 10, length: 36 },
      filters: [
        { memcmp: { offset: 0, bytes: bs58.encode(POSITION_DISCRIMINATOR) } },
        { memcmp: { offset: 8, bytes: bs58.encode(idBytes) } },
      ],
    })
  )
  const shuffled = [...accounts].sort(() => Math.random() - 0.5)
  const out: VaultPosition[] = []
  for (const a of shuffled.slice(0, 15)) {
    if (out.length >= max) break
    const data = a.account.data
    const nftId = data.readUInt32LE(0)
    const positionMint = new PublicKey(data.subarray(4, 36)).toBase58()
    try {
      const state = await withRetry(() =>
        fetchPositionState(vault, nftId, connection)
      )
      if (!state) continue
      const collateral = BigInt(state.collateralAtomic.toString())
      const debt = BigInt(state.debtAtomic.toString())
      if (collateral === 0n) continue
      const largest = await withRetry(() =>
        connection.getTokenLargestAccounts(new PublicKey(positionMint))
      )
      const holder = largest.value.find((x) => x.amount === "1")
      if (!holder) continue
      const [info] = await accountsInfo([holder.address.toBase58()])
      if (!info) continue
      const owner = tokenOwner(info.data)
      const [funded] = await fundedWallets([owner], MIN_SOL_LAMPORTS)
      if (!funded) continue
      out.push({ vault, nftId, owner, collateral, debt })
    } catch {
      // unreadable candidate: next
    }
  }
  return out
}

const vaults = await liveVaults().catch(
  () => new Map<number, RawVault & { address?: string }>()
)

/**
 * Positions of the fee payers of recent successful txs on the vault
 * (active users), via the same NFT discovery the app uses.
 */
async function recentVaultPositions(
  vault: XStockBorrowVault,
  max: number
): Promise<VaultPosition[]> {
  const address = vaults.get(vault.vaultId)?.address
  if (!address) return []
  const sigs = await withRetry(() =>
    connection.getSignaturesForAddress(new PublicKey(address), { limit: 40 })
  )
  const owners: string[] = []
  for (const s of sigs) {
    if (s.err || owners.length >= max * 2) continue
    const tx = await withRetry(() =>
      connection.getParsedTransaction(s.signature, {
        maxSupportedTransactionVersion: 0,
      })
    ).catch(() => null)
    const payer = tx?.transaction.message.accountKeys
      .find((k) => k.signer)
      ?.pubkey.toBase58()
    if (payer && !owners.includes(payer)) owners.push(payer)
  }
  const funded = await fundedWallets(owners, MIN_SOL_LAMPORTS)
  const out: VaultPosition[] = []
  for (const owner of funded) {
    if (out.length >= max) break
    try {
      const nftId = await withRetry(() =>
        findExistingNftId(owner, vault, connection)
      )
      if (!nftId) continue
      const state = await withRetry(() =>
        fetchPositionState(vault, nftId, connection)
      )
      if (!state) continue
      const collateral = BigInt(state.collateralAtomic.toString())
      if (collateral === 0n) continue
      out.push({
        vault,
        nftId,
        owner,
        collateral,
        debt: BigInt(state.debtAtomic.toString()),
      })
    } catch {
      // unreadable candidate: next
    }
  }
  return out
}
const usdcStandIn = getAssociatedTokenAddress(
  JUPITER_LIQUIDITY_AUTHORITY,
  USDC_MINT,
  TOKEN_PROGRAM_ID
)

async function vaultScenario(
  scenario: string,
  attempts: {
    owner: string
    vault: XStockBorrowVault
    positionId: number
    legs: VaultLeg[]
    borrow?: bigint
  }[],
  skipReason: string
): Promise<void> {
  if (attempts.length === 0) {
    record({
      scenario,
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: skipReason,
    })
    return
  }
  let last = ""
  for (const a of attempts.slice(0, SIM_ATTEMPTS)) {
    try {
      const fee = a.borrow ? originationFeeAtomic(a.borrow, FEE_BPS) : 0n
      const feeIx =
        fee > 0n
          ? transferCheckedIx({
              tokenProgram: TOKEN_PROGRAM_ID,
              source: getAssociatedTokenAddress(
                a.owner,
                USDC_MINT,
                TOKEN_PROGRAM_ID
              ),
              mint: USDC_MINT,
              destination: usdcStandIn,
              owner: a.owner,
              amountAtomic: fee,
              decimals: USDC_DECIMALS,
            })
          : null
      const built = await withRetry(() =>
        buildVaultAction({
          vaultId: a.vault.vaultId,
          owner: a.owner,
          legs: a.legs,
          positionId: a.positionId,
          feeIx,
          connection,
          priority,
        })
      )
      const tx: BuiltTransaction = {
        transaction: built.transaction,
        blockhash: built.blockhash,
        lastValidBlockHeight: built.lastValidBlockHeight,
        label: built.label,
        protocol: "jupiter",
      }
      const v = await verify(
        [tx],
        a.owner,
        feeIx
          ? { mint: USDC_MINT, destination: usdcStandIn, amountAtomic: fee }
          : null
      )
      last = `${a.owner.slice(0, 6)}… vault ${a.vault.vaultId} nft ${a.positionId}${v.problems.length ? `; ${v.problems.join("; ")}` : ""}`
      const onlySim =
        v.problems.length > 0 &&
        v.problems.every((p) => p.startsWith("simulation failed"))
      if (v.ok) {
        record({
          scenario,
          status: "PASS",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        writeFixture(
          scenario,
          {
            venue: "jupiter",
            market: "jupiter-lend",
            vaultId: a.vault.vaultId,
            legs: a.legs.map((l) => ({
              ...l,
              amountAtomic: l.amountAtomic.toString(),
            })),
          },
          v
        )
        return
      }
      if (!onlySim) {
        record({
          scenario,
          status: "FAILED",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        return
      }
    } catch (err) {
      last = `${a.owner.slice(0, 6)}… ${errText(err)}`
    }
  }
  record({
    scenario,
    status: "FAILED",
    txs: 0,
    bytes: [],
    cu: "-",
    detail: `no candidate simulated ok; last: ${last}`,
  })
}

{
  const v77 = XSTOCK_BORROW_VAULTS.find((v) => v.vaultId === 77)!
  await vaultScenario(
    "jupiter-vault-deposit",
    tslaxHolders.map((owner) => ({
      owner,
      vault: v77,
      positionId: 0,
      legs: [{ action: "deposit", amountAtomic: 100_000n, max: false }],
    })),
    "no funded TSLAx holder"
  )
  const borrowable = XSTOCK_BORROW_VAULTS.filter((v) => {
    const raw = vaults.get(v.vaultId)
    return raw
      ? BigInt(parseLiveVault(raw).borrowableAtomic) >= 5_000_000n
      : false
  })
  console.log(
    `ℹ vaults with ≥ 5 USDC borrowable: ${borrowable.map((v) => v.vaultId).join(", ") || "none"}`
  )
  const positions77 = [
    ...(await recentVaultPositions(v77, 6).catch(() => [] as VaultPosition[])),
    ...(await vaultPositions(v77, 3).catch(() => [] as VaultPosition[])),
  ]
  console.log(
    `ℹ vault 77 positions sampled: ${positions77.length} (${positions77.filter((p) => p.debt > 0n).length} with debt)`
  )
  const borrowPositions: VaultPosition[] = []
  for (const v of borrowable.slice(0, 2)) {
    borrowPositions.push(
      ...(await recentVaultPositions(v, 4).catch(() => [] as VaultPosition[]))
    )
  }
  const priceOf = (v: XStockBorrowVault) => {
    const raw = vaults.get(v.vaultId)
    return raw ? BigInt(parseLiveVault(raw).oraclePriceOperateScaled) : 0n
  }
  const headroom = (p: VaultPosition) => {
    const raw = vaults.get(p.vault.vaultId)
    if (!raw) return 0n
    const live = parseLiveVault(raw)
    const value =
      (p.collateral *
        priceOf(p.vault) *
        BigInt(live.collateralFactor) *
        10n *
        10n ** 6n) /
      (10n ** BigInt(p.vault.collateralDecimals) * ONE * 10_000n)
    return value - p.debt
  }
  await vaultScenario(
    "jupiter-vault-borrow-fee",
    borrowPositions
      .filter((p) => headroom(p) >= 5_000_000n)
      .map((p) => ({
        owner: p.owner,
        vault: p.vault,
        positionId: p.nftId,
        legs: [{ action: "borrow", amountAtomic: 2_000_000n, max: false }],
        borrow: 2_000_000n,
      })),
    borrowable.length === 0
      ? "every registered vault has < 5 USDC borrowable liquidity right now"
      : "no sampled position with ≥ 5 USDC of borrow headroom"
  )
  const allPositions = [...positions77, ...borrowPositions]
  const debtors = allPositions.filter((p) => p.debt > 1_000_000n)
  const debtorUsdc = await ataBalances(
    debtors.map((p) => p.owner),
    USDC_MINT,
    TOKEN_PROGRAM_ID
  ).catch(() => new Map<string, bigint>())
  await vaultScenario(
    "jupiter-vault-repay",
    debtors
      .filter((p) => (debtorUsdc.get(p.owner) ?? 0n) >= 500_000n)
      .map((p) => ({
        owner: p.owner,
        vault: p.vault,
        positionId: p.nftId,
        legs: [{ action: "repay", amountAtomic: 500_000n, max: false }],
      })),
    "no sampled position with debt whose owner holds ≥ 0.5 USDC"
  )
  await vaultScenario(
    "jupiter-vault-withdraw",
    allPositions
      .filter(
        (p) =>
          p.collateral >= 1000n && (p.debt === 0n || headroom(p) > 1_000_000n)
      )
      .map((p) => ({
        owner: p.owner,
        vault: p.vault,
        positionId: p.nftId,
        legs: [
          {
            action: "withdraw",
            amountAtomic: p.collateral / 1000n,
            max: false,
          },
        ],
      })),
    "no sampled position with collateral and headroom"
  )
}

// ---- Jupiter Earn ----
console.log("\n── Jupiter Earn (USDC)")
async function earnScenario(
  scenario: string,
  owners: string[],
  action: "deposit" | "withdraw",
  skip: string
) {
  if (owners.length === 0) {
    record({
      scenario,
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: skip,
    })
    return
  }
  let last = ""
  // Earn withdrawals fail in simulation for some holders (the liquidity
  // layer's per-user balance), so more candidates are tried than elsewhere.
  for (const owner of owners.slice(0, MAX_CANDIDATES)) {
    try {
      const built = await withRetry(() =>
        buildEarnTx({
          owner,
          token: jlUsdc,
          action,
          amountAtomic: 1_000_000n,
          max: false,
          connection,
          priority,
        })
      )
      const v = await verify([built.tx], owner, null)
      last = `${owner.slice(0, 6)}…${built.addedAtaIx ? " (+create ATA)" : ""}${v.problems.length ? `; ${v.problems.join("; ")}` : ""}`
      if (v.ok) {
        record({
          scenario,
          status: "PASS",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        writeFixture(
          scenario,
          {
            venue: "jupiter",
            market: "jupiter-lend",
            earn: jlUsdc.jlToken,
            action,
            amountAtomic: "1000000",
          },
          v
        )
        return
      }
      if (!v.problems.every((p) => p.startsWith("simulation failed"))) {
        record({
          scenario,
          status: "FAILED",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        return
      }
    } catch (err) {
      last = `${owner.slice(0, 6)}… ${errText(err)}`
    }
  }
  record({
    scenario,
    status: "FAILED",
    txs: 0,
    bytes: [],
    cu: "-",
    detail: `no candidate simulated ok; last: ${last}`,
  })
}
await earnScenario(
  "jupiter-earn-deposit-usdc",
  usdcWallets,
  "deposit",
  "no wallet with ≥ 2 USDC and SOL"
)
const jlBalances = await ataBalances(
  jlHolders,
  jlUsdc.jlToken,
  TOKEN_PROGRAM_ID
).catch(() => new Map<string, bigint>())
await earnScenario(
  "jupiter-earn-withdraw-usdc",
  jlHolders.filter((o) => (jlBalances.get(o) ?? 0n) >= 2_000_000n),
  "withdraw",
  "no funded jlUSDC holder"
)

// ---- Liquidity authority re-assert (§28 U18) ----
console.log("\n── JUPITER_LIQUIDITY_AUTHORITY")
{
  const vault = XSTOCK_BORROW_VAULTS.find((v) => v.vaultId === 77)!
  const address = vaults.get(77)?.address
  const owners = new Map<string, number>()
  let seen = 0
  if (address) {
    try {
      const sigs = await withRetry(() =>
        connection.getSignaturesForAddress(new PublicKey(address), {
          limit: 15,
        })
      )
      for (const s of sigs) {
        if (s.err || seen >= 3) continue
        const tx = await withRetry(() =>
          connection.getParsedTransaction(s.signature, {
            maxSupportedTransactionVersion: 0,
          })
        )
        if (!tx?.meta || tx.meta.err) continue
        const signers = new Set(
          tx.transaction.message.accountKeys
            .filter((k) => k.signer)
            .map((k) => k.pubkey.toBase58())
        )
        const found = new Set<string>()
        for (const b of [
          ...(tx.meta.preTokenBalances ?? []),
          ...(tx.meta.postTokenBalances ?? []),
        ]) {
          if (!b.owner || signers.has(b.owner)) continue
          if (b.mint !== vault.collateralMint && b.mint !== USDC_MINT) continue
          found.add(b.owner)
        }
        if (found.size === 0) continue
        seen++
        for (const o of found) owners.set(o, (owners.get(o) ?? 0) + 1)
      }
    } catch (err) {
      console.log(`ℹ authority discovery failed: ${errText(err)}`)
    }
  }
  const ranked = [...owners].sort((a, b) => b[1] - a[1])
  check(
    "JUPITER_LIQUIDITY_AUTHORITY matches live vault-77 operate txs",
    seen > 0 &&
      ranked.length === 1 &&
      ranked[0][0] === JUPITER_LIQUIDITY_AUTHORITY,
    `${seen} tx(s): ${ranked.map(([o, n]) => `${o}×${n}`).join(", ") || "none"}`
  )
}

// ---- Jupiter Metis swap (§13) ----
console.log("\n── Jupiter Metis swap")
{
  // The curated list's decimals and token programs match chain.
  const list = swapTokens()
  const infos = await withRetry(() => accountsInfo(list.map((t) => t.mint)))
  const wrong = list.filter((t, i) => {
    const info = infos[i]
    if (!info) return true
    const program =
      t.tokenProgram === "token-2022" ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID
    return info.owner !== program || info.data[44] !== t.decimals
  })
  check(
    "SWAP_TOKENS decimals and token programs match chain",
    wrong.length === 0,
    wrong.map((t) => t.symbol).join(", ") || `${list.length} tokens`
  )
}

async function swapScenario(
  scenario: string,
  owners: string[],
  inputMint: string,
  outputMint: string,
  amountAtomic: bigint,
  feeAccount: string,
  feeMint: string,
  skip: string
) {
  if (owners.length === 0) {
    record({
      scenario,
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: skip,
    })
    return
  }
  let last = ""
  for (const owner of owners.slice(0, SIM_ATTEMPTS)) {
    try {
      const built = await withRetry(() =>
        buildSwapTx({
          owner,
          inputMint,
          outputMint,
          amountAtomic,
          slippageBps: 100,
          feeBps: FEE_BPS * 2,
          feeAccount,
          connection,
          priority,
        })
      )
      const pf = built.quote.platformFee
      const feeValid =
        !!pf && pf.feeBps === FEE_BPS * 2 && BigInt(pf.amount) > 0n
      const v = await verify(
        [built.tx],
        owner,
        feeValid && pf
          ? {
              mint: feeMint,
              destination: feeAccount,
              amountAtomic: BigInt(pf.amount),
            }
          : null
      )
      if (!feeValid)
        v.problems.push(`platform fee ${JSON.stringify(pf ?? null)}`)
      const g = built.groups
      last = `${owner.slice(0, 6)}… platform fee ${pf?.amount ?? 0} (${pf?.feeBps ?? 0} bps); groups other ${g.other} setup ${g.setup} cleanup ${g.cleanup} luts ${g.luts}${v.problems.length ? `; ${v.problems.join("; ")}` : ""}`
      if (v.problems.length === 0) {
        record({
          scenario,
          status: "PASS",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        writeFixture(
          scenario,
          {
            venue: "jupiter",
            market: "swap",
            inputMint,
            outputMint,
            amountAtomic: amountAtomic.toString(),
          },
          v
        )
        return
      }
      if (!v.problems.every((p) => p.startsWith("simulation failed"))) {
        record({
          scenario,
          status: "FAILED",
          txs: 1,
          bytes: [built.bytes],
          cu: cuText(v, 1),
          detail: last,
        })
        return
      }
    } catch (err) {
      last = `${owner.slice(0, 6)}… ${errText(err)}`
    }
  }
  record({
    scenario,
    status: "FAILED",
    txs: 0,
    bytes: [],
    cu: "-",
    detail: `no candidate simulated ok; last: ${last}`,
  })
}
function requiredStockVariant(ticker: string, issuer: string): TokenVariant {
  const variant = variantsFor(ticker).find(
    (v) => v.issuer === issuer && v.executable
  )
  if (!variant) throw new Error(`no executable ${issuer} variant for ${ticker}`)
  return variant
}

function tokenProgramOf(variant: TokenVariant): string {
  return variant.tokenProgram === "token-2022"
    ? TOKEN_2022_PROGRAM_ID
    : TOKEN_PROGRAM_ID
}

function centiTokenAmount(variant: TokenVariant): bigint {
  return 10n ** BigInt(variant.decimals) / 100n
}

async function stockWallets(
  variant: TokenVariant,
  minAtomic: bigint
): Promise<string[]> {
  const candidates = [
    ...new Set([
      ...(await recentHolders(variant.address, minAtomic)),
      ...(await safe(
        `${variant.symbol} largest holders`,
        () => holders(variant.address, minAtomic),
        [] as string[]
      )),
    ]),
  ]
  const funded = await safe(
    `${variant.symbol} funded wallets`,
    () => fundedWallets(candidates, MIN_SOL_LAMPORTS),
    [] as string[]
  )
  const balances = await safe(
    `${variant.symbol} balances`,
    () => ataBalances(funded, variant.address, tokenProgramOf(variant)),
    new Map<string, bigint>()
  )
  return funded
    .filter((owner) => (balances.get(owner) ?? 0n) >= minAtomic)
    .slice(0, MAX_CANDIDATES)
}

async function rfqScenario(
  scenario: string,
  owners: string[],
  inputMint: string,
  outputMint: string,
  amountAtomic: bigint,
  skip: string
) {
  if (owners.length === 0) {
    record({
      scenario,
      status: "SKIPPED",
      txs: 0,
      bytes: [],
      cu: "-",
      detail: skip,
    })
    return
  }
  let last = ""
  for (const owner of owners.slice(0, SIM_ATTEMPTS)) {
    try {
      const order = await withRetry(() =>
        fetchSwapV2Order({
          inputMint,
          outputMint,
          amountAtomic,
          slippageBps: 100,
          taker: owner,
        })
      )
      if (!order.transaction) throw new Error("order omitted a transaction")
      const bytes = base64ToBytes(order.transaction)
      const problems: string[] = []
      if (bytes.length > MAX_TX_BYTES)
        problems.push(`tx ${bytes.length} B > ${MAX_TX_BYTES}`)
      try {
        assertRequiredSigner(bytes, owner)
      } catch (err) {
        problems.push(errText(err))
      }
      if (!order.requestId) problems.push("missing requestId")
      const venue = rfqVenueFee(order)
      const sim = await simulate({
        transaction: order.transaction,
        blockhash: "",
        lastValidBlockHeight: 0,
      }).catch((err) => ({
        ok: false,
        units: null,
        error: errText(err),
        feeTransfers: 0,
      }))
      const simNote = sim.ok
        ? `best-effort local simulation ok (${sim.units ?? "?"} CU, not authoritative)`
        : `managed-order local simulation incomplete: ${sim.error ?? "unknown"}`
      last = `${owner.slice(0, 6)}… Cantle fee 0; venue fee ${venue ? `${venue.amountAtomic}@${venue.bps}bps` : "none"}; gasless=${order.gasless === true}; ${simNote}${problems.length ? `; ${problems.join("; ")}` : ""}`
      if (problems.length === 0) {
        record({
          scenario,
          status: "PASS",
          txs: 1,
          bytes: [bytes.length],
          cu: sim.units === null ? "managed" : `${sim.units}/managed`,
          detail: last,
        })
        return
      }
      record({
        scenario,
        status: "FAILED",
        txs: 1,
        bytes: [bytes.length],
        cu: sim.units === null ? "managed" : `${sim.units}/managed`,
        detail: last,
      })
      return
    } catch (err) {
      if (err instanceof ApiError && err.code === "no_route") {
        record({
          scenario,
          status: "NO_ROUTE",
          txs: 0,
          bytes: [],
          cu: "-",
          detail: `${owner.slice(0, 6)}… ${errText(err.extra?.detail ?? err.message)}`,
        })
        return
      }
      last = `${owner.slice(0, 6)}… ${errText(err)}`
    }
  }
  record({
    scenario,
    status: "FAILED",
    txs: 0,
    bytes: [],
    cu: "-",
    detail: `no candidate produced a valid managed order; last: ${last}`,
  })
}

{
  // Stand-in fee accounts: existing token accounts of the direction-aware fee mint.
  const solVault = (await snapshotOf("kamino-main", mSol)).supplyVault
  const usdcVault = (await snapshotOf("kamino-main", mUsdc)).supplyVault
  const solOwners = await safe(
    "SOL wallets",
    () => fundedWallets([...usdcCandidates, ...tslaCandidates], 100_000_000),
    [] as string[]
  )
  await swapScenario(
    "swap-usdc-sol",
    usdcWallets,
    USDC_MINT,
    WSOL_MINT,
    1_000_000n,
    solVault,
    WSOL_MINT,
    "no wallet with ≥ 2 USDC and SOL"
  )
  await swapScenario(
    "swap-sol-usdc",
    solOwners,
    WSOL_MINT,
    USDC_MINT,
    10_000_000n,
    usdcVault,
    USDC_MINT,
    "no wallet with ≥ 0.1 SOL"
  )

  await swapScenario(
    "swap-usdc-tslax",
    usdcWallets,
    USDC_MINT,
    TSLAX_MINT,
    1_000_000n,
    usdcVault,
    USDC_MINT,
    "no wallet with ≥ 2 USDC and SOL"
  )

  const nvdaX = requiredStockVariant("NVDA", "xstocks")
  const nvdaBackpack = requiredStockVariant("NVDA", "backpack")
  const nvdaOndo = requiredStockVariant("NVDA", "ondo")
  const xAmount = centiTokenAmount(nvdaX)
  const backpackAmount = centiTokenAmount(nvdaBackpack)
  const ondoAmount = centiTokenAmount(nvdaOndo)
  const [xStockOwners, backpackOwners, ondoOwners] = [
    await stockWallets(nvdaX, xAmount),
    await stockWallets(nvdaBackpack, backpackAmount),
    await stockWallets(nvdaOndo, ondoAmount),
  ]
  console.log(
    `ℹ stock sell wallets: NVDAx ${xStockOwners.length}, NVDA ${backpackOwners.length}, NVDAon ${ondoOwners.length}`
  )

  await swapScenario(
    "stock-buy-xstocks-nvdax",
    usdcWallets,
    USDC_MINT,
    nvdaX.address,
    1_000_000n,
    usdcVault,
    USDC_MINT,
    "no wallet with ≥ 1 USDC and SOL"
  )
  await swapScenario(
    "stock-sell-xstocks-nvdax",
    xStockOwners,
    nvdaX.address,
    USDC_MINT,
    xAmount,
    usdcVault,
    USDC_MINT,
    "no funded wallet with enough NVDAx"
  )
  await swapScenario(
    "stock-buy-backpack-nvda",
    usdcWallets,
    USDC_MINT,
    nvdaBackpack.address,
    1_000_000n,
    usdcVault,
    USDC_MINT,
    "no wallet with ≥ 1 USDC and SOL"
  )
  await swapScenario(
    "stock-sell-backpack-nvda",
    backpackOwners,
    nvdaBackpack.address,
    USDC_MINT,
    backpackAmount,
    usdcVault,
    USDC_MINT,
    "no funded wallet with enough Backpack NVDA"
  )
  await rfqScenario(
    "stock-buy-ondo-nvdaon",
    usdcWallets,
    USDC_MINT,
    nvdaOndo.address,
    1_000_000n,
    "no wallet with ≥ 1 USDC and SOL"
  )
  await rfqScenario(
    "stock-sell-ondo-nvdaon",
    ondoOwners,
    nvdaOndo.address,
    USDC_MINT,
    ondoAmount,
    "no funded wallet with enough NVDAon"
  )
}

// ---- Streamflow staking (§18) ----
// Simulated only once Cantle's own pool exists: the builders read the pool,
// its reward pools and the owner's entries, so a stand-in pool would not
// exercise the same accounts. Until then the scenario is SKIPPED.
record({
  scenario: "streamflow-stake-unstake-claim",
  status: "SKIPPED",
  txs: 0,
  bytes: [],
  cu: "-",
  detail: process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL
    ? "needs a wallet holding $CANTLE; simulate from /cantle after launch"
    : "NEXT_PUBLIC_CANTLE_STAKE_POOL is not set (the $CANTLE pool is created at launch)",
})

// ---- Table ----
console.log("\nScenario | Status | Txs | Bytes per tx | CU used/limit | Detail")
console.log("---|---|---|---|---|---")
for (const r of rows) {
  console.log(
    `${r.scenario} | ${r.status} | ${r.txs} | ${r.bytes.join(" + ") || "-"} | ${r.cu} | ${r.detail}`
  )
}
const counts = { PASS: 0, SKIPPED: 0, FAILED: 0, NO_ROUTE: 0 }
for (const r of rows) counts[r.status]++
console.log(
  `\nPASS ${counts.PASS} · SKIPPED ${counts.SKIPPED} · NO_ROUTE ${counts.NO_ROUTE} · FAILED ${counts.FAILED}`
)
finish()
