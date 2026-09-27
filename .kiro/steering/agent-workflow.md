---
inclusion: always
---

# Agent workflow: planner / executor

Cantle's foundation is built by a Planner agent that decomposes work and a set
of Executor agents that implement it in parallel. Model tiers below are
examples, not requirements.

## Roles

| | Planner | Executor |
|---|---|---|
| Decides | Scope split, waves, file ownership, shared types, signatures, module boundaries, acceptance checks, merges | How to implement inside owned files, private helpers, test cases |
| Must not | Implement Task_Cards while executors are active on the same wave | Edit files it doesn't own, change a contract, add dependencies, reorder waves |

## Task_Card fields

Every Task_Card has: goal, an explicit list of owned files, files to read
first, contracts it consumes, contracts it produces, acceptance checks,
dependencies on other Task_Cards, and a Wave number. See
`.kiro/skills/plan-tasks/SKILL.md` for the template.

## Wave rules

- No two Task_Cards in the same Wave list the same file as owned.
- The Planner defines shared types, function signatures, and module
  boundaries in a Wave that runs before any Task_Card that consumes them.
- Only the T0 card edits `package.json` or `bun.lock`.

## Git workflow

- Branch `foundation`. The user does not create it: the first Task_Card (1.0)
  creates it from `main` and makes one commit, `chore: move git root to
  workspace folder`, containing exactly the already-staged restructure. It
  makes no other change before that commit.
- After that, only the Planner commits: one commit per Wave, at the
  checkpoint, after the full Done_Gate passes. Executors never commit (1.0's
  restructure commit is the one exception).
- Agents never push to `main` and never force-push.
- Only the Planner edits `tasks.md` checkboxes.

## Executor read order

Before starting a Task_Card, an Executor reads, in order: `seeker/AGENTS.md`,
the always-included Steering_Docs, the Steering_Docs matched for the files
it's touching, the Task_Card itself, then the card's read-first files.

## Done_Gate

`bun run typecheck` and `bun run lint` must pass. `bun test` must also pass
when the card touches transaction build/sign/send code, risk math, or decimal
math. Run `bun run format` before handoff; CI also runs `format:check`.

Executors in a Wave share one working tree, so typecheck or lint may surface
errors from other executors' in-progress files. Fix only errors that
originate in your own owned files. A gate failure only blocks your handoff if
it originates in your owned files — list any other failures in your handoff
report instead of fixing them.

## Handoff report

Written to `.kiro/specs/seeker-foundation/handoffs/<task-id>.md`, one file
per task, so parallel Executors never write the same file.

```markdown
## Handoff <task-id>
- Files changed: <list>
- Done_Gate: typecheck ✅/❌ · lint ✅/❌ · test ✅/❌/n.a. (<n> passed)
- Deviations from card: none | <what and why>
- Open questions: none | <list>
```

## Blocker report

Filed instead of a handoff when the work needs a file outside the card's
ownership or a contract change. Stop; don't expand scope.

```markdown
## Blocker <task-id>
- Needed: <file or contract change>
- Why: <evidence>
- Proposed resolution: <smallest change + owner>
- State: <what is done, what is untouched>
```

## Planner verification

After each Wave, the Planner reviews every handoff file, resolves blockers
(re-cards or amends a contract in a follow-up Wave), reruns the full
Done_Gate plus `format:check` on the merged tree, then ticks the `tasks.md`
checkboxes and makes the Wave's single commit on `foundation` before starting
the next Wave.

## Related skills

- `.kiro/skills/plan-tasks/SKILL.md` — Task_Card template and wave/dependency
  graph template.
- `.kiro/skills/execute-task/SKILL.md` — the step-by-step Executor procedure.
