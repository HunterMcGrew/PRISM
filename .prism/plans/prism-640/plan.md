---
title: Add a Winston fit review of the spec before the plan stage
ticket: PRISM-640
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3, T4
Group 4: T5
Group 5: T7

### T1: Refuse a plan whose spec has no passing fit review in `auto-approve.mjs`

- files: scripts/ai-skills/hooks/plan/auto-approve.mjs, scripts/ai-skills/plan-auto-approve.test.ts, scripts/ai-skills/__fixtures__/auto-approve/blocking-then-resolved/spec.md, scripts/ai-skills/__fixtures__/auto-approve/clean/spec.md, scripts/ai-skills/__fixtures__/auto-approve/contract-path/spec.md, scripts/ai-skills/__fixtures__/auto-approve/dependency-file/spec.md, scripts/ai-skills/__fixtures__/auto-approve/one-round/spec.md, scripts/ai-skills/__fixtures__/auto-approve/outside-affected-systems/spec.md, scripts/ai-skills/__fixtures__/auto-approve/round-2-blocking/spec.md, scripts/ai-skills/__fixtures__/auto-approve/thirteen-tasks/spec.md
- proof: grep -q '"fit review"' scripts/ai-skills/hooks/plan/auto-approve.mjs && grep -q "proceed by person" scripts/ai-skills/plan-auto-approve.test.ts && grep -q "## Fit review" scripts/ai-skills/__fixtures__/auto-approve/clean/spec.md && pnpm exec tsx --test scripts/ai-skills/plan-auto-approve.test.ts scripts/ai-skills/plan-approve.test.ts
- proof fails on main: yes
- depends on: none
- behavior change: tests that write `spec.md` inline gain a passing `## Fit review` line, and tests that assert the full failure list or an exact message gain the `fit review` failure, because every standard plan now needs a passing fit review

Write the AC-1 to AC-4 and AC-9 tests first, plus a repeated round, an unreadable `round` line, a bare `proceed` at round 4 refused, and `proceed by person` passing at round 4 and below 3; AC-1's fixture passes every other condition.
Every fixture spec gains `## Fit review` with `round 1: proceed`, so each existing test keeps isolating its own condition; the reader stays private, so `auto-approve.d.mts` doesn't change.

### T2: Add `## Options considered` to the spec template and the search step to `prism-spec`

- files: .prism/templates/spec.md, .claude/templates/spec.md, .codex/templates/spec.md, .cursor/templates/spec.md, templates/install/.prism/templates/spec.md, scripts/ai-skills/plan-templates.test.ts, .ai-skills/skills/prism-spec/shared.md, .claude/skills/prism-spec/SKILL.md, .cursor/skills/prism-spec/SKILL.md, .claude/agents/prism-spec.md, .codex/agents/prism-spec.toml
- proof: grep -q "^## Options considered" .prism/templates/spec.md && grep -q '"Options considered"' scripts/ai-skills/plan-templates.test.ts && grep -q "Options considered" .ai-skills/skills/prism-spec/shared.md && grep -q "Fit review" .ai-skills/skills/prism-spec/shared.md && pnpm exec tsx --test scripts/ai-skills/plan-templates.test.ts scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-spec").totalLines <= 120 ? 0 : 1)' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

`prism-spec` loads 120 lines today, the cap, so the search step, the options bullet, the revision line that leaves `## Fit review` as it is, and the template heading come with cuts in the same files; no allowlist entry.
Add the heading to the pinned list as its own new line between "Requirements" and "Design", so no existing test line is removed.

### T3: Give `prism-architect` the spec review

- files: .ai-skills/skills/prism-architect/shared.md, .ai-skills/skills/prism-architect/frontmatter.yml, .claude/skills/prism-architect/SKILL.md, .cursor/skills/prism-architect/SKILL.md, .claude/agents/prism-architect.md, .codex/agents/prism-architect.toml
- proof: grep -q "spec review" .ai-skills/skills/prism-architect/shared.md && grep -q "proceed by person" .ai-skills/skills/prism-architect/shared.md && grep -q "round 3" .ai-skills/skills/prism-architect/shared.md && grep -q "spec review" .ai-skills/skills/prism-architect/frontmatter.yml && grep -q "Dispatched" .ai-skills/skills/prism-architect/shared.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts scripts/ai-skills/persona-voice.test.ts scripts/ai-skills/discovery-metadata.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

