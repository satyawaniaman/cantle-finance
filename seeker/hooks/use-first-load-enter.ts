"use client"

import { useState } from "react"

// The first-load entrance (design.md "Motion"): when data replaces a
// loading state, the loaded body plays `cantle-enter` once, then the class
// is dropped on `animationend`. A refetch keeps `loaded` true, so it never
// replays, and elements that mount later (a search filter, an expanded
// group) never pick the class up. A new loading state (another pool's
// first load) arms it again.

type Phase = "waiting" | "entering" | "done"

export function useFirstLoadEnter(loaded: boolean): {
  className: string | undefined
  onAnimationEnd: () => void
} {
  const [phase, setPhase] = useState<Phase>(loaded ? "done" : "waiting")
  if (loaded && phase === "waiting") setPhase("entering")
  if (!loaded && phase !== "waiting") setPhase("waiting")
  return {
    className: phase === "entering" ? "cantle-enter" : undefined,
    onAnimationEnd: () => {
      if (phase === "entering") setPhase("done")
    },
  }
}
