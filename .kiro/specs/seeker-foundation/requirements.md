# Requirements Document

## Introduction

Seeker is a web-first Solana app that compares live borrow terms (max LTV, borrow APY, liquidation threshold, available liquidity) for a chosen xStock on Kamino and Jupiter Lend, lets the user execute a USDC borrow on the protocol they pick (the app builds an unsigned transaction via the protocol SDK and the user's wallet signs it), and tracks the resulting position and health factor. Seeker is a comparison layer only and does not move or refinance positions across protocols.

This spec covers the Day-1 foundation that lets planner and executor agents build Seeker quickly. It includes AI context (Kiro steering, skills, shared AGENTS.md), a roadmap of future specs, pinned dependencies, quality tooling, bun test, a typed env module, PostHog analytics, Vercel and GitHub Actions CI, modules copied and adapted from Aeras, and an SDK compatibility spike. Product features (comparison UI, borrow execution, position tracking) are out of scope and are listed in the roadmap.

Target 2-week plan (context for the roadmap): days 1–5 read layer and comparison UI, days 6–10 execution, days 11–14 position tracking, polish, and beta.

## Glossary

- **Seeker_App**: The Next.js 16.3.4 application in `seeker/` (React 19.2.8, shadcn base-nova on Base UI, Tailwind 4, bun).
- **Repo**: The workspace root `rwa-borrowing-solana/`, which contains `seeker/` and `.kiro/`.
- **Aeras_Source**: The source project at `/Users/amansatyawani/Desktop/aeras-finance` that modules are copied from.
- **Steering_Docs**: Markdown files in `.kiro/steering/` that give AI agents persistent project context.
- **Skills**: Procedure documents in `.kiro/skills/`, one directory per skill, each with a `SKILL.md`.
- **Shared_Agents_File**: `seeker/AGENTS.md`, read by non-Kiro agents.
- **Next_Rule_Block**: The existing `<!-- BEGIN:nextjs-agent-rules -->` … `<!-- END:nextjs-agent-rules -->` block in `seeker/AGENTS.md`.
- **Planner**: A high-capability agent that decomposes work into tasks and defines contracts.
- **Executor**: A smaller agent that implements one assigned task, often in parallel with other Executors.
- **Task_Card**: A self-contained unit of work written by a Planner for one Executor.
- **Wave**: A set of Task_Cards with no dependencies on each other that can run in parallel.
- **Done_Gate**: The set of checks a Task_Card must pass before it counts as complete.
- **Roadmap_Doc**: A document listing future Seeker specs in rough order.
- **Integration_Docs**: Reference documents for Kamino, Jupiter Lend, Privy, Helius, and PostHog integration details.
- **Env_Module**: The typed, validated environment variable module in the Seeker_App.
- **Analytics_Module**: The PostHog client and server wrappers plus the typed event catalog.
- **Event_Catalog**: The typed definition of every analytics event name and its properties.
- **Ingest_Proxy**: The Next.js route that reverse-proxies PostHog traffic through the Seeker_App domain.
- **CI_Workflow**: The GitHub Actions workflow that runs on pull requests.
- **Ported_Module**: A module copied from Aeras_Source and adapted for the Seeker_App.
- **Compat_Spike**: The SDK compatibility experiment that proves the Kamino and Jupiter SDKs coexist and produce signable transactions.
- **Signing_Path**: The single client code path that takes serialized unsigned transaction bytes and has the connected wallet sign and send them.
- **Live_Check_Script**: A `seeker/scripts/*-check.mts` script that queries a live API or chain and asserts expected shape and values.
- **Launch_Tickers**: TSLAx, SPYx, QQQx, NVDAx (Kamino and Jupiter Lend), plus AAPLx, GOOGLx, METAx, MSTRx, HOODx, CRCLx (Kamino only).
- **Kamino_Market**: Kamino xStocks market `5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua`, whose USDC reserve is `97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E`.
- **Jupiter_Vaults_API**: `https://api.jup.ag/lend/v1/borrow/vaults`.
- **Pinned_Version**: A dependency version written with no range operator (no `^` or `~`).

## Requirements

### Requirement 1: Agent workflow (planner / executor)

**User Story:** As the project owner, I want a defined planner-to-executor workflow, so that strong agents can plan work and several smaller agents can run it in parallel without conflicts.

#### Acceptance Criteria

1. THE Steering_Docs SHALL include an agent-workflow document that defines the Planner role and the Executor role, including what each role is and is not allowed to decide.
2. THE agent-workflow document SHALL require every Task_Card to contain: goal, explicit list of owned files, files to read first, interfaces or contracts consumed and produced, acceptance checks, dependencies on other Task_Cards, and Wave number.
3. THE agent-workflow document SHALL require that no two Task_Cards in the same Wave list the same file as owned.
4. THE agent-workflow document SHALL require the Planner to define shared types, function signatures, and module boundaries in a Wave that runs before any Task_Card that consumes them.
5. THE agent-workflow document SHALL list the documents an Executor reads before starting a Task_Card: the Shared_Agents_File, the relevant Steering_Docs, the Task_Card, and the files the Task_Card lists as read-first.
6. THE agent-workflow document SHALL define the Done_Gate as `bun run typecheck` and `bun run lint` passing, plus `bun test` passing for Task_Cards that touch transaction build/sign/send code or risk and decimal math.
7. THE agent-workflow document SHALL define a handoff report format with these fields: Task_Card id, files changed, Done_Gate results, deviations from the Task_Card, and open questions.
8. WHEN an Executor finds that a Task_Card needs changes outside the files the Task_Card owns, or needs a contract change, THE agent-workflow document SHALL require the Executor to stop and file a blocker report instead of expanding scope.
9. THE agent-workflow document SHALL define a Planner verification step that reviews each handoff report and reruns the Done_Gate after a Wave merges.
10. THE Skills SHALL include a planner task-authoring skill with a Task_Card template and a Wave and dependency-graph template.
11. THE Skills SHALL include an executor task-execution skill that gives the step-by-step procedure: read, implement within owned files, run the Done_Gate, write the handoff report.
12. THE Shared_Agents_File SHALL summarize the planner and executor rules and link to the agent-workflow Steering_Doc.

### Requirement 2: Steering documents

**User Story:** As an agent working on Seeker, I want concise steering docs, so that I make decisions consistent with product scope, stack, and Solana safety rules.

#### Acceptance Criteria

1. THE Steering_Docs SHALL include a product document covering the target user, the Kamino vs Jupiter Lend comparison scope, the 2-week plan, the non-goals (automatic moving or refinancing of positions across protocols, mobile at launch), and the Launch_Tickers with the "Kamino only" tag rule.
2. THE product document SHALL state that the Seeker_App never moves or refinances a user position across protocols automatically, and that every transaction is built for the protocol the user explicitly picked.
3. THE Steering_Docs SHALL include a tech-stack and structure document that lists the Pinned_Versions of core packages, the directory layout (`app/`, `components/`, `hooks/`, `lib/<domain>/`, `scripts/`), naming and import conventions, TanStack Query usage conventions, and the server-only vs client module split.
4. THE Steering_Docs SHALL include a Solana transaction rules document that requires: confirmation by blockhash and last-valid-block-height (no bare-signature confirmation), no capped `maxRetries` on send, a priority fee on every transaction, bigint math for on-chain amounts, and awareness of the operate-vs-liquidate oracle price difference.
5. THE Solana transaction rules document SHALL define rate-basis normalization: Jupiter nominal bps converted to APY via `Math.expm1`, and Kamino `borrowApy` used as APY, so both protocols display on the same basis.
6. THE Steering_Docs SHALL include a protocol-integration document for Kamino (klend-sdk, Kamino_Market, USDC reserve, referrer support) and Jupiter Lend (lend-read for reads, lend for transactions, Jupiter_Vaults_API, vault registry, position NFT discovery).
7. THE Steering_Docs SHALL include an analytics-conventions document that defines event naming, required common properties, the rule that every event is added to the Event_Catalog before use, and PII rules.
8. THE Steering_Docs SHALL include a design document that keeps the neutral zinc base-nova tokens and the existing fonts (Geist, Geist Mono, Lora, Merriweather) and states that branding is deferred.
9. THE Steering_Docs SHALL be under 150 lines per document.

### Requirement 3: Shared AGENTS.md

**User Story:** As a non-Kiro agent, I want a short AGENTS.md, so that I get the essential rules without reading every Kiro doc.

#### Acceptance Criteria

1. THE Shared_Agents_File SHALL keep the Next_Rule_Block unchanged, byte for byte.
2. THE Shared_Agents_File SHALL include: project one-liner, commands (dev, build, lint, format, typecheck, test), the Done_Gate, the no-refinance rule, the key Solana transaction rules, and links to the Steering_Docs, Skills, and Roadmap_Doc.
3. THE Shared_Agents_File SHALL be under 100 lines.

### Requirement 4: Skills

**User Story:** As an agent, I want reusable procedures for recurring tasks, so that repeated work is done the same way every time.

#### Acceptance Criteria

1. THE Skills SHALL include an add-xStock-or-market skill covering registry entries for both protocols, logo placement in `seeker/public/logos`, the "Kamino only" tag rule, and running the relevant Live_Check_Script.
2. THE Skills SHALL include a write-live-check-script skill that defines the `scripts/*-check.mts` pattern: env loading, live fetch, shape and value assertions, and a non-zero exit code on failure.
3. THE Skills SHALL include an add-analytics-event skill covering the Event_Catalog entry, typed capture call, common properties, and a funnel or cost-dashboard note.
4. THE Skills SHALL include the planner task-authoring skill and the executor task-execution skill defined in Requirement 1.
5. THE Skills SHALL each contain a `SKILL.md` with a name, a one-line description, when to use it, and numbered steps.

### Requirement 5: Roadmap and integration docs

**User Story:** As a planner, I want a roadmap of future specs and integration references, so that I can plan the next specs without re-researching.

#### Acceptance Criteria

1. THE Roadmap_Doc SHALL list future specs in rough order: read layer and comparison UI, execution layer, position tracking and health factor, referrals and revenue, alerts, mobile.
2. THE Roadmap_Doc SHALL give each future spec a one-paragraph scope, its dependencies on other specs, and its target day range in the 2-week plan.
3. THE Integration_Docs SHALL record for each of Kamino, Jupiter Lend, Privy, Helius, and PostHog: package names and Pinned_Versions, endpoints and program or market addresses, known pitfalls, and links to the relevant Ported_Modules.
4. THE Integration_Docs SHALL record the finding on Jupiter Lend referral or referrer support, including the sources checked and whether the support exists.
5. THE Integration_Docs SHALL record how the Kamino referrer is set through klend-sdk.

### Requirement 6: Dependencies and tooling

**User Story:** As a developer, I want pinned dependencies and consistent quality scripts, so that builds are reproducible and every agent runs the same checks.

#### Acceptance Criteria

1. THE Seeker_App SHALL declare Pinned_Versions for Privy, Solana (`@solana/kit`, `@solana/compat`, `@solana/web3.js`), Kamino (`@kamino-finance/klend-sdk`), Jupiter (`@jup-ag/lend-read`, `@jup-ag/lend`), PostHog (`posthog-js`, `posthog-node`), and TanStack Query packages.
2. THE Seeker_App SHALL provide a `test` script that runs `bun test`.
3. THE Seeker_App SHALL provide a `format:check` script that runs `prettier --check`.
4. THE Seeker_App SHALL keep the existing ESLint flat config and Prettier settings (no semicolons, double quotes, es5 trailing commas, Tailwind plugin).
5. WHEN `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun test` are run on the foundation branch, THE Seeker_App SHALL pass all four.

### Requirement 7: Environment handling

**User Story:** As a developer, I want typed and validated env vars, so that missing or leaked secrets are caught early.

#### Acceptance Criteria

1. THE Env_Module SHALL expose separate client and server env objects, where the client object contains only `NEXT_PUBLIC_` variables.
2. IF a required env variable is missing or malformed, THEN THE Env_Module SHALL throw an error that names the variable.
3. IF server-only env is imported from a client module, THEN THE Seeker_App SHALL fail the build.
4. THE Seeker_App SHALL include a `.env.example` that lists every variable name with an empty value and a one-line comment.
5. THE Env_Module SHALL define separate variables for the browser Helius RPC URL (domain-allowlisted key) and the server Helius RPC URL.

### Requirement 8: Analytics (PostHog)

**User Story:** As the project owner, I want analytics from day one, so that I can track cost, funnel conversion, and revenue per protocol.

#### Acceptance Criteria

1. THE Analytics_Module SHALL provide a client capture function and a server capture function, both typed against the Event_Catalog.
2. THE Seeker_App SHALL route client PostHog traffic through the Ingest_Proxy on the Seeker_App domain.
3. THE Event_Catalog SHALL define funnel events for: wallet connected, ticker selected, comparison viewed, transaction build started, transaction built, transaction sign requested, transaction signed, transaction confirmed, transaction failed.
4. THE Event_Catalog SHALL define cost-attribution events or properties for: Helius RPC calls by method and route, Privy login (for MAU), server function invocation by route, and SDK transaction builds by protocol.
5. THE Event_Catalog SHALL define revenue properties on borrow events: protocol, xStock ticker, USDC borrow amount, and referrer account when set.
6. THE Analytics_Module SHALL attach common properties to every event: session id, distinct user id (wallet address or Privy id), feature area, and app environment.
7. IF the PostHog key is not set, THEN THE Analytics_Module SHALL skip the capture and continue without error.
8. THE Analytics_Module SHALL exclude email addresses and private keys from event properties.

### Requirement 9: Hosting and CI

**User Story:** As a developer, I want Vercel deploys and PR checks, so that every change is verified and previewable.

#### Acceptance Criteria

1. WHEN a pull request is opened or updated, THE CI_Workflow SHALL run `bun run typecheck`, `bun run lint`, `bun run format:check`, and `bun test` in `seeker/`.
2. IF any CI_Workflow step fails, THEN THE CI_Workflow SHALL report a failed status on the pull request.
3. THE CI_Workflow SHALL install dependencies with `bun install --frozen-lockfile`.
4. THE Integration_Docs SHALL document the Vercel project settings: root directory `seeker`, preview and production environments, and which env variables go to each environment.

### Requirement 10: Ported modules from Aeras

**User Story:** As a developer, I want proven Aeras modules copied into Seeker, so that the read and execution layers start from working code.

#### Acceptance Criteria

1. THE Seeker_App SHALL contain Ported_Modules adapted from Aeras_Source: `lib/borrow/limit.ts`, `lib/borrow/sort.ts`, `lib/solana/send-confirm.ts`, `lib/solana/priority-fee.ts`, `lib/solana/program-accounts.ts`, `lib/decimal.ts`, `lib/format.ts`, `lib/jupiter/xstocks.ts`, `lib/jupiter/borrow.ts`, `lib/kamino/reserves.ts`, `components/borrow-table.ts`, `lib/privy/provider.tsx`, and `lib/privy/sign.ts`.
2. THE Seeker_App SHALL contain the tests for `limit`, `sort`, and `decimal`, converted from vitest to bun test and passing.
3. THE `lib/jupiter/xstocks.ts` Ported_Module SHALL contain the Launch_Tickers, and `seeker/public/logos` SHALL contain a logo for each Launch_Ticker.
4. THE `lib/jupiter/borrow.ts` Ported_Module SHALL keep the vault registry, `parseLiveVault` with nominal bps to APY conversion via `Math.expm1`, and position NFT discovery.
5. THE Ported_Modules SHALL use the localStorage key prefix `seeker:` in place of `aeras:`.
6. THE `lib/privy/provider.tsx` and `lib/privy/sign.ts` Ported_Modules SHALL use a connected external Solana wallet (Phantom, Solflare, Backpack) as the primary signer and a Privy embedded wallet as the fallback for email or social login.
7. THE Seeker_App SHALL contain Live_Check_Scripts that verify the Jupiter vault registry against Jupiter_Vaults_API and the Kamino reserves in Kamino_Market against the Launch_Tickers.
8. IF a Live_Check_Script finds a Launch_Ticker missing from a registry or a mismatched vault or reserve address, THEN THE Live_Check_Script SHALL print the mismatch and exit with a non-zero code.
9. THE Ported_Modules SHALL exclude Aeras code for embedded-only Privy logic, Supabase, Trustware, EVM venues, perps, Rain, terminal and news, strategies, looping, viem, and legal pages.

### Requirement 11: SDK compatibility spike

**User Story:** As a planner, I want proof that the Kamino and Jupiter SDKs coexist in one Next.js build, so that the execution layer is not blocked by dependency conflicts.

#### Acceptance Criteria

1. THE Compat_Spike SHALL install `@kamino-finance/klend-sdk`, `@jup-ag/lend-read`, and `@jup-ag/lend` at Pinned_Versions alongside their required `@solana/kit` majors and `@solana/web3.js` v1.
2. WHEN `bun run build` runs, THE Seeker_App SHALL bundle each SDK in both a client component and a server route without errors.
3. THE Compat_Spike SHALL produce serialized unsigned transaction bytes for a USDC borrow from Kamino (klend-sdk) and from Jupiter Lend (`@jup-ag/lend`, re-verifying the `getOperateIx` export path).
4. THE Compat_Spike SHALL pass the serialized bytes from both protocols through the one Signing_Path.
5. THE Compat_Spike SHALL record in the Integration_Docs the resolved package versions, any dependency overrides, the bundle size impact, and the go / no-go result for each SDK.
6. IF an SDK cannot be bundled or cannot produce serializable transaction bytes, THEN THE Compat_Spike SHALL document the failure and a fallback option in the Integration_Docs.
