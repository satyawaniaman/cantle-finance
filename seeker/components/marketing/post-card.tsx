import { IconArrowRight } from "@tabler/icons-react"

import { NavLink } from "@/components/marketing/nav-link"
import { PostDate } from "@/components/marketing/post-date"
import type { BlogPostMeta } from "@/content/blog"

// One row of the blog index. The whole row is the link target via the title's
// NavLink -- a card title is nav-ish, not in-prose, so it carries the focus
// ring without the underline. The date moves above the title, the way an
// editorial index orders a byline, and the arrow slides in on hover as the
// affordance that the row is clickable.

interface PostCardProps {
  meta: BlogPostMeta
}

export function PostCard({ meta }: PostCardProps) {
  return (
    <article className="group relative flex flex-col gap-3 border-t border-border py-8 first:border-t-0 first:pt-0">
      <PostDate iso={meta.date} />
      <h2 className="text-xl font-medium tracking-tight text-balance sm:text-2xl">
        <NavLink
          href={`/blog/${meta.slug}`}
          className="text-foreground group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 hover:text-foreground"
        >
          {meta.title}
        </NavLink>
      </h2>
      <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
        {meta.description}
      </p>
      <span
        aria-hidden
        className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary"
      >
        Read
        <IconArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
      </span>
    </article>
  )
}
