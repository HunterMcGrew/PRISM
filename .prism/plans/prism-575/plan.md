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
- proof: pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

Covers spec Requirements 1 to 6: key each action on the printed condition name (`frontmatter`, `tasks`, `task count`, `files`, `challenge`, `affected systems`, `stop paths`, `intent`), map the no-checkout `files` failure to `blocked`, and give the re-plan `--check` run the same mapping.
The skill sits at 111 of 120 loaded lines and may cite no file it doesn't already cite; the planner never edits `spec.md` and never writes a waiver into `plan.md`.

### T4: Rewrite prism-spec's Affected systems bullet and open-question line

- files: .ai-skills/skills/prism-spec/shared.md
- proof: pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

The skill sits at the 120-line cap, so every change in spec Requirement 12 is a rewrite in place with no new physical line and no new citation; dropping the bracket sentence is part of the rewrite.

### T5: Give prism-architect's dispatched mode two answers on every question

- files: .ai-skills/skills/prism-architect/shared.md
- proof: pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

Rewrite the Dispatched bullet in place as one physical line: for a scope idea and a challenge finding alike, say whether it is intent-level and whether it blocks the build or reaches a later part or PR.

### T6: State the three post-intent branches in prism-implement

- files: .ai-skills/skills/prism-implement/shared.md
- proof: pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

Extend the "Scope the intent didn't name" bullet with spec Requirement 13: a local intent-level question builds on the architect's default and is listed and posted, and a default that would change an acceptance criterion becomes a `proposed` AC adjustment and a decision item.

### T7: Narrow workflow.md's stops and Approval clause within its word cap

- files: .prism/rules/workflow.md
- proof: pnpm -s exec tsx -e 'import {countRuleWords} from "./scripts/ai-skills/rule-budget.ts"; import {readFileSync} from "node:fs"; const n=countRuleWords(readFileSync(".prism/rules/workflow.md","utf8")); console.log(n); process.exit(n<=975?0:1)' && grep -n "don't proceed" .prism/rules/workflow.md
- depends on: none

Spec Requirements 13, 16, and 18: merge Advancing's challenge-finding and scope-change stop clauses into one clause that carries the `don't proceed` stop, narrow Approval to conditions only the person clears, and shrink the plan-approval resume cell to "plan approval (`auto-approve.mjs`; exit 2 stops)".
The file is 972 words, so the edits net at most +3; Approval must still open with `intent.md` always needing the person's approval.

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
- proof: pnpm prism:check
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10

Run `pnpm prism:build` once every source task has landed, then commit only the regenerated paths; `commit.mjs` refuses an unchanged path, so leave out any listed mirror the build didn't change and name it in the report.

## Challenge

## Decisions

## Verification

## Review

## PR Readiness

Retro:
