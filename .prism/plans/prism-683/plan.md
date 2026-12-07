---
title: Let the architect's ruling close small calls during a run
ticket: https://github.com/HunterMcGrew/PRISM/issues/683
stage: plan
status: draft
---

## Tasks

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-683/plan.md`):

Group 1: T1
Group 2: T2
Group 3: T4
Group 4: T6
Group 5: T7
Group 6: T10

### T1: Accept `proceed by architect` as a fit-review verdict

- files: scripts/ai-skills/hooks/plan/auto-approve.mjs, scripts/ai-skills/plan-auto-approve.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-auto-approve.test.ts && grep -qF 'proceed by architect' scripts/ai-skills/hooks/plan/auto-approve.mjs && pnpm prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: the bare `round 4: proceed` case keeps failing, and its expected message now reads `after round 3 only "proceed by architect" or "proceed by person" passes`

The new cases cover AC-1 (rounds 1 to 3 failing, then `round 4: proceed by architect` passes) and AC-2 (`proceed by person` at round 4 passes, a bare `round 4: proceed` fails); the module header comment states the new form too.

### T2: Read the merge ruling under `## Review` without counting it as a review round

- files: scripts/ai-skills/hooks/review/lines.mjs, scripts/ai-skills/hooks/review/lines.d.mts, scripts/ai-skills/review-lines.test.ts, scripts/ai-skills/plan-retro-trigger.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/review-lines.test.ts scripts/ai-skills/plan-retro-trigger.test.ts && grep -qF 'readMergeRuling' scripts/ai-skills/hooks/review/lines.d.mts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none

`readReviewLines` keeps its output unchanged, and the retro-trigger case (AC-6) puts a `merge` ruling and its quote after a non-clean record line and still expects `review: <line>`.

### T3: Pass the merge bar on a counted architect ruling

- files: scripts/ai-skills/hooks/review/merge-bar.mjs, scripts/ai-skills/review-merge-bar.test.ts, scripts/ai-skills/hooks/review/record.mjs
- proof: pnpm exec tsx --test scripts/ai-skills/review-merge-bar.test.ts scripts/ai-skills/review-record.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T2

Build this on PRISM-681's commit walk after the branch merges `origin/main` with 681 in, and keep `defaultBranch` read at the reviewed sha when the walk starts from the ruling sha.
The test cases are the seven in the spec's Tests section, and `record.mjs` changes only its comment on `clean, <d> decision(s)`.

### T4: Rule text: the architect rules once on a fit review and on what review leaves open

- files: .prism/rules/workflow.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, .prism/rules/git-conventions.md, .claude/rules/git-conventions.md, .codex/rules/git-conventions.md, .cursor/rules/git-conventions.mdc, templates/install/.prism/rules/git-conventions.md, AGENTS.md
- proof: grep -qF 'proceed by architect' .prism/rules/workflow.md && ! grep -qF 'past round 3' .prism/rules/workflow.md && grep -qF "\`intent.md\` always needs the person's approval" .prism/rules/workflow.md && grep '^| standard or epic child' .prism/rules/workflow.md | grep -F 'intent-level' | grep -F 'prism-spec' | grep -F 'plan: record fit review' | grep -F 'proceed by person' | grep -qF 'round 4' && grep '^\*\*Advancing' .prism/rules/workflow.md | grep -F 'environment `blocked`' | grep -F 'second `needs-replan`' | grep -qF "\`don't proceed\` on work a task depends on" && awk '/^## Who merges/{f=1;next} /^## /{f=0} f' .prism/rules/git-conventions.md | grep -qi 'prism-architect' && git diff --quiet origin/main -- scripts/ai-skills/hooks/plan/approve.mjs && pnpm exec tsx -e 'import {measureAlwaysOnRules} from "./scripts/ai-skills/rule-budget.ts"; measureAlwaysOnRules(".prism/rules").then((b) => { const n = b.rules.filter((r) => r.name === "workflow.md" || r.name === "git-conventions.md").reduce((s, r) => s + r.words, 0); console.log(n, b.total); process.exit(n <= 1786 && b.total <= 5000 ? 0 : 1); })' && pnpm exec tsx --test scripts/ai-skills/rule-budget.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

