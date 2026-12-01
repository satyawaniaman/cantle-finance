import "server-only"

// Settlement and reconciliation (design §14.5). Works per wallet: one live
// read of the whole wallet, the net rule, then settleKey for every credited
// key and every key with a due row. Writes are version-guarded, debits and
// voids first (round 1), then settlements (round 2).
import { logWarn } from "@/lib/errors/redact"
import {
  keyRows,
  keyStatement,
  nftRows,
  oldestValidatedAgeHours,
  oldestWallets,
  pendingRows,
  topWallets,
  touchValidated,
  type KeyRow,
  type PendingDbRow,
  type Sql,
} from "@/lib/points/db.server"
import { readWalletsLive, type WalletKeys } from "@/lib/points/live.server"
import { MissingPriceError } from "@/lib/points/net"
import {
  PHASE1_TIME_MS,
  PHASE1_WALLETS,
  planReconcileRun,
  RUN_TIME_MS,
} from "@/lib/points/plan"
import {
  settleWalletPure,
  type PendingRow,
  type SettleResult,
} from "@/lib/points/rules"

export interface SettleOutcome {
  settled: number
  reconciled: number
  skipped: "live_read_failed" | null
}

interface WalletState {
  keys: KeyRow[]
  pending: PendingDbRow[]
  walletKeys: WalletKeys
}

async function loadWallet(sql: Sql, wallet: string): Promise<WalletState> {
  const [keys, pending, nfts] = await Promise.all([
    keyRows(sql, wallet),
    pendingRows(sql, wallet),
    nftRows(sql, wallet),
  ])
  return {
    keys,
    pending,
    walletKeys: {
      wallet,
      keys: keys.map((k) => ({
        positionKey: k.positionKey,
        side: k.side,
        mint: k.mint,
      })),
      nfts,
    },
  }
}

function dueRows(
  pending: readonly PendingDbRow[],
  key: string,
  nowSec: number
): PendingRow[] {
  return pending
    .filter((p) => p.positionKey === key && p.unlockAt <= nowSec)
    .map((p) => ({
      id: p.id,
      amountAtomic: p.amountAtomic,
      points: p.points,
      unlockAt: p.unlockAt,
    }))
}

async function writeResult(
  sql: Sql,
  wallet: string,
  key: KeyRow,
  r: SettleResult
): Promise<boolean> {
  return keyStatement(sql, {
    wallet,
    positionKey: key.positionKey,
    version: key.version,
    nextAtomic: r.next.creditedAtomic,
    nextPoints: r.next.creditedPoints,
    validated: true,
    updates: r.settled.map((s) => ({
      id: s.id,
      status: s.status,
      points: s.points,
      amountAtomic: null,
      settledAtomic: s.settledAtomic,
    })),
    debit: r.reconcile
      ? {
          kind: "reconcile",
          atomic: r.reconcile.atomic,
          points: r.reconcile.points,
        }
      : null,
    signature: null,
  })
}

