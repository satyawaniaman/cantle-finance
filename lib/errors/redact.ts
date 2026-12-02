// Secret redaction for every log line and the two dynamic error texts
// (design §24). Pure: importable from server, client, scripts, and tests.
//
// This is the only module allowed to call console.warn / console.error
// (eslint `no-restricted-syntax`). Everything else logs through `logWarn` /
// `logError`, which redact each part before it reaches the console.

const REDACTED = "[redacted]"
const MAX_LENGTH = 300
// Shorter strings are too likely to collide with ordinary text.
const MIN_SECRET_LENGTH = 8

const secrets = new Set<string>()
// Longest first, so a full URL is replaced before its own query string.
let ordered: string[] = []

/**
 * Registers secrets known at runtime (server RPC URLs, API keys). Each URL is
 * registered whole and its query string on its own, so a message that quotes
 * only `?api-key=…` is caught too. Undefined and short values are ignored.
 */
export function registerSecretStrings(
  values: readonly (string | undefined)[]
): void {
  for (const value of values) {
    if (!value) continue
    addSecret(value)
    try {
      const query = new URL(value).search.slice(1)
      if (query) addSecret(query)
    } catch {
      // Not a URL: the exact string is enough.
    }
  }
  ordered = [...secrets].sort((a, b) => b.length - a.length)
}

function addSecret(value: string): void {
  if (value.length >= MIN_SECRET_LENGTH) secrets.add(value)
}

const QUERY_SECRET = /([?&](?:api-key|apikey|api_key|key|token)=)[^&\s"']+/gi
const API_KEY_HEADER = /(x-api-key["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi
const BEARER_HEADER =
  /(authorization["']?\s*[:=]\s*["']?bearer\s+)[^\s"',;}]+/gi

/**
 * Replaces registered secrets, secret-looking query values, and echoed
 * `X-API-Key` / `Authorization: Bearer` headers with `[redacted]`, then
 * truncates to 300 characters.
 */
export function redactSecrets(text: string): string {
  let out = text
  for (const secret of ordered) out = out.split(secret).join(REDACTED)
  out = out
    .replace(QUERY_SECRET, `$1${REDACTED}`)
    .replace(API_KEY_HEADER, `$1${REDACTED}`)
    .replace(BEARER_HEADER, `$1${REDACTED}`)
  return out.length > MAX_LENGTH ? out.slice(0, MAX_LENGTH) : out
}

function safePart(part: unknown): unknown {
  if (part instanceof Error) return redactSecrets(String(part))
  if (typeof part === "string") return redactSecrets(part)
  if (
    part === null ||
    part === undefined ||
    typeof part === "number" ||
    typeof part === "boolean"
  ) {
    return part
  }
  if (typeof part === "bigint") return part.toString()
  try {
    return redactSecrets(
      JSON.stringify(part, (_k, v: unknown) =>
        typeof v === "bigint" ? v.toString() : v
      )
    )
  } catch {
    return redactSecrets(String(part))
  }
}

/** `console.warn("[prefix]", ...parts)` with every part redacted. */
export function logWarn(prefix: string, ...parts: unknown[]): void {
  console.warn(`[${prefix}]`, ...parts.map(safePart))
}

/** `console.error("[prefix]", ...parts)` with every part redacted. */
export function logError(prefix: string, ...parts: unknown[]): void {
  console.error(`[${prefix}]`, ...parts.map(safePart))
}
