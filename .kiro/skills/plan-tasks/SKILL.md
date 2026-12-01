---
name: plan-tasks
description: Decompose a spec into Task_Cards grouped into dependency-ordered Waves for parallel Executors, per the planner/executor workflow in agent-workflow.md.
---

# Plan tasks

## When to use

Use this when acting as the Planner for a spec: turning a design document
into a set of Task_Cards that several Executors can run, some in parallel.
Also use it when a Wave finishes and a blocker needs to be re-carded into a
later Wave.

## Steps

1. **Read the design.** Identify every module/file the spec needs, and group
   files that must change together (shared contracts, one logical unit) into
   candidate cards.
2. **Assign owned files.** For each card, list the exact files it creates or
   edits. No two cards in the same Wave may own the same file. If two cards
   need to touch the same file, either merge them into one card or split the
   file's concerns so ownership stays disjoint.
3. **Order into Waves.** Put a card in the earliest Wave where all of its
   dependencies (contracts/types/files it consumes) are already produced by
   an earlier Wave. Shared types and function signatures must be defined in
   a Wave strictly before any card that consumes them. Wave 0 is reserved for
   one-time setup that everything else waits on (e.g. steering changes,
   dependency pins, shared contracts). Work stays on the existing
   `foundation` branch; no card creates a branch or worktree. At most one
   card per Wave owns `package.json`/`bun.lock`.
4. **Write each Task_Card** using the template below. Be explicit about
   contracts consumed and produced — Executors should never need to guess a
   signature from another in-progress file.
5. **Draw the dependency graph.** Produce a Wave table plus a mermaid graph
   (or the JSON wave list used in this repo's `tasks.md`) showing which
   Task_Cards belong to which Wave and what each depends on.
6. **Checkpoint after each Wave.** After Executors report back, review every
   handoff (see `execute-task/SKILL.md`), resolve blockers by amending a
   contract or re-carding work into a later Wave, rerun the Done_Gate on the
   merged tree, then commit (per logical unit or once per Wave, see
   `agent-workflow.md`) and tick the checkboxes before opening the next
   Wave.

## Task_Card template

```markdown
### T<id>: <title>        Wave: <n>        Depends on: T<a>, T<b> | none
Goal: <one sentence outcome>
Owned files (create/edit only these):
- seeker/lib/…
Read first:
- seeker/AGENTS.md, .kiro/steering/<relevant>.md, <design.md section>, <existing files>
Consumes (contracts): `<signature>` from `<file>` (T<x>)
Produces (contracts): `<exact exported signatures/types>`
Acceptance checks:
- [ ] <observable check>
- [ ] Done_Gate: typecheck, lint[, bun test <files>]
```

## Wave and dependency-graph template

```markdown
| Wave | Card | Owned files | Consumes |
|---|---|---|---|
| 0 | T0 … | … | none |
| 1 | T1 … | … | T0 |
```

```mermaid
flowchart LR
  T0 --> T1
  T0 --> T2
  T1 --> T3
```

Or the JSON leaf-level schedule form:

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.0"] },
    { "id": 1, "tasks": ["1.1", "1.2"] }
  ]
}
```
