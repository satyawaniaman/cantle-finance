// Validation for the mobile JSON-RPC relay. Pure and dependency-light so the
// limits are directly testable; lib/mobile/rpc.server.ts does the upstream
// fetch after this module has accepted every request in the payload.
import bs58 from "bs58"
import { z } from "zod"

import { redactSecrets } from "@/lib/errors/redact"
import { isBase58Address, isBase58Signature } from "@/lib/mobile/base58"
import {
  base64ToBytes,
  inspectWireTx,
  MAX_TX_BYTES,
} from "@/lib/solana/tx-bytes"

export const MOBILE_RPC_METHODS = [
  "getBalance",
  "getTokenAccountsByOwner",
  "getLatestBlockhash",
  "getSignatureStatuses",
  "getAccountInfo",
  "getMultipleAccounts",
  "sendTransaction",
  "simulateTransaction",
  "getSignaturesForAddress",
] as const

export type MobileRpcMethod = (typeof MOBILE_RPC_METHODS)[number]

/** A signed transaction is about 1.7 KB as base64; batches stay small. */
export const MOBILE_RPC_MAX_BODY_BYTES = 32 * 1024
export const MOBILE_RPC_MAX_BATCH = 10
export const MOBILE_RPC_MAX_STATUSES = 32
export const MOBILE_RPC_MAX_ACCOUNTS = 100
export const MOBILE_RPC_MAX_TRANSACTION_CHARS = 4096
export const MOBILE_RPC_MAX_DATA_SLICE_BYTES = 16 * 1024
const MOBILE_RPC_MAX_SIMULATED_ACCOUNTS = 64

const METHOD_SET: ReadonlySet<string> = new Set<string>(MOBILE_RPC_METHODS)

const BASE64_STRICT =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

const safeSlotSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
const commitmentSchema = z.enum(["processed", "confirmed", "finalized"])
const accountEncodingSchema = z.enum([
  "base58",
  "base64",
  "base64+zstd",
  "binary",
  "jsonParsed",
])
const transactionEncodingSchema = z.enum(["base58", "base64", "binary"])
const dataSliceSchema = z
  .object({
    offset: safeSlotSchema,
    length: z.number().int().positive().max(MOBILE_RPC_MAX_DATA_SLICE_BYTES),
  })
  .strict()
const commitmentConfigSchema = z
  .object({
    commitment: commitmentSchema.optional(),
    minContextSlot: safeSlotSchema.optional(),
  })
  .strict()
const accountInfoConfigSchema = commitmentConfigSchema
  .extend({
    encoding: accountEncodingSchema.optional(),
    dataSlice: dataSliceSchema.optional(),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.encoding === "jsonParsed" && config.dataSlice !== undefined) {
      ctx.addIssue({ code: "custom", path: ["dataSlice"] })
    }
  })
const signatureStatusesConfigSchema = z
  .object({ searchTransactionHistory: z.boolean().optional() })
  .strict()
const signaturesForAddressConfigSchema = commitmentConfigSchema
  .extend({
    limit: z.number().int().min(1).max(1000).optional(),
    before: z.custom(isBase58Signature).optional(),
    until: z.custom(isBase58Signature).optional(),
  })
  .strict()
const sendTransactionConfigSchema = z
  .object({
    encoding: transactionEncodingSchema.optional(),
    skipPreflight: z.boolean().optional(),
    preflightCommitment: commitmentSchema.optional(),
    minContextSlot: safeSlotSchema.optional(),
  })
  .strict()
const simulatedAccountsSchema = z
  .object({
    addresses: z
      .array(z.custom(isBase58Address))
      .max(MOBILE_RPC_MAX_SIMULATED_ACCOUNTS),
    encoding: z.enum(["base64", "base64+zstd", "jsonParsed"]).optional(),
  })
  .strict()
const simulateTransactionConfigSchema = z
  .object({
    encoding: transactionEncodingSchema.optional(),
    commitment: commitmentSchema.optional(),
    sigVerify: z.boolean().optional(),
    replaceRecentBlockhash: z.boolean().optional(),
    minContextSlot: safeSlotSchema.optional(),
    innerInstructions: z.boolean().optional(),
    accounts: simulatedAccountsSchema.optional(),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (config.sigVerify && config.replaceRecentBlockhash) {
      ctx.addIssue({ code: "custom", path: ["replaceRecentBlockhash"] })
    }
  })

const idSchema = z.union([z.string().max(128), z.number().int(), z.null()])

