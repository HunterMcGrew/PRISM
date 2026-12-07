---
title: Let the architect's ruling close small calls during a run
ticket: https://github.com/HunterMcGrew/PRISM/issues/683
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-07

## Tasks

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-683/plan.md`):

Group 1: T8
Group 2: T10
Group 3: T11

### T1: Accept `proceed by architect` as a fit-review verdict

- files: scripts/ai-skills/hooks/plan/auto-approve.mjs, scripts/ai-skills/plan-auto-approve.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-auto-approve.test.ts && grep -qF 'proceed by architect' scripts/ai-skills/hooks/plan/auto-approve.mjs && pnpm prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: the bare `round 4: proceed` case keeps failing, and its expected message now reads `after round 3 only "proceed by architect" or "proceed by person" passes`

The new cases cover AC-1 (rounds 1 to 3 failing, then `round 4: proceed by architect` passes) and AC-2 (`proceed by person` at round 4 passes, a bare `round 4: proceed` fails); the module header comment states the new form too.

### T2: Read the merge ruling under `## Review` without counting it as a review round

- files: scripts/ai-skills/hooks/review/lines.mjs, scripts/ai-skills/hooks/review/lines.d.mts, scripts/ai-skills/review-lines.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/review-lines.test.ts && grep -qF 'readMergeRuling' scripts/ai-skills/hooks/review/lines.d.mts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none

`readReviewLines` keeps its output unchanged, so a ruling line and its quote never reach `retro-trigger.mjs` or the bar's last-record read.

### T3: Pass the merge bar on a counted architect ruling

- files: scripts/ai-skills/hooks/review/merge-bar.mjs, scripts/ai-skills/review-merge-bar.test.ts, scripts/ai-skills/hooks/review/record.mjs
- proof: pnpm exec tsx --test scripts/ai-skills/review-merge-bar.test.ts scripts/ai-skills/review-record.test.ts && grep -qF 'readMergeRuling' scripts/ai-skills/hooks/review/merge-bar.mjs && pnpm prism:check-types
- proof fails on main: yes
- depends on: T2

Build this on PRISM-681's commit walk after the branch merges `origin/main` with 681 in, and keep `defaultBranch` read at the reviewed sha when the walk starts from the ruling sha.
The test cases are the seven in the spec's Tests section, and `record.mjs` changes only its comment on `clean, <d> decision(s)`.

### T4: Rule text: the architect rules once on a fit review and on what review leaves open

