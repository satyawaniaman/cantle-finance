// Error codes and their fixed user-facing text (design §24). Pure: the API
// routes build bodies from it and the client hooks map codes to the same
// text, so a library error message never reaches a response body.
import { redactSecrets } from "@/lib/errors/redact"

export const ERROR_CODES = [
  "invalid_request",
  "payload_too_large",
  "terms_required",
  "geo_blocked",
  "xstock_restricted",
  "sanctioned",
  "screening_unavailable",
  "cap_reached",
  "exceeds_limit",
  "below_minimum",
  "insufficient_liquidity",
  "no_position",
  "invalid_duration",
  "locked",
  "tx_too_large",
  "rate_limited",
  "cron_disabled",
  "unauthorized",
  "disallowed_instruction",
  "unregistered_market",
  "unsupported_obligation",
  "missing_cantle_fee",
  "tx_failed",
  "stale",
  "wrong_signer",
  "simulation_failed",
  "no_route",
  "venue_error",
  "rpc_unavailable",
  "price_unavailable",
  "rewards_unavailable",
  "staking_disabled",
  "not_found",
  "already_bound",
  "not_eligible",
  "bad_signature",
  "unknown_code",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  invalid_request: "The request was not valid.",
  payload_too_large: "The request is too large.",
  terms_required: "Please accept the current Terms to continue.",
  geo_blocked: "Cantle is not available in your region.",
  xstock_restricted: "xStocks are not available in your region.",
  sanctioned: "This wallet cannot use Cantle.",
  screening_unavailable:
    "Wallet screening is unavailable. Try again in a minute.",
  cap_reached: "This market's deposit cap has been reached.",
  exceeds_limit: "The amount is above what you can do right now.",
  below_minimum: "The amount is below the minimum for this market.",
  insufficient_liquidity: "There is not enough liquidity for this amount.",
  no_position: "You have no position here.",
  invalid_duration: "That staking duration is not allowed.",
  locked: "This stake is still locked.",
  tx_too_large:
    "This action does not fit in one Solana transaction. Split it into steps or manage it on the venue.",
  rate_limited: "Too many requests. Try again shortly.",
  cron_disabled: "Scheduled reconciliation is not configured.",
  unauthorized: "Not authorized.",
  disallowed_instruction:
    "The transaction contains an instruction that does not earn points.",
  unregistered_market: "The transaction targets a market Cantle does not list.",
  unsupported_obligation: "This Kamino obligation type does not earn points.",
  missing_cantle_fee: "The transaction is missing the Cantle fee.",
  tx_failed: "The transaction failed on chain.",
  stale: "The transaction is too old to earn points.",
  wrong_signer: "The transaction was not signed by this wallet.",
  simulation_failed: "The transaction failed in simulation.",
  no_route: "No swap route was found for this pair.",
  venue_error: "The venue returned an error. Try again.",
  rpc_unavailable: "The Solana network is unreachable. Try again.",
  price_unavailable: "Kamino prices are updating; try again shortly.",
  rewards_unavailable: "Rewards are unavailable right now.",
  staking_disabled: "Staking is not available yet.",
  not_found: "Not found yet. Try again in a few seconds.",
  already_bound: "A referral is already bound to this wallet.",
  not_eligible: "This wallet cannot use that referral code.",
  bad_signature: "The signature is not valid.",
  unknown_code: "That referral code does not exist.",
}

// The only codes whose body may carry dynamic text: the first failing
// simulation log line and Metis's no-route message (§24).
const DYNAMIC_MESSAGE_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  "simulation_failed",
  "no_route",
])

const CODE_SET: ReadonlySet<string> = new Set<string>(ERROR_CODES)

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && CODE_SET.has(value)
}

export interface ErrorBody {
  error: ErrorCode
  message: string
  [extra: string]: unknown
}

export interface ErrorExtra {
  /**
   * Dynamic text, used as `message` only for `simulation_failed` and
   * `no_route` (redacted and truncated). Ignored for every other code.
   */
  detail?: string
  [field: string]: unknown
}

/** The JSON error body: `{ error, message, ...extra }`, message fixed per code. */
export function errorBody(code: ErrorCode, extra?: ErrorExtra): ErrorBody {
  const { detail, ...fields } = extra ?? {}
  const message =
    DYNAMIC_MESSAGE_CODES.has(code) && typeof detail === "string" && detail
      ? redactSecrets(detail)
      : ERROR_MESSAGES[code]
  return { ...fields, error: code, message }
}

/** A JSON error Response with `cache-control: no-store`. */
export function errorResponse(
  code: ErrorCode,
  status: number,
  extra?: ErrorExtra,
  headers?: Record<string, string>
): Response {
  return Response.json(errorBody(code, extra), {
    status,
    headers: { "cache-control": "no-store", ...headers },
  })
}

/**
 * Thrown inside a route handler to end it with a fixed error response.
 * `withCompliance` turns it into `errorResponse(code, status, extra, headers)`.
 */
export class ApiError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly extra?: ErrorExtra
  readonly headers?: Record<string, string>

  constructor(
    code: ErrorCode,
    status: number,
    extra?: ErrorExtra,
    headers?: Record<string, string>
  ) {
    super(ERROR_MESSAGES[code])
    this.name = "ApiError"
    this.code = code
    this.status = status
    this.extra = extra
    this.headers = headers
  }

  toResponse(): Response {
    return errorResponse(this.code, this.status, this.extra, this.headers)
  }
}
