import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"

import "./globals.css"
import { Providers } from "@/app/providers"
import { CookieConsent } from "@/components/marketing/cookie-consent"
import { AppShell } from "@/components/shell/app-shell"
import { cn } from "@/lib/utils"

// The one root layout (design §3.4): Geist for UI and labels, Geist Mono for
// addresses and figures, the single dark token set from globals.css, and
// the app shell around every route.

const fontSans = Geist({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

// metadataBase is a hardcoded constant on purpose: reading VERCEL_URL would
// make canonical tags deployment-dependent. Accepted cost: a preview deploy
// emits production absolute URLs.
//
// The social-card objects declare exactly `type`/`siteName` and `card`, and
// every omission is load-bearing (next/dist/lib/metadata/resolve-metadata.js):
//
//   * The `openGraph` object must exist -- postProcessMetadata's image
//     auto-fill is guarded on its presence.
//   * It must not declare `images`: that suppresses the opengraph-image file
//     convention (app/opengraph-image.tsx), which mergeStaticMetadata only
//     applies when the segment's own metadata has no `images` key.
//   * `twitter` must not declare `images` either, or the per-field auto-fill
//     from the resolved og images is skipped and the card ships with no
//     image. That is also why there is no twitter-image file.
//   * No `title`, `description` or `url` inside them, so og:title and
//     og:description inherit each page's own resolved values.
//
// No segment below this one declares `openGraph` or `twitter`: the merge
// replaces rather than merges, and only this segment has an image file to
// refill from.
export const metadata: Metadata = {
  metadataBase: new URL("https://cantlefinance.xyz"),
  title: {
    default: "Cantle — lend and borrow on Solana",
    template: "%s · Cantle",
  },
  description:
    "Lend, borrow and swap on Kamino and Jupiter Lend from one non-custodial Solana app. You pick the venue; every position stays native on it.",
  applicationName: "Cantle",
  openGraph: { type: "website", siteName: "Cantle" },
  twitter: { card: "summary_large_image" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={cn("antialiased", fontSans.variable, fontMono.variable)}
    >
      <body className="bg-background font-sans text-foreground">
        {/* First focusable element on every page. */}
        <a
          href="#main"
          className="sr-only rounded-md bg-popover px-4 py-2 text-sm text-popover-foreground underline underline-offset-4 outline-none focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus-visible:ring-2 focus-visible:ring-ring"
        >
          Skip to content
        </a>
        <Providers>
          <AppShell>{children}</AppShell>
          <CookieConsent />
        </Providers>
        <Analytics />
      </body>
    </html>
  )
}
