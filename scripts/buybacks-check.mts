// Verifies every published buyback in content/buybacks.ts on chain (design
// §19.1): each swap, burn and fund signature succeeded, and the vault's
// CANTLE ATA moved by the published amounts (+bought on the swap, −burned,
// −sent to stakers). Exits 0 on an empty list.
//
//   bun run check:buybacks
import { Connection, PublicKey } from "@solana/web3.js"

import { BUYBACKS } from "@/content/buybacks"
import { redactSecrets, registerSecretStrings } from "@/lib/errors/redact"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import { TOKEN_PROGRAM_ID } from "@/lib/solana/constants"

import { check, finish } from "./lib/check.mjs"

if (BUYBACKS.length === 0) {
  console.log("no buybacks published yet")
  finish()
}

const rpcUrl = process.env.CHECK_RPC_URL || process.env.SOLANA_RPC_URL
registerSecretStrings([process.env.SOLANA_RPC_URL, process.env.CHECK_RPC_URL])
const vault = process.env.CANTLE_TREASURY
const mint = process.env.NEXT_PUBLIC_CANTLE_MINT
if (
  !check(
    "RPC, CANTLE_TREASURY and NEXT_PUBLIC_CANTLE_MINT are set",
    !!rpcUrl && !!vault && !!mint
  )
)
  finish()
const connection = new Connection(rpcUrl as string, "confirmed")
const ata = getAssociatedTokenAddress(
  vault as string,
  mint as string,
  TOKEN_PROGRAM_ID
)

async function delta(signature: string): Promise<bigint | null> {
  const tx = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  })
  if (!tx?.meta || tx.meta.err) return null
  const keys = [
    ...tx.transaction.message.staticAccountKeys.map((k) => k.toBase58()),
    ...(tx.meta.loadedAddresses?.writable ?? []).map((k: PublicKey) =>
      k.toBase58()
    ),
    ...(tx.meta.loadedAddresses?.readonly ?? []).map((k: PublicKey) =>
      k.toBase58()
    ),
  ]
  const i = keys.indexOf(ata)
  const pick = (list: typeof tx.meta.preTokenBalances) =>
    BigInt(
      list?.find((b) => b.accountIndex === i && b.mint === mint)?.uiTokenAmount
        .amount ?? "0"
    )
  return pick(tx.meta.postTokenBalances) - pick(tx.meta.preTokenBalances)
}

for (const b of BUYBACKS) {
  try {
    const [swap, burn, fund] = await Promise.all([
      delta(b.swapSignature),
      delta(b.burnSignature),
      delta(b.fundSignature),
    ])
    check(
      `${b.date} swap +${b.cantleBoughtAtomic}`,
      swap === BigInt(b.cantleBoughtAtomic),
      String(swap)
    )
    check(
      `${b.date} burn −${b.cantleBurnedAtomic}`,
      burn === -BigInt(b.cantleBurnedAtomic),
      String(burn)
    )
    check(
      `${b.date} fund −${b.cantleToStakersAtomic}`,
      fund === -BigInt(b.cantleToStakersAtomic),
      String(fund)
    )
  } catch (err) {
    check(
      `${b.date} reads`,
      false,
      redactSecrets(err instanceof Error ? err.message : String(err))
    )
  }
}
finish()
