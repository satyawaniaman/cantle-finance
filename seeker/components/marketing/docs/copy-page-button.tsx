"use client"

import { useState } from "react"
import { IconCheck, IconCopy } from "@tabler/icons-react"

// "Copy page": copies the article's text content (headings + paragraphs +
// list items, whitespace-normalised) so the page can be pasted into notes
// or a chat as plain text. Shows "Copied" briefly, then resets.

export function CopyPageButton() {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const article = document.querySelector("article[data-docs-article]")
    if (!article) return
    const text = (article.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable (insecure context / denied) — leave silently.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {copied ? (
        <IconCheck aria-hidden className="size-4 text-success" />
      ) : (
        <IconCopy aria-hidden className="size-4" />
      )}
      {copied ? "Copied" : "Copy page"}
    </button>
  )
}
