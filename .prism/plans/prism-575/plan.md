---
title: Route post-intent questions to the architect; ask the person only for blocking intent changes
ticket: PRISM-575
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T3, T4, T5, T6
Group 3: T7
Group 4: T8
Group 5: T9
Group 6: T10

### T1: Exempt an exact Affected systems line from the stop-path check in auto-approve.mjs

- files: scripts/ai-skills/hooks/plan/auto-approve.mjs, scripts/ai-skills/plan-auto-approve.test.ts, scripts/ai-skills/__fixtures__/auto-approve/dependency-file/spec.md
- proof: pnpm -s exec tsx --test scripts/ai-skills/plan-auto-approve.test.ts
- proof fails on main: yes
- depends on: none
- behavior change: the dependency-file fixture's spec covers package.json by the glob `*.json` instead of an exact line, because an exact line now clears the stop path; its expected `stop paths failed` message stays word for word.

Read the fence once in `autoApprove` and pass the lines to both checks; leave `matchStopPath`, `stop-paths.mjs`, `size.mjs`, and `auto-approve.d.mts` untouched, and compare `path.posix.normalize(file)` to the trimmed fence line case-sensitively.
Add the three cases from spec Requirement 10 (exact path exits 0; glob-only and case-mismatch controls exit 1 with `stop paths failed`), and update the JSDoc header to state the exemption.

### T2: Describe the exact-path exemption in plan-chain-scripts.md

- files: .prism/architect/_toolkit/plan-chain-scripts.md
- proof: grep -n "case-sensitive" .prism/architect/_toolkit/plan-chain-scripts.md
- depends on: T1

Edit both the Auto-approval bullet ("no listed file is on a stop path") and the Stop paths section; every claim must match T1's source as written, since a diverged architect-doc claim is Major.

### T3: Map each auto-approve exit-1 condition to one action in prism-plan

- files: .ai-skills/skills/prism-plan/shared.md
- proof: grep -n "task count" .ai-skills/skills/prism-plan/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Spec Requirements 1 to 6, keyed on the printed names (`frontmatter`, `tasks`, `task count`, `files`, `challenge`, `affected systems`, `stop paths`, `intent`); `challenge` on a blocking confirm round (round 4 or later) can't be rerun, so it and any finding that needs a file outside Affected systems take the major-finding route, and an architect ruling reruns the confirm round with it.
At 111 of 120 loaded lines the skill may cite no file it doesn't already cite; the planner never edits `spec.md` or writes a waiver into `plan.md`, and the re-plan `--check` run uses the same mapping.

### T4: Rewrite prism-spec's Affected systems bullet and open-question line

- files: .ai-skills/skills/prism-spec/shared.md
- proof: grep -n "exact path" .ai-skills/skills/prism-spec/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

The skill sits at the 120-line cap, so every change in spec Requirement 12 is a rewrite in place with no new physical line and no new citation; dropping the bracket sentence is part of the rewrite.
Also rewrite the step-2 sentence saying a named shared contract "tells the plan stage to ask a person before building", which is stale once an intent-sourced exact line clears a stop path.

### T5: Give prism-architect's dispatched mode two answers on every question

- files: .ai-skills/skills/prism-architect/shared.md
- proof: grep -n "later part" .ai-skills/skills/prism-architect/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Rewrite the Dispatched bullet in place as one physical line: for a scope idea and a challenge finding alike, say whether it is intent-level and whether it blocks the build or reaches a later part or PR.

### T6: State the three post-intent branches in prism-implement

- files: .ai-skills/skills/prism-implement/shared.md
- proof: grep -n "intent-level" .ai-skills/skills/prism-implement/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Extend the "Scope the intent didn't name" bullet with spec Requirement 13: the person is asked only on an intent-level verdict that blocks the build or reaches a later part or PR; a local one builds on the architect's default, listed in the PR body and posted inline; a default that would change an acceptance criterion becomes a `proposed` AC adjustment and a decision item.

### T7: Narrow workflow.md's stops and Approval clause within its word cap

- files: .prism/rules/workflow.md
- proof: pnpm -s exec tsx -e 'import {countRuleWords} from "./scripts/ai-skills/rule-budget.ts"; import {readFileSync} from "node:fs"; const n=countRuleWords(readFileSync(".prism/rules/workflow.md","utf8")); console.log(n); process.exit(n<=975?0:1)' && grep -n "don't proceed" .prism/rules/workflow.md
- proof fails on main: yes
- depends on: none

