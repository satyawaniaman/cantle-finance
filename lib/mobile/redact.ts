// Secret-bearing RPC URLs put their credential either in a query value or in
// a long path segment. lib/errors/redact.ts registers the whole URL and its
// query string centrally; these candidates add the credential value itself so
// upstream error text cannot echo it bare. Pure and value-returning: callers
// register the strings without printing them.
export function rpcUrlSecretCandidates(url: string): string[] {
  try {
    const parsed = new URL(url)
    const values = [...parsed.searchParams.values()]
    const pathParts = parsed.pathname
      .split("/")
      .map((part) => part.trim())
      .filter((part) => part.length >= 8)
    return [
      ...new Set([...values, ...pathParts].filter((part) => part.length >= 8)),
    ]
  } catch {
    return []
  }
}
