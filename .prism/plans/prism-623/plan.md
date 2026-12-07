---
title: prism onboard refuses to run outside a git repo
ticket: PRISM-623
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-05
---

> Closed: 2026-12-05

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

## Decisions

- **`cli-bundle.test.ts`'s `onboard state` fixture gains a `git init`.** The intent's regression list named only `onboard.test.ts`, but the bundle test runs `prism onboard state` in a plain temp directory, which the new guard now rejects. It follows from the approved outcome, so the fixture changed rather than the guard. The edit is additions only, so no `behavior change:` line is needed.
  - → no promotion needed (a one-test fixture detail, which the test file and its diff already state)

## Verification

verdict: done
base: a82d85ec
head: f367aabe

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.zMdHt1j165/prism:check-types.log |
| lint | pass | /tmp/tmp.zMdHt1j165/prism:crossref-lint.log |
| test | pass | /tmp/tmp.zMdHt1j165/prism:test.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.zMdHt1j165/prism:build.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at a2177f43: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: none — no trigger