- files: .prism/rules/workflow.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, .prism/rules/git-conventions.md, .claude/rules/git-conventions.md, .codex/rules/git-conventions.md, .cursor/rules/git-conventions.mdc, templates/install/.prism/rules/git-conventions.md, AGENTS.md
- proof: grep -qF 'proceed by architect' .prism/rules/workflow.md && ! grep -qF 'past round 3' .prism/rules/workflow.md && grep -qF "\`intent.md\` always needs the person's approval" .prism/rules/workflow.md && grep '^| standard or epic child' .prism/rules/workflow.md | grep -F 'intent-level' | grep -F 'prism-spec' | grep -F 'plan: record fit review' | grep -F 'proceed by person' | grep -qF 'round 4' && grep '^\*\*Advancing' .prism/rules/workflow.md | grep -F 'only at an approval' | grep -F 'environment `blocked`' | grep -F 'second `needs-replan`' | grep -F 'finds intent-level' | grep -qF "\`don't proceed\` on work a task depends on" && w="$(awk '/^## Who merges/{f=1;next} /^## /{f=0} f' .prism/rules/git-conventions.md)" && printf '%s\n' "$w" | grep -qi 'prism-architect' && printf '%s\n' "$w" | grep -qF 'A reviewer or subagent never merges' && printf '%s\n' "$w" | grep -qF 'On a flat plan' && git diff --quiet origin/main -- scripts/ai-skills/hooks/plan/approve.mjs && pnpm exec tsx -e 'import {execFileSync} from "node:child_process"; import {readFileSync} from "node:fs"; import {countRuleWords, measureAlwaysOnRules} from "./scripts/ai-skills/rule-budget.ts"; const names = ["workflow.md", "git-conventions.md"]; const base = names.reduce((s, n) => s + countRuleWords(execFileSync("git", ["show", "origin/main:.prism/rules/" + n], {encoding: "utf8"})), 0); const head = names.reduce((s, n) => s + countRuleWords(readFileSync(".prism/rules/" + n, "utf8")), 0); measureAlwaysOnRules(".prism/rules").then((b) => { console.log(base, head, b.total); process.exit(head <= base && b.total <= 5000 ? 0 : 1); })' && pnpm exec tsx --test scripts/ai-skills/rule-budget.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The word bound is the two rules' `countRuleWords` sum on `origin/main`, so run the proof after the branch merges `origin/main` with PRISM-681 in, because before that merge the base sum is not 681's text.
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
- proof: grep -qF 'readMergeRuling' .prism/architect/_toolkit/review-runtime.md && grep -qF 'architect ruling at' .prism/architect/_toolkit/review-runtime.md && ! grep -qF 'waits on a person rather than a fix' .prism/architect/_toolkit/review-runtime.md && grep -qF 'proceed by architect' .prism/architect/_toolkit/plan-chain-scripts.md && ! grep -qF "any later line is the person's ruling" .prism/architect/_toolkit/plan-chain-scripts.md && ! grep -F 'numbered 3 or below' .prism/architect/_toolkit/plan-chain-scripts.md | grep -vqF 'proceed by architect' && ! grep -F 'The verdict is a bare' .prism/architect/_toolkit/review-runtime.md | grep -vqi 'ruling' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T1, T3
- amended: .prism/architect/_toolkit/plan-chain-scripts.md: the proof now checks the Auto-approval condition bullet line by line, so a bullet still saying only `proceed` numbered 3 or below passes fails
- amended: .prism/architect/_toolkit/review-runtime.md: the proof now fails while the merge-bar bullet "The verdict is a bare `clean`" stays without the ruling path

Walk every changed claim against the source T1 to T3 wrote, per `.prism/rules/architect-doc-verification.md`, because these docs load as fact on every later edit to the scripts.

### T9: `shipping-flow.md`: list architect rulings in the PR body, and the order a merge ruling takes

- files: .prism/references/shipping-flow.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md
- proof: grep -i 'architect ruling' .prism/references/shipping-flow.md | grep -qi 'scope change' && grep -qF 'merge-bar.mjs' .prism/references/shipping-flow.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T4

### T10: ADR-0092 records the architect's rulings and amends ADR-0091

- files: .prism/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .claude/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .codex/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .cursor/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md, .prism/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .claude/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .codex/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .cursor/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md, .prism/spec/adrs/_toolkit/README.md, .claude/spec/adrs/_toolkit/README.md, .codex/spec/adrs/_toolkit/README.md, .cursor/spec/adrs/_toolkit/README.md, .ai-skills/definitions/seed-curation.json
- proof: test -f .prism/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md && grep -q '^> Amended by' .prism/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md && grep -qF '0092' .prism/spec/adrs/_toolkit/README.md && grep -qF '0092-the-architect-rules-what-review-leaves-open' .ai-skills/definitions/seed-curation.json && test ! -e templates/install/.prism/spec/adrs/_toolkit/0092-the-architect-rules-what-review-leaves-open.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none
- amended: .ai-skills/definitions/seed-curation.json: every numbered toolkit ADR is `excluded` there because none ships to consumers, and without an entry for 0092 the build mirrors it into `templates/install/` and `build.ts --check` fails on seed drift

If `origin/main` holds an ADR numbered 0092 when this task runs, return `needs-replan`, because the file paths above carry the number.

### T11: Human docs: the PR item, the fit-review bullet, and the two script rows

