import "server-only"

// Wallet balances (design §9.5, AC-5e.5): `getBalance` plus
// `getParsedTokenAccountsByOwner` once per token program (SPL Token and
// Token-2022) at `processed` commitment, filtered to the mints Cantle lists.
// `processed` is never behind a confirmed deposit, so a spent balance cannot
// still show in the wallet (lib/borrow/limit.ts, "double counting").
import { PublicKey, type Connection } from "@solana/web3.js"

import { logWarn } from "@/lib/errors/redact"
import { fetchUsdPrices } from "@/lib/jupiter/api.server"
import { JUPITER_EARN_TOKENS } from "@/lib/jupiter/earn-tokens"
import { XSTOCKS } from "@/lib/jupiter/xstocks"
import { executableVariants, variantByMint } from "@/lib/stocks/registry"
import { atomicToShares } from "@/lib/stocks/shares"
import { readStockMintShareStates } from "@/lib/stocks/snapshot.server"
import { KAMINO_MARKETS } from "@/lib/kamino/reserves"
import { getServerConnection } from "@/lib/solana/connection.server"
import { swapTokens } from "@/lib/swap/tokens"
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@/lib/solana/constants"
import {
  mergeByMint,
  parseTokenAccounts,
  type OwnerTokenAccount,
  type ParsedTokenAccountLike,
  type TokenProgramKind,
} from "@/lib/solana/token-accounts"

const WSOL_MINT = "So11111111111111111111111111111111111111112"

/** Every token account of `owner`, both programs, at `processed`. Two RPC calls. */
export async function readOwnerTokenAccounts(
  owner: string,
  connection: Connection = getServerConnection()
): Promise<OwnerTokenAccount[]> {
  const key = new PublicKey(owner)
  const [spl, t22] = await Promise.all(
    [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].map((programId) =>
      connection.getParsedTokenAccountsByOwner(
        key,
        { programId: new PublicKey(programId) },
        "processed"
      )
    )
  )
  return [
    ...parseTokenAccounts(
      spl.value as unknown as ParsedTokenAccountLike[],
      "token"
    ),
    ...parseTokenAccounts(
      t22.value as unknown as ParsedTokenAccountLike[],
      "token-2022"
    ),
  ]
}

/** Mint → display symbol for every mint in a registry. */
function knownMints(): Map<string, string> {
  const out = new Map<string, string>()
  for (const market of Object.values(KAMINO_MARKETS)) {
    for (const r of market.reserves) out.set(r.mint, r.symbol)
  }
  for (const x of XSTOCKS) out.set(x.mint, x.symbol)
  for (const variant of executableVariants()) {
    if (!out.has(variant.address)) out.set(variant.address, variant.symbol)
  }
  for (const t of JUPITER_EARN_TOKENS) {
    out.set(t.asset, t.symbol)
    out.set(t.jlToken, `jl${t.symbol}`)
  }
  for (const s of swapTokens()) if (!out.has(s.mint)) out.set(s.mint, s.symbol)
  // A token-account balance of the SOL mint is wrapped SOL.
  out.set(WSOL_MINT, "wSOL")
  return out
}

export interface WalletStockBalance {
  variantId: string
  ticker: string
  issuer: string
  multiplier: string | null
  sharesScaled: bigint | null
}

export interface WalletTokenBalance {
  mint: string
  symbol: string
  decimals: number
  tokenProgram: TokenProgramKind
  amountAtomic: bigint
  /** Display only; 0 when no price is available. */
  usd: number
  stock: WalletStockBalance | null
}

export interface WalletBalances {
  lamports: bigint
  tokens: WalletTokenBalance[]
}

export async function readWalletBalances(
  owner: string,
  connection: Connection = getServerConnection()
): Promise<WalletBalances> {
  const [lamports, accounts] = await Promise.all([
    connection.getBalance(new PublicKey(owner), "processed"),
    readOwnerTokenAccounts(owner, connection),
  ])
  const symbols = knownMints()
  const held = mergeByMint(accounts).filter(
    (a) => a.amountAtomic > 0n && symbols.has(a.mint)
  )
  let prices = new Map<string, number | null>()
  try {
    prices = await fetchUsdPrices(held.map((a) => a.mint))
  } catch (err) {
    logWarn("balances", "price read failed; balances shown without USD:", err)
  }
  const stockVariants = held
    .map((account) => variantByMint(account.mint))
    .filter(
      (variant): variant is NonNullable<typeof variant> =>
        variant !== null && variant.executable
    )
  let shareStates: Awaited<ReturnType<typeof readStockMintShareStates>> | null =
    null
  if (stockVariants.length > 0) {
    try {
      shareStates = await readStockMintShareStates(
        stockVariants.map((variant) => variant.address),
        connection
      )
    } catch (err) {
      logWarn(
        "balances",
        "stock multiplier read failed; share balances unavailable:",
        err
      )
    }
  }

  return {
    lamports: BigInt(lamports),
    tokens: held.map((a) => {
      const variant = variantByMint(a.mint)
      const state = variant
        ? shareStates?.byMint.get(variant.address)
        : undefined
      const sharesScaled =
        variant && state?.usable
          ? atomicToShares(a.amountAtomic, a.decimals, state.multiplierScaled)
          : null
      return {
        mint: a.mint,
        symbol: symbols.get(a.mint) ?? a.mint.slice(0, 4),
        decimals: a.decimals,
        tokenProgram: a.tokenProgram,
        amountAtomic: a.amountAtomic,
        usd:
          (Number(a.amountAtomic) / 10 ** a.decimals) *
          (prices.get(a.mint) ?? 0),
        stock: variant
          ? {
              variantId: variant.id,
              ticker: variant.ticker,
              issuer: variant.issuer,
              multiplier: state?.usable ? state.multiplier : null,
              sharesScaled,
            }
          : null,
      }
    }),
  }
}
