---
title: "The PRISM Workflow"
description: "How work moves from intent to merged PR in PRISM: the plan folder, its stages, and where you step in."
category: "workflow"
audience: "developer-user"
last_updated: "2026-12-07"
---

# The PRISM Workflow

A ticket runs through a plan folder at `.prism/plans/<ticket>/`. You approve the intent and read the PR. Everything between those two touches runs on its own, with each stage writing its output into the folder so the next stage picks it up.

[`.prism/rules/workflow.md`](../.prism/rules/workflow.md) holds the sizes, limits, approvals, stops, and resume table, and each stage's skill holds that stage's steps. This page is the onboarding narrative.

## Your two touches

1. **Approve `intent.md`.** Say `approve` in chat, or run the approval script in a terminal (`node .claude/hooks/plan/approve.mjs <path to the file>`) and press `y`. The intent sets the run's goal, so once you approve it the stages after it start without asking again.
2. **Read the PR.** The run ends with a reviewed draft PR. Its body opens with the proof for each criterion and lists what only you can check, such as a screenshot to look at. CI ran on its last push, and any failure is fixed or listed on the PR. The main session may flip it ready and squash-merge it once the merge bar holds at the PR head, meaning the last review line is a bare `clean` that still holds there and the retro has filled the plan's `Retro:` line, and CI is green on that head. When review left something open, such as a Critical or Major after round 2 or a decision item, the bar fails until Winston (`prism-architect`) rules on it. A ruling to merge is written under the plan's `## Review` with a quote from him, committed, and pushed, and the bar then accepts it in place of a bare `clean` until a source commit lands after it. A ruling never stands in for a review round 2 that is still owed. The body lists each of his rulings beside the scope changes, so you can still veto one. When he escalates, or the bar fails for another reason, the PR waits for you to flip it ready and merge, per "Who merges" in [`.prism/rules/git-conventions.md`](../.prism/rules/git-conventions.md).

A few things add a touch:

- A design the intent marks as needing your approval.
- A fit review the architect can't settle. After a failing third round and one more revision, he rules once, as round 4, and a pass is recorded as `proceed by architect`. You're asked when that round still fails, or when he marks a finding as one that would change the approved intent, at any round. Your go-ahead is recorded in the spec as `proceed by person`.
- A plan that fails automatic approval for a reason only you can clear, such as a stop path the intent doesn't call for.
- A question the architect finds would change the approved intent and either blocks the build or changes a later part or PR. One that reaches only the current work is built on the architect's default and lands on the draft PR for your veto.
- A stage that stays `blocked` after its re-dispatches, or a second re-plan of the same task.
- A review that would add a dependency, change a shared type or public API, or need destructive git. A file outside the plan goes to the architect as a scope change instead.

Anything else a stage can't settle lands on the draft PR as a comment and in the closing summary, so you can still veto it there. Work a run finds outside the ticket's scope becomes a proposal: a tracker issue labeled `proposal` that holds a draft intent, listed on the PR. Nothing is built from it until you approve that intent, and approving it removes the label. Found work that serves the approved outcome and stays close to the ticket goes ahead instead, and the PR lists it too, per [`.prism/rules/followup-scope.md`](../.prism/rules/followup-scope.md).

## The stages

1. **Intent** (Mira, `prism-intent`) interviews you one question at a time and writes `intent.md`: the problem, the proposed outcome, the Approach lines (the chosen approach, the strongest rejected one, and what nobody has checked yet), the regression and security surfaces, and the acceptance criteria. The approval script refuses an intent whose Approach lines or surfaces are missing or a bare "none".
2. **Design**, when the intent says it's needed (Pixel, `prism-design`), writes `design.md`.
3. **Spec** (`prism-spec`, a subagent) reads the intent and the code and writes `spec.md`: requirements, the options it weighed with the evidence behind each rejected one, design, and the systems the work may touch.
4. **Fit review** (Winston, `prism-architect`) reviews the spec before a plan is built on it: whether every option the intent or ticket names was weighed, whether each rejected one carries evidence, whether existing code already does the job, and whether each claim about how the product is used is backed. A failing review sends the spec back for a revision and a fresh round, for at most three review rounds, and after the third he rules once on the revised spec as round 4. Each round leaves a line under the spec's `## Fit review`, and the plan can't pass automatic approval until the last one passes.
5. **Plan** (`prism-plan`) runs once the fit review passes and writes `plan.md`: ordered tasks, each with its files and a proof.
6. **Two challenge rounds** (`prism-challenge`, subagents) try to break the plan before any code exists. The plan then passes automatic approval, or the plan stage fixes what failed and asks you only for what it can't clear.
7. **Implement** (Clove, `prism-implement`) builds the code tasks, and **docs** (Eli, `prism-docs`) writes the docs tasks.
8. **Verify** (`prism-verify`, a subagent) runs every automated check the repo configures and records the results in `plan.md`. That includes `commands.patterns`, the [pattern ratchet](./pattern-ratchet.md)'s full scan, which the config fill adds to every install. It also records each machine-checkable criterion's proof, with its result, in `evidence.md`.
9. **Review** (Briar, `prism-review`, a fresh subagent) reviews the branch against `REVIEW.md` before the PR opens and grades each machine-checkable criterion from `evidence.md`: met only when its proof passed, and unmet when its proof is missing or the record is older than the reviewed code. A criterion only a person can check is listed for you, never graded. It never edits source: the implement stage fixes each round's findings, and the review runs again on the new head, for at most two rounds. It exits at zero Critical and zero Major findings. What is left after round 2 goes in the PR body, and a Critical or Major left open is also posted inline. The architect rules on what is left before the session may merge. The review never approves or merges.
10. **Draft PR** opens from the branch. Its body opens with an Evidence section: the evidence table and the criteria awaiting you.
11. **Retro** (Iris, `prism-retro`) closes the plan. Its close step always runs: it records a verdict on each decision, writes the `Retro:` line, and marks the plan closed. The full retro report, which compares the plan against what shipped, runs only when `retro-trigger.mjs` finds a trigger: a review line that is not a bare `clean`, a third challenge round, or an amended task. For a kind of mistake review keeps missing, the retro may propose a [pattern registry](./pattern-ratchet.md) entry, which a follow-up you approve adds.