/** Steps 3–5 of settleWallet for one wallet whose live legs are read. */
async function applyWallet(
  sql: Sql,
  wallet: string,
  state: WalletState,
  legs: Parameters<typeof settleWalletPure>[1]
): Promise<SettleOutcome> {
  const nowSec = Math.floor(Date.now() / 1000)
  const input = new Map(
    state.keys.map((k) => [
      k.positionKey,
      {
        state: {
          creditedAtomic: k.creditedAtomic,
          creditedPoints: k.creditedPoints,
        },
        due: dueRows(state.pending, k.positionKey, nowSec),
      },
    ])
  )
  let results: Map<string, SettleResult>
  try {
    results = settleWalletPure(input, legs)
  } catch (err) {
    if (err instanceof MissingPriceError) {
      logWarn("points", `settle skipped ${wallet} live_read_failed`)
      return { settled: 0, reconciled: 0, skipped: "live_read_failed" }
    }
    throw err
  }
  const byKey = new Map(state.keys.map((k) => [k.positionKey, k]))
  const debits: [KeyRow, SettleResult][] = []
  const settles: [KeyRow, SettleResult][] = []
  const unchanged: string[] = []
  for (const [key, r] of results) {
    const row = byKey.get(key)!
    const settlesPoints = r.settled.some((s) => s.status === "settled")
    const changed = r.reconcile !== null || r.settled.length > 0
    if (!changed) unchanged.push(key)
    else if (r.reconcile || !settlesPoints) debits.push([row, r])
    else settles.push([row, r])
  }
  let settled = 0
  let reconciled = 0
  for (const [row, r] of debits) {
    if (!(await writeResult(sql, wallet, row, r))) {
      logWarn(
        "points",
        `version conflict on ${row.positionKey}; stopping before round 2`
      )
      return { settled, reconciled, skipped: null }
    }
    if (r.reconcile) reconciled++
  }
  for (const [row, r] of settles) {
    if (await writeResult(sql, wallet, row, r)) settled++
    else logWarn("points", `version conflict on ${row.positionKey}; skipped`)
  }
  await touchValidated(sql, unchanged)
  return { settled, reconciled, skipped: null }
}

export async function settleWallet(
  sql: Sql,
  wallet: string
): Promise<SettleOutcome> {
  const state = await loadWallet(sql, wallet)
  if (state.keys.length === 0)
    return { settled: 0, reconciled: 0, skipped: null }
  const live = (await readWalletsLive([state.walletKeys])).get(wallet)
  if (!live || !live.ok) {
    logWarn("points", `settle skipped ${wallet} live_read_failed`)
    return { settled: 0, reconciled: 0, skipped: "live_read_failed" }
  }
  return applyWallet(sql, wallet, state, live.legs)
}

export interface ReconcileReport {
  phase1Wallets: number
  phase2Wallets: number
  keys: number
  debited: number
  settled: number
  skippedWallets: number
  stoppedEarly: boolean
  oldestUnreconciledAgeHours: number | null
}

async function runBatch(
  sql: Sql,
  wallets: readonly string[],
  report: ReconcileReport
): Promise<void> {
  const states = await Promise.all(wallets.map((w) => loadWallet(sql, w)))
  const live = await readWalletsLive(states.map((s) => s.walletKeys))
  for (let i = 0; i < wallets.length; i++) {
    const l = live.get(wallets[i])
    report.keys += states[i].keys.length
    if (!l || !l.ok) {
      report.skippedWallets++
      continue
    }
    const r = await applyWallet(sql, wallets[i], states[i], l.legs)
    if (r.skipped) report.skippedWallets++
    report.debited += r.reconciled
    report.settled += r.settled
  }
}

/** The daily cron (§14.5): phase 1 top wallets, phase 2 oldest validated. */
export async function reconcileRun(sql: Sql): Promise<ReconcileReport> {
  const started = Date.now()
  const [top, oldest] = await Promise.all([
    topWallets(sql, PHASE1_WALLETS),
    oldestWallets(sql),
  ])
  const plan = planReconcileRun({ top, oldest })
  const report: ReconcileReport = {
    phase1Wallets: 0,
    phase2Wallets: 0,
    keys: 0,
    debited: 0,
    settled: 0,
    skippedWallets: 0,
    stoppedEarly: false,
    oldestUnreconciledAgeHours: null,
  }
  for (let i = 0; i < plan.phase1.length; i += 25) {
    if (Date.now() - started > PHASE1_TIME_MS) {
      report.stoppedEarly = true
      break
    }
    const batch = plan.phase1.slice(i, i + 25)
    await runBatch(sql, batch, report)
    report.phase1Wallets += batch.length
  }
  for (let i = 0; i < plan.phase2.length; i += 100) {
    if (Date.now() - started > RUN_TIME_MS) {
      report.stoppedEarly = true
      break
    }
    const batch = plan.phase2.slice(i, i + 100)
    await runBatch(sql, batch, report)
    report.phase2Wallets += batch.length
  }
  report.oldestUnreconciledAgeHours = await oldestValidatedAgeHours(sql)
  return report
}
