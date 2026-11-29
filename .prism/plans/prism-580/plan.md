---
title: Merge bar refuses a folder plan with an empty Retro line
ticket: PRISM-580
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-28
approved_via: chat
---

> Closed: 2026-11-28

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.
-->

## Decisions

- **`size.mjs` reads a `.mdc` file as a doc.** AC-6 edits `git-conventions.md`, and the build's drift check requires its Cursor `.mdc` copy, which the classifier counted as product code in a second area, so the ticket could not ship small without the fix. Rejected: a separate ticket first, which costs a branch and a review cycle for one line, and the standard route, which leaves the misclassification in place for every later small ticket that touches a rule.
  - → promoted to .prism/architect/_toolkit/plan-chain-scripts.md
- **`docs/workflow.md` names the `Retro:` condition.** Its "Your two touches" step restates the merge bar, and this change made that restatement false. Rejected: leaving it for a follow-up, which would ship a user doc that misstates when the session may merge.
  - → no promotion needed (the fix is the docs/workflow.md edit itself, and the review/merge-bar.mjs section of review-runtime.md already holds the condition)

## Verification

verdict: done
base: e7e415f5
head: c02aeed1

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.XlFYSZNMJN/typecheck.log |
| test | pass | /tmp/tmp.XlFYSZNMJN/test.log |
| lint | pass | /tmp/tmp.XlFYSZNMJN/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.XlFYSZNMJN/build.log |
| spec | pass | /tmp/tmp.XlFYSZNMJN/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 3181c350: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: none — no trigger
