import type { ReactNode } from "react"

// Product routes share the root layout, theme and shell; this group only
// sets the centered content column (design.md "Layout": max-w-6xl).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">{children}</div>
  )
}
