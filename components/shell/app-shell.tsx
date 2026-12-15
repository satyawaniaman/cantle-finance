import { MobileTabBar } from "@/components/shell/mobile-tab-bar"
import { SiteNav } from "@/components/shell/site-nav"
import { StatusFooter } from "@/components/shell/status-footer"

// The one app shell every route renders in (design §3.4): the top nav, the
// main column, the status footer, and - on phones - the bottom tab bar.
// The bottom padding below lg keeps the footer clear of the fixed bar. The
// top-right light streak is purely decorative CSS (nothing animates) and is
// dropped under reduced motion.

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-svh flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 overflow-hidden motion-reduce:hidden"
      >
        <div className="absolute -top-40 right-0 h-80 w-2/3 rotate-12 bg-linear-to-l from-chart-2/25 via-primary/15 to-transparent blur-3xl" />
      </div>
      <SiteNav />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <StatusFooter />
      <MobileTabBar />
    </div>
  )
}
