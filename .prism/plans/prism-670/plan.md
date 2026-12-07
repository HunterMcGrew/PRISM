---
title: Remove features.mainSessionMayMerge
ticket: PRISM-670
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
---

> Closed: 2026-12-06

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

## Decisions

- **The removal sweeps spec content outside this plan's paths.** The flag is named in `.prism/rules/git-conventions.md` (and its install template `templates/install/.prism/rules/git-conventions.md`), the `prism-onboard` skill at `.ai-skills/skills/prism-onboard/shared.md`, and `.prism/architect/_toolkit/hook-runtime.md`, so each changes here to drop it, per the approved intent's sweep (REQ-1). ADR-0078 and ADR-0087 gain a pointer to the new ADR-0091 rather than a rewrite, because a replaced clause keeps its reasoning.
  - → no promotion needed (it lists the spec paths this branch's own diff may touch, and ADR-0091 holds the removal and its reasoning, with ADR-0078 and ADR-0087 carrying the pointer)
- **ADR number is 0091, not the next number at intent time.** origin/main gained ADR-0090 (PRISM-641) after the intent, so the branch merged origin/main and took 0091.
  - → no promotion needed (a numbering fact about this branch, and the ADR directory holds the result)
- **`hook-runtime.md` loses its `features.*` contrast.** Its hooks-block paragraph explained the block's placement by contrast with the `features` object this change deletes, so that sentence goes rather than pointing at a key that no longer exists.
  - → no promotion needed (the edit is the removal itself, and hook-runtime.md now reads without the contrast)

behavior change: none in onboarding-config.ts; the unknown-field cases in onboarding-config.test.ts use a neutral customField key in place of the removed features.mainSessionMayMerge example, and still assert the field survives a reconfigure, is absent on a fresh write, and sorts after the known keys

## Verification

verdict: done
base: b2c96283
head: 4092611b

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.p7liP3yxEd/typecheck2.log |
| lint | pass | /tmp/tmp.p7liP3yxEd/lint2.log |
| test | pass | /tmp/tmp.p7liP3yxEd/test2.log |
| build | pass | /tmp/tmp.p7liP3yxEd/build2.log |
| format | n/a: not configured | - |
| spec | pass | /tmp/tmp.p7liP3yxEd/spec2.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 16f26987: 0 critical, 1 major, 0 minor, 0 nit
- review round 2 at 2922d30e: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-670.md
