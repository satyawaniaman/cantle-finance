import type { NextConfig } from "next"

// PostHog ingest proxy (Req 8.2). Same-origin /ingest avoids ad blockers.
// No proxy.ts: if one is added later, its matcher must exclude /ingest.
const host = (
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com"
).replace(/\/+$/, "")
const assets = host.replace(".i.posthog.com", "-assets.i.posthog.com")

const nextConfig: NextConfig = {
  // PostHog API paths rely on trailing slashes; don't let Next redirect them.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: `${assets}/static/:path*`,
      },
      {
        source: "/ingest/array/:path*",
        destination: `${assets}/array/:path*`,
      },
      { source: "/ingest/:path*", destination: `${host}/:path*` },
    ]
  },
}

export default nextConfig
