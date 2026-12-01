"use client"

import { useEffect } from "react"

import { isReferralCode, REFERRAL_STORAGE_KEY } from "@/lib/points/referral"

// Stores a `?ref=CODE` from any page in `localStorage["seeker:ref"]` (the
// code only, design §14.6). An existing stored code is kept.
export function RefCapture() {
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("ref")
    if (!isReferralCode(code)) return
    try {
      if (!localStorage.getItem(REFERRAL_STORAGE_KEY))
        localStorage.setItem(REFERRAL_STORAGE_KEY, code)
    } catch {
      // Storage disabled: nothing to remember.
    }
  }, [])
  return null
}
