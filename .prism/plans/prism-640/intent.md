---
title: Add a Winston fit review of the spec before the plan stage
ticket: PRISM-640
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: standard
---

<!--
Copy this file to .prism/plans/<ticket>/intent.md as is, then fill each section. Only a script changes status.

Frontmatter:
- title: a short name for the work.
- ticket: the ticket ID or URL from your tracker. Plan lookup reads this line.
- size: small, standard, or epic. Use small only for code-only work with no design whose diff fits the small limits: at most 100 added product lines, one new product file, one area, and no stop path. Use epic only inside an epic-<id>/ folder, for work split into several stories under one tracker parent.
- Leave status at draft. Only the approval script changes it, after the person approves.

The approval script reads the section headings below by name, so keep them exactly as written.
-->

## Problem

Nothing between intent approval and the build questions the approach the spec chose. Each claim below was checked against the source at `d70814a6`.

- **The spec is never approved.** `.prism/templates/spec.md` says the spec needs no approval and stays `status: draft`, and `prism-spec` commits it and returns.
- **The plan-stage challenge is told not to reopen it.** `.ai-skills/skills/prism-challenge/shared.md` line 38: the spec stage owned the design, so the challenge doesn't reopen it. A wrong approach reaches a person only if a plan finding happens to be classed major.
- **`auto-approve.mjs` checks the intent, tasks, Affected systems, challenge rounds, and stop paths,** and nothing about the spec's approach.
- **`prism-architect` already has the tools.** Its Dispatched mode (`.ai-skills/skills/prism-architect/shared.md` lines 20-21) answers a running stage with a verdict plus intent-level and blocks-build answers, its premise gate (line 46) runs the deletion test, and its Evaluation list (line 50) asks whether an existing utility already solves the problem. Nothing dispatches it on the spec.

Thrive lost two days of finished work to this gap (THRP-1010), where the approach was questioned only after the build.

## Proposed outcome

On a standard ticket and on each epic child, `prism-architect` reviews `spec.md` after the spec stage and before the plan stage, and the plan cannot be approved until that review passes.

- **Four questions.** Every option the intent or ticket names is evaluated in the spec. Each rejected option has evidence behind it, not an assumption. No existing helper, pattern, or module already does the job, checked by searching the repo. Each claim about how the product is used is backed by a doc, a search, or code.
- **Three verdicts.** `proceed` passes. `proceed with changes` sends the spec back to `prism-spec` for a revision and then a fresh review, at most 3 rounds, the workflow rule's limit for a stage. `don't proceed` that is not intent-level is handled the same way as `proceed with changes`. A review that still does not pass after round 3 goes to the person, because a fourth automatic revision is the spec stage arguing with itself.
- **Only intent-level verdicts reach the person.** For this review, intent-level means the fix would change `intent.md` itself: its Proposed outcome, an acceptance criterion, its size, or its `Chosen:` Approach line. A change to the spec's own approach is the point of the review, so it never counts as intent-level here, unlike Dispatched mode's wider definition.
- **A recorded line.** Each round leaves one line under a new `## Fit review` section in `spec.md`, which `auto-approve.mjs` reads.
- **A hard gate.** `auto-approve.mjs` refuses a standard plan or an epic child's plan whose `spec.md` has no `## Fit review` line, or whose highest-numbered line is not a pass, and names the failed condition the way it names the others.
- **The resume table gets a row** between spec and plan, so a fresh session dispatches the review when it is missing.
- **The spec records the options it weighed.** `prism-spec` searches for existing code before designing and writes an options-considered section, so the review has evidence to check instead of a single approach to take on faith.
- **Small tickets are unchanged.** They have no spec.

## Approach

Chosen: A dispatched spec-review use of `prism-architect`'s existing Dispatched mode, with the session recording one round line under `## Fit review` in `spec.md` and `auto-approve.mjs` refusing the plan without a passing line.
Rejected: Letting the plan-stage challenge reopen the spec — the issue rules out any change to the challenge rounds, and the challenge reads the spec after a whole plan has been built on it, which is the late discovery this ticket exists to prevent.
Unknown: Whether Dispatched mode's verdict is reliable enough at spec time, before any task names files, to justify a hard gate. No run of `prism-architect` against a spec alone has been measured, so the first few tickets after this ships are the evidence.

## Regression surface

- **Every in-flight standard plan.** A folder with a `spec.md` and an unapproved `plan.md` starts failing `auto-approve.mjs` until its spec gets a fit review. The resume-table row sends a fresh session to the review, so it shows as one extra stage, not a stuck run. An already approved `plan.md` is untouched, because `auto-approve.mjs` only runs on an unapproved plan, except under `--check` after a task change.
- **`auto-approve.mjs` callers.** The plan stage and `--check` after a task edit both gain the new condition. Its existing tests pin the other conditions and would show a regression there.
- **Epic children.** The child's own `spec.md` carries the line. An epic folder's `spec.md` is not reviewed (see Open questions), so nothing changes for the epic row of the resume table.
- **`prism-spec` revisions.** The plan stage can already send `prism-spec` back for an exact Affected systems line on a stop path. That edit must not void a passing fit review, or every stop-path plan would loop through another review.
- **Install surface.** The workflow rule, the spec template, the skills, and `auto-approve.mjs` all ship to consumers through `prism update`, so a consumer's in-flight plans meet the same new condition.

