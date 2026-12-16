import type { NextConfig } from "next"

// PostHog ingest proxy (Req 8.2). Same-origin /ingest avoids ad blockers.
// proxy.ts handles hostname routing; its matcher excludes /ingest.
const host = (
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com"
).replace(/\/+$/, "")
const assets = host.replace(".i.posthog.com", "-assets.i.posthog.com")

const nextConfig: NextConfig = {
  // klend-sdk's `parseKeypairFile` helper does a bare `require('fs')`
  // (dist/utils/signer.js), which Turbopack can't resolve when it tries to
  // bundle the package. Marking it external keeps it on Node's own require at
  // runtime, so `fs` resolves on the server. This is fallback 1 from
  // design.md §9; the compat spike recorded it. The consequence is that
  // klend-sdk is server-only -- it cannot be imported from a client
  // component. That matches the "build on the server, sign on the client"
  // architecture, so it costs the product nothing.
  serverExternalPackages: ["@kamino-finance/klend-sdk"],
  // PostHog API paths rely on trailing slashes; don't let Next redirect them.
  skipTrailingSlashRedirect: true,
  // Retired routes (308). The routes cut from the minimal launch (Pools,
  // Rewards) use 307 because they may return as fast-follow. Host redirects
  // live in proxy.ts because they depend on the Host header.
  async redirects() {
    return [
      // Mobile APK download. v0.10.0 is the URL already submitted to
      // Superteam Earn; alias it to the published v1.0.0 asset. The generic
      // pattern serves future releases named cantle-mobile-<version>.apk.
      {
        source: "/app-release/v0.10.0",
        destination:
          "https://github.com/satyawaniaman/cantle-mobile/releases/download/v1.0.0/cantle-mobile-v1.0.0.apk",
        permanent: false,
      },
      {
        source: "/app-release/v0.10.0/",
        destination:
          "https://github.com/satyawaniaman/cantle-mobile/releases/download/v1.0.0/cantle-mobile-v1.0.0.apk",
        permanent: false,
      },
      {
        source: "/app-release/:version",
        destination:
          "https://github.com/satyawaniaman/cantle-mobile/releases/download/:version/cantle-mobile-:version.apk",
        permanent: false,
      },
      {
        source: "/app-release/:version/",
        destination:
          "https://github.com/satyawaniaman/cantle-mobile/releases/download/:version/cantle-mobile-:version.apk",
        permanent: false,
      },
      { source: "/waitlist", destination: "/", permanent: true },
      { source: "/waitlist/status", destination: "/", permanent: true },
      { source: "/join", destination: "/", permanent: true },
      { source: "/join/status", destination: "/", permanent: true },
      { source: "/pools", destination: "/", permanent: false },
      { source: "/rewards", destination: "/", permanent: false },
      { source: "/docs/rewards", destination: "/docs", permanent: false },
      { source: "/borrow", destination: "/", permanent: true },
      { source: "/portfolio", destination: "/", permanent: true },
      { source: "/revenue", destination: "/cantle", permanent: true },
    ]
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ]
  },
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
