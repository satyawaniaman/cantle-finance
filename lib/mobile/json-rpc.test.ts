import { describe, expect, it } from "bun:test"
import {
  Keypair,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js"
import bs58 from "bs58"

import {
  MOBILE_RPC_MAX_ACCOUNTS,
  MOBILE_RPC_MAX_BATCH,
  MOBILE_RPC_MAX_BODY_BYTES,
  MOBILE_RPC_MAX_DATA_SLICE_BYTES,
  MOBILE_RPC_MAX_STATUSES,
  redactMobileRpcErrors,
  validateMobileRpcPayload,
} from "@/lib/mobile/json-rpc"
import { registerSecretStrings } from "@/lib/errors/redact"
import { TOKEN_PROGRAM_ID, USDC_MINT } from "@/lib/solana/constants"
import { bytesToBase64, MAX_TX_BYTES } from "@/lib/solana/tx-bytes"

const OWNER = "54MJ9TPtt58CVK7Vehhc9UFpkmJb9Ua9DAkztWnC8zFf"
const USDC = USDC_MINT
const TOKEN_PROGRAM = TOKEN_PROGRAM_ID
const SIGNATURE = bs58.encode(new Uint8Array(64).fill(1))

const payer = Keypair.generate()
const recipient = Keypair.generate().publicKey
const blockhash = Keypair.generate().publicKey.toBase58()

function wireTransaction(): Uint8Array {
  const message = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: blockhash,
    instructions: [
      SystemProgram.transfer({
        fromPubkey: payer.publicKey,
        toPubkey: recipient,
        lamports: 1_000,
      }),
    ],
  }).compileToV0Message()
  return new VersionedTransaction(message).serialize()
}

function request(
  method: string,
  params: unknown = [],
  id: string | number = 1
) {
  return { jsonrpc: "2.0", id, method, params }
}

describe("validateMobileRpcPayload: envelopes", () => {
  it("accepts a single allowlisted request", () => {
    const result = validateMobileRpcPayload(
      request("getLatestBlockhash", [{ commitment: "confirmed" }])
    )
    expect(result).toMatchObject({
      ok: true,
      batch: false,
      requests: [{ id: 1, method: "getLatestBlockhash" }],
    })
  })

  it("accepts a batch at the cap", () => {
    const payload = Array.from({ length: MOBILE_RPC_MAX_BATCH }, (_, i) =>
      request("getBalance", [OWNER], i)
    )
    const result = validateMobileRpcPayload(payload)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.batch).toBe(true)
      expect(result.requests).toHaveLength(MOBILE_RPC_MAX_BATCH)
    }
  })

  it("rejects an empty or oversized batch", () => {
    expect(validateMobileRpcPayload([]).ok).toBe(false)
    const tooLarge = Array.from({ length: MOBILE_RPC_MAX_BATCH + 1 }, () =>
      request("getLatestBlockhash")
    )
    expect(validateMobileRpcPayload(tooLarge).ok).toBe(false)
  })

  it("rejects malformed envelopes, notifications, and extra fields", () => {
    for (const payload of [
      { id: 1, method: "getBalance", params: [OWNER] },
      { jsonrpc: "2.0", method: "getBalance", params: [OWNER] },
      { ...request("getBalance", [OWNER]), extra: true },
      request("getBalance", { owner: OWNER }),
    ]) {
      expect(validateMobileRpcPayload(payload).ok).toBe(false)
    }
  })

  it("marks a non-allowlisted method separately so the route can return 403", () => {
    const result = validateMobileRpcPayload(
      request("getBlockHeight", [], "blocked")
    )
    expect(result).toEqual({
      ok: false,
      reason: "method_not_allowed",
      method: "getBlockHeight",
    })
  })

  it("refuses a whole batch when one entry is disallowed or invalid", () => {
    const disallowed = validateMobileRpcPayload([
      request("getLatestBlockhash"),
      request("getEpochInfo"),
    ])
    expect(disallowed).toMatchObject({
      ok: false,
      reason: "method_not_allowed",
      method: "getEpochInfo",
    })
    const invalid = validateMobileRpcPayload([
      request("getLatestBlockhash"),
      request("getBalance", []),
    ])
    expect(invalid.ok).toBe(false)
  })
})

