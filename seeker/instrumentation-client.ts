// Runs before hydration (Next instrumentation-client convention). Initializes
// posthog-js behind the /ingest rewrite (Req 8.2). Skipped without a key and
// wrapped in try/catch so analytics can never crash the app (Req 8.7).
//
// Reads NEXT_PUBLIC_* via literal process.env instead of clientEnv, so a
// missing Privy/RPC variable can't make analytics init throw.
import posthog from "posthog-js"

const DEFAULT_HOST = "https://us.i.posthog.com"

/** us.i.posthog.com → us.posthog.com, eu.i.posthog.com → eu.posthog.com. */
function uiHostFor(host: string): string {
  try {
    const hostname = new URL(host).hostname
    if (hostname === "eu.posthog.com" || hostname.startsWith("eu.")) {
      return "https://eu.posthog.com"
    }
  } catch {
    // Malformed host falls through to the US UI.
  }
  return "https://us.posthog.com"
}

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || DEFAULT_HOST

if (key) {
  try {
    posthog.init(key, {
      api_host: "/ingest",
      ui_host: uiHostFor(host),
      person_profiles: "identified_only",
      // Off to control event cost; events come from the typed catalog.
      autocapture: false,
      capture_pageview: true,
    })
  } catch {
    // Swallowed on purpose: analytics never breaks the app.
  }
}
