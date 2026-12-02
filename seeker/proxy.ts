import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

import { geoPolicyFromHeaders } from "@/lib/compliance/geo"
import { RESTRICTED_HTML } from "@/lib/compliance/restricted-page"
import { assetByTicker } from "@/lib/stocks/registry"

// One app on one host (.kiro/steering/single-app.md). The old hosts
// 308-redirect to the apex with path and query kept; then a blocked
// jurisdiction gets the static 451 page. Every other host (the apex,
// localhost, *.vercel.app previews) passes through.

const APEX = "https://cantlefinance.xyz"

const REDIRECT_HOSTS = new Set([
  "www.cantlefinance.xyz",
  "app.cantlefinance.xyz",
  "waitlist.cantlefinance.xyz",
])

export function proxy(request: NextRequest) {
  // The Host header, not nextUrl.host, which follows the request URL.
  const host = (request.headers.get("host") ?? "").toLowerCase().split(":")[0]
  if (REDIRECT_HOSTS.has(host)) {
    const { pathname, search } = request.nextUrl
    return NextResponse.redirect(new URL(`${pathname}${search}`, APEX), 308)
  }

  if (geoPolicyFromHeaders(request.headers) === "blocked") {
    return new NextResponse(RESTRICTED_HTML, {
      status: 451,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    })
  }

  const stockMatch = /^\/stocks\/([^/]+)\/?$/.exec(request.nextUrl.pathname)
  if (stockMatch) {
    let ticker = stockMatch[1]
    try {
      ticker = decodeURIComponent(ticker)
    } catch {
      ticker = ""
    }
    if (!assetByTicker(ticker)) {
      const url = request.nextUrl.clone()
      url.pathname = "/_not-found"
      return NextResponse.rewrite(url)
    }
  }

  return NextResponse.next()
}

export const config = {
  // Never drop the ingest or api exclusions (single-app.md). API routes
  // enforce geo themselves. Only known static file extensions skip the
  // proxy, so a dotted route such as /blog/v1.2 is still geo-checked.
  matcher: [
    "/((?!ingest(?:/|$)|api(?:/|$)|_next/static|_next/image|_vercel|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|txt|xml|webmanifest|woff2?)$).*)",
  ],
}
