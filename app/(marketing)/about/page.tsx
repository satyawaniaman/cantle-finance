import type { Metadata } from "next"

import { CantleMark } from "@/components/marketing/cantle-mark"
import { PostCard } from "@/components/marketing/post-card"
import { BLOG_POSTS } from "@/content/blog"
import { PRODUCTS } from "@/content/products"

export const metadata: Metadata = {
  title: "About",
  description:
    "Why Cantle exists: liquidity against tokenized stocks without selling them, on the venue you pick.",
  alternates: { canonical: "/about" },
}

// About: mission only, no team. Plain editorial hero (eyebrow, h1 and lede,
// with the Cantle mark large in an accent circle on lg), "Why we built it"
// in two columns, "The suite" listing the products from the registry, and
// the latest registry posts. No status chips, no dates.

const EYEBROW = "text-xs font-medium tracking-widest text-primary uppercase"
const H2 =
  "font-sans text-3xl font-medium tracking-tight text-balance sm:text-4xl"

export default function AboutPage() {
  return (
    <>
      {/* Editorial hero — no box, text left / mark right on lg. */}
      <section className="flex items-center justify-between gap-10 py-16 sm:py-24">
        <div className="flex max-w-3xl flex-col gap-5">
          <p className={EYEBROW}>About Cantle</p>
          <h1 className="font-sans text-4xl font-medium tracking-tight text-balance sm:text-6xl">
            Liquidity without selling.
          </h1>
          <p className="text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
            Cantle exists so holders of tokenized stocks can borrow USDC against
            what they already own — on the protocol they pick, with the terms
            compared honestly.
          </p>
        </div>
        <div aria-hidden className="relative hidden shrink-0 lg:block">
          <div className="flex size-48 items-center justify-center rounded-full bg-accent">
            <CantleMark className="size-28 text-brand" />
          </div>
        </div>
      </section>

      {/* Why we built it — two columns. */}
      <section className="grid gap-10 py-16 sm:py-24 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-4">
          <p className={EYEBROW}>Why we built it</p>
          <h2 className={H2}>
            Two protocols, two sets of rules — and no honest way to put them
            side by side.
          </h2>
        </div>
        <div className="flex flex-col gap-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
          <p>
            People who hold tokenized stocks should be able to borrow against
            them without selling. On Solana they can — Kamino and Jupiter Lend
            both take xStocks as collateral.
          </p>
          <p>
            But the terms differ, and the two protocols even quote rates on
            different bases, which makes a casual comparison misleading.
          </p>
          <p>
            Cantle makes that comparison honest — one basis, side by side — and
            then gets out of the way. The decision stays yours.
          </p>
        </div>
      </section>

      {/* The suite — the products from the registry. */}
      <section className="flex flex-col gap-10 py-16 sm:py-24">
        <div className="flex flex-col gap-4">
          <p className={EYEBROW}>The suite</p>
          <h2 className={H2}>Five products, one place.</h2>
        </div>
        <ol className="grid w-full gap-4 sm:grid-cols-2">
          {PRODUCTS.map((product) => {
            const Icon = product.icon
            return (
              <li
                key={product.id}
                className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-5"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span className="text-base font-medium">{product.name}</span>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {product.summary}
                </p>
              </li>
            )
          })}
        </ol>
      </section>

      {/* Latest posts, straight from the pre-sorted registry. */}
      <section className="flex flex-col gap-10 py-16 sm:py-24">
        <div className="flex flex-col gap-4">
          <p className={EYEBROW}>From the blog</p>
          <h2 className={H2}>Latest notes.</h2>
        </div>
        <div className="flex flex-col">
          {BLOG_POSTS.slice(0, 3).map((post) => (
            <PostCard key={post.meta.slug} meta={post.meta} />
          ))}
        </div>
      </section>
    </>
  )
}
