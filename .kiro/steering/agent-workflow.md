---
inclusion: always
---

# Agent workflow: planner / executor

Cantle is built by a Planner agent that decomposes work and a set of Executor
agents that implement it, in parallel where file ownership allows. A
single agent working a sequential workflow step plays both roles for that
step.

## Roles

|          | Planner                                                                                                    | Executor                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Decides  | Scope split, waves, file ownership, shared types, signatures, module boundaries, acceptance checks, merges | How to implement inside owned files, private helpers, test cases              |
| Must not | Implement Task_Cards while executors are active on the same wave                                           | Edit files it doesn't own, change a contract, add dependencies, reorder waves |

## Task_Card fields

Every Task_Card has: goal, an explicit list of owned files, files to read
first, contracts it consumes, contracts it produces, acceptance checks,
dependencies on other Task_Cards, and a Wave number. See
`.kiro/skills/plan-tasks/SKILL.md` for the template.

## Wave rules

- No two Task_Cards in the same Wave list the same file as owned.
- The Planner defines shared types, function signatures, and module
  boundaries in a Wave that runs before any Task_Card that consumes them.
- At most one card per Wave owns `package.json` and `bun.lock`. Dependency
  changes follow the pinning rules in `tech.md`.

## Git workflow

Long Tail hackathon mode (until 16 Dec 2026): the branch-per-card PR flow in
`AGENTS.md` and `.kiro/specs/long-tail/tasks.md` overrides the rules below.

- Work happens on the existing branch `foundation`, in the existing
  worktree. Don't create new branches or worktrees unless the user asks.
- Commit per logical unit (a steering change, a dependency bump, a
  feature slice), each after its Done_Gate passes, with a conventional
  message (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`). One commit per
  Wave is also fine. Whoever the workflow assigns to commit does so; in a
  parallel Wave that is the Planner.
- Put `package.json`/`bun.lock` changes in their own commit.
- Never commit `.agents/`, `reference/`, `.agents/`,
  `skills-lock.json`, or any `.env*` file other than `.env.example`.
- Merging `foundation` into `main` locally is allowed when the user asks
  for it. Agents never push, never force-push, never rewrite history, never
  `git reset --hard`, and never skip hooks.
- Only the Planner edits `tasks.md` checkboxes.

## Executor read order

Before starting a Task_Card, an Executor reads, in order: `AGENTS.md`,
the always-included Steering_Docs, the Steering_Docs matched for the files
it's touching, the Task_Card itself, then the card's read-first files.

There are no user-owned paths (`single-app.md`), but an Executor still edits
only the files its card owns. A needed file outside the card is a blocker.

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

Written to `.kiro/specs/<spec-id>/handoffs/<task-id>.md`, where `<spec-id>`
is the spec the Task_Card belongs to (`seeker-foundation`, `cantle-app`,
...). One file per task, so parallel Executors
never write the same file and task ids from different specs never collide.
Blocker reports go to the same path.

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
checkboxes and commits on `foundation` before starting the next Wave. Before
a release, `bun run build` must also pass.

## Related skills

- `.kiro/skills/plan-tasks/SKILL.md` — Task_Card template and wave/dependency
  graph template.
- `.kiro/skills/execute-task/SKILL.md` — the step-by-step Executor procedure.
