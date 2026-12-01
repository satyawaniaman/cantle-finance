---
name: execute-task
description: Step-by-step procedure for an Executor to implement one Task_Card, run its Done_Gate, and hand off or file a blocker, per agent-workflow.md.
---

# Execute task

## When to use

Use this when acting as an Executor assigned one Task_Card (one task id from
`tasks.md`) inside a Wave. Follow it for every code or docs task; it applies
whether or not the task is tagged `(+test)`.

## Steps

1. **Read, in order:** `seeker/AGENTS.md`, then the always-included
   Steering_Docs, then any Steering_Doc whose `fileMatchPattern` matches your
   owned files, then the Task_Card itself (goal, owned files, contracts,
   acceptance checks), then the files the card lists as read-first (which
   include the relevant `design.md` sections).
2. **Restate the goal and owned files** before writing anything, so scope is
   explicit. If the task needs a file outside that list, or a contract
   change, stop here — go to step 6 and file a blocker report instead of
   expanding scope.
3. **Implement within owned files only.** There are no user-owned paths
   (`single-app.md`), but a card's file list is still its scope. Never edit
   `tasks.md`, `design.md`, `requirements.md`, another task's files, or
   (unless your card owns them) `package.json`/`bun.lock`. Match the contracts
   the card says it consumes exactly as produced by earlier Waves — don't
   redefine them locally.
4. **Write or port tests if the card is gated for it** (tagged `(+test)`, or
   it touches transaction build/sign/send code, or risk/decimal math). Ported
   tests keep the original logic; only the test runner import changes to
   `bun:test`.
5. **Run `bun run format`, then the Done_Gate:** `bun run typecheck` and
   `bun run lint` must pass for your owned files (ignore errors that
   originate in files you don't own — other Executors may still be mid-edit
   in the shared tree). Run `bun test` too when the card is gated for it.
6. **Write the handoff report** (or a blocker report) to
   `.kiro/specs/<spec-id>/handoffs/<task-id>.md` (the spec your Task_Card
   belongs to) — one file per task.
   Don't tick any `tasks.md` checkbox; the Planner does that. In a parallel
   Wave, leave committing to the Planner. When the workflow runs you alone
   on a step, commit your owned files on `foundation` per
   `agent-workflow.md`. Never push.

## Handoff report format

```markdown
## Handoff T<id>
- Files changed: <list>
- Done_Gate: typecheck ✅/❌ · lint ✅/❌ · test ✅/❌/n.a. (<n> passed)
- Deviations from card: none | <what and why>
- Open questions: none | <list>
```

## Blocker report format

```markdown
## Blocker T<id>
- Needed: <file or contract change>
- Why: <evidence>
- Proposed resolution: <smallest change + owner>
- State: <what is done, what is untouched>
```
