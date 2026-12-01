#!/usr/bin/env bun
// Live check: do the Kamino registries (lib/kamino/reserves.ts) still match
// the live markets, and does Cantle's read layer (lib/kamino/sdk.ts) agree
// with Kamino's own metrics? Run with `bun run check:kamino` (the script
// imports a server-only module, so package.json runs it with
// `--conditions=react-server`).
//
// Per market (xStocks and Main, design §25.2):
// - every registered reserve exists in the metrics API and its mint matches;
// - the market LUT matches the v2 market API;
// - every registered reserve loads on chain with `hasValidOraclePrice()`;
// - borrow APY (`totalBorrowAPY(instant)`) is within 5 bps of the API;
// - deposit APY follows the KAMINO_INCLUDE_RESERVE_REWARDS_APY rule: fails,
//   naming the constant, when the other candidate is the one that matches;
// - |calculateAPYFromAPR(calculateBorrowAPR(instant, 0)) − totalBorrowAPY| < 1e-9;
// - oracle vs cached price staleness is printed, never failed on.
//
// RPC: CHECK_RPC_URL when set (e.g. a public endpoint while the server key
// is throttled), else SOLANA_RPC_URL. The URL is never printed.
import { redactSecrets, registerSecretStrings } from "@/lib/errors/redact"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
import {
  KAMINO_INCLUDE_RESERVE_REWARDS_APY,
  KAMINO_MARKETS,
  KAMINO_USDC_BORROW,
  KAMINO_XSTOCK_COLLATERALS,
  type KaminoMarketKey,
} from "@/lib/kamino/reserves"
import { readKaminoMarket, type KaminoReserveSnapshot } from "@/lib/kamino/sdk"
import { check, finish } from "./lib/check.mjs"

const APY_TOLERANCE = 0.0005 // 5 bps
const CONVERSION_TOLERANCE = 1e-9
const APY_REREADS = 3
const MARKETS_URL = "https://api.kamino.finance/v2/kamino-market"
const metricsUrl = (market: string) =>
  `https://api.kamino.finance/kamino-market/${market}/reserves/metrics`

interface RawReserveMetric {
  reserve: string
  liquidityToken: string
  liquidityTokenMint: string
  borrowApy?: string
  supplyApy?: string
}

interface RawMarket {
  lendingMarket: string
  lookupTable?: string
}

const rpcUrl = process.env.CHECK_RPC_URL || process.env.SOLANA_RPC_URL
registerSecretStrings([process.env.SOLANA_RPC_URL, process.env.CHECK_RPC_URL])
if (!check("an RPC URL is set (CHECK_RPC_URL or SOLANA_RPC_URL)", !!rpcUrl)) {
  finish()
}

const marketsRes = await fetch(MARKETS_URL)
check(
  "Kamino v2 market API responded",
  marketsRes.ok,
  `status ${marketsRes.status}`
)
const liveMarkets = marketsRes.ok
  ? ((await marketsRes.json()) as RawMarket[])
  : []

function bps(a: number, b: number): string {
  return `${((a - b) * 10_000).toFixed(2)} bps`
}

