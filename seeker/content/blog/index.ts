// The blog registry. File-based, TSX, no MDX -- there is no MDX dependency in
// the tree, so each post is a module exporting typed `meta` plus a default
// component built from the prose primitives. That buys full type checking on
// post metadata and lets a post import the ticker registry to derive a count
// rather than typing a number.
//
// This module feeds both the index page and generateStaticParams, so the two
// can never disagree about which posts exist.

import BorrowAgainstAnXstock, {
  meta as borrowAgainstAnXstockMeta,
} from "@/content/blog/borrow-against-an-xstock"
import CantleTokenLaunch, {
  meta as cantleTokenLaunchMeta,
} from "@/content/blog/cantle-token-launch"
import TwoProtocolsTwoRateBases, {
  meta as twoProtocolsTwoRateBasesMeta,
} from "@/content/blog/two-protocols-two-rate-bases"

export interface BlogPostMeta {
  /** kebab-case, matches the filename, and is the URL segment. */
  slug: string
  title: string
  /** The meta description and the index blurb. */
  description: string
  /** ISO calendar date, "YYYY-MM-DD". No time, no Date object. */
  date: string
}

export interface BlogPost {
  meta: BlogPostMeta
  Component: () => React.ReactNode
}

// Sorted once, at module scope. Lexicographic compare is exact for
// YYYY-MM-DD, needs no Date parsing, and is stable across runtimes.
export const BLOG_POSTS: readonly BlogPost[] = [
  { meta: borrowAgainstAnXstockMeta, Component: BorrowAgainstAnXstock },
  { meta: cantleTokenLaunchMeta, Component: CantleTokenLaunch },
  { meta: twoProtocolsTwoRateBasesMeta, Component: TwoProtocolsTwoRateBases },
].sort((a, b) => b.meta.date.localeCompare(a.meta.date))

/** Exact, case-sensitive match. An exact registry hit is the whole slug validation. */
export function postBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.meta.slug === slug)
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/**
 * "2026-10-05" -> "05 Oct 2026".
 *
 * Deliberately not locale-based: `toLocaleDateString` and `Intl` both depend
 * on the running runtime's ICU data, which is a classic server/client
 * hydration mismatch. This splits the ISO string and indexes a literal month
 * table -- pure, synchronous, timezone-free, identical everywhere.
 *
 * The day stays zero-padded exactly as it arrives. That is the point, not a
 * slip: `tabular-nums` equalises figure widths, not digit counts, so an
 * unpadded day would make "7 Oct 2026" and "17 Oct 2026" different widths and
 * defeat the only reason PostDate carries the class.
 */
export function formatPostDate(iso: string): string {
  const [year, month, day] = iso.split("-")
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`
}
