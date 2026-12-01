import type { MetadataRoute } from "next"

// robots.txt for the one apex host: everything open except the API and the
// dev spike route (app/(dev)/spike → /spike). The proxy matcher skips files
// with an extension, so robots.txt/sitemap.xml pass straight through.

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/spike"],
    },
    sitemap: "https://cantlefinance.xyz/sitemap.xml",
    host: "https://cantlefinance.xyz",
  }
}