1786 is `workflow.md` (1,105) plus `git-conventions.md` (681) as `countRuleWords` counts them before this task; re-measure both on the merged base before editing, and if PRISM-681 moved them, use that sum, because the bound is "no net words added".
If Who merges can't hold the ruling order (record, commit, push, then run the bar with `--head` on the new PR head) word-neutrally, it keeps a short pointer and T5 carries the order in `REVIEW.md`'s Record bullet.

### T5: `REVIEW.md`: the architect settles decision items, and the ruling line's grammar

- files: REVIEW.md, templates/install/REVIEW.md
- proof: grep -qF 'architect ruling at' REVIEW.md && grep -qF 'prism-architect' REVIEW.md && ! grep -qF 'never lets the session merge' REVIEW.md && grep -qF 'a change to one of their rulings' REVIEW.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T4

The decision-item paragraph says the architect escalates a change to one of the person's rulings and any item that changes the approved intent's outcome or the foundation it builds on, and names the ruling's brief from the spec.

### T6: Skills: the architect's three ruling modes, AC adjustments to the architect, and the plan stage's fit-review bullet

- files: .ai-skills/skills/prism-architect/shared.md, .claude/skills/prism-architect/SKILL.md, .cursor/skills/prism-architect/SKILL.md, .claude/agents/prism-architect.md, .codex/agents/prism-architect.toml, .ai-skills/skills/prism-implement/shared.md, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml, .ai-skills/skills/prism-plan/shared.md, .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md
- proof: grep -qF 'proceed by architect' .ai-skills/skills/prism-architect/shared.md && grep -qF 'proceed by architect' .ai-skills/skills/prism-plan/shared.md && grep -qF 'proceed by person' .ai-skills/skills/prism-plan/shared.md && ! grep -qi -e 'humans accept or reject' -e 'humans decide' -e 'people accept them' -e 'human says yes' -e 'people decide on criteria' .ai-skills/skills/prism-implement/shared.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

`prism-plan` loads 118 of its 120 lines, so its `fit review` bullet changes in place and the skill gains no line.

### T7: AC adjustment wording and the `## Review` ownership row

- files: .prism/templates/acceptance-criteria.md, .claude/templates/acceptance-criteria.md, .codex/templates/acceptance-criteria.md, .cursor/templates/acceptance-criteria.md, templates/install/.prism/templates/acceptance-criteria.md, .prism/architect/_toolkit/plan-authoring.md, .claude/architect/_toolkit/plan-authoring.md, .codex/architect/_toolkit/plan-authoring.md, .cursor/architect/_toolkit/plan-authoring.md, templates/install/.prism/architect/_toolkit/plan-authoring.md, .prism/architect/guides/writing-a-plan.md, .claude/architect/guides/writing-a-plan.md, .codex/architect/guides/writing-a-plan.md, .cursor/architect/guides/writing-a-plan.md, templates/install/.prism/architect/guides/writing-a-plan.md, .prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md
- proof: ! grep -qi -e 'humans accept or reject' -e 'humans decide' -e 'people accept them' -e 'human says yes' -e 'ask the human before proceeding' .prism/templates/acceptance-criteria.md .prism/architect/_toolkit/plan-authoring.md .prism/architect/guides/writing-a-plan.md .prism/architect/_toolkit/skills-ecosystem.md && for f in .prism/templates/acceptance-criteria.md .prism/architect/_toolkit/plan-authoring.md .prism/architect/guides/writing-a-plan.md .prism/architect/_toolkit/skills-ecosystem.md; do grep -qF 'prism-architect' "$f" || exit 1; done && grep '^| `## Review` ' .prism/architect/_toolkit/plan-authoring.md | grep -F 'prism-review' | grep -qi 'session' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

