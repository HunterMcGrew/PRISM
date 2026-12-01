---
title: Commit gate skips the plan checks once a plan is closed on the default branch
ticket: PRISM-595
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
---

> Closed: 2026-11-29

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.
-->

## Decisions

The intent's five Decisions were open on their defaults. Each shipped as its default, and the close resolves them here.

- **A closed plan skips all three plan checks, through `findPlanFolder`.** `resolvePlan` stays unchanged so `compact-handoff.mjs` still finds a closed plan after a compaction on a follow-up branch, and a `test-guard.mjs`-only fix would leave the same false deny in the size and stops checks. prism-architect agreed on 2026-11-29.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **The default branch's copy decides, and not the disk's.** The ticket branch, a follow-up, and the disk all hold the same Closed line after the retro, so only `origin/<defaultBranch>` tells a follow-up from a CI fix pushed to the ticket branch after its retro.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **`git show-ref --exists` decides when the remote ref is missing.** The intent said to read HEAD when the ref is absent. The build narrowed it after review round 1 (bb609de5): the HEAD copy is read only when the probe exits 2 for a missing ref, and an unreadable ref or a failed probe leaves the plan open. The intent's reason, that a repo with no remote has no merge to wait for, is narrower than the code's test, which is the ref and not the remote. The PR body names that gap as follow-up R1.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
  - Superseded by the R1 follow-up PR: the HEAD copy is read only when `git remote get-url origin` exits 2 for a missing remote, so a repo with an `origin` remote never reads closure from the branch, even with its tracking ref deleted.
- **A dated `> Closed:` line before the first `##` heading closes a plan.** The hook keeps its own copy of `CLOSED_LINE` because the runtime ships no TypeScript, and a test holds it equal to `plan-retro-line.ts`'s. A line quoted in a Decision never closes a plan.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **The ticket stays `small`.** `size.mjs origin/main` reads `small` at the head, so the ticket never went on as standard.
  - → no promotion needed (a measurement of this ticket, and the size limits already live in `.prism/architect/_toolkit/plan-chain-scripts.md`)

## Verification

verdict: done
base: d2af0122
head: afc491e2

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.qAY0YY8mCi/typecheck.log |
| test | pass | /tmp/tmp.qAY0YY8mCi/test.log |
| lint | pass | /tmp/tmp.qAY0YY8mCi/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.qAY0YY8mCi/build.log |
| spec | pass | /tmp/tmp.qAY0YY8mCi/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 70919406: 0 critical, 1 major, 1 minor, 0 nit
- review round 2 at cd26b152: 0 critical, 1 major, 0 minor, 0 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-595.md
