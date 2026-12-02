---
title: First-contact messages in a consumer install point the right way
ticket: PRISM-606
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-01
approved_via: chat
---

> Closed: 2026-12-02

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

behavior change: adopt's messages now name what a consumer can run, so adopt.test.ts's two second-adopt refusal tests expect `prism update` in place of `pnpm prism:update`, the no-AGENTS.md notice test expects the absolute guide URL in place of the relative `docs/adopting-into-existing-repos.md` path, and the existing-AGENTS.md notice test expects `prism update` in place of `pnpm prism:build`.

## Decisions

- **`docs/what-prism-writes.md` gets the new seeding order, ruled by the session on the build (2026-12-01).** Its AGENTS.md row said `pnpm prism:build` fills the seeded block on the next build. The reorder made that false, so the row now says adopt's own sync fills it and `prism update` keeps it current. It is an unlisted user doc, fixed in the build commit because leaving it would ship a false claim about the change. Listed in the PR body for Hunter's veto.
  - → no promotion needed (the seeding order it records already lives in `docs/what-prism-writes.md` and both `consumer-sync-flow.md` copies, and the Decision only explains why an unlisted doc was edited)
- **Both `consumer-sync-flow.md` copies quote the new second-adopt refusal, ruled by the session on the build (2026-12-01).** Both quoted the old `pnpm prism:update` text word for word, which the code change made false, so both now say `prism update`.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md
- **The sync manifest's no-op skip is stated in both `consumer-sync-flow.md` Idempotency paragraphs, ruled by the session on the build (2026-12-01).** One sentence says the manifest is rewritten only when the version or a file hash changed, so a later change doesn't undo the skip AC-7 tests.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md

## Verification

verdict: done
base: 098e9b6c
head: e3b2c55f

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.P4iqhrsMRH/typecheck.log |
| test | pass | /tmp/tmp.P4iqhrsMRH/test.log |
| lint | pass | /tmp/tmp.P4iqhrsMRH/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.P4iqhrsMRH/build.log |
| spec | pass | /tmp/tmp.P4iqhrsMRH/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 042ca4b8: 0 critical, 1 major, 5 minor, 1 nit
- review round 2 at 3980bab5: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-606.md
