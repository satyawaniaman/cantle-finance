"use client"

import { IconBrandTelegram, IconBrandX } from "@tabler/icons-react"

import { SOCIALS } from "@/components/marketing/company"
import { CookieSettingsButton } from "@/components/marketing/cookie-settings-button"
import { NavLink } from "@/components/marketing/nav-link"
import { useStatus } from "@/hooks/use-status"

// The Save-style status footer (design §3.4): "Cantle 2026" on the left;
// TVL, TPS and the X / Telegram links on the right. The legal links and
// "Cookie settings" sit with it so every page keeps a path to them.
//
// The year is a literal: pages are prerendered, and a build-time
// `new Date()` would freeze anyway.

const SOCIAL_ICONS = { X: IconBrandX, Telegram: IconBrandTelegram } as const

const LEGAL = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/risk", label: "Risk" },
  { href: "/cookies", label: "Cookies" },
] as const

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

const INT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

export function StatusFooter() {
  const { data } = useStatus()
  const tvl = data?.tvlUsd != null ? USD.format(data.tvlUsd) : "—"
  const tps = data?.tps != null ? INT.format(data.tps) : "—"

  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>Cantle 2026</span>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2">
            {LEGAL.map((item) => (
              <NavLink key={item.href} href={item.href} className="text-xs">
                {item.label}
              </NavLink>
            ))}
            <CookieSettingsButton />
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-mono tabular-nums">TVL: {tvl}</span>
          <span className="font-mono tabular-nums">TPS: {tps}</span>
          <ul className="flex items-center gap-1 border-l border-border pl-3">
            {SOCIALS.map((social) => {
              const Icon = SOCIAL_ICONS[social.label]
              return (
                <li key={social.href}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Cantle on ${social.label}`}
                    className="flex size-8 items-center justify-center rounded-md outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon aria-hidden className="size-4" />
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </footer>
  )
}
