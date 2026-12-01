"use client"

// The Signing_Path: the only code in Cantle that signs.
//
// Accepts wire transactions from either protocol's builder and never branches
// on which SDK produced them. For each tx, in order:
//   toTxBytes → assertFeePayer (before any wallet prompt) → Privy
//   signTransaction → sendAndConfirm (blockhash + lastValidBlockHeight).
//
// Privy's signAndSendTransaction is never used: broadcasting and confirmation
// must go through lib/solana/send-confirm.ts so they follow
// solana-tx-rules.md (uncapped retries, block-height expiry).

import { useSignMessage, useSignTransaction } from "@privy-io/react-auth/solana"
import { useCallback } from "react"

import { capture } from "@/lib/analytics/client"
import type { BorrowRevenueProps, EventMap } from "@/lib/analytics/events"
import { useActiveSolanaWallet } from "@/lib/privy/wallet"
import { getConnection } from "@/lib/solana/connection"
import {
  sendAndConfirm,
  SolanaSendError,
  type ConfirmWindow,
} from "@/lib/solana/send-confirm"
import {
  assertFeePayer,
  assertRequiredSigner,
  toTxBytes,
  type TxInput,
} from "@/lib/solana/tx-bytes"

export type { TxInput }

export interface SignableTx {
  transaction: TxInput
  /** Validity window from the builder. Omit to read expiry off the tx. */
  window?: ConfirmWindow
}

export interface SignAndSendMeta {
  /** Enables the tx_* funnel events. Omit for non-borrow-flow txs. */
  revenue?: BorrowRevenueProps
}

export type SignAndSend = (
  txs: SignableTx | SignableTx[],
  meta?: SignAndSendMeta
) => Promise<string[]>

type FailureStage = EventMap["tx_failed"]["stage"]

const MAX_MESSAGE_LENGTH = 500

function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.slice(0, MAX_MESSAGE_LENGTH)
}

// Wallet adapters don't share an error type for "user closed the prompt", so
// match on the message.
const REJECTION = /reject|denied|declin|cancel|closed|abort/i

function signFailureKind(err: unknown): string {
  return REJECTION.test(errorMessage(err)) ? "user_rejected" : "unknown"
}

// A SolanaSendError "rejected" never reached the chain (send stage); the other
// kinds happened while waiting for a verdict (confirm stage).
function sendFailure(err: unknown): { stage: FailureStage; kind: string } {
  if (err instanceof SolanaSendError) {
    return {
      stage: err.kind === "rejected" ? "send" : "confirm",
      kind: err.kind,
    }
  }
  return { stage: "send", kind: "unknown" }
}

/**
 * Signs the referral binding message (design §14.6) with the active wallet.
 * Message signing lives here with the Signing_Path; nothing is broadcast.
 * Resolves with the base64 ed25519 signature.
 */
export function useSignReferralMessage(): (message: string) => Promise<string> {
  const { signMessage } = useSignMessage()
  const { active } = useActiveSolanaWallet()
  return useCallback(
    async (message: string) => {
      if (!active) throw new Error("Connect a Solana wallet to continue.")
      const { signature } = await signMessage({
        message: new TextEncoder().encode(message),
        wallet: active.wallet,
      })
      let binary = ""
      for (const b of signature) binary += String.fromCharCode(b)
      return btoa(binary)
    },
    [signMessage, active]
  )
}

export type SignOnly = (
  transaction: TxInput,
  meta?: SignAndSendMeta
) => Promise<Uint8Array>

/**
 * Signs without broadcasting. This is only for Jupiter Swap V2 managed
 * orders: the assembled transaction may be gasless, so the invariant is that
 * the active wallet is a required signer, not necessarily the fee payer. The
 * caller must return the signed bytes to `/execute`; it must never pass them
 * to sendAndConfirm.
 */
export function useSignOnly(): SignOnly {
  const { signTransaction } = useSignTransaction()
  const { active } = useActiveSolanaWallet()

  return useCallback<SignOnly>(
    async (transaction, meta) => {
      if (!active) throw new Error("Connect a Solana wallet to continue.")
      const bytes = toTxBytes(transaction)
      assertRequiredSigner(bytes, active.address)
      if (meta?.revenue) {
        capture("tx_sign_requested", { ...meta.revenue, tx_index: 0 })
      }
      try {
        const { signedTransaction } = await signTransaction({
          transaction: bytes,
          wallet: active.wallet,
          chain: "solana:mainnet",
        })
        if (meta?.revenue) {
          capture("tx_signed", { ...meta.revenue, tx_index: 0 })
        }
        return signedTransaction
      } catch (err) {
        if (meta?.revenue) {
          capture("tx_failed", {
            ...meta.revenue,
            stage: "sign",
            failure_kind: signFailureKind(err),
            message: errorMessage(err),
          })
        }
        throw err
      }
    },
    [signTransaction, active]
  )
}

/** Signs and broadcasts sequentially; resolves with one signature per tx. */
export function useSignAndSend(): SignAndSend {
  const { signTransaction } = useSignTransaction()
  const { active } = useActiveSolanaWallet()

  return useCallback<SignAndSend>(
    async (txs, meta) => {
      const list = Array.isArray(txs) ? txs : [txs]
      const revenue = meta?.revenue

      const fail = (stage: FailureStage, kind: string, err: unknown) => {
        if (revenue) {
          capture("tx_failed", {
            ...revenue,
            stage,
            failure_kind: kind,
            message: errorMessage(err),
          })
        }
      }

      if (!active) {
        const err = new Error("Connect a Solana wallet to continue.")
        fail("sign", "unknown", err)
        throw err
      }

      const signatures: string[] = []
      for (const [txIndex, { transaction, window }] of list.entries()) {
        const startedAt = Date.now()

        let bytes: Uint8Array
        try {
          bytes = toTxBytes(transaction)
          // Throws before the wallet prompt if the builder used another payer.
          assertFeePayer(bytes, active.address)
        } catch (err) {
          fail("sign", "unknown", err)
          throw err
        }

        if (revenue) {
          capture("tx_sign_requested", { ...revenue, tx_index: txIndex })
        }
        let signed: Uint8Array
        try {
          const { signedTransaction } = await signTransaction({
            transaction: bytes,
            wallet: active.wallet,
            chain: "solana:mainnet",
          })
          signed = signedTransaction
        } catch (err) {
          fail("sign", signFailureKind(err), err)
          throw err
        }
        if (revenue) {
          capture("tx_signed", { ...revenue, tx_index: txIndex })
        }

        let signature: string
        try {
          signature = await sendAndConfirm(getConnection(), signed, window)
        } catch (err) {
          const { stage, kind } = sendFailure(err)
          fail(stage, kind, err)
          throw err
        }
        if (revenue) {
          capture("tx_confirmed", {
            ...revenue,
            tx_index: txIndex,
            signature,
            duration_ms: Date.now() - startedAt,
          })
        }
        signatures.push(signature)
      }
      return signatures
    },
    [signTransaction, active]
  )
}
