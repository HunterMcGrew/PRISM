---
title: Add an MVP-cut utility skill for greenfield projects
ticket: PRISM-634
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

- **This ticket edits these spec paths, each because the approved intent's Approach names it.** The new skill `.ai-skills/skills/prism-mvp-cut/` and its `roles.json` entry; one offer line each in `.ai-skills/skills/prism-prd/shared.md` (Parker's Finalize) and `.ai-skills/skills/prism-strategy/shared.md` (Vera's Policy), so the cut has callers; and one line in every list that names the utility skills, `.prism/rules/skill-routing.md` (which regenerates the `AGENTS.md` block), `.prism/architect/_toolkit/skills-ecosystem.md`, their curated twins `templates/install/.prism/rules/skill-routing.md` and `templates/install/.prism/architect/_toolkit/skills-ecosystem.md`, and `docs/personas.md`, so a reader of any list finds it. The new template `.prism/templates/mvp-cut.md` holds the file's shape, because skills point at templates instead of restating them. Naming them here is what `pnpm prism:spec-scope-lint` reads, since a small plan has no tasks to name its files.
  - → no promotion needed (the Decision records which paths this ticket edited; the skill it describes is documented in `.prism/architect/_toolkit/skills-ecosystem.md` Utility skills)
- **The `size.mjs` fix this ticket needed, reading `.ai-skill-generated` markers as build metadata, shipped separately in #638.**
  - → no promotion needed (shipped in #638, and `.prism/architect/_toolkit/plan-chain-scripts.md` Size already names the `.ai-skill-generated` marker)
- **The review's route fixes also edit `.prism/architect/_toolkit/closing-messages.md`, its install twin `templates/install/.prism/architect/_toolkit/closing-messages.md`, and `docs/ai-skills/parker.md`.** Parker's Finalize now offers the cut first, and those files list his handoffs, so leaving them alone would leave a stale route in the one table that lists routes together.
  - → no promotion needed (a scope record; the route change itself lives in the Parker row of `.prism/architect/_toolkit/closing-messages.md` and in `docs/ai-skills/parker.md`)
- **A cut with `prd: null` hands off to `prism-prd` before any slice reaches `prism-intent`.** A cut that Vera starts from a strategy section has no PRD, and `.prism/architect/_toolkit/business-layer.md` says work from the business layer reaches engineering only through `prism-prd`, because a strategy section is not a requirements list. `prism-architect` chose this one sentence in the skill over amending that doc and `business-strategy.md` to carve out an exception. It judged the change within the approved outcome: Vera still offers the cut, and every now slice still becomes an intent. Listed in the PR body so Hunter can veto it.
  - → no promotion needed (applies the rule in `.prism/architect/_toolkit/business-layer.md` (the third rule, hand off into `prism-prd`) that the bridge into engineering crosses `prism-prd`; the skill's Handoff section holds the sentence)

## Verification

verdict: done
base: 881ee09b
head: c00f4148

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.6Asz4MnRlL/typecheck.log |
| test | pass | /tmp/tmp.6Asz4MnRlL/test.log |
| lint | pass | /tmp/tmp.6Asz4MnRlL/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.6Asz4MnRlL/build.log |
| spec | pass | /tmp/tmp.6Asz4MnRlL/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at d1723774: 0 critical, 1 major, 2 minor, 1 nit
- review round 2 at 7a0afee7: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-634.md
