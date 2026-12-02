// Token variant ids (`${issuer}:${chain}:${address}`). Pure.
import type { ChainId, IssuerId, TokenVariant } from "@/lib/stocks/types"

const ISSUER_IDS = [
  "xstocks",
  "ondo",
  "backpack",
  "robinhood",
  "coinbase",
  "bstocks",
  "shift",
] as const satisfies readonly IssuerId[]

const CHAIN_IDS = [
  "solana",
  "ethereum",
  "base",
  "bnb",
  "robinhood",
] as const satisfies readonly ChainId[]

const ISSUER_ID_SET: ReadonlySet<string> = new Set<string>(ISSUER_IDS)
const CHAIN_ID_SET: ReadonlySet<string> = new Set<string>(CHAIN_IDS)

function isIssuerId(value: string): value is IssuerId {
  return ISSUER_ID_SET.has(value)
}

function isChainId(value: string): value is ChainId {
  return CHAIN_ID_SET.has(value)
}

/** `${issuer}:${chain}:${address}` for a tokenized-stock variant. */
export function variantId(
  issuer: IssuerId,
  chain: ChainId,
  address: string
): string {
  return `${issuer}:${chain}:${address}`
}

/** The issuer, chain and address of a variant id, or null when malformed. */
export function parseVariantId(
  id: string
): { issuer: IssuerId; chain: ChainId; address: string } | null {
  const parts = id.split(":")
  if (parts.length !== 3) return null
  const [issuer, chain, address] = parts
  if (!isIssuerId(issuer) || !isChainId(chain) || address === "") return null
  return { issuer, chain, address }
}

/** True when a variant lives on Solana, regardless of verification status. */
export function isSolanaVariant(
  v: TokenVariant
): v is TokenVariant & { chain: "solana" } {
  return v.chain === "solana"
}
