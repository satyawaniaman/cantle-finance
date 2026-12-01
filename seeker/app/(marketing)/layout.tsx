import type { Metadata } from "next"

// The content group (docs, blog, whitepaper, about, legal). It shares the
// root layout, theme and shell and renders no header or footer of its own;
// it only sets the centered column, the same max-w-6xl as the product
// routes; prose and the docs article cap their own line length.
//
// Metadata: a group default description only. It must never declare
// `openGraph` or `twitter` (see app/layout.tsx): the merge would replace the
// root's objects and drop the opengraph-image tags. Each page declares its
// own title, description and `alternates.canonical`.
export const metadata: Metadata = {
  description:
    "Cantle docs, blog and legal: how lending, borrowing, swaps, rewards and $CANTLE work, and the risks.",
}

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">{children}</div>
}
