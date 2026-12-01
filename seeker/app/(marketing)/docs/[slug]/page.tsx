import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  DOCS_PAGES,
  docsPageBySlug,
} from "@/components/marketing/docs/docs-nav"
import { DOCS_CONTENT } from "@/components/marketing/docs/pages"

// One static route per docs page: slugs come from the registry
// (generateStaticParams), unknown slugs 404 through the group boundary.

export function generateStaticParams() {
  return DOCS_PAGES.filter((p) => p.slug !== "overview").map((p) => ({
    slug: p.slug,
  }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const page = docsPageBySlug(slug)
  if (!page) return {}
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `/docs/${slug}` },
  }
}

export default async function DocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const Content = DOCS_CONTENT[slug]
  if (!Content) notFound()
  return <Content />
}
