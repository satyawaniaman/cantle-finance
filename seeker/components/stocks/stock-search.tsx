"use client"

import { useEffect, useRef } from "react"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

// Keyboard-first asset search for `/stocks`: visible inline filtering with
// the familiar ⌘K / Ctrl+K shortcut focusing the field. Escape clears the
// query and returns focus to the page.
export function StockSearch({
  value,
  onChange,
  id = "stock-search",
}: {
  value: string
  onChange: (value: string) => void
  id?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
      <Label
        htmlFor={id}
        className="shrink-0 text-xs font-medium text-muted-foreground"
      >
        Search stocks
      </Label>
      <div className="relative w-full sm:w-64">
        <Input
          ref={inputRef}
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              if (value) {
                onChange("")
                event.stopPropagation()
              } else {
                event.currentTarget.blur()
              }
            }
          }}
          placeholder="NVDA or NVIDIA"
          autoComplete="off"
          spellCheck={false}
          aria-keyshortcuts="Meta+K Control+K"
          className="h-9 pr-11"
        />
        <kbd
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded-sm border border-border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground sm:inline"
        >
          ⌘K
        </kbd>
      </div>
    </div>
  )
}
