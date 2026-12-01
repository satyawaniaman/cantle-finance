// One error for "this does not fit in a Solana transaction", shared by every
// venue's builder (design §10.1 rule 4). Every route maps it to 422
// `tx_too_large` with `{ stepMode, venueUrl? }`.

import { MAX_TX_BYTES } from "@/lib/solana/tx-bytes"

export class TxTooLargeError extends Error {
  /** True only for a pair whose legs each fit alone: the UI offers step mode. */
  readonly stepMode: boolean
  /** Where to manage the position instead, when step mode is not possible. */
  readonly venueUrl?: string
  /** Serialized size of the transaction that did not fit. */
  readonly bytes: number
  /** Builder name for the log line, e.g. "kamino:deposit+borrow". */
  readonly builder: string

  constructor(args: {
    stepMode: boolean
    venueUrl?: string
    bytes: number
    builder: string
  }) {
    super(
      `${args.builder} transaction is ${args.bytes} bytes, above ${MAX_TX_BYTES}`
    )
    this.name = "TxTooLargeError"
    this.stepMode = args.stepMode
    this.venueUrl = args.venueUrl
    this.bytes = args.bytes
    this.builder = args.builder
  }
}
