# Requirements Document

> **Superseded (2026-10-29).** Cantle is now one app on one host. The
> hostname split, the user-owned paths, and the ownership rules in this spec
> are replaced by `.kiro/steering/single-app.md`. Kept for history only.

## Introduction

Cantle is one Next.js app on one domain. This spec splits it across two hostnames served by the same deployment. `cantlefinance.xyz` serves the marketing site (landing page, blog). `app.cantlefinance.xyz` serves the product: a waitlist now, and a read-only comparison table once `seeker-read-layer-compare` ships. A single `proxy.ts` routes by hostname. There's no second repo, deployment, or Vercel project.

In scope: hostname routing, the waitlist end to end (form, API route, Postgres storage), and the guardrails that keep agents away from the user's marketing content and brand assets.

Out of scope: the marketing pages themselves (copy, blog posts, layout, brand assets), which the user builds; the comparison table (`seeker-read-layer-compare`); rate limiting in code (see design, Security).

## Glossary

Terms not defined here (Cantle_App, Env_Module, Event_Catalog, Integration_Docs, Steering_Docs, Pinned_Version, Task_Card, Done_Gate, Ingest_Proxy) are defined in `seeker-foundation/requirements.md`.

- **Marketing_Domain**: `cantlefinance.xyz` and `www.cantlefinance.xyz`. Serves the `(marketing)` route group.
- **App_Domain**: `app.cantlefinance.xyz`, overridable through `NEXT_PUBLIC_APP_HOSTNAME` for local testing. Serves the `(app)` route group.
- **Proxy**: `seeker/proxy.ts`, Next 16's request hook (the renamed `middleware.ts`).
- **App_Paths**: The top-level URL paths the `(app)` route group serves. Currently `/waitlist`.
- **Waitlist_Table**: The Postgres table `waitlist_signups`, one row per normalized email.
- **Waitlist_Route**: `app/api/waitlist/route.ts`, the server route that validates and stores a signup.
- **User_Owned_Paths**: `app/(marketing)/**`, `app/globals.css`, and the brand assets (`app/favicon.ico`, `app/icon.*`, `app/apple-icon.*`, `app/opengraph-image.*`, `app/twitter-image.*`, `public/brand/**`). Ticker logos in `public/logos/` are not brand assets.
- **Neon**: The Postgres provider behind Vercel's Marketplace Postgres integration. Vercel's first-party "Vercel Postgres" product was replaced by Marketplace providers, so "Vercel Postgres" means this integration.

## Requirements

### Requirement 1: Hostname routing

**User Story:** As a visitor, I want `cantlefinance.xyz` to show the marketing site and `app.cantlefinance.xyz` to show the product, so that Cantle runs as one deployment with two faces.

#### Acceptance Criteria

1. WHEN a request's host is the App_Domain and its path is `/`, THE Proxy SHALL rewrite it to `/waitlist` without changing the URL in the browser.
2. WHEN a request's host is the App_Domain and its path is anything other than `/`, THE Proxy SHALL pass it through unchanged, so App_Paths, metadata routes (icons, Open Graph images), and static files keep working.
3. WHEN a request's host is the Marketing_Domain and its path is an App_Path or below one, THE Proxy SHALL redirect it with status 307 to the same path and query on the App_Domain.
4. WHEN a request's host is neither the App_Domain nor the Marketing_Domain (for example `localhost` or `*.vercel.app`), or it's a Marketing_Domain request outside App_Paths, THE Proxy SHALL pass it through unchanged.
5. THE Proxy's `matcher` SHALL exclude `/ingest` and its subpaths, `/api` and its subpaths, `_next/static`, `_next/image`, `_vercel`, and paths ending in a file extension.
6. THE Proxy SHALL read the hostname from the request's `Host` header, compared case-insensitively. A port suffix SHALL still match when the configured App_Domain has no port.
7. THE Proxy SHALL let a developer exercise the App_Domain locally, either by sending a `Host` header or by setting `NEXT_PUBLIC_APP_HOSTNAME` (for example to `localhost:3000`).
8. THE `(app)` route group's pages SHALL live at App_Paths that no `(marketing)` page uses, and THE Proxy SHALL list App_Paths in one constant.

### Requirement 2: Waitlist

**User Story:** As a visitor to the App_Domain, I want to join a waitlist with my email, so that Cantle can tell me when borrowing opens.

#### Acceptance Criteria