const envelopeSchema = z
  .object({
    jsonrpc: z.literal("2.0"),
    id: idSchema,
    method: z.string().min(1).max(64),
    params: z.unknown().optional(),
  })
  .strict()

export interface ValidatedMobileRpcRequest {
  id: string | number | null
  method: MobileRpcMethod
  params: unknown[]
  /** Present for `sendTransaction`; used for sanctions screening. */
  transactionFeePayer?: string
}

export type MobileRpcPayloadValidation =
  | {
      ok: true
      batch: boolean
      requests: ValidatedMobileRpcRequest[]
      transactionFeePayers: string[]
    }
  | {
      ok: false
      reason: "invalid_request" | "method_not_allowed"
      method?: string
    }

function invalid(
  reason: "invalid_request" | "method_not_allowed",
  method?: string
): MobileRpcPayloadValidation {
  return { ok: false, reason, ...(method ? { method } : {}) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isAddress(value: unknown): value is string {
  return isBase58Address(value)
}

function optionalConfig(params: unknown[], index: number): boolean {
  return (
    params.length <= index ||
    (params.length === index + 1 && isRecord(params[index]))
  )
}

function validConfig(
  params: unknown[],
  index: number,
  schema: z.ZodTypeAny
): boolean {
  return (
    optionalConfig(params, index) &&
    (params[index] === undefined || schema.safeParse(params[index]).success)
  )
}

function decodeBase64(value: string): Uint8Array | null {
  if (!BASE64_STRICT.test(value)) return null
  try {
    return base64ToBytes(value)
  } catch {
    return null
  }
}

function decodeBase58(value: string): Uint8Array | null {
  try {
    return bs58.decode(value)
  } catch {
    return null
  }
}

interface WireTransactionCheck {
  feePayer: string
}

function checkWireTransaction(
  encoded: unknown,
  config: Record<string, unknown> | undefined
): WireTransactionCheck | null {
  if (
    typeof encoded !== "string" ||
    encoded.length < 32 ||
    encoded.length > MOBILE_RPC_MAX_TRANSACTION_CHARS
  ) {
    return null
  }
  const encoding = config?.encoding ?? "base58"
  if (encoding !== "base58" && encoding !== "base64" && encoding !== "binary") {
    return null
  }

  const bytes =
    encoding === "base64" ? decodeBase64(encoded) : decodeBase58(encoded)
  if (!bytes || bytes.length === 0 || bytes.length > MAX_TX_BYTES) return null

  try {
    const info = inspectWireTx(bytes)
    return { feePayer: info.feePayer }
  } catch {
    return null
  }
}

function validTransactionParams(
  method: "sendTransaction" | "simulateTransaction",
  params: unknown[]
): WireTransactionCheck | null {
  if (params.length < 1 || params.length > 2) return null
  if (!optionalConfig(params, 1)) return null
  const config = isRecord(params[1]) ? params[1] : undefined
  // Solana retries a broadcast until the blockhash expires when maxRetries is
  // absent. Capping it here would recreate the dropped-transaction bug the
  // web signing path explicitly forbids.
  if (method === "sendTransaction" && config && "maxRetries" in config) {
    return null
  }
  const schema =
    method === "sendTransaction"
      ? sendTransactionConfigSchema
      : simulateTransactionConfigSchema
  if (config && !schema.safeParse(config).success) return null
  return checkWireTransaction(params[0], config)
}

function validateParams(
  method: MobileRpcMethod,
  params: unknown[]
): { valid: true; transactionFeePayer?: string } | { valid: false } {
  switch (method) {
    case "getBalance":
    case "getAccountInfo":
    case "getSignaturesForAddress": {
      if (params.length < 1 || params.length > 2) return { valid: false }
      if (!isAddress(params[0])) return { valid: false }
      const schema =
        method === "getBalance"
          ? commitmentConfigSchema
          : method === "getAccountInfo"
            ? accountInfoConfigSchema
            : signaturesForAddressConfigSchema
      if (!validConfig(params, 1, schema)) return { valid: false }
      return { valid: true }
    }

    case "getTokenAccountsByOwner": {
      if (params.length < 2 || params.length > 3) return { valid: false }
      if (!isAddress(params[0]) || !isRecord(params[1])) return { valid: false }
      const filter = params[1]
      const filterKeys = Object.keys(filter)
      if (filterKeys.length !== 1) return { valid: false }
      const hasMint = filter.mint !== undefined
      const hasProgram = filter.programId !== undefined
      if (hasMint === hasProgram) return { valid: false }
      if (hasMint && !isAddress(filter.mint)) return { valid: false }
      if (hasProgram && !isAddress(filter.programId)) return { valid: false }
      if (!validConfig(params, 2, accountInfoConfigSchema)) {
        return { valid: false }
      }
      return { valid: true }
    }

    case "getLatestBlockhash": {
      if (!validConfig(params, 0, commitmentConfigSchema)) {
        return { valid: false }
      }
      return { valid: true }
    }

    case "getSignatureStatuses": {
      if (params.length < 1 || params.length > 2) return { valid: false }
      const signatures = params[0]
      if (
        !Array.isArray(signatures) ||
        signatures.length === 0 ||
        signatures.length > MOBILE_RPC_MAX_STATUSES ||
        !signatures.every(isBase58Signature) ||
        !validConfig(params, 1, signatureStatusesConfigSchema)
      ) {
        return { valid: false }
      }
      return { valid: true }
    }

    case "getMultipleAccounts": {
      if (params.length < 1 || params.length > 2) return { valid: false }
      const accounts = params[0]
      if (
        !Array.isArray(accounts) ||
        accounts.length === 0 ||
        accounts.length > MOBILE_RPC_MAX_ACCOUNTS ||
        !accounts.every(isAddress) ||
        !validConfig(params, 1, accountInfoConfigSchema)
      ) {
        return { valid: false }
      }
      return { valid: true }
    }

    case "sendTransaction":
    case "simulateTransaction": {
      const checked = validTransactionParams(method, params)
      if (!checked) return { valid: false }
      return method === "sendTransaction"
        ? { valid: true, transactionFeePayer: checked.feePayer }
        : { valid: true }
    }
  }
}

function redactStrings(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactSecrets(value)
  if (depth >= 6) return value
  if (Array.isArray(value)) {
    return value.map((entry) => redactStrings(entry, depth + 1))
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        redactStrings(entry, depth + 1),
      ])
    )
  }
  return value
}

