"use client"

import { useEffect, useRef } from "react"
import posthog from "posthog-js"

import { TextLink } from "@/components/marketing/text-link"
import { Button } from "@/components/ui/button"

// Real cookie consent: until a choice is saved, a card sits at the
// bottom-right (a bottom sheet with 16px inset below 640px). No analytics
// before "Accept all" — instrumentation-client initializes PostHog already
// opted-out (`opt_out_capturing_by_default`), so "Accept all" only switches
// capturing on and "Essential only" keeps it off.
//
//   localStorage `cantle-consent-v1` = "all" | "essential"
//
// Reopens via the `cantle:open-consent` CustomEvent (the status footer's
// "Cookie settings" button). PostHog persists its own opt-in, so returning accepted
// visitors are captured from init without seeing the card again.
//
// The card starts `hidden` and the effect reveals it — visibility is driven
// through the DOM (ref), with no setState inside the effect and no
// re-render. It does not steal focus on first show; Escape cannot dismiss
// without a choice; the entrance animation respects reduced-motion (it
// plays when `hidden` is removed); fixed position, so no CLS.
// With no PostHog key configured, the opt-in/out calls fail silently
// (try/catch + __loaded guard) and the choice is still recorded.
//
// `role="region"` rather than "dialog": it is non-modal, does not trap
// focus, and the page stays fully usable around it.

const STORAGE_KEY = "cantle-consent-v1"
const OPEN_EVENT = "cantle:open-consent"

function applyConsent(choice: "all" | "essential") {
  try {
    if (choice === "all") {
      posthog.opt_in_capturing()
      if (posthog.__loaded) posthog.capture("$pageview")
    } else {
      posthog.opt_out_capturing()
    }
  } catch {
    // Analytics never breaks consent or the page.
  }
}

export function CookieConsent() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stored: string | null = null
    try {
      stored = localStorage.getItem(STORAGE_KEY)
    } catch {
      stored = null
    }
    const el = ref.current
    if (!stored && el) el.removeAttribute("hidden")

    const reopen = () => el?.removeAttribute("hidden")
    window.addEventListener(OPEN_EVENT, reopen)
    return () => window.removeEventListener(OPEN_EVENT, reopen)
  }, [])

  function choose(choice: "all" | "essential") {
    try {
      localStorage.setItem(STORAGE_KEY, choice)
    } catch {
      // Without storage the choice only holds for this visit.
    }
    applyConsent(choice)
    ref.current?.setAttribute("hidden", "")
  }

  return (
    <div
      ref={ref}
      hidden
      role="region"
      aria-label="Cookie preferences"
      className="fixed inset-x-4 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-sm animate-in rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg duration-250 ease-(--ease-out) fade-in slide-in-from-bottom-4 motion-reduce:animate-none sm:right-6 sm:left-auto sm:mx-0 lg:bottom-6"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-base font-semibold">Cookies</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Essential cookies keep the site working. Analytics are first-party
            and load only if you allow them. See{" "}
            <TextLink href="/cookies" className="text-foreground">
              Cookies
            </TextLink>{" "}
            and{" "}
            <TextLink href="/privacy" className="text-foreground">
              Privacy
            </TextLink>
            .
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1"
            onClick={() => choose("essential")}
          >
            Essential only
          </Button>
          <Button
            type="button"
            className="h-11 flex-1"
            onClick={() => choose("all")}
          >
            Accept all
          </Button>
        </div>
      </div>
    </div>
  )
}
