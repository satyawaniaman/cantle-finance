import "server-only"

// $CANTLE page data (design §17, addendum M3): launch facts, token price,
// supply and burn, on-chain fee revenue, and the published buybacks.
//
// Caching is in memory, per instance: `{ value, computedAt, inFlight }` with
// a 300 s TTL; concurrent requests share one in-flight computation. Revenue
// is scanned from the treasury fee ATAs (the CANTLE ATA is skipped): a cold
// scan stops after 10 s with `partial: true`, keeps a per-ATA `before`
// cursor, and continues backwards on the next recompute; later recomputes
// list only signatures newer than the per-ATA `until` cursor. Buckets older
// than 90 days are dropped.
import { PublicKey, type Connection } from "@solana/web3.js"

import { BUYBACKS, type BuybackEntry } from "@/content/buybacks"
import { serverEnv } from "@/lib/env/server"
import { logWarn } from "@/lib/errors/redact"
import { feeMints, getFeeConfig } from "@/lib/fees/config.server"
import { softBase58 } from "@/lib/fees/env-parse"
import { fetchUsdPrices } from "@/lib/jupiter/api.server"
import { readKaminoReferral } from "@/lib/kamino/sdk"
import {
  getServerConnection,
  getServerMeter,
  getServerRpcRoute,
} from "@/lib/solana/connection.server"
import { swapTokens } from "@/lib/swap/tokens"
import { CANTLE_LAUNCH } from "@/lib/token/cantle"
import {
  annualize,
  classifyInflow,
  utcDay,
  type RevenueSource,
} from "@/lib/token/revenue"

export const STATS_TTL_MS = 300_000
const COLD_SCAN_BUDGET_MS = 10_000
const MAX_SIGNATURES_PER_ATA = 2_000
const WINDOW_DAYS = 90
const TX_BATCH = 50

export interface RevenueDay {
  date: string
  usd: number
  bySource: { origination: number; swap: number; kaminoReferrer: number }
}

export interface CantleStats {
  launch: typeof CANTLE_LAUNCH
  token: null | {
    mint: string
    decimals: number
    priceUsd: number | null
    supplyAtomic: string
    burnedAtomic: string
    fdvUsd: number | null
  }
  revenue: null | {
    annualizedUsd: number
    last30dUsd: number
    series: RevenueDay[]
    kaminoReferrerUnclaimedUsd: number
    partial: boolean
    asOf: string
  }
  buybacks: readonly BuybackEntry[]
  treasury: string | null
}

interface AtaScan {
  mint: string
  decimals: number
  /** Newest processed signature (scan forward from here). */
  until: string | null
  /** Oldest reached signature while the backfill is incomplete. */
  before: string | null
  backfillDone: boolean
  scanned: number
  /** day → source → atomic */
  days: Map<string, { origination: bigint; swap: bigint }>
}

const scans = new Map<string, AtaScan>()
let cache: { value: CantleStats; computedAt: number } | null = null
let inFlight: Promise<CantleStats> | null = null

function decimalsOf(mint: string): number {
  return swapTokens().find((t) => t.mint === mint)?.decimals ?? 6
}

