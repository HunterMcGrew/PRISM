---
title: Route found work by scope, and park out-of-scope work as a proposal
ticket: https://github.com/HunterMcGrew/PRISM/issues/688
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-07

## Tasks

Group 1: T1

### T1: Rewrite followup-scope.md and workflow.md Scope changes, and move the spec-content section to spec-editing.md

- files: .prism/rules/followup-scope.md, .claude/rules/followup-scope.md, .codex/rules/followup-scope.md, .cursor/rules/followup-scope.mdc, templates/install/.prism/rules/followup-scope.md, .prism/rules/workflow.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, AGENTS.md, .prism/architect/_toolkit/spec-editing.md, .claude/architect/_toolkit/spec-editing.md, .codex/architect/_toolkit/spec-editing.md, .cursor/architect/_toolkit/spec-editing.md, templates/install/.prism/architect/_toolkit/spec-editing.md, scripts/ai-skills/spec-scope-lint.ts
- proof: `pnpm exec tsx -e 'import("./scripts/ai-skills/rule-budget.ts").then(async m=>{const b=await m.measureAlwaysOnRules(".prism/rules");console.log(b.total, JSON.stringify(b.rules.filter(r=>/followup-scope|workflow/.test(r.name))))})'` → total ≤ 5,000, `followup-scope.md` ≤ 314, `workflow.md` ≤ its post-merge count + 16; `grep -n -i "approved outcome" .prism/rules/followup-scope.md` and `grep -n -i "without asking" .prism/rules/followup-scope.md` → a match each; `grep -n "proposal" .prism/rules/followup-scope.md` → a line naming the label and the draft intent; `grep -n "PROPOSAL" .prism/rules/followup-scope.md` → a line naming the `## Decisions` entry and the no-tracker case, which holds because the whole Proposals passage is one paragraph on one line; `grep -n -i "github\|gh issue" .prism/rules/followup-scope.md` → none, `grep -n "ticketSystem" .prism/rules/followup-scope.md` → a match; `grep -c "Spec content never rides an unrelated ticket" .prism/rules/followup-scope.md .prism/architect/_toolkit/spec-editing.md` → 0 and 1; `grep -n -i "proposal" .prism/rules/workflow.md` → a match in Scope changes; `git diff origin/main -- .prism/rules/workflow.md | grep "^[-+].*The run stops only at"` → none; `grep -n "follow-up PR per" scripts/ai-skills/spec-scope-lint.ts` → none; `pnpm exec tsx scripts/ai-skills/build.ts` → exit 0
- depends on: none

Before any edit, and only after the PRISM-683 PR has merged, run `git merge origin/main` and re-measure with the proof's command, because 683 changes `workflow.md`'s starting count; every later task builds on this merge. A builder dispatched before the PRISM-683 PR merges returns `blocked` naming PRISM-683 and edits nothing.
The rule text keeps the literal word `PROPOSAL` (AC-6 greps it) inside the 314-word cap, and the Proposals passage stays one paragraph on one line so AC-6's grep returns the line that names both the Decision and the no-tracker case. The architect's wording fits at 313 words: "Record it as a `PROPOSAL` Decision per `branch-plan.md`, which holds the shape, for the PR body's list." When the post-683 re-measure leaves room, the no-tracker sentence reads: "With no reachable tracker or label, nothing is filed: the `PROPOSAL` Decision holds the draft intent, and the PR body says how to add the label." Separately, line 579's message cites `followup-scope.md`'s vehicles without naming the follow-up PR, a string change only.

### T2: Add the Proposal Decision variant to branch-plan.md and widen plan-authoring.md's Decisions row

- files: .prism/rules/branch-plan.md, .claude/rules/branch-plan.md, .codex/rules/branch-plan.md, .cursor/rules/branch-plan.mdc, templates/install/.prism/rules/branch-plan.md, .prism/architect/_toolkit/plan-authoring.md, .claude/architect/_toolkit/plan-authoring.md, .codex/architect/_toolkit/plan-authoring.md, .cursor/architect/_toolkit/plan-authoring.md, templates/install/.prism/architect/_toolkit/plan-authoring.md
- proof: `grep -n "### Proposal Decision variant" .prism/rules/branch-plan.md` → a match after the open-question variant and before `## Sessions`; `grep -n "PROPOSAL —" .prism/rules/branch-plan.md` → the filed and not-filed shapes; `grep -n -i "indent" .prism/rules/branch-plan.md` → a line in the variant saying every line of the draft intent is indented, headings included; `grep -n "### Open-question Decision variant" .prism/rules/branch-plan.md` → still a match; `grep -n "proposals" .prism/architect/_toolkit/plan-authoring.md` → the `## Decisions` row, which still names scope changes, open questions, and bug root causes; `pnpm exec tsx scripts/ai-skills/build.ts` → exit 0
- depends on: T1

