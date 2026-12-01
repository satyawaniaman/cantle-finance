"use client"

import { useEffect } from "react"

import { capture } from "@/lib/analytics/client"

// A fire-and-forget view beacon. Renders nothing.
//
// It double-fires in development, because React Strict Mode double-invokes
// effects; production fires once. No useRef latch -- it would hide the dev
// double-fire without changing production behaviour, and the dev `app_env`
// already separates the two in PostHog.
//
// No key guard: capture() no-ops without a PostHog key and swallows its own
// errors.

interface BlogPostViewProps {
  slug: string
}

export function BlogPostView({ slug }: BlogPostViewProps) {
  useEffect(() => {
    capture("blog_post_viewed", { slug })
  }, [slug])

  return null
}
