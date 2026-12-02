import type { MetadataRoute } from "next"

import { BLOG_POSTS } from "@/content/blog"
import { DOCS_PAGES, docsHref } from "@/components/marketing/docs/docs-nav"
import { ISSUERS } from "@/lib/stocks/issuers"
import { ASSETS } from "@/lib/stocks/registry"

// Sitemap for the one apex host, the same origin as metadataBase. Product
// routes first, then content routes. lastModified only where a real date
// exists (registry posts); static pages omit it rather than freezing the
// build date.

const ORIGIN = "https://cantlefinance.xyz"

const PRODUCT_ROUTES = [
  "",
  "/stocks",
  "/issuers",
  "/swap",
  "/cantle",
  "/security",
]

const CONTENT_ROUTES = [
  "/docs",
  "/blog",
  "/whitepaper",
  "/about",
  "/terms",
  "/privacy",
  "/risk",
  "/cookies",
]

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPages: MetadataRoute.Sitemap = [
    ...PRODUCT_ROUTES,
    ...CONTENT_ROUTES,
  ].map((path) => ({ url: `${ORIGIN}${path}` }))

  // Every docs page, driven by the same registry as the docs sidebar. The
  // index ("/docs") is already listed above.
  const docs: MetadataRoute.Sitemap = DOCS_PAGES.map((p) => ({
    url: `${ORIGIN}${docsHref(p.slug)}`,
  })).filter((entry) => entry.url !== `${ORIGIN}/docs`)

  const stocks: MetadataRoute.Sitemap = ASSETS.map((asset) => ({
    url: `${ORIGIN}/stocks/${encodeURIComponent(asset.ticker)}`,
  }))

  const issuers: MetadataRoute.Sitemap = ISSUERS.map((issuer) => ({
    url: `${ORIGIN}/issuers/${encodeURIComponent(issuer.id)}`,
  }))

  const posts: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: `${ORIGIN}/blog/${post.meta.slug}`,
    lastModified: post.meta.date,
  }))

  return [...staticPages, ...stocks, ...issuers, ...docs, ...posts]
}
