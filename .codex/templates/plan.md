---
title:
ticket:
stage: plan
status: draft
---

<!--
Copy this file to .prism/plans/<ticket>/plan.md as is, then fill each section. Only a script changes status.

Leave status at draft. Only the auto-approval script, or the approval script after the person approves, changes it.
-->

## Tasks

<!--
One task per heading. Task IDs are appended and never renumbered, so a citation to T3 stays true.
Above the first task, record the parallel groups the bundle check (plan/bundles.mjs in the hook runtime) prints, one line per group, such as "Group 1: T1, T2". Rerun it after any task change.
On a ticket shipped as a stack of PRs, put one line per part above the groups, such as "Part 1 of 2: T1-T4", listing every task in exactly one part, so the build offers one part at a time.

### T1: <summary>

- files: <paths this task changes, one path per entry, with no globs or directories>
- proof: <the command that shows the task works>
- proof fails on main: yes
- depends on: <task IDs, or none>
- behavior change: <only when an existing test changes, say what and why>

"proof fails on main" is optional. Add it when the proof is a test that fails before this task lands, or add `preserves behavior: yes` to a task that changes no behavior, only when its tests call names that exist on base.
Below the fields, write at most two lines of gotchas: what the builder would otherwise get wrong.
-->

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

## Decisions

<!--
One entry per scope change or open question. Lead each entry with a bold title, then the reason.
A routine implementation choice goes in the commit message, not here.
At close, add a verdict line under each entry: "→ promoted to <path>" or "→ no promotion needed (<reason>)".
-->

## Verification

<!-- What was run to prove the work, and what it showed. -->

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
