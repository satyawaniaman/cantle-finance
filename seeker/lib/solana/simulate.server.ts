import "server-only"

// Simulates the first transaction of a build before the wallet prompt opens
// (design §10.6). Only txs[0] is simulated: in a setup + lending split, the
// second transaction depends on accounts the first creates, so it cannot be
// simulated before the first lands (`complete: false`).
import {
  PublicKey,
  VersionedTransaction,
  type Connection,
} from "@solana/web3.js"

import { redactSecrets } from "@/lib/errors/redact"
import type { SimulationResult } from "@/lib/markets/types"
import type { BuiltTransaction } from "@/lib/solana/send-confirm"
import { base64ToBytes } from "@/lib/solana/tx-bytes"

const FAILURE_LINE = /(error|failed|insufficient)/i

/** The first program log line that reads like a failure, redacted, ≤ 300 chars. */
export function firstFailingLine(
  logs: readonly string[] | null | undefined
): string | null {
  const line = logs?.find((l) => FAILURE_LINE.test(l))
  return line === undefined ? null : redactSecrets(line)
}

export async function simulateFirst(
  txs: BuiltTransaction[],
  owner: string,
  connection: Connection
): Promise<SimulationResult & { ownerLamportsDelta: bigint | null }> {
  const first = txs[0]
  if (!first) throw new Error("simulateFirst needs at least one transaction")
  const vtx = VersionedTransaction.deserialize(base64ToBytes(first.transaction))

  const [pre, sim] = await Promise.all([
    connection
      .getBalance(new PublicKey(owner), "processed")
      .then((l) => BigInt(l))
      .catch(() => null),
    connection.simulateTransaction(vtx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
      accounts: { encoding: "base64", addresses: [owner] },
    }),
  ])

  const value = sim.value
  const ok = value.err === null
  const post = value.accounts?.[0]?.lamports
  const ownerLamportsDelta =
    pre !== null && typeof post === "number" ? BigInt(post) - pre : null

  let error: string | null = null
  if (!ok) {
    error =
      firstFailingLine(value.logs) ?? redactSecrets(JSON.stringify(value.err))
  }

  return {
    ok,
    unitsConsumed: value.unitsConsumed ?? null,
    error,
    complete: txs.length === 1,
    ownerLamportsDelta,
  }
}
