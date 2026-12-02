// Create Cantle's missing Kamino ReferrerTokenStates (design §19.2, §19.3
// step 7) so users never pay that rent. Payer = the ops wallet given with
// --payer, never a user. Builds unsigned transactions; never signs or sends.
//
//   bun run referrer:init:build --payer <ops wallet>
import { KAMINO_MARKETS, type KaminoMarketKey } from "@/lib/kamino/reserves"
import { buildKaminoReferrerInit } from "@/lib/kamino/sdk"
import { clampPriorityFee } from "@/lib/solana/priority-fee"

import { arg, header, requireAddress, rpcConnection } from "./lib/ops.mjs"

const referrer = requireAddress(
  process.env.NEXT_PUBLIC_KAMINO_REFERRER,
  "NEXT_PUBLIC_KAMINO_REFERRER"
)
const payer = requireAddress(arg("payer"), "--payer")
header(`ops wallet ${payer} (--payer)`)
const connection = rpcConnection()
let count = 0
for (const market of Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]) {
  const txs = await buildKaminoReferrerInit({
    referrer,
    market,
    reserves: KAMINO_MARKETS[market].reserves.map((r) => r.reserve),
    payer,
    rpcUrl: connection.rpcEndpoint,
    priorityMicroLamports: clampPriorityFee(null, 200_000),
    route: "scripts/kamino-referrer-init",
  })
  for (const tx of txs) {
    count++
    console.log(`\n# ${market} ${tx.label ?? "referrer-init"}`)
    console.log(tx.transaction)
  }
}
console.log(`\n${count} unsigned transaction(s).`)
process.exit(0)