`FENCE_LINE` in `scripts/ai-skills/hooks/plan/frontmatter.mjs` matches only a column-0 fence, so the variant says to indent the draft intent in full, headings included: an indented fence alone does not keep `## Problem` out of `sectionBody`.

### T3: List proposals in shipping-flow.md steps 4 and 6 and in pr-description.md

- files: .prism/references/shipping-flow.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md, .prism/rules/pr-description.md, templates/install/.prism/rules/pr-description.md
- proof: `grep -n "PROPOSAL" .prism/references/shipping-flow.md` → a match in step 4's trigger and one in step 6 naming the issue link, or the draft intent when not filed; step 6's last sentence, read whole, still names every `OPEN` Decision, every scope change, and each item PRISM-683 added to it; `grep -n "PROPOSAL" .prism/rules/pr-description.md` → a match under "Keeping the PR in sync with scope"; `pnpm exec tsx --test scripts/ai-skills/one-review.test.ts` → `ℹ fail 0` (it reads `shipping-flow.md`)
- depends on: T1

### T4: Send prism-implement's out-of-frame work through followup-scope.md

- files: .ai-skills/skills/prism-implement/shared.md, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml
- proof: `grep -n "Stay in the local frame.*proposal" .ai-skills/skills/prism-implement/shared.md` → a match, on the bullet that also still names `followup-scope`, `## Cleanup Items`, and the report's paragraph; "Scope the intent didn't name" is unchanged against the post-merge base; `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` → `ℹ fail 0`
- depends on: T1

Edit inside the existing bullet and add no line, because the skill's loaded-line cap is close.

### T5: Name the proposal exemption in prism-start-ticket's Tracker writes and in the Nora row of skills-ecosystem.md

- files: .ai-skills/skills/prism-start-ticket/shared.md, .claude/skills/prism-start-ticket/SKILL.md, .cursor/skills/prism-start-ticket/SKILL.md, .claude/agents/prism-start-ticket.md, .codex/agents/prism-start-ticket.toml, .prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md
- proof: `` grep -n '`proposal`-labeled' .ai-skills/skills/prism-start-ticket/shared.md `` → a match in Tracker writes exempting only a new `proposal`-labeled issue and naming no edit, close, assignment, or link as exempt; `grep -n "file a proposal" .ai-skills/skills/prism-start-ticket/shared.md` → a match in the Follow-up work paragraph; `` grep -n '`proposal`-labeled' .prism/architect/_toolkit/skills-ecosystem.md `` → the Nora row, which still says reads are exempt and every other tracker write passes the gate; `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` → `ℹ fail 0`
- depends on: T1

The `gh label list` read before `gh issue create --label proposal` lives in this exemption sentence, because a missing label falls back to the plan's `PROPOSAL` entry and never to creating the label.

### T6: Remove the proposal label in prism-intent's After approval

- files: .ai-skills/skills/prism-intent/shared.md, .claude/skills/prism-intent/SKILL.md, .cursor/skills/prism-intent/SKILL.md, .claude/agents/prism-intent.md, .codex/agents/prism-intent.toml
- proof: `grep -n -i "proposal" .ai-skills/skills/prism-intent/shared.md` → a bullet under After approval removing the label with `gh issue edit <n> --remove-label proposal`; `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` → `ℹ fail 0`
- depends on: T1

### T7: Tell the person where proposals land in docs/workflow.md and CHANGELOG.md, and run the full check

