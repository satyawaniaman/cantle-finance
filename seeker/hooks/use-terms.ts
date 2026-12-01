"use client"

// The stored terms acceptance (design §16.4): `localStorage["seeker:terms"]`
// read through `useSyncExternalStore`, so every component sees one value and
// another tab's acceptance arrives through the `storage` event. Accepted =
// the stored version equals TERMS_VERSION; a new version asks again.
import { useCallback, useSyncExternalStore } from "react"

import { capture } from "@/lib/analytics/client"
import {
  TERMS_STORAGE_KEY,
  TERMS_VERSION,
  type TermsAcceptance,
} from "@/lib/compliance/terms"

// Same-tab writes do not fire `storage`, so the hook dispatches this too.
const LOCAL_EVENT = "seeker:terms-change"

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === TERMS_STORAGE_KEY) onChange()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(LOCAL_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(LOCAL_EVENT, onChange)
  }
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(TERMS_STORAGE_KEY)
  } catch {
    return null
  }
}

function parse(raw: string | null): TermsAcceptance | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<TermsAcceptance>
    if (typeof value.version !== "string") return null
    return {
      version: value.version,
      acceptedAt: typeof value.acceptedAt === "string" ? value.acceptedAt : "",
      stockTermsAcknowledged: value.stockTermsAcknowledged === true,
    }
  } catch {
    return null
  }
}

export interface UseTerms {
  /** The stored version is the current one. */
  accepted: boolean
  /** Accepted and the tokenized-stock issuer terms acknowledgement was given. */
  stockTermsAcknowledged: boolean
  accept(input: { stockTermsAcknowledged: boolean }): void
}

export function useTerms(): UseTerms {
  // The raw string is the snapshot: it is stable between renders.
  const raw = useSyncExternalStore(subscribe, readRaw, () => null)
  const stored = parse(raw)
  const accepted = stored?.version === TERMS_VERSION

  const accept = useCallback((input: { stockTermsAcknowledged: boolean }) => {
    const previous = parse(readRaw())
    const record: TermsAcceptance = {
      version: TERMS_VERSION,
      acceptedAt: new Date().toISOString(),
      // An earlier acknowledgement for this version is kept.
      stockTermsAcknowledged:
        input.stockTermsAcknowledged ||
        (previous?.version === TERMS_VERSION &&
          previous.stockTermsAcknowledged),
    }
    try {
      localStorage.setItem(TERMS_STORAGE_KEY, JSON.stringify(record))
    } catch {
      // Storage disabled: the gate asks again next time.
    }
    window.dispatchEvent(new Event(LOCAL_EVENT))
    capture("terms_accepted", { version: TERMS_VERSION })
  }, [])

  return {
    accepted,
    stockTermsAcknowledged: accepted && stored?.stockTermsAcknowledged === true,
    accept,
  }
}