async function scanSignatures(
  connection: Connection,
  ata: string,
  opts: { before?: string; until?: string },
  deadline: number,
  onTx: (sig: string, blockTime: number | null) => void,
  scan: AtaScan,
  treasury: string
): Promise<{ newest: string | null; oldest: string | null; done: boolean }> {
  let newest: string | null = null
  let oldest: string | null = null
  let before = opts.before
  const cutoff = Date.now() / 1000 - WINDOW_DAYS * 86_400
  while (Date.now() < deadline && scan.scanned < MAX_SIGNATURES_PER_ATA) {
    const sigs = await connection.getSignaturesForAddress(
      new PublicKey(ata),
      { limit: 1000, before, until: opts.until },
      "confirmed"
    )
    if (sigs.length === 0) return { newest, oldest, done: true }
    newest ??= sigs[0].signature
    const ok = sigs.filter((s) => !s.err && (s.blockTime ?? 0) >= cutoff)
    for (let i = 0; i < ok.length; i += TX_BATCH) {
      if (Date.now() >= deadline) return { newest, oldest, done: false }
      const batch = ok.slice(i, i + TX_BATCH)
      const txs = await connection.getTransactions(
        batch.map((s) => s.signature),
        { commitment: "confirmed", maxSupportedTransactionVersion: 0 }
      )
      txs.forEach((tx, j) => {
        scan.scanned++
        if (!tx?.meta) return
        const msg = tx.transaction.message
        const keys = [
          ...msg.staticAccountKeys.map((k) => k.toBase58()),
          ...(tx.meta.loadedAddresses?.writable ?? []).map((k) => k.toBase58()),
          ...(tx.meta.loadedAddresses?.readonly ?? []).map((k) => k.toBase58()),
        ]
        const bal = (b: {
          accountIndex: number
          mint: string
          owner?: string
          uiTokenAmount: { amount: string }
        }) => ({
          accountIndex: b.accountIndex,
          mint: b.mint,
          owner: b.owner ?? null,
          amount: b.uiTokenAmount.amount,
        })
        const verdict = classifyInflow(
          {
            accountKeys: keys,
            topLevelPrograms: msg.compiledInstructions.map(
              (ix) => keys[ix.programIdIndex]
            ),
            preTokenBalances: (tx.meta.preTokenBalances ?? []).map(bal),
            postTokenBalances: (tx.meta.postTokenBalances ?? []).map(bal),
          },
          ata,
          scan.mint,
          treasury
        )
        if (verdict.revenue) {
          const day = utcDay(tx.blockTime ?? batch[j].blockTime ?? 0)
          const bucket = scan.days.get(day) ?? { origination: 0n, swap: 0n }
          bucket[verdict.source as RevenueSource] += verdict.amountAtomic
          scan.days.set(day, bucket)
        }
        onTx(batch[j].signature, tx.blockTime ?? null)
      })
    }
    oldest = sigs[sigs.length - 1].signature
    if ((sigs[sigs.length - 1].blockTime ?? 0) < cutoff || sigs.length < 1000)
      return { newest, oldest, done: true }
    before = oldest
  }
  // Out of time → resume later; at the signature cap → stop (partial history).
  return { newest, oldest, done: scan.scanned >= MAX_SIGNATURES_PER_ATA }
}

async function computeRevenue(
  connection: Connection,
  treasury: string,
  cantleMint: string | null
): Promise<CantleStats["revenue"]> {
  const fees = await getFeeConfig(connection)
  const atas = new Map<string, string>()
  for (const m of feeMints()) {
    if (m.mint === cantleMint) continue
    const ata = fees.feeAtaFor(m.mint, m.tokenProgram)
    if (ata) atas.set(ata, m.mint)
  }
  const deadline = Date.now() + COLD_SCAN_BUDGET_MS
  let partial = false
  for (const [ata, mint] of atas) {
    const scan =
      scans.get(ata) ??
      ({
        mint,
        decimals: decimalsOf(mint),
        until: null,
        before: null,
        backfillDone: false,
        scanned: 0,
        days: new Map(),
      } satisfies AtaScan)
    scans.set(ata, scan)
    if (Date.now() >= deadline) {
      partial = true
      continue
    }
    // Newer signatures first (forward from the cursor), then the backfill.
    if (scan.until) {
      const fwd = await scanSignatures(
        connection,
        ata,
        { until: scan.until },
        deadline,
        () => {},
        scan,
        treasury
      )
      if (fwd.newest) scan.until = fwd.newest
    }
    if (!scan.backfillDone) {
      const back = await scanSignatures(
        connection,
        ata,
        { before: scan.before ?? undefined },
        deadline,
        () => {},
        scan,
        treasury
      )
      scan.until ??= back.newest
      if (back.oldest) scan.before = back.oldest
      scan.backfillDone = back.done
      if (!back.done || scan.scanned >= MAX_SIGNATURES_PER_ATA) partial = true
    }
  }

  // USD at the current price (an approximation; stablecoins dominate).
  const mints = [...new Set([...scans.values()].map((s) => s.mint))]
  const prices = mints.length > 0 ? await fetchUsdPrices(mints) : new Map()
  const cutoffDay = utcDay(Date.now() / 1000 - WINDOW_DAYS * 86_400)
  const series = new Map<string, RevenueDay>()
  for (const scan of scans.values()) {
    const usd = prices.get(scan.mint) ?? null
    for (const [day, b] of scan.days) {
      if (day < cutoffDay) {
        scan.days.delete(day)
        continue
      }
      if (usd === null) continue
      const row =
        series.get(day) ??
        ({
          date: day,
          usd: 0,
          bySource: { origination: 0, swap: 0, kaminoReferrer: 0 },
        } satisfies RevenueDay)
      const o = (Number(b.origination) / 10 ** scan.decimals) * usd
      const s = (Number(b.swap) / 10 ** scan.decimals) * usd
      row.bySource.origination += o
      row.bySource.swap += s
      row.usd += o + s
      series.set(day, row)
    }
  }
  const sorted = [...series.values()].sort((a, b) =>
    a.date.localeCompare(b.date)
  )
  const last30Cutoff = utcDay(Date.now() / 1000 - 30 * 86_400)
  const last30dUsd = sorted
    .filter((d) => d.date >= last30Cutoff)
    .reduce((a, d) => a + d.usd, 0)

  let kaminoReferrerUnclaimedUsd = 0
  const referrer = softBase58(
    process.env.NEXT_PUBLIC_KAMINO_REFERRER,
    "NEXT_PUBLIC_KAMINO_REFERRER"
  )
  if (referrer) {
    try {
      const snap = await readKaminoReferral({
        rpcUrl: serverEnv.SOLANA_RPC_URL,
        meter: getServerMeter(),
        route: getServerRpcRoute(),
        referrer,
      })
      const fees = snap.markets.flatMap((m) => m.fees)
      const p = await fetchUsdPrices(fees.map((f) => f.mint))
      for (const f of fees) {
        const usd = p.get(f.mint)
        if (usd)
          kaminoReferrerUnclaimedUsd +=
            (Number(f.unclaimedAtomic) / 10 ** decimalsOf(f.mint)) * usd
      }
    } catch (err) {
      logWarn("cantle", "kamino referrer read failed:", err)
    }
  }

  return {
    annualizedUsd: annualize(last30dUsd),
    last30dUsd,
    series: sorted,
    kaminoReferrerUnclaimedUsd,
    partial,
    asOf: new Date().toISOString(),
  }
}

