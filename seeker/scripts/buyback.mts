// Weekly buyback, one step at a time (design §19.1, §19.2). Builds an
// unsigned v0 message for a Squads vault transaction; never signs or sends.
//
//   bun run buyback:build --step swap --usdc <atomic> [--slippage-bps 100]
//   bun run buyback:build --step burn --cantle <atomic>
//   bun run buyback:build --step fund --cantle <atomic> --reward-pool-nonce <n>
//
// swap: Jupiter Metis USDC → CANTLE for the vault (no platform fee on
//   Cantle's own buyback). burn: SPL BurnChecked from the vault's CANTLE ATA.
// fund: Streamflow `prepareFundPoolInstructions` into the $CANTLE staking
//   reward pool (addendum L5: the method exists in @streamflow/staking 13.4.0).
import { PublicKey, TransactionInstruction } from "@solana/web3.js"
import BN from "bn.js"

import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { TOKEN_PROGRAM_ID, USDC_MINT } from "@/lib/solana/constants"
import { getStakingClient } from "@/lib/staking/client.server"
import { orderedSwapIxs } from "@/lib/swap/metis"
import { metisQuote, swapInstructions } from "@/lib/swap/metis.server"
import { CANTLE_DECIMALS } from "@/lib/token/cantle"

import {
  arg,
  fail,
  header,
  requireAddress,
  requireAtomic,
  rpcConnection,
  vaultMessageBase64,
} from "./lib/ops.mjs"

const step = arg("step")
const vault = requireAddress(process.env.CANTLE_TREASURY, "CANTLE_TREASURY")
const mint = requireAddress(
  process.env.NEXT_PUBLIC_CANTLE_MINT,
  "NEXT_PUBLIC_CANTLE_MINT"
)
header("Squads vault (CANTLE_TREASURY)")
const connection = rpcConnection()

if (step === "swap") {
  const usdc = requireAtomic(arg("usdc"), "usdc")
  const slippageBps = Number(arg("slippage-bps") ?? "100")
  if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > 100)
    fail(
      "--slippage-bps must be 1..100 (the buyback policy caps slippage at 1%)"
    )
  const quote = await metisQuote({
    inputMint: USDC_MINT,
    outputMint: mint,
    amountAtomic: usdc,
    slippageBps,
    platformFeeBps: 0,
  })
  const impact = Number(quote.priceImpactPct)
  console.log(
    `Quote: ${quote.inAmount} USDC atomic → ${quote.outAmount} CANTLE atomic (min ${quote.otherAmountThreshold}), price impact ${(impact * 100).toFixed(3)}%`
  )
  if (impact > 0.005)
    fail("price impact above 0.5%: split this buyback into smaller tranches")
  const { ixs, luts } = await swapInstructions(quote, vault, null, connection)
  console.log(
    `Lookup tables: ${luts.map((l) => l.key.toBase58()).join(", ") || "none"}`
  )
  console.log(
    await vaultMessageBase64(connection, vault, orderedSwapIxs(ixs), luts)
  )
} else if (step === "burn") {
  const amount = requireAtomic(arg("cantle"), "cantle")
  const ata = getAssociatedTokenAddress(vault, mint, TOKEN_PROGRAM_ID)
  const data = Buffer.alloc(10)
  data[0] = 15 // BurnChecked
  data.writeBigUInt64LE(amount, 1)
  data[9] = CANTLE_DECIMALS
  const ix = new TransactionInstruction({
    programId: new PublicKey(TOKEN_PROGRAM_ID),
    keys: [
      { pubkey: new PublicKey(ata), isSigner: false, isWritable: true },
      { pubkey: new PublicKey(mint), isSigner: false, isWritable: true },
      { pubkey: new PublicKey(vault), isSigner: true, isWritable: false },
    ],
    data,
  })
  console.log(`Burn ${amount} CANTLE atomic from ${ata}`)
  console.log(await vaultMessageBase64(connection, vault, [ix]))
} else if (step === "fund") {
  const amount = requireAtomic(arg("cantle"), "cantle")
  const pool = requireAddress(
    process.env.NEXT_PUBLIC_CANTLE_STAKE_POOL,
    "NEXT_PUBLIC_CANTLE_STAKE_POOL"
  )
  const nonce = Number(arg("reward-pool-nonce"))
  if (!Number.isInteger(nonce) || nonce < 0 || nonce > 255)
    fail("--reward-pool-nonce must be 0..255")
  const { ixs } = await getStakingClient().prepareFundPoolInstructions(
    {
      amount: new BN(amount.toString()),
      rewardMint: mint,
      stakePool: pool,
      stakePoolMint: mint,
      feeValue: null,
      nonce,
      rewardPoolType: "fixed",
    },
    // The prepare method only reads invoker.publicKey; nothing signs here.
    { invoker: { publicKey: new PublicKey(vault) } as never }
  )
  console.log(
    `Fund reward pool nonce ${nonce} of ${pool} with ${amount} CANTLE atomic`
  )
  console.log(await vaultMessageBase64(connection, vault, ixs))
} else {
  fail("--step must be swap, burn or fund")
}
process.exit(0)
