"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Dialog } from "@base-ui/react/dialog"
import { IconSearch } from "@tabler/icons-react"

import { DOCS_PAGES, docsHref } from "@/components/marketing/docs/docs-nav"
import { cn } from "@/lib/utils"

// ⌘K / Ctrl+K docs search: a dialog over the flat page registry, filtered by
// title + description + keywords. Arrow keys move the active hit, Enter
// opens it, Escape closes (Base UI handles the Escape itself).
//
// The trigger renders a search affordance in the docs top bar; the global
// keydown listener lives in the same island.

export function DocsSearch() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function handleOpenChange(o: boolean) {
    // Reset in the event handler, not an effect — keeps the dialog's open
    // transition and its state reset on the same tick without cascading
    // renders.
    setOpen(o)
    if (o) {
      setQuery("")
      setIndex(0)
      setTimeout(() => inputRef.current?.focus(), 60)
    }
  }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return DOCS_PAGES.slice(0, 8)
    return DOCS_PAGES.filter((p) =>
      [p.title, p.description, p.slug, ...(p.keywords ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(q)
    ).slice(0, 8)
  }, [query])

  function go(slug: string) {
    setOpen(false)
    router.push(docsHref(slug))
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <IconSearch aria-hidden className="size-4" />
        Search docs
        <kbd className="hidden rounded-sm border border-border bg-muted px-1.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </button>

      <Dialog.Root open={open} onOpenChange={handleOpenChange}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto pt-[15vh]">
            <Dialog.Popup className="flex w-[min(92vw,32rem)] flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg">
              <Dialog.Title className="sr-only">Search the docs</Dialog.Title>
              <div className="border-b border-border p-3">
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setIndex(0)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault()
                      setIndex((i) => Math.min(i + 1, results.length - 1))
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault()
                      setIndex((i) => Math.max(i - 1, 0))
                    } else if (e.key === "Enter" && results[index]) {
                      go(results[index].slug)
                    }
                  }}
                  placeholder="Search the docs…"
                  aria-label="Search the docs"
                  className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
                />
              </div>
              <ul className="max-h-72 overflow-y-auto p-2">
                {results.length === 0 ? (
                  <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                    Nothing found for &quot;{query}&quot;.
                  </li>
                ) : (
                  results.map((p, i) => (
                    <li key={p.slug}>
                      <button
                        type="button"
                        onClick={() => go(p.slug)}
                        onMouseEnter={() => setIndex(i)}
                        className={cn(
                          "flex w-full flex-col gap-0.5 rounded-lg px-3 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          i === index && "bg-accent"
                        )}
                      >
                        <span
                          className={cn(
                            "text-sm font-medium",
                            i === index
                              ? "text-accent-foreground"
                              : "text-foreground"
                          )}
                        >
                          {p.title}
                        </span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          {p.description}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  )
}
