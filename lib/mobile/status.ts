// Pure confirmation logic for the mobile transaction-status route. This is
// the same verdict the web signing path applies while polling: an on-chain
// error is failed, confirmed/finalized is confirmed, and a missing status is
// expired only once the block height is past the transaction's last valid
// block height.
export type MobileTxStatus = "pending" | "confirmed" | "failed" | "expired"

export interface SignatureStatusLike {
  slot: number
  confirmations?: number | null
  err: unknown
  confirmationStatus?: string | null
}

export interface MobileTxStatusInput {
  status: SignatureStatusLike | null
  blockHeight: number
  lastValidBlockHeight: number
}

export interface MobileTxStatusResult {
  status: MobileTxStatus
  error: string | null
}

export function chainErrorToString(err: unknown): string | null {
  if (err === null || err === undefined) return null
  try {
    const encoded = JSON.stringify(err)
    const text = encoded ?? String(err)
    return text.length > 300 ? text.slice(0, 300) : text
  } catch {
    return String(err).slice(0, 300)
  }
}

function isConfirmed(status: SignatureStatusLike): boolean {
  return (
    status.confirmationStatus === "confirmed" ||
    status.confirmationStatus === "finalized" ||
    // Older RPC responses predate confirmationStatus: null confirmations is
    // finalized, zero means the confirmation count reached its maximum.
    (status.confirmationStatus === undefined &&
      (status.confirmations === null || status.confirmations === 0))
  )
}

export function deriveMobileTxStatus(
  input: MobileTxStatusInput
): MobileTxStatusResult {
  const error = chainErrorToString(input.status?.err)
  if (error !== null) return { status: "failed", error }
  if (input.status && isConfirmed(input.status)) {
    return { status: "confirmed", error: null }
  }
  if (input.blockHeight > input.lastValidBlockHeight) {
    return { status: "expired", error: null }
  }
  return { status: "pending", error: null }
}