## Security surface

none — no user input, auth, secrets, endpoint, or third-party script is involved. The new line is written by the session like the challenge's round lines are written by the challenge, so an agent could write a passing line by hand. That is the same friction-not-a-wall trust the challenge rounds already carry, and the person reading the plan commit is the control.

## Design

not needed — no UI change. Every change is to skills, a rule, a template, and a plan-chain script.

## Acceptance criteria

- [ ] **AC-1** Given a standard plan folder whose `spec.md` has no `## Fit review` line, When `auto-approve.mjs` runs on it, Then it exits 1, writes nothing, and names the missing fit review as the failed condition. (REQ-4, REQ-5)
  - Evidence (machine): a new `auto-approve` test builds a fixture folder that passes every other condition and has no fit-review line → exit code 1 and the message names the fit review · UNMET looks like: exit 0, or a failure that names another condition.
- [ ] **AC-2** Given the same folder whose `spec.md` has a highest-numbered fit-review line that passes, When `auto-approve.mjs` runs, Then it approves the plan. (REQ-5)
  - Evidence (machine): the same test adds a passing line to the fixture → exit 0 and `plan.md` carries the approval lines. This is the positive control for AC-1 · UNMET looks like: exit 1 on a folder whose only change is the passing line.
- [ ] **AC-3** Given a fit-review history whose highest-numbered line is `proceed with changes` or `don't proceed`, When `auto-approve.mjs` runs, Then it refuses, even when an earlier line passed. (REQ-2, REQ-5)
  - Evidence (machine): a test fixture with a passing round 1 and a non-passing round 2 → exit 1 naming the fit review · UNMET looks like: exit 0 because some line passed.
- [ ] **AC-4** Given an epic child folder, When `auto-approve.mjs` runs, Then it reads the fit review from the child's own `spec.md`. (REQ-5)
  - Evidence (machine): a test fixture of an epic child with no fit-review line → exit 1 naming the fit review, and with a passing line → exit 0 · UNMET looks like: the child passes with no line, or the script looks for the line in the epic folder.
- [ ] **AC-5** Given a small plan folder, When the chain runs, Then no fit review is asked for and nothing about small approval changes. (REQ-8)
  - Evidence (machine): the existing small-plan tests pass unchanged, and `.prism/rules/workflow.md`'s new resume row names only standard and epic-child folders · UNMET looks like: a small-plan test fails, or the row matches a small folder.
- [ ] **AC-6** Given a fresh session on a standard folder with `spec.md` and no passing fit-review line, When it reads the resume table, Then the first row it matches dispatches `prism-architect` for the fit review, before the plan row. (REQ-6)
  - Evidence (human): read the resume table in `.prism/rules/workflow.md` → a fit-review row sits between the spec row and the plan row, and the plan row cannot match first for that folder state · UNMET looks like: the plan row comes first or the fit-review row is missing.
- [ ] **AC-7** `prism-architect` names the four questions, the three verdicts, the narrower intent-level definition for a spec review, and the bounded revise loop. (REQ-1, REQ-2, REQ-3)
  - Evidence (human): read `.ai-skills/skills/prism-architect/shared.md` → each of the four questions, the narrower intent-level definition, and the 3-round limit appear · UNMET looks like: any one is missing, or the spec review uses Dispatched mode's definition that counts the spec's approach as intent-level.
- [ ] **AC-8** `prism-spec` searches for existing code before designing and records the options it considered, each rejected one with its evidence, in a section the spec template carries. (REQ-7)
  - Evidence (human): read `.ai-skills/skills/prism-spec/shared.md` and `.prism/templates/spec.md` → the search step and the options section are present · UNMET looks like: the template has no options section, or the skill never asks for the search.
- [ ] **AC-9** Sending `prism-spec` back for an Affected systems line on a stop path does not void a passing fit review. (REQ-4, REQ-5)
  - Evidence (machine): an `auto-approve` test with a passing fit-review line and a spec edited only in its Affected systems block → exit 0 · UNMET looks like: exit 1 naming the fit review.
- [ ] **AC-10** `pnpm prism:check` passes on the branch head, with the generated skill and install mirrors rebuilt. (REQ-9)
  - Evidence (machine): `pnpm prism:check` → exit 0 · UNMET looks like: a non-zero exit, or a drift failure on a generated file.

## Open questions

1. **Who writes the `## Fit review` line?** Recommend the session, from the verdict `prism-architect` returns, committed with `plan: record fit review`, because `prism-architect` promises to write no plan file in either mode and Dispatched mode already hands its verdict to the stage to record. The alternative, Winston writing it as the challenge writes its own round line, would break that promise for one mode.
2. **Should a passing line pin the spec's commit, so any later spec edit voids it?** Recommend no, because the plan stage legitimately sends `prism-spec` back for an Affected systems line (AC-9), and a pin would send every stop-path plan through another review. A revision the review asked for gets a fresh round anyway.
3. **Should the epic folder's own `spec.md` get a fit review too?** Recommend no for this ticket, because the issue names epic children, each child's spec is reviewed before its plan, and the epic spec holds no plan for `auto-approve.mjs` to gate. A follow-up can add it if an epic-level approach error slips through.
