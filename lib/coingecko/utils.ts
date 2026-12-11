export function numberOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null
}

export function chunks<T>(rows: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let index = 0; index < rows.length; index += size) {
    out.push(rows.slice(index, index + size))
  }
  return out
}

export function uniqueStrings(rows: readonly string[]): string[] {
  return [...new Set(rows)]
}

export async function mapLimited<T, U>(
  rows: readonly T[],
  limit: number,
  fn: (row: T) => Promise<U>
): Promise<U[]> {
  const out = new Array<U>(rows.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, rows.length) }, async () => {
      while (next < rows.length) {
        const index = next++
        out[index] = await fn(rows[index]!)
      }
    })
  )
  return out
}

export function solanaAddressFromResourceId(
  id: string | undefined
): string | null {
  if (!id) return null
  return id.startsWith("solana_") ? id.slice("solana_".length) : id
}
