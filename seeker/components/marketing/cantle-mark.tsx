// The brand mark: the flat bird forming the C.
//
// One asset, `public/brand/cantle-mark.png`, used as a CSS mask over
// `bg-current`, so the mark takes the surrounding text colour (the shell
// sets `text-brand`). No hex, no second colourway file to keep in sync.
//
// The PNG is a clean alpha cut of the bird from the brand icon
// (`public/brand/cantle-icon.png`), padded square. It reads down to ~14px.
//
// `aria-hidden` by default: every call site sits next to a visible
// "Cantle" wordmark, and an accessible name here would double-read. Pass
// `alt` for a standalone use; that switches it to `role="img"`.

import { cn } from "@/lib/utils"

const MASK = {
  maskImage: "url(/brand/cantle-mark.png)",
  WebkitMaskImage: "url(/brand/cantle-mark.png)",
  maskSize: "contain",
  WebkitMaskSize: "contain",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
  maskPosition: "center",
  WebkitMaskPosition: "center",
} as const

interface CantleMarkProps {
  className?: string
  alt?: string
}

export function CantleMark({ className, alt }: CantleMarkProps) {
  return (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      className={cn("inline-block size-7 shrink-0 bg-current", className)}
      style={MASK}
    />
  )
}
