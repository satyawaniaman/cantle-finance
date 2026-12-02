import type { Metadata } from "next"

import { PostCard } from "@/components/marketing/post-card"
import { BLOG_POSTS } from "@/content/blog"

// No social-card key here, deliberately: the root layout declares it in
// exactly one segment, and declaring it again below would replace the
// resolved value rather than merge with it, stripping the image tags.
//
// `alternates.canonical` is per page, because alternates is replaced per
// segment.
export const metadata: Metadata = {
  title: "Blog",
  description:
    "Notes on borrowing against tokenized stocks on Solana — collateral, borrow terms, liquidation, and why two protocols quote rates two different ways.",
  alternates: { canonical: "/blog" },
}

export default function BlogIndexPage() {
  return (
    <section className="flex flex-col gap-12 py-16 sm:py-24">
      <header className="flex max-w-2xl flex-col gap-4">
        <p className="text-xs font-medium tracking-widest text-primary uppercase">
          Blog
        </p>
        <h1 className="font-sans text-4xl font-medium tracking-tight text-balance sm:text-6xl">
          Notes on borrowing against tokenized stocks.
        </h1>
        <p className="text-lg leading-relaxed text-pretty text-muted-foreground">
          Collateral, borrow terms, liquidation, and why two protocols quote
          rates two different ways.
        </p>
      </header>
      <div className="flex flex-col">
        {/* Newest first, straight from the pre-sorted registry. */}
        {BLOG_POSTS.map((post) => (
          <PostCard key={post.meta.slug} meta={post.meta} />
        ))}
      </div>
    </section>
  )
}
