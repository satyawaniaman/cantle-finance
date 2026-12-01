// Live check of Cantle's Kamino referrer (design §19.2): prints both
// markets' live referralFeeBps and, when NEXT_PUBLIC_KAMINO_REFERRER is set,
// the referrer's cumulative and unclaimed fees and every registered reserve
// whose ReferrerTokenState is missing. Exits non-zero on an RPC failure or
// when the referrer is set and any state is missing. With the referrer
// unset it prints "referrer not configured" and exits 0.
//
//   bun run check:referrer
import { createRpcMeter } from "@/lib/analytics/rpc-meter"
import { redactSecrets, registerSecretStrings } from "@/lib/errors/redact"
import { KAMINO_MARKETS, type KaminoMarketKey } from "@/lib/kamino/reserves"
import { readKaminoReferral, referrerStateMissing } from "@/lib/kamino/sdk"

import { check, finish } from "./lib/check.mjs"

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const rpcUrl = process.env.CHECK_RPC_URL || process.env.SOLANA_RPC_URL
registerSecretStrings([process.env.SOLANA_RPC_URL, process.env.CHECK_RPC_URL])
const raw = process.env.NEXT_PUBLIC_KAMINO_REFERRER
const referrer = raw && BASE58.test(raw) ? raw : null

if (!referrer) {
  console.log("referrer not configured")
  process.exit(0)
}
if (!check("an RPC URL is set (CHECK_RPC_URL or SOLANA_RPC_URL)", !!rpcUrl))
  finish()

const deps = {
  rpcUrl: rpcUrl as string,
  meter: createRpcMeter("server"),
  route: "scripts/kamino-referrer-check",
}
try {
  const snap = await readKaminoReferral({ ...deps, referrer })
  for (const m of snap.markets) {
    console.log(`ℹ ${m.market}: referralFeeBps ${m.referralFeeBps}`)
    for (const f of m.fees)
      console.log(
        `   ${f.mint}: cumulative ${f.cumulativeAtomic}, unclaimed ${f.unclaimedAtomic}`
      )
  }
  for (const market of Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]) {
    const reserves = KAMINO_MARKETS[market].reserves
    const missing = await referrerStateMissing(
      market,
      referrer,
      reserves.map((r) => r.reserve),
      deps
    )
    check(
      `${market}: a ReferrerTokenState exists for every registered reserve`,
      missing.length === 0,
      missing
        .map((r) => reserves.find((x) => x.reserve === r)?.symbol ?? r)
        .join(", ") || `${reserves.length} reserves`
    )
  }
} catch (err) {
  check(
    "Kamino referrer reads",
    false,
    redactSecrets(err instanceof Error ? err.message : String(err))
  )
}
finish()
