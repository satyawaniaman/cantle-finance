#!/usr/bin/env bun
// Live check: do the Jupiter Lend registries still match the live venue?
// Run with `bun run check:jupiter` (design §25.2):
// - `XSTOCK_BORROW_VAULTS` (lib/jupiter/borrow.ts) against the vaults API;
// - `borrowFee` for every registered vault is printed, and the check fails
//   while any is above 0 (its unit and preview semantics are UNVERIFIED,
//   design §28 U22);
// - `JUPITER_EARN_TOKENS` (lib/jupiter/earn-tokens.ts) against the Earn API;
// - `JUPITER_LIQUIDITY_AUTHORITY` (lib/jupiter/liquidity.ts) holds an ATA
//   for every registered vault mint and Earn asset.
//
// `--discover-authority` also reads recent successful operate transactions
// on vault 77 and prints the non-wallet owner of their collateral and USDC
// token balance entries, the address `liquidity.ts` pins (§28 U18).
//
// APIs: api.jup.ag, with `x-api-key` when JUPITER_API_KEY is set. RPC:
// CHECK_RPC_URL when set, else SOLANA_RPC_URL, else the public mainnet
// endpoint. No URL or key is ever printed.
import { Connection, PublicKey } from "@solana/web3.js"

import {
  logWarn,
  redactSecrets,
  registerSecretStrings,
} from "@/lib/errors/redact"
import { XSTOCK_BORROW_VAULTS } from "@/lib/jupiter/borrow"
import { JUPITER_EARN_TOKENS } from "@/lib/jupiter/earn-tokens"
import { JUPITER_LIQUIDITY_AUTHORITY } from "@/lib/jupiter/liquidity"
import { isKaminoOnly, LAUNCH_TICKERS, XSTOCKS } from "@/lib/jupiter/xstocks"
import { getAssociatedTokenAddress } from "@/lib/solana/ata"
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  USDC_MINT,
} from "@/lib/solana/constants"
import { check, finish } from "./lib/check.mjs"

const API = "https://api.jup.ag"
const PUBLIC_RPC = "https://api.mainnet-beta.solana.com"
const DISCOVER = process.argv.includes("--discover-authority")
const DISCOVER_TXS = 4

registerSecretStrings([
  process.env.SOLANA_RPC_URL,
  process.env.CHECK_RPC_URL,
  process.env.JUPITER_API_KEY,
])

interface RawVault {
  id: number
  address: string
  borrowFee?: string
  supplyToken?: { address?: string; symbol?: string }
  borrowToken?: { address?: string; symbol?: string }
}

interface RawEarnToken {
  address: string
  assetAddress: string
  decimals: number
  totalRate?: string
}

async function getJson<T>(
  path: string
): Promise<{ status: number; body: T | null }> {
  const headers: Record<string, string> = {}
  if (process.env.JUPITER_API_KEY)
    headers["x-api-key"] = process.env.JUPITER_API_KEY
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1_000))
    const res = await fetch(`${API}${path}`, { headers })
    if (res.ok) return { status: res.status, body: (await res.json()) as T }
    if (res.status !== 429 && res.status < 500)
      return { status: res.status, body: null }
  }
  return { status: 429, body: null }
}

// ── Vaults ─────────────────────────────────────────────────────────────
const vaults = await getJson<RawVault[]>("/lend/v1/borrow/vaults")
check(
  "Jupiter vaults API responded",
  vaults.body !== null,
  `status ${vaults.status}`
)
const liveVaults = vaults.body ?? []
const liveById = new Map(liveVaults.map((v) => [v.id, v]))

// The live payload has no field naming the on-chain VaultState PDA — each
// vault's `address` is the Vault account itself, a different account from
// the VaultState that `vaultStateAddress` points at (confirmed by decoding
// both on mainnet: they have distinct Anchor discriminators). So the
// "matches if the API exposes it" check is skipped; there is nothing to
// compare it against.
console.log(
  "ℹ Jupiter's vaults API does not expose a VaultState address field, so vaultStateAddress is not cross-checked against it."
)

for (const entry of XSTOCK_BORROW_VAULTS) {
  const live = liveById.get(entry.vaultId)
  const found = check(
    `vault ${entry.vaultId} (${entry.collateralSymbol}) exists in live API`,
    !!live
  )
  if (!found || !live) continue

  check(
    `vault ${entry.vaultId} supply mint matches collateralMint`,
    live.supplyToken?.address === entry.collateralMint,
    `${live.supplyToken?.address} vs ${entry.collateralMint}`
  )
  check(
    `vault ${entry.vaultId} borrow mint is USDC_MINT`,
    live.borrowToken?.address === USDC_MINT,
    `${live.borrowToken?.address} vs ${USDC_MINT}`
  )
  const fee = live.borrowFee
  console.log(
    `ℹ vault ${entry.vaultId} borrowFee = ${JSON.stringify(fee ?? null)}`
  )
  check(
    `vault ${entry.vaultId} borrowFee is 0 (a non-zero fee needs U22 verified first)`,
    fee === undefined || fee === "0",
    `borrowFee ${JSON.stringify(fee ?? null)}`
  )
}

// Every Launch_Ticker listed on Jupiter must have a registry entry.
for (const x of XSTOCKS) {
  if (isKaminoOnly(x)) continue
  const inRegistry = XSTOCK_BORROW_VAULTS.some(
    (v) => v.collateralMint === x.mint || v.collateralSymbol === x.symbol
  )
  check(`${x.symbol} has a Jupiter vault registry entry`, inRegistry)
}

