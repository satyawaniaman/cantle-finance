// Parsed SPL token accounts → exact balances (design §9.5, AC-5e.5). Pure:
// lib/solana/balances.server.ts does the two RPC reads (one per token
// program) and this module turns their `jsonParsed` payloads into bigint
// amounts. The token program is carried per account, so a Token-2022
// xStock balance is never read as 0 through the wrong program.

export type TokenProgramKind = "token" | "token-2022"

export interface OwnerTokenAccount {
  mint: string
  amountAtomic: bigint
  decimals: number
  tokenProgram: TokenProgramKind
}

/** The subset of web3.js `getParsedTokenAccountsByOwner().value` read here. */
export interface ParsedTokenAccountLike {
  account: {
    data:
      | {
          parsed?: {
            info?: {
              mint?: string
              tokenAmount?: { amount?: string; decimals?: number }
            }
          }
        }
      | Uint8Array
  }
}

/** One entry per account with a well-formed parsed balance; others are skipped. */
export function parseTokenAccounts(
  value: readonly ParsedTokenAccountLike[],
  tokenProgram: TokenProgramKind
): OwnerTokenAccount[] {
  const out: OwnerTokenAccount[] = []
  for (const entry of value) {
    const data = entry.account.data
    if (data instanceof Uint8Array) continue
    const info = data.parsed?.info
    const amount = info?.tokenAmount?.amount
    const decimals = info?.tokenAmount?.decimals
    if (
      !info?.mint ||
      typeof amount !== "string" ||
      !/^\d{1,20}$/.test(amount) ||
      typeof decimals !== "number"
    ) {
      continue
    }
    out.push({
      mint: info.mint,
      amountAtomic: BigInt(amount),
      decimals,
      tokenProgram,
    })
  }
  return out
}

/** Sums accounts of the same mint (a wallet can hold non-ATA accounts too). */
export function mergeByMint(
  accounts: readonly OwnerTokenAccount[]
): OwnerTokenAccount[] {
  const byMint = new Map<string, OwnerTokenAccount>()
  for (const a of accounts) {
    const key = `${a.mint}:${a.tokenProgram}`
    const prev = byMint.get(key)
    byMint.set(
      key,
      prev ? { ...prev, amountAtomic: prev.amountAtomic + a.amountAtomic } : a
    )
  }
  return [...byMint.values()]
}

/** Mints held with amount 1 and 0 decimals: candidate position NFTs. */
export function nftMintsOf(
  accounts: readonly OwnerTokenAccount[]
): Set<string> {
  const out = new Set<string>()
  for (const a of accounts) {
    if (a.decimals === 0 && a.amountAtomic === 1n) out.add(a.mint)
  }
  return out
}
