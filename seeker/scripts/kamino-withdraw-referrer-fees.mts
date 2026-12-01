// Withdraw Cantle's unclaimed Kamino referrer fees (design §19.2, addendum
// L7). The referrer and its fee-withdraw signer is the Squads vault in
// CANTLE_TREASURY. Builds unsigned transactions for a Squads proposal, one
// per registered reserve with a ReferrerTokenState, for both markets.
// Never signs or sends.
//
//   bun run referrer:withdraw:build
import { KAMINO_MARKETS, type KaminoMarketKey } from "@/lib/kamino/reserves"
import { buildKaminoReferrerWithdraw } from "@/lib/kamino/sdk"
import { clampPriorityFee } from "@/lib/solana/priority-fee"

import { header, requireAddress, rpcConnection } from "./lib/ops.mjs"

const referrer = requireAddress(process.env.CANTLE_TREASURY, "CANTLE_TREASURY")
header("Squads vault (CANTLE_TREASURY)")
const connection = rpcConnection()
let count = 0
for (const market of Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]) {
  const txs = await buildKaminoReferrerWithdraw({
    referrer,
    market,
    rpcUrl: connection.rpcEndpoint,
    priorityMicroLamports: clampPriorityFee(null, 300_000),
    route: "scripts/kamino-withdraw-referrer-fees",
  })
  for (const tx of txs) {
    count++
    console.log(`\n# ${market} ${tx.label ?? "withdraw"}`)
    console.log(tx.transaction)
  }
}
console.log(`\n${count} unsigned transaction(s).`)
process.exit(0)