Stages commit their own work. The session pushes and opens the PR for them.

## Sizes

A ticket runs one of three sizes: small, standard, or epic. Standard is the default: one plan folder, the stages above, shipped as one PR or a stack of dependent PRs. A small ticket is code-only work that fits `size.mjs`'s limits, at most 100 added lines of product code and one new product file, all in one area, with no change to a dependency manifest or another stop path. It skips the spec, fit review, plan, and challenge stages: approving its intent writes a `plan.md` with no tasks, and the session builds it, then verify, review, the PR, and the retro run as usual. If the work outgrows the limits, it goes on as a standard ticket after you approve the intent again. An epic is work split into several parts under one tracker parent. Its folder holds `intent.md` and `spec.md`, and each child gets its own folder that runs the standard stages from its spec onward. The intent proposes the size, and your approval of the intent confirms it.

## Picking up where a session left off

A fresh session reads the plan folder and runs the first stage whose output is missing. No handoff note is needed, because the folder holds the state. The table that maps folder state to the next stage is in [`.prism/rules/workflow.md`](../.prism/rules/workflow.md).

## Asking for help along the way

These personas work outside the stage chain, and you can call them at any point.

| Persona                         | Call when                                                                  |
| ------------------------------- | -------------------------------------------------------------------------- |
| **Winston** (`prism-architect`) | You have an approach question at any time. No plan folder is needed.       |
| **Sasha** (`prism-debug`)       | A bug's cause is unknown. Her report becomes the intent's Problem section. |
| **Nora** (`prism-start-ticket`) | You need a ticket set up and a branch created                              |
| **Nora** (`prism-product`)      | You need a PRD broken into an epic and stories, the roadmap, grooming, triage, or a release scoped |
| **Parker** (`prism-prd`)        | You need a PRD at initiative grain                                         |
| **Reese** (`prism-qa-plan`)     | You need a QA checklist                                                    |
| **Sage** (`prism-changelog`)    | You need a changelog between releases                                      |
| **Lilac** (`prism-standup`)     | You need a standup summary                                                 |
| **Zoe** (`prism-audit`)         | You want a cadence audit of stale decisions and open plans                 |
| **Ren** (`prism-refactor-scout`) | You want logic repeated across the codebase found and tracked in a ledger |

See [personas.md](./personas.md) for what each persona owns, what it needs, and what it hands off.

## Flat plans still work

An existing `.prism/plans/<ticket>.md` keeps resolving and keeps its own shape. Nothing is migrated.

---

## Why rules load when they do

The tier system is built so rules load at the right scope rather than all at once — a rule about WordPress blocks doesn't load when you're working on a TypeScript utility. See [SPEC.md](../.prism/SPEC.md) for the full tier breakdown and the [ADR for the three-tier rule loading model](../.prism/spec/adrs/_toolkit/0035-rule-loading-tiers.md).

---

## Going deeper

The behavioral norms behind this workflow — why authors ship and reviewers don't, why plans are never deleted, why cross-agent handoffs require verification — are documented in the ADRs under [`.prism/spec/adrs/`](../.prism/spec/adrs/). The sizes, limits, approvals, stops, and resume table are in [`.prism/rules/workflow.md`](../.prism/rules/workflow.md). The tier system, promotion pathways, and spec ownership model are in [`.prism/SPEC.md`](../.prism/SPEC.md).