async function computeToken(
  connection: Connection,
  mint: string
): Promise<CantleStats["token"]> {
  const [supply, prices] = await Promise.all([
    connection.getTokenSupply(new PublicKey(mint), "confirmed"),
    fetchUsdPrices([mint]).catch(() => new Map<string, number | null>()),
  ])
  const decimals = supply.value.decimals
  const supplyAtomic = BigInt(supply.value.amount)
  const initial = BigInt(CANTLE_LAUNCH.totalSupply) * 10n ** BigInt(decimals)
  const burned = initial > supplyAtomic ? initial - supplyAtomic : 0n
  const priceUsd = prices.get(mint) ?? null
  return {
    mint,
    decimals,
    priceUsd,
    supplyAtomic: supplyAtomic.toString(),
    burnedAtomic: burned.toString(),
    fdvUsd:
      priceUsd === null
        ? null
        : (Number(supplyAtomic) / 10 ** decimals) * priceUsd,
  }
}

async function compute(): Promise<CantleStats> {
  const connection = getServerConnection()
  const mint =
    softBase58(
      process.env.NEXT_PUBLIC_CANTLE_MINT,
      "NEXT_PUBLIC_CANTLE_MINT"
    ) ?? null
  const treasury =
    softBase58(serverEnv.CANTLE_TREASURY, "CANTLE_TREASURY") ?? null
  const [token, revenue] = await Promise.all([
    mint
      ? computeToken(connection, mint).catch((err) => {
          logWarn("cantle", "token read failed:", err)
          return null
        })
      : Promise.resolve(null),
    treasury
      ? computeRevenue(connection, treasury, mint).catch((err) => {
          logWarn("cantle", "revenue scan failed:", err)
          return null
        })
      : Promise.resolve(null),
  ])
  return { launch: CANTLE_LAUNCH, token, revenue, buybacks: BUYBACKS, treasury }
}

/** Cached 300 s per instance; concurrent callers share one computation. */
export async function getCantleStats(): Promise<CantleStats> {
  if (cache && Date.now() - cache.computedAt < STATS_TTL_MS) return cache.value
  inFlight ??= compute()
    .then((value) => {
      cache = { value, computedAt: Date.now() }
      return value
    })
    .finally(() => {
      inFlight = null
    })
  return inFlight
}