function redactJsonRpcEntryErrors(entry: unknown): unknown {
  if (!isRecord(entry) || entry.error === undefined) return entry
  return { ...entry, error: redactStrings(entry.error) }
}

/**
 * HTTP-200 JSON-RPC errors are part of the relay contract, so they pass
 * through, but their free-text fields still go through the central secret
 * redactor before crossing the API boundary. Results are not scanned or
 * rewritten.
 */
export function redactMobileRpcErrors(payload: unknown): unknown {
  return Array.isArray(payload)
    ? payload.map(redactJsonRpcEntryErrors)
    : redactJsonRpcEntryErrors(payload)
}

/**
 * Validates one JSON-RPC request or a batch. Every entry must be a versioned
 * request with a response id, use an allowlisted method, and carry positional
 * params in the shape that method expects. Batches are all-or-nothing: one
 * invalid or disallowed entry refuses the whole relay call.
 */
export function validateMobileRpcPayload(
  payload: unknown
): MobileRpcPayloadValidation {
  const batch = Array.isArray(payload)
  const entries = batch ? payload : [payload]
  if (entries.length === 0 || entries.length > MOBILE_RPC_MAX_BATCH) {
    return invalid("invalid_request")
  }

  const requests: ValidatedMobileRpcRequest[] = []
  const transactionFeePayers: string[] = []
  for (const entry of entries) {
    const parsed = envelopeSchema.safeParse(entry)
    if (!parsed.success) return invalid("invalid_request")
    if (!METHOD_SET.has(parsed.data.method)) {
      return invalid("method_not_allowed", parsed.data.method)
    }
    const method = parsed.data.method as MobileRpcMethod
    const params = parsed.data.params === undefined ? [] : parsed.data.params
    if (!Array.isArray(params)) return invalid("invalid_request")
    const checked = validateParams(method, params)
    if (!checked.valid) return invalid("invalid_request", method)
    requests.push({
      id: parsed.data.id,
      method,
      params,
      ...(checked.valid && checked.transactionFeePayer
        ? { transactionFeePayer: checked.transactionFeePayer }
        : {}),
    })
    if (checked.valid && checked.transactionFeePayer) {
      transactionFeePayers.push(checked.transactionFeePayer)
    }
  }

  return {
    ok: true,
    batch,
    requests,
    transactionFeePayers: [...new Set(transactionFeePayers)],
  }
}