describe("validateMobileRpcPayload: read method params", () => {
  it("accepts the documented shapes", () => {
    const cases: Array<[string, unknown[]]> = [
      ["getBalance", [OWNER, { commitment: "confirmed" }]],
      [
        "getTokenAccountsByOwner",
        [OWNER, { programId: TOKEN_PROGRAM }, { commitment: "confirmed" }],
      ],
      ["getTokenAccountsByOwner", [OWNER, { mint: USDC }]],
      [
        "getSignatureStatuses",
        [[SIGNATURE], { searchTransactionHistory: false }],
      ],
      [
        "getAccountInfo",
        [
          OWNER,
          {
            encoding: "base64",
            dataSlice: { offset: 0, length: 128 },
            minContextSlot: 1,
          },
        ],
      ],
      ["getAccountInfo", [OWNER, { encoding: "jsonParsed" }]],
      ["getMultipleAccounts", [[OWNER, USDC], { commitment: "confirmed" }]],
      ["getSignaturesForAddress", [OWNER, { limit: 10 }]],
    ]
    for (const [method, params] of cases) {
      expect(validateMobileRpcPayload(request(method, params)).ok).toBe(true)
    }
  })

  it("rejects malformed addresses and token-account filters", () => {
    for (const params of [
      [],
      ["not-an-address"],
      [OWNER, {}],
      [OWNER, { mint: USDC, programId: TOKEN_PROGRAM }],
      [OWNER, { mint: "bad" }],
    ]) {
      const method =
        params.length === 0 ? "getBalance" : "getTokenAccountsByOwner"
      expect(validateMobileRpcPayload(request(method, params)).ok).toBe(false)
    }
  })

  it("caps signature-status and multiple-account fanout", () => {
    const signatures = Array.from(
      { length: MOBILE_RPC_MAX_STATUSES + 1 },
      () => SIGNATURE
    )
    expect(
      validateMobileRpcPayload(request("getSignatureStatuses", [signatures])).ok
    ).toBe(false)

    const accounts = Array.from(
      { length: MOBILE_RPC_MAX_ACCOUNTS + 1 },
      () => OWNER
    )
    expect(
      validateMobileRpcPayload(request("getMultipleAccounts", [accounts])).ok
    ).toBe(false)
  })

  it("rejects unknown or malformed read config fields", () => {
    for (const [method, params] of [
      ["getBalance", [OWNER, { encoding: "base64" }]],
      ["getLatestBlockhash", [{ commitment: "bad" }]],
      [
        "getSignatureStatuses",
        [[SIGNATURE], { searchTransactionHistory: "yes" }],
      ],
      [
        "getAccountInfo",
        [
          OWNER,
          { encoding: "jsonParsed", dataSlice: { offset: 0, length: 1 } },
        ],
      ],
      [
        "getAccountInfo",
        [
          OWNER,
          {
            encoding: "base64",
            dataSlice: {
              offset: 0,
              length: MOBILE_RPC_MAX_DATA_SLICE_BYTES + 1,
            },
          },
        ],
      ],
      [
        "getMultipleAccounts",
        [[OWNER], { encoding: "base64", unexpected: true }],
      ],
    ] as Array<[string, unknown[]]>) {
      expect(validateMobileRpcPayload(request(method, params)).ok).toBe(false)
    }
  })

  it("validates getSignaturesForAddress pagination fields", () => {
    expect(
      validateMobileRpcPayload(
        request("getSignaturesForAddress", [OWNER, { limit: 1000 }])
      ).ok
    ).toBe(true)
    expect(
      validateMobileRpcPayload(
        request("getSignaturesForAddress", [OWNER, { limit: 1001 }])
      ).ok
    ).toBe(false)
    expect(
      validateMobileRpcPayload(
        request("getSignaturesForAddress", [OWNER, { before: "bad" }])
      ).ok
    ).toBe(false)
  })
})