Call it the "spec review" in both files, and name the four questions and the round-3 limit there; Winston returns the exact line for the session to record, `round <n>: <verdict>`, with an `intent-level` sub-bullet when the fix would change `intent.md` (spec REQ-3's narrower test), and he still writes no file.
Startup routes architect docs by the spec's Affected systems paths in a spec review; the existing Dispatched case and its wider intent-level definition stay as they are for every other stage.

### T4: Map the `fit review` failure in `prism-plan`

- files: .ai-skills/skills/prism-plan/shared.md, .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md
- proof: grep -q "\`fit review\`" .ai-skills/skills/prism-plan/shared.md && grep -q "proceed by person" .ai-skills/skills/prism-plan/shared.md && grep -q "\`intent\`: it goes to the person" .ai-skills/skills/prism-plan/shared.md && grep -q "\`stop paths\`" .ai-skills/skills/prism-plan/shared.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-plan").totalLines <= 120 ? 0 : 1)' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The re-plan trigger is `plan.md` already existing while `## Fit review` holds a round before the passing one, and it reuses the Re-plan section (Decisions).
The `fit review` mapping dispatches the review directly, not through the resume table, because the row skips an approved plan and `--check` after a task change runs on one; the skill loads 117 of 120 lines, so cut to fit.

### T5: Add the fit-review stage, resume row, and round-3 stop to the workflow rule

- files: .prism/rules/workflow.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, AGENTS.md
- proof: pnpm exec tsx --test scripts/ai-skills/rule-budget.test.ts scripts/ai-skills/one-review.test.ts scripts/ai-skills/agents-md-budget.test.ts && node -e 'const l=require("fs").readFileSync(".prism/rules/workflow.md","utf8").split("\n");const i=p=>l.findIndex(x=>x.startsWith(p));const s=i("| standard or epic, no `spec.md` |"),f=l.findIndex(x=>x.startsWith("|")&&/fit review/i.test(x)),p=i("| standard, no `plan.md` |"),a=l.find(x=>x.startsWith("**Advancing.**"))||"";const r=l[f]||"";const ok=s>0&&f>s&&p>f&&!/small/.test(r)&&/epic child/.test(r)&&/missing or unapproved/.test(r)&&r.includes("intent-level")&&r.includes("proceed by person")&&r.includes("plan: record fit review")&&/revis/.test(r)&&i("- **Standard:** intent → design when needed → spec → fit review → plan → challenge twice → implement → verify → review → PR → retro.")>=0&&/fit review/i.test(a)&&/round 3/.test(a)&&i("| intent draft |")>0&&i("| small or standard, no PR |")>0&&i("| standard, a task with no commit naming it |")>0;process.exit(ok?0:1)' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The always-on rules hold 4,931 of 5,000 words, and the stage name, the row, and the Advancing stop need more than that room, so plan the trim of other workflow.md wording in the same edit.
Measure with `measureAlwaysOnRules` before writing; the row follows the spec's REQ-6 order, keys revise-versus-next-round on `spec.md`'s last commit subject, and matches only a standard or epic-child folder whose `plan.md` is missing or unapproved.

### T6: Document the `fit review` condition in the plan-chain scripts doc

- files: .prism/architect/_toolkit/plan-chain-scripts.md, .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
- proof: grep -q "## Fit review" .prism/architect/_toolkit/plan-chain-scripts.md && grep -q "proceed by person" .prism/architect/_toolkit/plan-chain-scripts.md && grep -q "## Fit review" templates/install/.prism/architect/_toolkit/plan-chain-scripts.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T1

Check every new claim against the landed `auto-approve.mjs`, per `.prism/rules/architect-doc-verification.md`: the Auto-approval list, the Templates paragraph's spec headings, and the round-3 limit on a bare `proceed`.

### T7: Name the fit review in the human workflow and persona docs

- files: docs/workflow.md, docs/personas.md
- proof: grep -qi "fit review" docs/workflow.md && grep -qi "fit review" docs/personas.md
- proof fails on main: yes
- depends on: none

Set each page's `last_updated` per the docs convention.

## Challenge

round 1: blocking 1
  - T5 (blocking): the proof pins only `spec → fit review → plan` in the Standard stage line, and checks the new row for just `fit review`, `epic child`, and no `small`, so dropping the line's unchanged stages or the row's "missing or unapproved" clause, or the Advancing round-3 stop, still exits 0; pin the full reworded Standard line and the Advancing stop
  - T4 (non-blocking): the `fit review` mapping says to run the review from the resume table, but that row matches only a missing or unapproved plan, so an approved plan hit by `--check` after a task change has no row; this ticket's own plan hits it after T1 lands, because its spec gets no `## Fit review` line, so say how the review is dispatched there or record a line for this spec
  - T5 (non-blocking): after a recorded `proceed with changes`, a fresh session cannot tell whether `prism-spec` already revised, so it would spend the next round on an unrevised spec; key the row on whether the last commit touching `spec.md` is `plan: record fit review`
  - T3 (non-blocking): the proof's `intent-level`, `Dispatched`, `Affected systems`, and `spec` greps already match on main, so only `proceed by person` can fail, and nothing pins the four questions or the 3-round limit
  - T2, T3, T4, T5, T6 (non-blocking): each proof runs `scripts/ai-skills/build.ts --check`, which fails on a sibling group's source edit that is not built yet when groups run in parallel; run the drift check once per head in the verify stage, as the prism-635 plan decided
  - plan (non-blocking): AC-5's small-plan tests (`scripts/ai-skills/plan-approve.test.ts`) and AC-10's `pnpm prism:check` run in no task proof, so they rest on the verify stage
  - T5 (non-blocking): the always-on rules hold 4,931 of 5,000 words and the stage name, row, and Advancing stop likely need more than the 69 spare, so plan the trim of `.prism/rules/workflow.md` wording up front
  - plan (non-blocking): the One PR Decision carries no `prism-architect` verdict, though a stack cut is Winston's call on a PRISM run, and "no part stands alone" is arguable because the skill, row, and template text are inert without the gate
round 2: resolved 1
  - T2, T3, T4, T5 (non-blocking): the Decision that "the build runs one writer at a time" contradicts the Limits paragraph of .prism/rules/workflow.md (at most 3 subagents write at once) and the "parallel-safe bundles" header of scripts/ai-skills/hooks/plan/bundles.mjs; T1, T2, and group 3 have no `depends on` between them, so they build in one wave and a `build.ts --check` in one proof fails on a sibling's unbuilt source edit; drop the check from the task proofs as prism-635 did, or chain the groups with `depends on`
  - T2, T3 (non-blocking): T3's proof pins `spec review`, `proceed by person`, and `round 3` but not the four questions or the narrower intent-level definition (AC-7), and T2's proof pins `Options considered` and `Fit review` but not the search-before-designing step (AC-8)
  - T5 (non-blocking): the row proof pins `intent-level` and `plan: record fit review` but not that an `intent-level` line asks the person only while no revision has followed, so a row that sends every intent-level line to the person, the fit review's round 2 finding, still exits 0
  - T4 (non-blocking): the spec's Design still says to run the fit review "from the resume table" while the task says to dispatch it directly, and prism-plan loads 117 of 120 lines (measured with `measureSkillLoad`), so the mapping, the person's go-ahead, and the re-plan trigger need cuts the task does not mention; the `totalLines` check in the proof catches an overage
  - plan (non-blocking): AC-5's small-plan tests and AC-10's `pnpm prism:check` run in no task proof, so they rest on the verify stage (carried from round 1)

## Decisions

- **A person's go-ahead is recorded as `round <n>: proceed by person` (`prism-architect`, 2026-12-06).** The intent sends a review still failing after round 3 to the person but doesn't say how their answer clears the gate. A bare `proceed` passes only through round 3, and `proceed by person` passes at any round, so an automatic round 4 a fresh session started on its own can never pass. The resume row dispatches a round only below round 3. A bare `proceed` with a person sub-bullet lost because the gate can't tell it from that automatic round, and a ruling in `intent.md` lost because a ruling on the spec's approach is not intent-level by this intent's own test. The spec was revised for it, and the PR body lists it.
  - → promoted to .prism/architect/_toolkit/plan-chain-scripts.md
- **An intent-level verdict in round 1 or 2 is recorded as an `intent-level` sub-bullet under its round line.** The line alone can't tell a fresh session that the verdict needs the person, so the row would start a revision the spec can't make. The session reads the sub-bullet before dispatching, and the gate never parses it, because the line under it already fails. A fifth verdict word lost because it adds a word to Winston's three-verdict set for a case the sub-bullet covers.
  - → promoted to .prism/rules/workflow.md
- **A spec revised after `plan.md` exists sends the plan through a re-plan (`prism-architect`, 2026-12-06).** It reaches only folders in flight when this ships. The trigger is a round before the passing one and a `plan.md` first committed before the spec's last `plan: record fit review` commit, because a fresh ticket whose review took two rounds writes its plan after the pass and needs no re-plan. The plan stage reuses its Re-plan section. Deleting the draft `plan.md` lost because it throws away the challenge history.
  - → promoted to .ai-skills/skills/prism-plan/shared.md
- **One PR, no stack (`prism-architect`, 2026-12-06).** The gate, the skill text, the plan-stage mapping, the resume row, and the architect doc only work together: the gate alone strands in-flight plans, and the rest alone changes nothing. T2 has value alone but is one skill source and a template line, too small for its own review and retro. Most changed files are generated copies of about 12 sources. The PR body lists the call so Hunter can veto it.
  - → no promotion needed (a one-time cut for this ticket, listed in the PR body)
- **This ticket's own spec got the fit review by hand.** Once T1 lands, `--check` on this plan needs a passing line, so `prism-architect` reviewed the spec against the intent's four questions before the gate existed: three rounds, passing at round 3, recorded under `## Fit review` in `spec.md`.
  - → no promotion needed (a bootstrap that applied only before the gate existed)
- **Each task's proof runs the drift check.** This ticket's build runs one task at a time, a tighter limit than the workflow rule's three writers, so no sibling's unbuilt source edit can trip `build.ts --check`, and drift shows in the task that caused it. A build that runs groups in parallel drops the check from the proofs and leaves it to verify, as PRISM-635 did.
  - → no promotion needed (a build-scheduling choice for this ticket)
- **`prism-plan` dispatches a failed fit review directly.** The spec says to run it from the resume table, but the row skips an approved plan, and `--check` after a task change runs on one, so T4 sends the plan stage to `prism-architect` itself. It keeps the spec's outcome and changes only the route.
  - → promoted to .ai-skills/skills/prism-plan/shared.md
- **AC-5 and AC-10 are graded at verify.** The small-plan tests (`scripts/ai-skills/plan-approve.test.ts`) also run in T1's proof, and `pnpm prism:check` runs once on the committed head, because a task-level run would repeat the whole suite per task.
  - → no promotion needed (where this ticket grades two criteria)
- **`prism-plan` may edit `spec.md` to record a fit-review line.** Its opening said it never edits `spec.md`, which contradicts the plan stage recording the line itself when it dispatches a failed fit review (T4). The plan stage runs in the session, and the spec's Flow has the session record the line, so the sentence now carves out that one edit. Routing the line through `prism-spec` lost because that stage writes the spec's design, not Winston's verdict.
  - → promoted to .ai-skills/skills/prism-plan/shared.md
- **workflow.md's Advancing paragraph defers merge-bar detail to `.prism/rules/git-conventions.md`.** T5's additions fit the always-on rules under the 5,000-word ceiling only after trims, and the largest cut the inline-post and merge-bar sentences that the `Who merges` section of that rule, also always-on, already states. The PR body lists it so Hunter can keep the duplicate. Keeping both copies lost because the budget had no other 21 words to give without cutting meaning.
  - → promoted to .prism/rules/workflow.md
- **The prism-spec description names the options section, outside Affected systems.** Review round 2 found `.ai-skills/skills/prism-spec/frontmatter.yml` still listing only requirements, design, and globs after T2 added `## Options considered`, so a one-line edit (`T2 fix`) went to a file the spec never listed. It follows from the approved outcome, and leaving the description stale lost because it routes the stage.
  - → promoted to .ai-skills/skills/prism-spec/frontmatter.yml

## Verification

verdict: done
base: 9bc5cc95
head: 986e9c42

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.X0rZbaNpen/typecheck.log |
| test | pass | /tmp/tmp.X0rZbaNpen/test.log |
| lint | pass | /tmp/tmp.X0rZbaNpen/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.X0rZbaNpen/build.log |
| spec | pass | /tmp/tmp.X0rZbaNpen/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 1303e7f0: 0 critical, 2 major, 2 minor, 1 nit
- review round 2 at 8e638756: 0 critical, 2 major, 0 minor, 2 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-640.md