- files: docs/workflow.md, docs/what-prism-writes.md
- proof: grep -qF 'proceed by architect' docs/workflow.md && grep -qF 'prism-architect' docs/workflow.md && grep -F 'review/merge-bar.mjs' docs/what-prism-writes.md | grep -qi 'ruling' && grep -F 'review/lines.mjs' docs/what-prism-writes.md | grep -qi 'ruling'
- proof fails on main: yes
- depends on: T3, T4

Set each page's `last_updated` to the day of the edit.

### T12: CHANGELOG entry, then the full check

- files: CHANGELOG.md
- proof: awk '/^## \[Unreleased\]/{f=1;next} /^## \[/{f=0} f' CHANGELOG.md | grep -qi 'architect ruling' && pnpm prism:check
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11, T13

The entry says a consumer's session merges on a recorded architect ruling after `prism update`, and that a fit review past round 3 closes on his ruling.

### T13: The retro trigger still reports a non-clean round that a ruling follows

- files: scripts/ai-skills/plan-retro-trigger.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-retro-trigger.test.ts && grep -qF 'architect ruling at' scripts/ai-skills/plan-retro-trigger.test.ts
- depends on: T2

The case (AC-6) puts a `merge` ruling and its quote after a non-clean record line and expects `review: <line>`; it guards behavior and passes on the base by design.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 1
  - T3 (blocking): the proof passes on the pre-change tree although the task carries `proof fails on main: yes`; it ran exit 0 with `ℹ pass 46` / `ℹ fail 0`, because the new merge-bar cases don't exist yet and nothing else in the proof can fail. Add a check that fails before the change, such as `grep -qF 'readMergeRuling' scripts/ai-skills/hooks/review/merge-bar.mjs`
  - T4 (non-blocking): the hardcoded bound 1786 is stale against PRISM-681's head (PR #690 at b58d5f3d), which leaves `git-conventions.md` at 682 words, so the sum is 1787 and the proof would demand a net cut of one word. The builder can't change the proof without a task amendment, so compute the bound from the `origin/main` copies when the proof runs
  - T2 (non-blocking): the `plan-retro-trigger.test.ts` AC-6 case passes on base by design, but it sits in a `proof fails on main: yes` task, so `verify/catching.mjs` (on main since PRISM-658) enforces `catches` on it and will read `passes-on-base` once verify runs that check. Move the file to its own task marked `preserves behavior: yes`
  - T4 (non-blocking): the proof pins only three of the five unchanged Advancing stop items, and misses "an approval" and the architect's intent-level question. In Who merges it pins nothing but `prism-architect`, so dropping "A reviewer or subagent never merges" or the flat-plan clause passes
  - T9 (non-blocking): the proof greps `architect ruling` and `every scope change` independently, but AC-8 asks for one line that lists rulings with the scope changes
  - plan (non-blocking): the branch is 5 commits behind `origin/main`, and PRISM-662 already changed `REVIEW.md`, `shipping-flow.md`, `docs/workflow.md`, and the PR template there. PR #690 (PRISM-681) shows CONFLICTING. The first bundle waits on both merges, per the plan's first Decision
round 2: resolved 1
  - T12 (non-blocking): the proof's Unreleased grep for `prism-architect` passes on any other ticket's entry that names the skill, such as PRISM-663's edit to the `prism-architect` skill, so it can't show this entry exists; grep a phrase only this entry carries, such as `architect ruling`
  - plan (non-blocking): PR #690 (PRISM-681) is still OPEN and CONFLICTING, its head now 3c92df15 rather than b58d5f3d, so T3 and T4 still wait on it per the first Decision