// xStock/USDC vaults live on Jupiter but missing from our registry: warning
// only, per design.md §10 — not a check() failure.
for (const live of liveVaults) {
  const supplySymbol = live.supplyToken?.symbol
  const borrowSymbol = live.borrowToken?.symbol
  if (borrowSymbol !== "USDC") continue
  if (!supplySymbol || !LAUNCH_TICKERS.includes(supplySymbol as never)) {
    continue
  }
  const inRegistry = XSTOCK_BORROW_VAULTS.some((v) => v.vaultId === live.id)
  if (!inRegistry) {
    logWarn(
      "check:jupiter",
      `⚠ live vault ${live.id} (${supplySymbol}/USDC) is not in XSTOCK_BORROW_VAULTS`
    )
  }
}

// ── Earn ───────────────────────────────────────────────────────────────
const earn = await getJson<RawEarnToken[]>("/lend/v1/earn/tokens")
check("Jupiter Earn API responded", earn.body !== null, `status ${earn.status}`)
const earnByAddress = new Map((earn.body ?? []).map((t) => [t.address, t]))
for (const token of JUPITER_EARN_TOKENS) {
  const live = earnByAddress.get(token.jlToken)
  if (
    !check(
      `Earn jl${token.symbol} ${token.jlToken} exists in live API`,
      !!live
    ) ||
    !live
  ) {
    continue
  }
  check(
    `Earn jl${token.symbol} asset matches the registry`,
    live.assetAddress === token.asset,
    `${live.assetAddress} vs ${token.asset}`
  )
  check(
    `Earn jl${token.symbol} decimals match the registry`,
    live.decimals === token.decimals,
    `${live.decimals} vs ${token.decimals}`
  )
  console.log(`ℹ Earn jl${token.symbol} totalRate ${live.totalRate ?? "?"} bps`)
}

// ── Liquidity authority ────────────────────────────────────────────────
const connection = new Connection(
  process.env.CHECK_RPC_URL || process.env.SOLANA_RPC_URL || PUBLIC_RPC,
  "confirmed"
)

const authorityMints: { label: string; mint: string; program: string }[] = [
  ...XSTOCK_BORROW_VAULTS.map((v) => ({
    label: `vault ${v.vaultId} ${v.collateralSymbol}`,
    mint: v.collateralMint,
    program: TOKEN_2022_PROGRAM_ID,
  })),
  { label: "vault USDC", mint: USDC_MINT, program: TOKEN_PROGRAM_ID },
  ...JUPITER_EARN_TOKENS.map((t) => ({
    label: `Earn ${t.symbol}`,
    mint: t.asset,
    program: TOKEN_PROGRAM_ID,
  })),
]
const uniqueMints = [
  ...new Map(authorityMints.map((m) => [`${m.mint}:${m.program}`, m])).values(),
]
try {
  const atas = uniqueMints.map((m) =>
    getAssociatedTokenAddress(JUPITER_LIQUIDITY_AUTHORITY, m.mint, m.program)
  )
  const infos = await connection.getMultipleAccountsInfo(
    atas.map((a) => new PublicKey(a))
  )
  uniqueMints.forEach((m, i) => {
    check(
      `liquidity authority ATA exists for ${m.label} (${m.mint})`,
      infos[i] !== null,
      atas[i]
    )
  })
} catch (err) {
  check("liquidity authority ATAs readable", false, redactSecrets(String(err)))
}

if (DISCOVER) await discoverAuthority()

finish()

/**
 * Prints the owner(s), other than the transaction's signers, of the vault-77
 * collateral and USDC token balance entries in recent successful operate
 * transactions. Fails when they disagree with each other or with
 * JUPITER_LIQUIDITY_AUTHORITY.
 */
async function discoverAuthority(): Promise<void> {
  console.log("\n── --discover-authority (vault 77)")
  const vault = XSTOCK_BORROW_VAULTS.find((v) => v.vaultId === 77)
  const live = liveById.get(77)
  if (!vault || !live) {
    check("vault 77 available for discovery", false)
    return
  }
  const mints = new Set([vault.collateralMint, USDC_MINT])
  const owners = new Map<string, number>()
  let seen = 0
  try {
    const sigs = await connection.getSignaturesForAddress(
      new PublicKey(live.address),
      { limit: 25 }
    )
    for (const s of sigs) {
      if (s.err || seen >= DISCOVER_TXS) continue
      const tx = await connection.getParsedTransaction(s.signature, {
        maxSupportedTransactionVersion: 0,
      })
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
        if (!b.owner || signers.has(b.owner) || !mints.has(b.mint)) continue
        found.add(b.owner)
      }
      if (found.size === 0) continue
      seen++
      for (const o of found) owners.set(o, (owners.get(o) ?? 0) + 1)
      console.log(
        `ℹ ${s.signature.slice(0, 12)}… non-wallet owner(s): ${[...found].join(", ")}`
      )
      await new Promise((r) => setTimeout(r, 500))
    }
  } catch (err) {
    check(
      "vault 77 operate transactions readable",
      false,
      redactSecrets(String(err))
    )
    return
  }
  const ranked = [...owners].sort((a, b) => b[1] - a[1])
  const top = ranked[0]?.[0]
  console.log(
    `ℹ discovered liquidity authority: ${top ?? "none"} (${ranked.map(([o, n]) => `${o}×${n}`).join(", ")})`
  )
  check(
    `read ${DISCOVER_TXS} successful vault-77 operate txs`,
    seen >= DISCOVER_TXS,
    `${seen}`
  )
  check(
    "one non-wallet owner across every tx",
    ranked.length === 1 && ranked[0][1] === seen,
    ranked.map(([o, n]) => `${o}×${n}`).join(", ")
  )
  check(
    "discovered owner equals JUPITER_LIQUIDITY_AUTHORITY",
    top === JUPITER_LIQUIDITY_AUTHORITY,
    `${top} vs ${JUPITER_LIQUIDITY_AUTHORITY}`
  )
}