describe("validateMobileRpcPayload: transaction methods", () => {
  it("accepts an explicit base64 sendTransaction and extracts its fee payer", () => {
    const encoded = bytesToBase64(wireTransaction())
    const result = validateMobileRpcPayload(
      request("sendTransaction", [
        encoded,
        { encoding: "base64", skipPreflight: false },
      ])
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.transactionFeePayers).toEqual([payer.publicKey.toBase58()])
      expect(result.requests[0].transactionFeePayer).toBe(
        payer.publicKey.toBase58()
      )
    }
  })

  it("treats an undeclared transaction encoding as base58, matching JSON-RPC", () => {
    const encoded = bs58.encode(wireTransaction())
    const result = validateMobileRpcPayload(
      request("sendTransaction", [encoded])
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.transactionFeePayers).toEqual([payer.publicKey.toBase58()])
    }
  })

  it("accepts simulateTransaction but does not screen it as a send", () => {
    const result = validateMobileRpcPayload(
      request("simulateTransaction", [
        bytesToBase64(wireTransaction()),
        {
          encoding: "base64",
          sigVerify: false,
          innerInstructions: true,
          accounts: {
            addresses: [payer.publicKey.toBase58()],
            encoding: "base64",
          },
        },
      ])
    )
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.transactionFeePayers).toEqual([])
  })

  it("rejects malformed transaction config objects", () => {
    const encoded = bytesToBase64(wireTransaction())
    for (const [method, config] of [
      ["sendTransaction", { encoding: "base64", skipPreflight: "no" }],
      ["sendTransaction", { encoding: "base64", unexpected: true }],
      [
        "simulateTransaction",
        { encoding: "base64", sigVerify: true, replaceRecentBlockhash: true },
      ],
      [
        "simulateTransaction",
        {
          encoding: "base64",
          accounts: { addresses: ["bad"], encoding: "base64" },
        },
      ],
      [
        "simulateTransaction",
        {
          encoding: "base64",
          accounts: { addresses: [OWNER], encoding: "base58" },
        },
      ],
    ] as Array<
      ["sendTransaction" | "simulateTransaction", Record<string, unknown>]
    >) {
      expect(
        validateMobileRpcPayload(request(method, [encoded, config])).ok
      ).toBe(false)
    }
  })

  it("accepts the deprecated binary transaction encoding as base58", () => {
    const result = validateMobileRpcPayload(
      request("sendTransaction", [
        bs58.encode(wireTransaction()),
        { encoding: "binary" },
      ])
    )
    expect(result.ok).toBe(true)
  })

  it("rejects a maxRetries cap", () => {
    expect(
      validateMobileRpcPayload(
        request("sendTransaction", [
          bytesToBase64(wireTransaction()),
          { encoding: "base64", maxRetries: 3 },
        ])
      ).ok
    ).toBe(false)
  })

  it("rejects malformed, wrongly encoded, or oversized transactions", () => {
    const valid = wireTransaction()
    const tooLarge = new Uint8Array(MAX_TX_BYTES + 1)
    tooLarge.set(valid)
    for (const [encoded, config] of [
      ["not-a-transaction", { encoding: "base64" }],
      [bytesToBase64(valid).slice(0, 20), { encoding: "base64" }],
      [bytesToBase64(valid), undefined],
      [bytesToBase64(tooLarge), { encoding: "base64" }],
    ] as const) {
      expect(
        validateMobileRpcPayload(
          request(
            "sendTransaction",
            config === undefined ? [encoded] : [encoded, config]
          )
        ).ok
      ).toBe(false)
    }
  })

  it("de-duplicates fee payers across a batch", () => {
    const encoded = bytesToBase64(wireTransaction())
    const result = validateMobileRpcPayload([
      request("sendTransaction", [encoded, { encoding: "base64" }], 1),
      request("sendTransaction", [encoded, { encoding: "base64" }], 2),
    ])
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.transactionFeePayers).toEqual([payer.publicKey.toBase58()])
    }
  })
})

describe("mobile relay constants", () => {
  it("keeps the request cap large enough for a small batch but bounded", () => {
    expect(MOBILE_RPC_MAX_BODY_BYTES).toBe(32 * 1024)
    expect(MOBILE_RPC_MAX_BATCH).toBe(10)
    expect(MOBILE_RPC_MAX_DATA_SLICE_BYTES).toBe(16 * 1024)
  })
})

describe("redactMobileRpcErrors", () => {
  it("redacts secret-looking upstream error text without touching results", () => {
    const credential = "test-credential-123"
    registerSecretStrings([
      `https://rpc.example.test/?api-key=${credential}`,
      credential,
    ])
    const payload = {
      jsonrpc: "2.0",
      id: 1,
      error: {
        code: -32000,
        message: `upstream https://rpc.example.test/?api-key=${credential} failed`,
        data: [`token=${credential}`],
      },
    }
    const redacted = redactMobileRpcErrors(payload) as {
      error: { message: string; data: string[] }
    }
    expect(redacted.error.message).not.toContain(credential)
    expect(redacted.error.data[0]).not.toContain(credential)
  })
})