round 3: clean
  - T10 (non-blocking): the proof can't fail on the edit the amendment exists for. With 0092 mirrored into templates/install and no `excluded` entry, `pnpm exec tsx scripts/ai-skills/build.ts --check` exits 0 (`prism:check passed. Generated outputs are in sync.`), so the ADR could ship to consumers unnoticed. Add `grep -qF '0092-the-architect-rules-what-review-leaves-open' .ai-skills/definitions/seed-curation.json`; the builder must also delete the generated `templates/install/.prism/spec/adrs/_toolkit/0092-...` copy once the entry exists, because build.ts reports `seed contains excluded file` for it
  - T8 (non-blocking): the proof pins `proceed by architect` anywhere in the plan-chain doc, so the Auto-approval condition bullet ("or `proceed` numbered 3 or below") can stay unchanged and pass. In the review-runtime doc it pins only the old verdict-paragraph phrase, so the merge-bar bullet "The verdict is a bare `clean`" (matching "only a bare `clean` meets the merge bar") can stay too. Pin each with a line-scoped grep

## Decisions

- **The build waits for PRISM-681 to merge, then merges `origin/main` before the first bundle.** T3 sits on 681's rewritten commit walk and T4 rewrites the Who merges paragraph 681 changes, per the spec's first Decision; starting on main now means redoing both by hand.
  - → no promotion needed (build sequencing for this branch only; PRISM-681 merged and the branch took it in at db232771)
- **Ships as one PR, not a stack.** The change passes the 10-file split threshold, but `prism-architect` rejected a T1 / T2-T12 stack because the rule, ADR, and skill edits cover both rulings and must come out word-neutral together, so a first part would ship half-rewritten rule text; list this in the PR body so the person can veto it.
  - → no promotion needed (the stack cut for this ticket only, with the architect's verdict listed in the PR body for veto)
- **T10 also edits `.ai-skills/definitions/seed-curation.json`, outside the spec's Affected systems.** The ADR the approved outcome asks for needs an `excluded` entry beside 0091's, as every numbered toolkit ADR has, or the build mirrors it into the consumer seed and `build.ts --check` fails on a clean checkout; the spec's Affected systems gains the exact path rather than a widened glob, because only this one file changes.
  - → no promotion needed (the rule already lives in ADR-0064's Decision: every toolkit ADR is listed in `excluded[]`, and a new one is born excluded)
- **The AC-6 retro-trigger test is its own task with no `proof fails on main` line.** It passes on the base by design, so inside T2 the catching check would read it `passes-on-base`; `preserves behavior: yes` lost because this branch's task parser predates that field and would reject the plan until the build merges `origin/main`.
  - → no promotion needed (a workaround for this branch's task parser, which predated `preserves behavior:`)
- **`.ai-skills/config.json` gains `"testFileCommand": "pnpm exec tsx --test"`, outside the task list.** Verify's catching check runs each catch-enforced test file through that command, and with it unset the check is `blocked` on T1 to T3, which carry `proof fails on main: yes`. `prism-architect`'s fit verdict: "Setting PRISM's own `testFileCommand` is an environment fix that lets verify record catching evidence on the T1-T3 proofs. It changes no intent, AC, or approach, so it proceeds as a Decision and isn't asked." PRISM-650 child B3 (#661) owns how consumers set this key and may replace the value.
  - → no promotion needed (the config value is its own record, and PRISM-650 child B3 (#661) owns how consumers set the key)
- **The merge of `origin/main` after PR 693 squash-merged was resolved by hand, under Hunter's ruling "Record and merge, and cover later hand-resolved main merges too (Recommended)".** Merge 7f3ae9f0 conflicted in the changelog, the workflow doc, and both lessons files; each hunk keeps both sides, and a lesson both sides archived stays archived once under main's PRISM-656 credit. A fresh review compared `git show --remerge-diff` and found nothing lost or invented, and `pnpm prism:check` passed, so its round 3 line is written by hand because `review/record.mjs` refuses a round past 2.
  - → no promotion needed (a ruling on this PR)

## Verification

verdict: done
base: a904e24b
head: cff2f5ab

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/typecheck.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/lint.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/test.log |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/build.log |
| format | n/a: not configured | .ai-skills/config.json commands.format is empty |
| patterns | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/patterns.log |
| spec | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/spec.log |
| catching | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify-WXe9/catching.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 86433764: clean
- review round 2 at c43d04f0: clean
- review round 3 at 7f3ae9f0: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-683.md
