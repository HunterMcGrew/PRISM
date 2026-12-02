---
title: First-contact messages in a consumer install point the right way
ticket: PRISM-606
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-01
approved_via: chat
---

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

behavior change: adopt's messages now name what a consumer can run, so adopt.test.ts's two second-adopt refusal tests expect `prism update` in place of `pnpm prism:update`, the no-AGENTS.md notice test expects the absolute guide URL in place of the relative `docs/adopting-into-existing-repos.md` path, and the existing-AGENTS.md notice test expects `prism update` in place of `pnpm prism:build`.

## Verification

<!-- What was run to prove the work, and what it showed. -->

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