1. THE App_Domain root SHALL render a waitlist page with one labelled email input and a submit button.
2. WHEN a visitor submits a valid email, THE Waitlist_Route SHALL store it in the Waitlist_Table and respond `200 { ok: true }`.
3. IF the request isn't JSON (`content-type` other than `application/json`, or an unparseable body), or the email fails validation, THEN THE Waitlist_Route SHALL respond `400 { ok: false }` and SHALL NOT write to the Waitlist_Table.
4. WHEN a visitor submits an email already in the Waitlist_Table, THE Waitlist_Route SHALL respond exactly as for a new signup, so the caller can't tell whether the email was present.
5. THE Waitlist_Route SHALL trim and lowercase the email before validation, the uniqueness check, and the write, and SHALL reject emails longer than 254 characters.
6. IF the write fails for any reason other than a duplicate, including `DATABASE_URL` being unset, THEN THE Waitlist_Route SHALL respond `500 { ok: false }` with no error detail in the body.
7. IF the honeypot field is non-empty, THEN THE Waitlist_Route SHALL respond `200 { ok: true }` without writing a row or emitting an event.
8. THE waitlist form SHALL validate the email in the browser before sending, disable the submit button while a request is pending, and announce success and error messages through a live region.

### Requirement 3: Storage and analytics separation

**User Story:** As the project owner, I want waitlist emails kept out of the analytics pipeline, so that PostHog never holds a visitor's email.

#### Acceptance Criteria

1. THE Waitlist_Table SHALL live in Postgres (Neon via the Vercel Marketplace), never in PostHog.
2. THE Cantle_App SHALL NOT put a submitted email, or any value derived from it such as a hash, in a PostHog event, a server log line, or an HTTP response.
3. WHEN a signup writes a new row, THE Waitlist_Route SHALL emit one `waitlist_joined` event whose only property is `source: "app_domain"`, declared in the Event_Catalog under a new `"waitlist"` feature area before the route uses it. Duplicate and honeypot submissions SHALL NOT emit it.
4. THE Env_Module SHALL expose `DATABASE_URL` as an optional, server-only variable, read literally in `lib/env/server.ts`, so the app boots without a database configured.

### Requirement 4: Ownership boundary

**User Story:** As the project owner, I want agents kept away from my marketing content and brand assets, so that I can build the landing page and blog myself.

#### Acceptance Criteria

1. NO Task_Card in this spec SHALL own, create, edit, rename, delete, or reformat any User_Owned_Path, and none SHALL create the `app/(marketing)/` folder.
2. THE Task_Cards SHALL leave `app/page.tsx` and `app/layout.tsx` unmodified.
3. THE Steering_Docs SHALL include an always-included document stating the User_Owned_Paths boundary, and `seeker/AGENTS.md` SHALL state it for agents that don't read Kiro steering.
4. THE `.prettierignore` SHALL exclude `app/(marketing)/`, so `bun run format` can't rewrite it.
5. IF a Done_Gate check fails inside a User_Owned_Path, THEN agents SHALL report the failure and SHALL NOT edit, stage, or revert the file.

### Requirement 5: Env, dependencies, and docs

**User Story:** As a developer, I want the Postgres dependency pinned and the setup documented, so that builds stay reproducible and deployment steps are clear.

#### Acceptance Criteria

1. THE Cantle_App SHALL pin `@neondatabase/serverless` to an exact version.
2. THE Cantle_App SHALL provide `bun run migrate:waitlist`, an idempotent script that creates the Waitlist_Table if it doesn't exist, reads only `DATABASE_URL`, and exits 1 with a clear message when it's unset.
3. THE `.env.example` SHALL list `DATABASE_URL` and `NEXT_PUBLIC_APP_HOSTNAME` with empty values and one-line comments.
4. THE Integration_Docs SHALL record the Postgres package and version, the env var, the migration command, the Marketplace setup, and the domain setup: all three hostnames on the one Vercel project, Privy allowed origins, and the Helius browser-key allowlist for both public hostnames.
5. THE Roadmap_Doc SHALL list this spec and note that the comparison table ships read-only on the App_Domain.

### Requirement 6: Verification

**User Story:** As the Planner, I want this spec verified the same way as the rest of Cantle, without writing to a live database behind the user's back.

#### Acceptance Criteria

1. WHEN this spec's Task_Cards land, `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun test` SHALL pass.
2. THE Planner SHALL run the Proxy and Waitlist_Route runtime checks against a dev server started with `DATABASE_URL` set empty, so no check can write a row, and SHALL record the results in a checkpoint file.
3. THE Planner SHALL run `migrate:waitlist` and any check that writes a row only after the user explicitly approves the target database. Smoke rows SHALL use a reserved `@example.com` address and be deleted afterwards. Without approval, the checks SHALL be recorded as blocked, not skipped silently.
4. WHEN `bun run build` fails in a file outside this spec's Task_Cards (for example the compat spike's SDK bundling, owned by `seeker-foundation` 20.3), THE Planner SHALL record the failure rather than fix it in this spec.
