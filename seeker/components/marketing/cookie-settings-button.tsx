"use client"

// The "Cookie settings" button in the status footer: reopens the consent
// card. cookie-consent.tsx listens for the `cantle:open-consent` CustomEvent
// and shows the card again even with a choice already saved.

export function CookieSettingsButton() {
  return (
    <button
      type="button"
      className="self-start rounded-sm text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() =>
        window.dispatchEvent(new CustomEvent("cantle:open-consent"))
      }
    >
      Cookie settings
    </button>
  )
}
