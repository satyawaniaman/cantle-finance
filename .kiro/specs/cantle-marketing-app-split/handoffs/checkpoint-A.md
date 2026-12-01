# Checkpoint A — Wave 0

Reviewed handoffs 1.1, 1.2, 1.3, 1.4. All four landed clean on the first pass. No blockers filed.

## Gate on the merged tree

typecheck ✅ (exit 0) · lint ✅ (exit 0) · format:check ✅ · `bun test` ✅ 82 pass / 0 fail

`git status` on the User_Owned_Paths (`app/(marketing)`, `app/globals.css`, `app/favicon.ico`, `app/page.tsx`, `app/layout.tsx`) returned **nothing** — no user-owned file was touched by any card.

## Per-card notes

- **1.1** — `@neondatabase/serverless` 1.1.0 pinned exactly, `migrate:waitlist` added. Crucially it also added `DATABASE_URL` to the **literal object** in `lib/env/server.ts`, not just the schema; without that `serverEnv.DATABASE_URL` would always have been `undefined`, which is the bug the revised spec called out. `DATABASE_URL= bun run migrate:waitlist` exits 1 before constructing a client. No database was touched.
- **1.2** — the shared contract, verified by running it: `"  Foo@Bar.COM "` → `"foo@bar.com"`, `"a@b"` rejected, a 255-char address rejected, `website` optional. No `server-only`, so 3.2's client form can import it.
- **1.3** — `proxy.ts` with 25/25 verification checks passing in-process. Found and corrected a stale fact: this Next version exports `unstable_doesMiddlewareMatch`, **not** `unstable_doesProxyMatch` (proxy.md's own naming is behind the implementation). `next.config.ts` diff is the single intended comment line; `serverExternalPackages` and the `/ingest` rewrites are untouched.
- **1.4** — docs only. AGENTS.md 61 lines, tech.md 81 lines, both under their caps, and the `nextjs-agent-rules` block is byte-identical (one hunk, in the command list). No env value appears anywhere.

## Cross-check performed

1.4 flagged that its `vercel.md` claims about Proxy behavior came from design.md rather than from 1.3's shipped file. Verified against the actual `proxy.ts`: app-host `/` → rewrite to `/waitlist`, marketing-host app paths → 307 with path and query preserved, matcher excludes `/ingest` and `/api`, `NEXT_PUBLIC_APP_HOSTNAME` override present. The docs match the code.

Committed as `feat(marketing-app-split): wave 0 - env, waitlist contract, proxy, docs`.