Make exactly these three swaps, measured at 972 words: Approval's "and `plan.md` when `auto-approve.mjs` exits 1." becomes "and `plan.md` when an `auto-approve.mjs` failure needs the person."; Advancing's stop sentence becomes "The run stops only at an approval, a `blocked` report, a second `needs-replan` on one task, a question `prism-architect` finds intent-level that blocks the build or changes a later part or PR, or its `don't proceed` on work a task depends on, asked on its own and never inside an approval."; the resume cell becomes "plan approval (`auto-approve.mjs`; exit 2 stops)".
Leave the Scope changes paragraph as it is, because its "`prism-implement` holds the detail" already points at T6's branches and any added sentence breaks the cap.

### T8: Add a shipping-flow step that posts local intent-level veto points inline

- files: .prism/references/shipping-flow.md
- proof: grep -n "post.mjs" .prism/references/shipping-flow.md
- depends on: none

Insert the step after steps 6 and 7 per spec Requirement 15, posting once on the push that first carries the Decision entry, with the PR body as the fallback on any exit 1 or no changed line; renumber the later steps and every in-file step reference.

### T9: Turn the review's outside-the-plan pause into a Scope changes item

- files: REVIEW.md, .ai-skills/skills/prism-review/shared.md
- proof: grep -n "one of three things" REVIEW.md
- depends on: none

Keep the dependency, shared type or public API, and destructive git pauses unchanged in meaning; a dispatched review returns an outside-the-plan file in its report for the session to route, and prism-review stops saying "four triggers".

### T10: Update docs/workflow.md to the new stops

- files: docs/workflow.md
- proof: ! grep -n "auto-approves or asks you" docs/workflow.md
- depends on: none

Per spec Requirement 21, rewrite the "A few things add a touch" bullets for a failed auto-approval, an intent-level change, and an outside-the-plan review, plus the stage-5 line, and set `last_updated` to 2026-11-28; leave the stale stage 8 and 10 skill names alone, per the open Decision in `spec.md`.

### T11: Regenerate every mirror and run the full check

- files: .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, AGENTS.md, templates/install/REVIEW.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md, .claude/skills/prism-plan/SKILL.md, .claude/skills/prism-spec/SKILL.md, .claude/skills/prism-implement/SKILL.md, .claude/skills/prism-architect/SKILL.md, .claude/skills/prism-review/SKILL.md, .cursor/skills/prism-plan/SKILL.md, .cursor/skills/prism-spec/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .cursor/skills/prism-architect/SKILL.md, .cursor/skills/prism-review/SKILL.md, .claude/agents/prism-spec.md, .claude/agents/prism-implement.md, .claude/agents/prism-architect.md, .claude/agents/prism-review.md, .codex/agents/prism-spec.toml, .codex/agents/prism-implement.toml, .codex/agents/prism-architect.toml, .codex/agents/prism-review.toml
- proof: pnpm prism:check && git diff --quiet main -- scripts/ai-skills/hooks/plan/approve.mjs scripts/ai-skills/hooks/approve-guard.mjs
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10

Run `pnpm prism:build` once every source task has landed, then commit only the regenerated paths; `commit.mjs` refuses an unchanged path, so leave out any listed mirror the build didn't change and name it in the report.

## Challenge

round 1: blocking 4
  - T7 (blocking): the proof cannot pass as written. workflow.md is 972 words and the cap is 975. A draft of the three edits plus the resume cell counts 977 with no Scope changes text and 1013 with it. The plan names no cut that makes up the difference.
  - T3 (blocking): "challenge" is mapped to fix-and-rerun. A blocking round 4 can't be fixed that way, because the planner never edits `## Challenge` and no round 5 is allowed, so it needs the major-finding route.
  - T3, T4, T5, T6 (blocking): each proof is `skill-loaded-lines.test.ts`, which passes on main today and checks only the 120-line cap, not the content the task adds.
  - plan (blocking): AC-8 (`approve.mjs` and `approve-guard.mjs` unchanged) has no task proof. T11 can carry the `git diff` check.
  - T3 (non-blocking): a blocking round that cites a file outside Affected systems has no route either, because the planner can't edit `spec.md`. Route it through Scope changes and the `prism-spec` amendment, and decide whether a widened spec needs another round.
  - T4 (non-blocking): line 24 of `prism-spec/shared.md` says a spec that names a shared contract "tells the plan stage to ask a person before building". That is stale against the exact-path rule, and the task only covers lines 18 and 32.
  - plan (non-blocking): the exemption's only source is `spec.md`, which no person signs. The spec's watch-item Decision already covers this, so no change.

## Decisions

- **workflow.md states the ask criterion in Advancing and leaves Scope changes unchanged.** Spec Requirement 13 names both paragraphs, but a draft with a local-reach sentence on Scope changes measured 1013 words against the intent's 975 cap, while the three swaps in T7 measure 972. The local-default and AC-adjustment branches live in `prism-implement`, which the Scope changes line already points to, and Requirement 13 already keeps that detail there. Raising the cap lost because the intent sets it.

## Verification

## Review

## PR Readiness

Retro:
