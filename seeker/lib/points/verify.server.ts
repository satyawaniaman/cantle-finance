import "server-only"

// Server half of points verification (design §14.1, §14.3): fetch the
// confirmed transaction, reduce it to `ParsedTx`, and build the
// `VenueAccounts` snapshot the pure classifier needs (registered reserves
// and their supply vaults, the wallet's vanilla obligation PDAs, Position
// accounts decoded from the tx, Earn tokens, treasury fee ATAs).
import { createHash } from "node:crypto"

import { PublicKey, type Connection } from "@solana/web3.js"

import { feeMints, getFeeConfig } from "@/lib/fees/config.server"
import { XSTOCK_BORROW_VAULTS } from "@/lib/jupiter/borrow"
import { JUPITER_EARN_TOKENS } from "@/lib/jupiter/earn-tokens"
import { JUPITER_LIQUIDITY_AUTHORITY } from "@/lib/jupiter/liquidity"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
import { KAMINO_MARKETS, type KaminoMarketKey } from "@/lib/kamino/reserves"
import { kaminoVanillaObligationPda, readKaminoMarket } from "@/lib/kamino/sdk"
import type {
  KaminoMarketAccounts,
  ParsedTx,
  VaultPosition,
  VenueAccounts,
} from "@/lib/points/classify"
import { JUPITER_VAULTS_PROGRAM, KLEND_PROGRAM } from "@/lib/points/programs"
import { stakeAccounts } from "@/lib/points/stake.server"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import {
  getServerConnection,
  getServerMeter,
  getServerRpcRoute,
} from "@/lib/solana/connection.server"
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_MINT,
} from "@/lib/solana/constants"
import { serverEnv } from "@/lib/env/server"
import { swapTokens, WSOL_MINT } from "@/lib/swap/tokens"

const POSITION_DISCRIMINATOR = Buffer.from([
  170, 188, 143, 228, 122, 64, 247, 208,
])
const OBLIGATION_DISCRIMINATOR = createHash("sha256")
  .update("account:Obligation")
  .digest()
  .subarray(0, 8)

/** The confirmed tx reduced to `ParsedTx`, or null when not found yet. */
export async function fetchParsedTx(
  signature: string,
  connection: Connection = getServerConnection()
): Promise<ParsedTx | null> {
  const tx = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  })
  if (!tx || !tx.meta) return null
  const msg = tx.transaction.message
  const accountKeys = [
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
  return {
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    err: tx.meta.err,
    accountKeys,
    numRequiredSignatures: msg.header.numRequiredSignatures,
    instructions: msg.compiledInstructions.map((ix) => ({
      programIdIndex: ix.programIdIndex,
      accounts: [...ix.accountKeyIndexes],
      data: Uint8Array.from(ix.data),
    })),
    preTokenBalances: (tx.meta.preTokenBalances ?? []).map(bal),
    postTokenBalances: (tx.meta.postTokenBalances ?? []).map(bal),
  }
}

async function accountInfos(connection: Connection, keys: readonly string[]) {
  const out = new Map<string, { owner: string; data: Buffer }>()
  for (let i = 0; i < keys.length; i += 100) {
    const batch = keys.slice(i, i + 100)
    const infos = await connection.getMultipleAccountsInfo(
      batch.map((k) => new PublicKey(k)),
      "confirmed"
    )
    batch.forEach((k, j) => {
      const info = infos[j]
      if (info) out.set(k, { owner: info.owner.toBase58(), data: info.data })
    })
  }
  return out
}

/** Does `wallet` hold `positionMint` (amount 1) now? */
async function holdsMint(
  tx: ParsedTx,
  wallet: string,
  mint: string,
  connection: Connection
): Promise<boolean> {
  const post = tx.postTokenBalances.find(
    (b) => b.mint === mint && b.amount === "1"
  )
  if (post) return post.owner === wallet
  const largest = await connection.getTokenLargestAccounts(new PublicKey(mint))
  const top = largest.value.find((a) => a.amount === "1")
  if (!top) return false
  const parsed = await connection.getParsedAccountInfo(top.address)
  const data = parsed.value?.data
  if (!data || !("parsed" in data)) return false
  return (data.parsed as { info?: { owner?: string } }).info?.owner === wallet
}

function kaminoDeps() {
  return {
    rpcUrl: serverEnv.SOLANA_RPC_URL,
    meter: getServerMeter(),
    route: getServerRpcRoute(),
  }
}

/** The classifier's snapshot for `wallet` and this tx. */
export async function buildVenueAccounts(
  tx: ParsedTx,
  wallet: string,
  connection: Connection = getServerConnection()
): Promise<VenueAccounts> {
  const keys = new Set(tx.accountKeys)
  const usesKlend = keys.has(KLEND_PROGRAM)
  const usesVaults = keys.has(JUPITER_VAULTS_PROGRAM)

  const kamino: KaminoMarketAccounts[] = []
  if (usesKlend) {
    for (const marketId of Object.keys(KAMINO_MARKETS) as KaminoMarketKey[]) {
      const snaps = await readKaminoMarket(marketId, kaminoDeps())
      kamino.push({
        marketId,
        walletObligation: await kaminoVanillaObligationPda(marketId, wallet),
        reserves: snaps.map((s) => ({
          reserve: s.reserve,
          mint: s.mint,
          supplyVault: s.supplyVault,
        })),
      })
    }
  }

  const infos =
    usesKlend || usesVaults
      ? await accountInfos(connection, tx.accountKeys)
      : new Map<string, { owner: string; data: Buffer }>()
  const kaminoObligationsInTx: string[] = []
  const positions: VaultPosition[] = []
  for (const [address, info] of infos) {
    if (
      info.owner === KLEND_PROGRAM &&
      info.data.subarray(0, 8).equals(OBLIGATION_DISCRIMINATOR)
    )
      kaminoObligationsInTx.push(address)
    if (
      info.owner === JUPITER_VAULTS_PROGRAM &&
      info.data.length >= 46 &&
      info.data.subarray(0, 8).equals(POSITION_DISCRIMINATOR)
    ) {
      const positionMint = new PublicKey(info.data.subarray(14, 46)).toBase58()
      positions.push({
        address,
        vaultId: info.data.readUInt16LE(8),
        nftId: info.data.readUInt32LE(10),
        positionMint,
        walletHolds: await holdsMint(tx, wallet, positionMint, connection),
      })
    }
  }

  const fees = await getFeeConfig(connection)
  const ataOf = (mint: string) =>
    fees.feeAtaFor(mint, TOKEN_PROGRAM_ID) ??
    fees.feeAtaFor(mint, TOKEN_2022_PROGRAM_ID)
  const treasuryAtas = new Set<string>()
  for (const m of feeMints()) {
    const ata = fees.feeAtaFor(m.mint, m.tokenProgram)
    if (ata) treasuryAtas.add(ata)
  }

  return {
    kamino,
    kaminoObligationsInTx,
    vaults: XSTOCK_BORROW_VAULTS.map((v) => ({
      vaultId: v.vaultId,
      collateralMint: v.collateralMint,
    })),
    positions,
    liquidityAuthority: JUPITER_LIQUIDITY_AUTHORITY,
    usdcMint: USDC_MINT,
    wsolMint: WSOL_MINT,
    walletWsolAta: getAssociatedTokenAddress(
      wallet,
      WSOL_MINT,
      TOKEN_PROGRAM_ID
    ),
    earn: JUPITER_EARN_TOKENS.map((t) => ({
      jlToken: t.jlToken,
      asset: t.asset,
    })),
    stake: await stakeAccounts(),
    swapMints: new Set(swapTokens().map((t) => t.mint)),
    xstockMints: new Set(XSTOCKS.map((x) => x.mint)),
    borrowFeeAta: (mint) => (fees.borrowFeeBps > 0 ? ataOf(mint) : null),
    swapFeeAta: (mint) => (fees.swapFeeBps > 0 ? ataOf(mint) : null),
    treasuryAtas,
  }
}