- files: docs/workflow.md, CHANGELOG.md
- proof: `grep -n "proposal" docs/workflow.md` → a sentence after "Anything else a stage can't settle lands on the draft PR"; `grep -n "proposal" CHANGELOG.md` → an Unreleased entry naming `prism update` and how to add the label; `pnpm prism:check` → exit 0, covering the rule budget, `prism:spec-scope-lint`, the skill line caps, the crossref lint, and build drift
- depends on: T1, T2, T3, T4, T5, T6

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 4
  - T4 (blocking): the proof's `grep -n "followup-scope"` already matches line 39 of `.ai-skills/skills/prism-implement/shared.md` before the change, and that line already names `## Cleanup Items` and the report's paragraph, so the proof passes on the pre-change tree; grep the bullet for the new word instead, such as `grep -n "Stay in the local frame.*proposal"` → a match
  - T4 (blocking): `node --test scripts/ai-skills/skill-loaded-lines.test.ts` exits 1 on the pre-change tree with `ℹ fail 1` (ERR_MODULE_NOT_FOUND on `./lib/skill-loaded-lines`), so it never prints a pass; use `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` → `ℹ fail 0`, which prints `ℹ pass 9` and `ℹ fail 0` today
  - T5 (blocking): the same broken `node --test` line-cap proof; same fix
  - T6 (blocking): the same broken `node --test` line-cap proof; same fix
  - T1: the `grep -n "PROPOSAL"` expected output is "a match", which is weaker than AC-6's "a line naming the `## Decisions` entry and the no-tracker case"; copy AC-6's expected output into the proof
  - T5: `grep -n "proposal"` already matches the Follow-up work paragraph at line 43 of `.ai-skills/skills/prism-start-ticket/shared.md`, and matches lines 58 and 129 of `skills-ecosystem.md`, so neither half can fail; grep for the new text, such as `file a proposal` and `` `proposal`-labeled ``
  - T3: `pnpm prism:test` is an aggregate command and was not run; narrow it to `pnpm exec tsx --test scripts/ai-skills/one-review.test.ts`
  - T1: PRISM-683 has not merged (no 683 commit on `origin/main` 9ac61296), and the gotcha doesn't say what a builder dispatched before then reports; say it returns `blocked` naming PRISM-683

round 2: resolved 4
  - T1, T2 (non-blocking): `pnpm prism:build` is aggregate (`build.ts && pnpm run prism:test`) and was not run; during the T2-T6 wave it runs the whole suite over sibling tasks' half-done edits, so narrow it to `pnpm exec tsx scripts/ai-skills/build.ts` → exit 0, which still regenerates the copies and enforces the 5,000-word ceiling through `assertRuleBudget`
  - T7 (non-blocking): `pnpm prism:check` is aggregate and was not run; it is AC-8's own evidence, so it stays
  - plan (non-blocking): line 102 of `.ai-skills/skills/prism-debug/shared.md` still sends an out-of-scope bug to `prism-start-ticket` "for its own ticket, per `.prism/rules/followup-scope.md`", which the rewritten rule routes as a proposal; it stays roughly true because Nora's Follow-up work paragraph will file one, and editing it needs the spec to name the path

## Decisions

- **The build waits for the PRISM-683 PR to merge, then merges `origin/main` first.** Both tickets edit `workflow.md`, `shipping-flow.md` step 6, `prism-implement`, `skills-ecosystem.md`, `plan-authoring.md`, `docs/workflow.md`, and `CHANGELOG.md`, and 683 changes `workflow.md`'s word count, so T1 merges and re-measures before any edit and every task depends on it; building in parallel with 683 lost because both would rewrite the same step 6 sentence and the always-on budget twice.
  - → no promotion needed (build sequencing for this ticket only; PRISM-683 has merged and nothing waits on it now)
- **`followup-scope.md` keeps the literal `PROPOSAL`.** AC-6 greps the rule for `PROPOSAL`, and the spec's drafted Proposals passage, which cites `branch-plan.md` for the entry's shape, no longer spells it; naming the marker costs about one word inside the 314-word cap (the architect's "Record it as a `PROPOSAL` Decision per `branch-plan.md`" sentence lands at 313), and the Proposals passage stays one line so AC-6's grep returns the no-tracker case with it, where dropping AC-6's grep would need the person to change an approved criterion.
  - → no promotion needed (the marker already ships in the rule's Proposals passage in `.prism/rules/followup-scope.md`; the reason, AC-6's grep, matters only to this plan)
- **One PR, no stack.** The edits span many generated copies but only one concern, and no part works alone: a rule naming proposals without Nora's exemption, the PR body list, or the plan variant leaves the run with a vehicle it cannot use.
  - → no promotion needed (a PR-shape call for this ticket; the stack threshold already lives in the person's own instructions)

## Verification

verdict: done
base: 234c970b
head: 379d065d

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.Zo4y5w31jP/typecheck.log |
| lint | pass | /tmp/tmp.Zo4y5w31jP/lint.log |
| test | pass | /tmp/tmp.Zo4y5w31jP/test.log |
| build | pass | /tmp/tmp.Zo4y5w31jP/build.log |
| format | n/a: not configured | none |
| patterns | pass | /tmp/tmp.Zo4y5w31jP/patterns.log |
| spec | pass | /tmp/tmp.Zo4y5w31jP/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 32d233b9: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: none — no trigger
