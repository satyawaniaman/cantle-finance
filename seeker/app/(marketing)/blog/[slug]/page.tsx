import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { BlogPostView } from "@/components/marketing/blog-post-view"
import { PostDate } from "@/components/marketing/post-date"
import { Prose } from "@/components/marketing/prose"
import { TextLink } from "@/components/marketing/text-link"
import { buttonVariants } from "@/components/ui/button"
import { BLOG_POSTS, postBySlug } from "@/content/blog"

// `params` is typed explicitly rather than with the generated
// PageProps<'/blog/[slug]'> helper. The helper is real in 16.3.4, but its
// types are generated into .next/types during dev or build, and
// `bun run typecheck` is bare `tsc --noEmit` with no build in front of it --
// so the helper would fail there on a clean checkout.
interface BlogPostPageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.meta.slug }))
}

// `dynamicParams` is deliberately NOT set. Its default `true` is what lets an
// unknown slug reach the page function so notFound() fires and the root
// 404 (app/not-found.tsx) renders -- in production as well as in dev. Setting it to
// false would reject the request at the routing level, where the page
// function never runs, and the branded 404 would exist only in `next dev`.

// Must never throw: a throw here becomes a 500 instead of a 404. The explicit
// `canonical: null` on the miss stops the 404 inheriting the layout's "/" --
// alternates is replaced per segment, so returning only a title would leave
// a 404 claiming the landing page as its canonical.
export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params
  const post = postBySlug(slug)
  if (!post) {
    return { title: "Post not found", alternates: { canonical: null } }
  }
  return {
    title: post.meta.title,
    description: post.meta.description,
    alternates: { canonical: `/blog/${slug}` },
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params
  const post = postBySlug(slug)
  // In the render path, not inside a try/catch and not in an un-awaited
  // promise -- both are failure modes Next's own docs call out. The `never`
  // return also narrows `post` below with no non-null assertion.
  if (!post) notFound()

  return (
    <article className="py-16 sm:py-24">
      <BlogPostView slug={slug} />
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-4">
          <p className="text-xs font-medium tracking-widest text-primary uppercase">
            Blog
          </p>
          <h1 className="max-w-3xl font-sans text-4xl font-medium tracking-tight text-balance sm:text-5xl">
            {post.meta.title}
          </h1>
          <PostDate iso={post.meta.date} />
        </header>

        <Prose>
          <post.Component />
        </Prose>

        <p className="text-base">
          <TextLink href="/blog">Back to blog</TextLink>
        </p>

        <div className="flex">
          <Link href="/" className={buttonVariants()}>
            Open Cantle
          </Link>
        </div>
      </div>
    </article>
  )
}
