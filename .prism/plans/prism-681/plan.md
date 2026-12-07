---
title: Merge bar accepts a clean merge of the default branch
ticket: PRISM-681
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
---

> Closed: 2026-12-06

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

## Decisions

- **The rule edit to `.prism/rules/git-conventions.md` belongs to this ticket.** Its "Who merges" section states the merge bar, so it now describes the clean-merge exception (intent, Proposed outcome, fifth bullet; AC-5). The install-template copy changes with it.
  - → no promotion needed (it names a spec path this branch's diff may touch, and the rule text it permits is the shipped change in the Who merges section of `.prism/rules/git-conventions.md`)
- **`defaultBranch` is read from `.ai-skills/config.json` as committed at the reviewed sha, not from the working tree.** The intent said only "from config", but the branch controls its working tree, so a later commit could name its own branch and widen its own skip (review round 1 finding).
  - → promoted to .prism/architect/_toolkit/review-runtime.md (the review/merge-bar.mjs section, "The default branch" paragraph)
- **Hunter ordered a confirming review round past the two-round cap, for a merge of `origin/main` resolved by hand: "Record and merge, and cover later hand-resolved main merges too (Recommended)".** PR 680 changed the last paragraph of the Invocation section of `review-runtime.md`, which this branch also changes, so merge aec9c013 conflicted in the doc's five copies. The resolution keeps main's paragraph and swaps in this branch's closing clause. The merge bar fails a hand-resolved merge by design, so a fresh review read 466f7fd5..9ea9b92d, checked the joined paragraph against `merge-bar.mjs` and `HOOK_RUNTIME_FILES`, and found nothing. `review/record.mjs` refuses a round past 2, so the round 3 line is written by hand, as on PR 680.
  - → no promotion needed (a ruling on this PR; PRISM-683 adds the general rule for what review leaves open)

## Verification

verdict: done
base: 275c894f
head: 3a8f843b

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.UUO7vpLdBh/typecheck.log |
| lint | pass | /tmp/tmp.UUO7vpLdBh/lint.log |
| test | pass | /tmp/tmp.UUO7vpLdBh/test.log |
| build | pass | /tmp/tmp.UUO7vpLdBh/build.log |
| format | n/a: not configured | - |
| spec | pass | /tmp/tmp.UUO7vpLdBh/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 4aefb525: 0 critical, 1 major, 4 minor, 1 nit
- review round 2 at 466f7fd5: clean
- review round 3 at 9ea9b92d: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-681.md
