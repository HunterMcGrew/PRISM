---
title: Add an MVP-cut utility skill for greenfield projects
ticket: PRISM-634
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
---

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

## Decisions

- **This ticket edits these spec paths, each because the approved intent's Approach names it.** The new skill `.ai-skills/skills/prism-mvp-cut/` and its `roles.json` entry; one offer line each in `.ai-skills/skills/prism-prd/shared.md` (Parker's Finalize) and `.ai-skills/skills/prism-strategy/shared.md` (Vera's Policy), so the cut has callers; and one line in every list that names the utility skills, `.prism/rules/skill-routing.md` (which regenerates the `AGENTS.md` block), `.prism/architect/_toolkit/skills-ecosystem.md`, their curated twins `templates/install/.prism/rules/skill-routing.md` and `templates/install/.prism/architect/_toolkit/skills-ecosystem.md`, and `docs/personas.md`, so a reader of any list finds it. `.prism/architect/_toolkit/plan-chain-scripts.md` changes with the `size.mjs` Decision below, because it states what counts as product code. The new template `.prism/templates/mvp-cut.md` holds the file's shape, because skills point at templates instead of restating them. Naming them here is what `pnpm prism:spec-scope-lint` reads, since a small plan has no tasks to name its files.
- **`scripts/ai-skills/hooks/plan/size.mjs` reads a file named exactly `.ai-skill-generated` as no product file (prism-architect, 2026-12-06).** The build writes that marker into every generated directory, so it is build metadata and not code, the repo already tracks dozens of them, and every ticket that adds a skill gained two new "product" files in two areas and read `standard`, as this one did. The check is an exact basename match at any depth, spelled out in the `.mjs` because the hook runtime can't import `MANAGED_MARKER` from `utils.ts`. A suffix or directory match lost, because it would also hide real code named like the marker. Going standard lost, because the cut is the same one PRISM-580 made for `.mdc` and the work stays small once the classifier is right.

## Verification

<!-- What was run to prove the work, and what it showed. -->

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