async function checkMarket(key: KaminoMarketKey): Promise<void> {
  const cfg = KAMINO_MARKETS[key]
  console.log(`\n── ${cfg.label} (${cfg.address})`)

  const liveMarket = liveMarkets.find((m) => m.lendingMarket === cfg.address)
  check(`${key} market is listed in the v2 market API`, !!liveMarket)
  if (liveMarket) {
    check(
      `${key} LUT matches the API`,
      liveMarket.lookupTable === cfg.lut,
      `${liveMarket.lookupTable} vs ${cfg.lut}`
    )
  }

  const res = await fetch(metricsUrl(cfg.address))
  check(`${key} reserves metrics API responded`, res.ok, `status ${res.status}`)
  const metrics = res.ok ? ((await res.json()) as RawReserveMetric[]) : []
  const metricByReserve = new Map(metrics.map((r) => [r.reserve, r]))

  let snapshots: KaminoReserveSnapshot[] = []
  let loadError: unknown = null
  // One retry: public endpoints rate-limit the load's burst of calls.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      snapshots = await readKaminoMarket(key, { rpcUrl: rpcUrl as string })
      loadError = null
      break
    } catch (err) {
      loadError = err
      await new Promise((r) => setTimeout(r, 3_000))
    }
  }
  check(
    `${key} market loads on chain`,
    loadError === null,
    loadError === null
      ? `${snapshots.length} reserve(s)`
      : redactSecrets(String(loadError))
  )
  const snapByReserve = new Map(snapshots.map((s) => [s.reserve, s]))
  let apyRows: ApyRow[] = []

  for (const entry of cfg.reserves) {
    const tag = `${key} ${entry.symbol}`
    const live = metricByReserve.get(entry.reserve)
    if (
      check(`${tag} reserve ${entry.reserve} is in live metrics`, !!live) &&
      live
    ) {
      check(
        `${tag} live mint matches the registry`,
        live.liquidityTokenMint === entry.mint,
        `${live.liquidityTokenMint} vs ${entry.mint}`
      )
    }

    const snap = snapByReserve.get(entry.reserve)
    if (!check(`${tag} reserve loads on chain`, !!snap) || !snap) continue
    check(`${tag} mint on chain matches the registry`, snap.mint === entry.mint)
    console.log(
      `   ${tag}: decimals ${snap.decimals}, ${snap.tokenProgram}, max LTV ${snap.maxLtvBps} bps, liq ${snap.liquidationThresholdBps} bps, bf ${snap.borrowFactorBps} bps, origination ${snap.venueBorrowFeeBps} bps`
    )
    check(`${tag} hasValidOraclePrice()`, snap.priceValid)

    const conversionGap = Math.abs(snap.borrowApyFromApr - snap.borrowApy)
    check(
      `${tag} |calculateAPYFromAPR(calculateBorrowAPR) − totalBorrowAPY| < 1e-9`,
      conversionGap < CONVERSION_TOLERANCE,
      conversionGap.toExponential(2)
    )

    apyRows.push(...apyComparisons(tag, snap, live))

    // Staleness diagnostic: printed only.
    if (snap.cachedPriceScaled !== null && snap.priceScaled > 0n) {
      const diff =
        snap.priceScaled > snap.cachedPriceScaled
          ? snap.priceScaled - snap.cachedPriceScaled
          : snap.cachedPriceScaled - snap.priceScaled
      const gapBps = (diff * 10_000n) / snap.priceScaled
      console.log(
        `ℹ ${tag} oracle vs cached price ${gapBps} bps, ${snap.currentSlot - snap.lastUpdateSlot} slot(s) since refresh`
      )
    }
  }

  // The metrics API lags the chain, and a reserve near full utilisation moves
  // faster than 5 bps in that time. A mismatch is re-read (API and a fresh
  // market load, 15 s apart) up to APY_REREADS times before it fails.
  for (
    let retry = 1;
    retry <= APY_REREADS && apyRows.some((r) => !r.ok);
    retry++
  ) {
    console.log(`ℹ ${key}: APY mismatch; re-read ${retry} of ${APY_REREADS}`)
    await new Promise((r) => setTimeout(r, 15_000))
    try {
      const [again, snaps] = await Promise.all([
        fetch(metricsUrl(cfg.address)).then(
          (r) => r.json() as Promise<RawReserveMetric[]>
        ),
        readKaminoMarket(key, { rpcUrl: rpcUrl as string, fresh: true }),
      ])
      const liveAgain = new Map(again.map((r) => [r.reserve, r]))
      apyRows = snaps.flatMap((s) => {
        const entry = cfg.reserves.find((e) => e.reserve === s.reserve)
        return apyComparisons(
          `${key} ${entry?.symbol ?? s.symbol}`,
          s,
          liveAgain.get(s.reserve)
        )
      })
    } catch (err) {
      console.log(`ℹ ${key}: re-read failed (${redactSecrets(String(err))})`)
    }
  }
  for (const row of apyRows) check(row.label, row.ok, row.detail)
}

interface ApyRow {
  label: string
  ok: boolean
  detail: string
}

function apyComparisons(
  tag: string,
  snap: KaminoReserveSnapshot,
  live: RawReserveMetric | undefined
): ApyRow[] {
  const rows: ApyRow[] = []
  if (live?.borrowApy !== undefined) {
    const api = Number(live.borrowApy)
    rows.push({
      label: `${tag} borrow APY within 5 bps of the metrics API`,
      ok: Math.abs(snap.borrowApy - api) <= APY_TOLERANCE,
      detail: `ours ${(snap.borrowApy * 100).toFixed(4)}% vs api ${(api * 100).toFixed(4)}% (${bps(snap.borrowApy, api)})`,
    })
  }
  if (live?.supplyApy !== undefined) {
    const api = Number(live.supplyApy)
    const active = KAMINO_INCLUDE_RESERVE_REWARDS_APY
      ? snap.supplyApyWithRewards
      : snap.supplyApyBase
    const other = KAMINO_INCLUDE_RESERVE_REWARDS_APY
      ? snap.supplyApyBase
      : snap.supplyApyWithRewards
    const activeOk = Math.abs(active - api) <= APY_TOLERANCE
    const otherOk = Math.abs(other - api) <= APY_TOLERANCE
    const detail = `active ${(active * 100).toFixed(4)}% (${bps(active, api)}), other ${(other * 100).toFixed(4)}% (${bps(other, api)}), api ${(api * 100).toFixed(4)}%`
    rows.push(
      !activeOk && otherOk
        ? {
            label: `${tag} deposit APY matches with KAMINO_INCLUDE_RESERVE_REWARDS_APY = ${KAMINO_INCLUDE_RESERVE_REWARDS_APY}`,
            ok: false,
            detail: `flip KAMINO_INCLUDE_RESERVE_REWARDS_APY in lib/kamino/reserves.ts: ${detail}`,
          }
        : {
            label: `${tag} deposit APY within 5 bps of the metrics API`,
            ok: activeOk,
            detail,
          }
    )
  }
  return rows
}

for (const key of Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]) {
  await checkMarket(key)
}

console.log("\n── Registry consistency")
check(
  "USDC is the first xStocks-market registry entry",
  KAMINO_MARKETS["kamino-xstocks"].reserves[0]?.reserve ===
    KAMINO_USDC_BORROW.reserve
)
// Every Launch_Ticker (all 10 are Kamino-eligible) must have a registry entry.
for (const x of XSTOCKS) {
  const inRegistry = KAMINO_XSTOCK_COLLATERALS.some(
    (r) => r.collateralMint === x.mint || r.symbol === x.symbol
  )
  check(`${x.symbol} has a Kamino reserve registry entry`, inRegistry)
}

finish()
