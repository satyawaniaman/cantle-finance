import { describe, expect, test } from "bun:test"

import { BLOG_POSTS, formatPostDate, postBySlug } from "@/content/blog"

// Example-based, not property-based: the registry is a fixed two-element
// array, so fast-check would buy nothing here. These cases exist because they
// catch real drift cheaply, not because the Done_Gate demands them.

describe("BLOG_POSTS", () => {
  test("every slug is unique", () => {
    const slugs = BLOG_POSTS.map((post) => post.meta.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  // This is what turns "slugs need no decoding or sanitising" from an
  // assertion into a checked fact: an exact registry match is the whole
  // validation, which only holds while slugs stay in this charset.
  test("every slug is lowercase kebab-case", () => {
    for (const post of BLOG_POSTS) {
      expect(post.meta.slug).toMatch(/^[a-z0-9-]+$/)
    }
  })

  test("every date is an ISO calendar date", () => {
    for (const post of BLOG_POSTS) {
      expect(post.meta.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  test("every post has a title and a description", () => {
    for (const post of BLOG_POSTS) {
      expect(post.meta.title.length).toBeGreaterThan(0)
      expect(post.meta.description.length).toBeGreaterThan(0)
    }
  })

  // Strictly newest-first, which only means something because no two dates
  // tie. The index page and generateStaticParams both read this order.
  test("is ordered strictly newest first", () => {
    for (let i = 1; i < BLOG_POSTS.length; i += 1) {
      expect(
        BLOG_POSTS[i - 1].meta.date.localeCompare(BLOG_POSTS[i].meta.date)
      ).toBeGreaterThan(0)
    }
  })
})

describe("postBySlug", () => {
  test("returns the matching post for every registry slug", () => {
    for (const post of BLOG_POSTS) {
      expect(postBySlug(post.meta.slug)?.meta.title).toBe(post.meta.title)
    }
  })

  test("returns undefined for an unknown slug", () => {
    expect(postBySlug("does-not-exist")).toBeUndefined()
  })

  test("is case-sensitive", () => {
    expect(postBySlug(BLOG_POSTS[0].meta.slug.toUpperCase())).toBeUndefined()
  })
})

describe("formatPostDate", () => {
  // Fixed input to fixed output: this is what pins the formatter to being
  // locale-free. Intl/toLocaleDateString would vary with the runtime's ICU
  // data, which is a hydration mismatch waiting to happen.
  test("formats an ISO date without a locale", () => {
    expect(formatPostDate("2026-10-07")).toBe("07 Oct 2026")
  })

  // The pair pins equal width, which is the whole reason PostDate carries
  // tabular-nums: the utility equalises figure widths, not digit counts.
  test("zero-pads the day so widths match", () => {
    expect(formatPostDate("2026-10-07")).toHaveLength(
      formatPostDate("2026-10-17").length
    )
    expect(formatPostDate("2026-10-17")).toBe("17 Oct 2026")
  })

  test("indexes the month table correctly at both ends", () => {
    expect(formatPostDate("2026-01-01")).toBe("01 Jan 2026")
    expect(formatPostDate("2026-12-31")).toBe("31 Dec 2026")
  })
})
