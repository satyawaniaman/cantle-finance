# Vercel integration

## Project settings

- **Root Directory: `seeker`.** The git root is the workspace root (`rwa-borrowing-solana/`), but Vercel's Project Root Directory must be set to `seeker` so it reads `seeker/vercel.json` and `seeker/bun.lock` from there, and runs the build inside `seeker/` (Req 9.4).
- **Framework preset:** Next.js.
- **Install command:** bun, matching `seeker/bun.lock`. Use `bun install --frozen-lockfile` (the same install command CI uses) so Preview/Production installs are reproducible.
- **Ignored Build Step (optional):** since the Root Directory is `seeker`, consider setting this to skip builds when nothing under `seeker/` changed (mirrors the `paths` filter already used by `/.github/workflows/ci.yml`).

`seeker/vercel.json`:

```json
{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["iad1"] }
```

`iad1` is a default region near PostHog US and Helius; it can be changed later without other config changes.

## Environment variable matrix

| Variable                       | Production                   | Preview                                        | Notes                                                                                                                                               |
| ------------------------------ | ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_ENV`          | `production`                 | `preview`                                      | Drives `clientEnv.NEXT_PUBLIC_APP_ENV`; gates dev-only UI like `<ReactQueryDevtools>` and the `/spike` page (404s when `APP_ENV === "production"`). |
| `NEXT_PUBLIC_PRIVY_APP_ID`     | ✅                           | ✅                                             |                                                                                                                                                     |
| `NEXT_PUBLIC_SOLANA_RPC_URL`   | ✅ (prod domain allowlisted) | ✅ (preview domain allowlisted)                | Browser-facing Helius key. The Helius dashboard's domain allowlist must include whichever domain each environment actually serves.                  |
| `SOLANA_RPC_URL`               | ✅                           | ✅                                             | Server-only Helius key, not domain-restricted. Never set as a `NEXT_PUBLIC_` var.                                                                   |
| `NEXT_PUBLIC_POSTHOG_KEY`      | ✅                           | ✅ (may be a separate Preview PostHog project) | Absent → analytics module no-ops everywhere.                                                                                                        |
| `NEXT_PUBLIC_POSTHOG_HOST`     | ✅ (defaults to US)          | ✅                                             | Switch to the EU host string to change region.                                                                                                      |
| `NEXT_PUBLIC_KAMINO_REFERRER`  | ✅                           | ✅                                             | Referrer takes effect only on a user's first Kamino action — see `docs/integrations/kamino.md`.                                                     |
| `NEXT_PUBLIC_JUPITER_REFERRER` | reserved, unused             | reserved, unused                               | Jupiter Lend has no referral support yet — see `docs/integrations/jupiter-lend.md`.                                                                 |
| `SPIKE_WALLET_ADDRESS`         | **never set**                | optional                                       | Compat-spike-only server env; used by `scripts/compat-spike-check.mts`. Setting it in Production would be a mistake, not a feature.                 |
| `PRIVY_APP_SECRET`             | optional                     | optional                                       | Reserved for server-side token verification in the execution spec; unused in this foundation spec.                                                  |

Preview may point at a separate PostHog project so preview traffic doesn't pollute production funnels/cost dashboards.

## What's not covered by CI

`next build` is not part of `/.github/workflows/ci.yml` because it needs real environment variables that CI doesn't have. Vercel's own Preview builds are what actually exercise `next build` on every PR — see `docs/integrations/compat-spike.md` for how the SDK-bundling checks factor into that.
