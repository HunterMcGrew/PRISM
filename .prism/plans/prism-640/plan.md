---
title: Add a Winston fit review of the spec before the plan stage
ticket: PRISM-640
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3, T4
Group 4: T5
Group 5: T7

### T1: Refuse a plan whose spec has no passing fit review in `auto-approve.mjs`

- files: scripts/ai-skills/hooks/plan/auto-approve.mjs, scripts/ai-skills/plan-auto-approve.test.ts, scripts/ai-skills/__fixtures__/auto-approve/blocking-then-resolved/spec.md, scripts/ai-skills/__fixtures__/auto-approve/clean/spec.md, scripts/ai-skills/__fixtures__/auto-approve/contract-path/spec.md, scripts/ai-skills/__fixtures__/auto-approve/dependency-file/spec.md, scripts/ai-skills/__fixtures__/auto-approve/one-round/spec.md, scripts/ai-skills/__fixtures__/auto-approve/outside-affected-systems/spec.md, scripts/ai-skills/__fixtures__/auto-approve/round-2-blocking/spec.md, scripts/ai-skills/__fixtures__/auto-approve/thirteen-tasks/spec.md
- proof: grep -q '"fit review"' scripts/ai-skills/hooks/plan/auto-approve.mjs && grep -q "proceed by person" scripts/ai-skills/plan-auto-approve.test.ts && grep -q "## Fit review" scripts/ai-skills/__fixtures__/auto-approve/clean/spec.md && pnpm exec tsx --test scripts/ai-skills/plan-auto-approve.test.ts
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
- proof: grep -q "proceed by person" .ai-skills/skills/prism-architect/shared.md && grep -q "intent-level" .ai-skills/skills/prism-architect/shared.md && grep -q "Affected systems" .ai-skills/skills/prism-architect/shared.md && grep -qi "spec" .ai-skills/skills/prism-architect/frontmatter.yml && grep -q "Dispatched" .ai-skills/skills/prism-architect/shared.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts scripts/ai-skills/persona-voice.test.ts scripts/ai-skills/discovery-metadata.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

Winston returns the exact line for the session to record, `round <n>: <verdict>`, with an `intent-level` sub-bullet when the fix would change `intent.md` (spec REQ-3's narrower test), and he still writes no file.
Startup routes architect docs by the spec's Affected systems paths in a spec review; the existing Dispatched case and its wider intent-level definition stay as they are for every other stage.

### T4: Map the `fit review` failure in `prism-plan`

- files: .ai-skills/skills/prism-plan/shared.md, .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md
- proof: grep -q "\`fit review\`" .ai-skills/skills/prism-plan/shared.md && grep -q "proceed by person" .ai-skills/skills/prism-plan/shared.md && grep -q "\`intent\`: it goes to the person" .ai-skills/skills/prism-plan/shared.md && grep -q "\`stop paths\`" .ai-skills/skills/prism-plan/shared.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-plan").totalLines <= 120 ? 0 : 1)' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The re-plan trigger is `plan.md` already existing while `## Fit review` holds a round before the passing one, and it reuses the Re-plan section (Decisions).

### T5: Add the fit-review stage, resume row, and round-3 stop to the workflow rule

- files: .prism/rules/workflow.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, AGENTS.md
- proof: pnpm exec tsx --test scripts/ai-skills/rule-budget.test.ts scripts/ai-skills/one-review.test.ts scripts/ai-skills/agents-md-budget.test.ts && node -e 'const l=require("fs").readFileSync(".prism/rules/workflow.md","utf8").split("\n");const i=p=>l.findIndex(x=>x.startsWith(p));const s=i("| standard or epic, no `spec.md` |"),f=l.findIndex(x=>x.startsWith("|")&&/fit review/i.test(x)),p=i("| standard, no `plan.md` |");const ok=s>0&&f>s&&p>f&&!/small/.test(l[f])&&/epic child/.test(l[f])&&l.some(x=>x.includes("spec → fit review → plan"))&&l.some(x=>x.includes("proceed by person"))&&i("| intent draft |")>0&&i("| small or standard, no PR |")>0;process.exit(ok?0:1)' && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The always-on rules hold 4,931 of 5,000 words, so the stage name, the row (dispatch below round 3 with no `intent-level` sub-bullet, else ask the person, whose go-ahead is `proceed by person`), and the Advancing stop fit in that room or the same edit trims workflow.md wording.
The row matches only a standard or epic-child folder whose `plan.md` is missing or unapproved, so an approved in-flight plan and every small folder skip it.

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

## Decisions

- **A person's go-ahead is recorded as `round <n>: proceed by person` (`prism-architect`, 2026-12-06).** The intent sends a review still failing after round 3 to the person but doesn't say how their answer clears the gate. A bare `proceed` passes only through round 3, and `proceed by person` passes at any round, so an automatic round 4 a fresh session started on its own can never pass. The resume row dispatches a round only below round 3. A bare `proceed` with a person sub-bullet lost because the gate can't tell it from that automatic round, and a ruling in `intent.md` lost because a ruling on the spec's approach is not intent-level by this intent's own test. The spec was revised for it, and the PR body lists it.
- **An intent-level verdict in round 1 or 2 is recorded as an `intent-level` sub-bullet under its round line.** The line alone can't tell a fresh session that the verdict needs the person, so the row would start a revision the spec can't make. The session reads the sub-bullet before dispatching, and the gate never parses it, because the line under it already fails. A fifth verdict word lost because it adds a word to Winston's three-verdict set for a case the sub-bullet covers.
- **A spec revised after `plan.md` exists sends the plan through a re-plan (`prism-architect`, 2026-12-06).** It reaches only folders in flight when this ships. The trigger is any round before the passing one, and the plan stage reuses its Re-plan section. Deleting the draft `plan.md` lost because it throws away the challenge history.
- **One PR, no stack.** The gate without the skill text and the resume row would refuse every in-flight plan with no stage to clear it, and the skill text without the gate changes nothing, so no part stands alone. Most of the changed files are generated copies of a few sources. The PR body lists the call so Hunter can veto it.
- **This ticket's own spec gets no fit review.** The review and its gate don't exist until this merges, and `prism-architect` already ruled on the spec's one open design question.

## Verification

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
