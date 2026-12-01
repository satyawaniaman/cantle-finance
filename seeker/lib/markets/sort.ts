// Generic column sort for the market and position tables (replaces
// lib/borrow/sort.ts). Pure.
//
// Rows whose value has not arrived (null) sort last in BOTH directions:
// ascending would otherwise open the list with every market we know nothing
// about, which reads as "these are the smallest" when it means "these have
// not answered yet". Ties fall back to a fixed key so equal rows never swap
// places between renders.

export type SortDirection = "asc" | "desc"

export interface SortState<K extends string> {
  key: K
  direction: SortDirection
}

export type SortValue = number | bigint | string | null

export type SortAccessors<T, K extends string> = Record<
  K,
  (row: T) => SortValue
>

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b)
  if (typeof a === "string" || typeof b === "string") {
    return String(a).localeCompare(String(b))
  }
  // number and bigint compare exactly with < and > across the two types.
  if (a! < b!) return -1
  if (a! > b!) return 1
  return 0
}

/**
 * Compares two rows on `state.key`; nulls last in both directions, then
 * `tieBreak` ascending (when given) so equal values keep a fixed order.
 */
export function compareRows<T, K extends string>(
  a: T,
  b: T,
  state: SortState<K>,
  accessors: SortAccessors<T, K>,
  tieBreak?: (row: T) => string
): number {
  const av = accessors[state.key](a)
  const bv = accessors[state.key](b)
  const aMissing = av === null || (typeof av === "number" && Number.isNaN(av))
  const bMissing = bv === null || (typeof bv === "number" && Number.isNaN(bv))
  let result = 0
  if (aMissing || bMissing) {
    result = aMissing === bMissing ? 0 : aMissing ? 1 : -1
  } else {
    const ordered = compareValues(av, bv)
    result = state.direction === "asc" ? ordered : -ordered
  }
  if (result !== 0 || !tieBreak) return result
  return tieBreak(a).localeCompare(tieBreak(b))
}

/** A sorted copy; `state` null keeps the input order. */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  state: SortState<K> | null,
  accessors: SortAccessors<T, K>,
  tieBreak?: (row: T) => string
): T[] {
  if (!state) return [...rows]
  return [...rows].sort((a, b) => compareRows(a, b, state, accessors, tieBreak))
}

/**
 * The next state after clicking a column header: a new column opens in its
 * default direction; the same column flips.
 */
export function nextSort<K extends string>(
  current: SortState<K> | null,
  key: K,
  defaultDirection: SortDirection = "desc"
): SortState<K> {
  if (current?.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" }
  }
  return { key, direction: defaultDirection }
}