`plan-authoring.md` and `skills-ecosystem.md` are umbrellas, so every edit rewrites an existing sentence, row, or rule and adds no heading.

### T8: Architect docs: the ruling reader, the bar's ruling path, and the fit-review verdict

- files: .prism/architect/_toolkit/review-runtime.md, .claude/architect/_toolkit/review-runtime.md, .codex/architect/_toolkit/review-runtime.md, .cursor/architect/_toolkit/review-runtime.md, templates/install/.prism/architect/_toolkit/review-runtime.md, .prism/architect/_toolkit/plan-chain-scripts.md, .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
- proof: grep -qF 'readMergeRuling' .prism/architect/_toolkit/review-runtime.md && grep -qF 'architect ruling at' .prism/architect/_toolkit/review-runtime.md && ! grep -qF 'waits on a person rather than a fix' .prism/architect/_toolkit/review-runtime.md && grep -qF 'proceed by architect' .prism/architect/_toolkit/plan-chain-scripts.md && ! grep -qF "any later line is the person's ruling" .prism/architect/_toolkit/plan-chain-scripts.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T1, T3

Walk every changed claim against the source T1 to T3 wrote, per `.prism/rules/architect-doc-verification.md`, because these docs load as fact on every later edit to the scripts.

### T9: `shipping-flow.md`: list architect rulings in the PR body, and the order a merge ruling takes

- files: .prism/references/shipping-flow.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md
- proof: grep -qi 'architect ruling' .prism/references/shipping-flow.md && grep -qF 'merge-bar.mjs' .prism/references/shipping-flow.md && grep -qF 'every scope change' .prism/references/shipping-flow.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T4

### T10: ADR-0092 records the architect's rulings and amends ADR-0091

- files: .prism/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .claude/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .codex/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .cursor/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .prism/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .claude/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .codex/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .cursor/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .prism/spec/adrs/_toolkit/README.md, .claude/spec/adrs/_toolkit/README.md, .codex/spec/adrs/_toolkit/README.md, .cursor/spec/adrs/_toolkit/README.md
- proof: test -f .prism/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md && grep -q '^> Amended by' .prism/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md && grep -qF '0092' .prism/spec/adrs/_toolkit/README.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

If `origin/main` holds an ADR numbered 0092 when this task runs, return `needs-replan`, because the file paths above carry the number.

### T11: Human docs: the PR item, the fit-review bullet, and the two script rows

- files: docs/workflow.md, docs/what-prism-writes.md
- proof: grep -qF 'proceed by architect' docs/workflow.md && grep -qF 'prism-architect' docs/workflow.md && grep -F 'review/merge-bar.mjs' docs/what-prism-writes.md | grep -qi 'ruling' && grep -F 'review/lines.mjs' docs/what-prism-writes.md | grep -qi 'ruling'
- proof fails on main: yes
- depends on: T3, T4

Set each page's `last_updated` to the day of the edit.

### T12: CHANGELOG entry, then the full check

- files: CHANGELOG.md
- proof: awk '/^## \[Unreleased\]/{f=1;next} /^## \[/{f=0} f' CHANGELOG.md | grep -qi 'prism-architect' && pnpm prism:check
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11

The entry says a consumer's session merges on a recorded architect ruling after `prism update`, and that a fit review past round 3 closes on his ruling.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

## Decisions

- **The build waits for PRISM-681 to merge, then merges `origin/main` before the first bundle.** T3 sits on 681's rewritten commit walk and T4 rewrites the Who merges paragraph 681 changes, per the spec's first Decision; starting on main now means redoing both by hand.
- **Ships as one PR, not a stack.** The change passes the 10-file split threshold, but `prism-architect` rejected a T1 / T2-T12 stack because the rule, ADR, and skill edits cover both rulings and must come out word-neutral together, so a first part would ship half-rewritten rule text; list this in the PR body so the person can veto it.

## Verification

<!-- What was run to prove the work, and what it showed. -->

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
