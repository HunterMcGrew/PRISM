---
title: Review and spec on Opus, and fix the live findings from the blind review test
ticket: https://github.com/HunterMcGrew/PRISM/issues/583
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-28
---

> Closed: 2026-11-28

## Tasks

Group 1: T1
Group 2: T2, T3, T4, T5
Group 3: T6
Group 4: T7, T8
Group 5: T9, T10, T11
Group 6: T12
Then T13, which depends on every other task.
Re-plan, with T1-T12 done: Group 1: T14, then T13.

### T1: Map prism-review, prism-spec, and prism-intent to opus and pin the map

- files: scripts/ai-skills/claude-agent-def.test.ts, scripts/ai-skills/generate-skills.ts
- proof: pnpm -s exec tsx --test scripts/ai-skills/claude-agent-def.test.ts
- proof fails on main: yes
- depends on: none
- behavior change: the file header comment that lists the per-skill model defaults is rewritten to name review, spec, and intent on opus, so a test-file line is removed and replaced.

Write the test first per spec Requirement 3: map assertions for the three new `opus` entries (the positive control for AC-2), and a `buildClaudeAgentMarkdown` render test asserting `sonnet` for `prism-challenge`, `prism-docs`, and `prism-verify`; read no generated `.claude/agents/` file here, because the mirrors regenerate in T13.
The JSDoc above `CLAUDE_AGENT_MODEL_DEFAULTS` gives one reason per entry (review is the last gate before the PR, spec sets the Affected systems globs every later stage is bound by, intent sets the scope every later stage builds against); no resolver change.

### T2: Give prism-challenge prism-plan's carry test and its stop-path route

- files: .ai-skills/skills/prism-challenge/shared.md
- proof: ! grep -n "sends to a person" .ai-skills/skills/prism-challenge/shared.md && grep -n "already ruled on" .ai-skills/skills/prism-challenge/shared.md && grep -n "prism-spec" .ai-skills/skills/prism-challenge/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Replace the `carried` bullet's last sentence with "A finding already ruled on, by `prism-architect` without going to the person or by the person, is not major", so neither ruling re-enters the major-finding route, and in the Plan round paragraph say the brief also says whether the ruling went to the person; rewrite the non-blocking sentence so an intent-named stop path goes to `prism-spec` for an exact Affected systems line and one the intent doesn't name goes to the person.
Every change is a rewrite in place with no new physical line and no new citation, because the skill's loaded-line headroom is unchecked.

### T3: Let prism-plan's challenge brief carry the ruling and whether it reached the person

- files: .ai-skills/skills/prism-plan/shared.md
- proof: grep -n "went to the person" .ai-skills/skills/prism-plan/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Rewrite only the dispatch sentence ("with the folder and the round number and nothing else"): the brief holds the folder and the round number, plus, on a round after an architect ruling, the ruling and whether it went to the person, so the challenger can apply T2's test and the read stays cold otherwise.
The skill loads 114 of 120 lines, so the edit replaces text inside the existing line and adds no line or citation.

### T4: Give prism-implement one flat-plan AC outcome and a folder-plan bug home

- files: .ai-skills/skills/prism-implement/shared.md
- proof: grep -nE "root cause.*## Decisions" .ai-skills/skills/prism-implement/shared.md && test -z "$(grep -n 'Debugged Issues' .ai-skills/skills/prism-implement/shared.md | grep -v 'flat plan')" && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

In the "Scope the intent didn't name" bullet, scope "A default that would change an acceptance criterion is built too" to a plan folder and send a flat plan to the AC Adjustment bullet (built only after the person accepts); in the Startup folder-plan bullet, write "on a plan folder, a bug root cause confirmed mid-ticket is recorded as a `## Decisions` entry, by the session, from the build report's paragraph" (on a small ticket, from the closing summary, per the open Decision below), reword that bullet's "no section for a root cause" clause to match, and never call it a scope change.
Both other `## Debugged Issues` lines, the "Resolve the plan" bullet's open-entry list and the bug-ticket bullet, must say "flat plan" on the same physical line, since AC-12 and the proof grep every remaining hit; rewrite in place, adding no line.

### T5: Send prism-handoff's folder-plan bug flush to Decisions

- files: .ai-skills/skills/prism-handoff/shared.md
- proof: grep -n "Debugged Issues" .ai-skills/skills/prism-handoff/shared.md | grep -q "flat plan" && grep -n "Decisions" .ai-skills/skills/prism-handoff/shared.md && pnpm -s exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: none

Rewrite the flush bullet in place: an open bug with a root cause goes under `## Debugged Issues` on a flat plan, and on a plan folder a bug root cause confirmed mid-ticket is recorded as a `## Decisions` entry (not called a scope change), and an unrecorded review finding keeps `## Review Issues` on a flat plan only.

### T6: Route an architect-question blocked report through Scope changes in workflow.md

- files: .prism/rules/workflow.md
- proof: grep -n "architect question" .prism/rules/workflow.md && pnpm -s exec tsx --test scripts/ai-skills/rule-budget.test.ts
- proof fails on main: yes
- depends on: none

Add one sentence to the Build report `blocked` bullet (a `blocked` naming an architect question goes through Scope changes and the session re-dispatches with the verdict, outside the 2) and narrow Advancing's "a `blocked` report" to an environment `blocked` that outlasts its re-dispatches; rule first, reason after, per `.prism/architect/guides/writing-a-rule.md`.
About 298 always-on words remain, so spend at most two sentences' worth, and keep "the run stops only at" so the AGENTS.md lead-rule window and its test still read it.

### T7: Give ticket-workflows.md's two Debugged Issues steps a folder-plan branch, and widen plan-authoring.md's Decisions cell

- files: .prism/architect/_toolkit/ticket-workflows.md, .prism/architect/_toolkit/plan-authoring.md
- proof: test -z "$(grep -n 'Debugged Issues' .prism/architect/_toolkit/ticket-workflows.md | grep -v 'flat plan')" && grep -n "## Decisions" .prism/architect/_toolkit/ticket-workflows.md && grep -n "bug root causes confirmed mid-ticket" .prism/architect/_toolkit/plan-authoring.md
- proof fails on main: yes
- depends on: none

Edit ticket-workflows.md's Bug workflow step 2 and Bug Report Lifecycle step 4 only (flat plan keeps `## Debugged Issues`; on a plan folder a bug root cause confirmed mid-ticket is recorded as a `## Decisions` entry; a bug ticket's root cause stays in the intent's Problem), and change only plan-authoring.md's Plan Section Ownership `## Decisions` cell to "on a folder plan, scope changes, open questions, and bug root causes confirmed mid-ticket only; a routine implementation choice is a commit" (spec Requirement 13).
Each claim must match `prism-implement` after T4, since a diverged architect-doc claim is Major; the same row's "Written by" cell adds the session, which records the root cause from a build report.

### T8: Separate Codex's summary-only case from the paths-list miss in spec-editing.md

- files: .prism/architect/_toolkit/spec-editing.md
- proof: ! grep -n "Codex.*manifest.json" .prism/architect/_toolkit/spec-editing.md && grep -n "Codex" .prism/architect/_toolkit/spec-editing.md | grep -q "unless a skill cites" && grep -n "manifest.json" .prism/architect/_toolkit/spec-editing.md | grep -q "path-tier rules"
- proof fails on main: yes
- depends on: none

Put the list-miss sentence (hosts that load path-tier rules, such as `.prism/architect/manifest.json`) before the Codex sentence (every spec path gets only the summary unless a skill cites the full rule), because the proof reads the physical line and the paragraph is one line.
Check the `paths:` list in `.prism/rules/writing-voice.md` against the doc's quoted list while editing, per `.prism/rules/architect-doc-verification.md`.

### T9: Fix the commit-gate row's small-branch remedy in troubleshooting.md

- files: docs/troubleshooting.md
- proof: grep -n "^| Commit gate" docs/troubleshooting.md | grep -q '`rm`' && grep -n "^| Commit gate" docs/troubleshooting.md | grep -q "plan:"
- proof fails on main: yes
- depends on: none

On a small branch a removed test line gets the size remedy (go on as a standard ticket), and the outgrowing step adds: commit the intent, `rm` the small `plan.md`, and commit the deletion through `commit.mjs` as a `plan:` commit, matching `.prism/architect/_toolkit/plan-chain-scripts.md` (Outgrowing) and `.prism/architect/_toolkit/hook-runtime.md` (Commit gate).
Set the frontmatter `last_updated` to 2026-11-28.

### T10: Name both effects of an empty testGlobs list in parameterization.md

- files: docs/parameterization.md
- proof: grep -n "testGlobs" docs/parameterization.md | grep -q "every test file"
- proof fails on main: yes
- depends on: none

The empty-list sentence says the weakened-test check turns off and every test file counts as product lines toward a small ticket's limits; set `last_updated` to 2026-11-28.

### T11: Drop the Codex auto-load claim from compatibility.md

- files: docs/ai-skills/compatibility.md
- proof: ! grep -n "auto-load mechanism surfaces" docs/ai-skills/compatibility.md
- proof fails on main: yes
- depends on: none

Replace the clause at line 46 with a reason the repo supports (the mirrors give Codex sessions the same `.prism/` content at a stable path that `AGENTS.md` and the skills cite) and claim no Codex loading behavior; leave line 25's tool overview and `.ai-skills/docs/compatibility.md` alone. Set `last_updated` to 2026-11-28.

### T12: Add the Opus line to the 1.0.0 changelog

- files: CHANGELOG.md
- proof: grep -n "prism-intent" CHANGELOG.md | grep -q "Opus"
- proof fails on main: yes
- depends on: none

One bullet beside the existing "`prism-implement` runs on the session's model." line, naming `prism-review`, `prism-spec`, and `prism-intent` on Opus.

### T13: Regenerate every mirror and run the full check

- files: .claude/agents/prism-review.md, .claude/agents/prism-spec.md, .claude/agents/prism-intent.md, .claude/agents/prism-challenge.md, .claude/agents/prism-implement.md, .codex/agents/prism-challenge.toml, .codex/agents/prism-implement.toml, .claude/skills/prism-challenge/SKILL.md, .claude/skills/prism-plan/SKILL.md, .claude/skills/prism-implement/SKILL.md, .claude/skills/prism-handoff/SKILL.md, .cursor/skills/prism-challenge/SKILL.md, .cursor/skills/prism-plan/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .cursor/skills/prism-handoff/SKILL.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, AGENTS.md, .claude/architect/_toolkit/spec-editing.md, .codex/architect/_toolkit/spec-editing.md, .cursor/architect/_toolkit/spec-editing.md, templates/install/.prism/architect/_toolkit/spec-editing.md, .claude/architect/_toolkit/ticket-workflows.md, .codex/architect/_toolkit/ticket-workflows.md, .cursor/architect/_toolkit/ticket-workflows.md, .claude/architect/_toolkit/plan-authoring.md, .codex/architect/_toolkit/plan-authoring.md, .cursor/architect/_toolkit/plan-authoring.md
- proof: pnpm prism:check && pnpm run prism:test && test "$(for r in review spec intent architect implement challenge docs verify; do grep -m1 '^model:' .claude/agents/prism-$r.md; done | tr '\n' ' ')" = "model: opus model: opus model: opus model: opus model: inherit model: sonnet model: sonnet model: sonnet "
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11, T12, T14
- amended: templates/install/.prism/architect/_toolkit/ticket-workflows.md: dropped from files, because `.ai-skills/definitions/seed-curation.json` marks the twin curated and the build never rewrites it; T14 hand-edits it
- amended: templates/install/.prism/architect/_toolkit/plan-authoring.md: dropped from files for the same reason; T14 hand-edits it

Run `pnpm prism:build` once every source task has landed, then commit only the regenerated paths; `commit.mjs` refuses an unchanged path, so leave out any listed mirror the build didn't change and name it in the report.
Diff every `.claude/agents/*.md` frontmatter against the base: only review, spec, and intent change model, which is AC-1's other half.

### T14: Hand-edit the two curated install twins to T7's bug-home text

- files: templates/install/.prism/architect/_toolkit/ticket-workflows.md, templates/install/.prism/architect/_toolkit/plan-authoring.md
- proof: test -z "$(grep -n 'Debugged Issues' templates/install/.prism/architect/_toolkit/ticket-workflows.md | grep -v 'flat plan')" && grep -n "## Decisions" templates/install/.prism/architect/_toolkit/ticket-workflows.md && grep -n "bug root causes confirmed mid-ticket" templates/install/.prism/architect/_toolkit/plan-authoring.md | grep -q "the session"
- proof fails on main: yes
- depends on: T7

Copy T7's wording from `.prism/architect/_toolkit/ticket-workflows.md` (Bug step 2, Lifecycle step 4) and `.prism/architect/_toolkit/plan-authoring.md` (the whole `## Decisions` row, its "Written by" cell included) into the twins' matching lines only (twin lines 55, 148, and 37); every other difference in a curated twin is deliberate, so leave it.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 3
  - plan (blocking, major): the `prism-intent` Opus scope change contradicts approved AC-1, whose Evidence lists the roles and says "any other role changed" is UNMET, and the Decision records no `prism-architect` fit verdict.
  - T7 (blocking, major): `plan-authoring.md` scopes a folder plan's `## Decisions` to "scope changes and open questions only", so a confirmed bug root cause there diverges from it, and T7, T4, and T5 tell builders to match it; the spec's "needs no edit" is unverified.
  - T4 (blocking): `prism-implement/shared.md` line 31 (Resolve the plan) holds an unscoped `## Debugged Issues` hit that no task names, so AC-12's "every remaining hit is flat-plan scoped" fails and T4's proof can't detect it.
  - T2 (non-blocking): "ruling did not go to the person" leaves a person-ruled finding major, so a re-raised finding loops back to the person.
  - T8 (non-blocking): the proof passes by reordering sentences alone, not by separating the two cases.
  - T4 (non-blocking): the proof never checks the AC-5 flat-plan rewrite.
  - plan (non-blocking): the write gate stopped me running `bundles.mjs`, and I did not re-count the always-on rule words, so both are unverified.

round 2: resolved 3
  - plan (non-blocking): the `prism-intent` Decision gives no `**Default path (used until resolved):**` clause, and `intent.md`'s AC-1 Evidence still lists seven files, so the review must read the Decision's Proposed text when it grades AC-1.
  - T4 (non-blocking): the Startup folder-plan bullet (line 22) still says a folder plan has "no section for a root cause" and lists recording one as flat-plan-only, which the new `## Decisions` clause must reword to avoid contradicting it.
  - T6 (non-blocking): an architect-question `blocked` re-dispatch is uncapped and the Limits sentence "a stage runs at most 3 rounds" doesn't say whether it counts.
  - T7 (non-blocking): the `## Decisions` row's "Written by" cell omits the session that records a mid-ticket bug root cause.
  - plan (non-blocking): the write gate again blocked `bundles.mjs` and the rule-budget test; a hand count of the `load: always` rules gave about 4,720 to 4,774 words, so the 4,702 figure and the 5,000 cap hold, but bundles stays unrun.

round 3: clean
  - plan (non-blocking): the Mirrors part of spec.md's Design still says the `templates/install` ticket-workflows twin "is a generated mirror too and gets no hand edit", but `seed-curation.json` lists it and the plan-authoring twin as `curated`, so T14's hand edit is right and the spec sentence is stale; a one-line `## Decisions` entry would keep a reviewer from reading T14 as a deviation.
  - T14 (non-blocking): the proof greps the twin's `## Decisions` and "bug root causes confirmed mid-ticket" strings but not the plan-authoring "Written by" cell, where T7 added the session, so the copy of that cell is human-checked.
  - plan (non-blocking): the write gate stopped `bundles.mjs` a third time; I checked the parse by hand instead (`amended` values read `<path>: <why>`, T14 and T13 claim disjoint files, T14 depends on T7, T13 on T14, no cycle), so bundles stays unrun.

round 4: clean
  - plan (non-blocking): commits 684723a8 and 23e14c10 reworded `spec.md` and `intent.md` after approval (section-sign citations to plain section names, no change of meaning), and the workflow rule re-approves an approved file's edits unless they only record the person's own ruling, so the person should see that the intent edit changed no criterion.
  - plan (non-blocking): the frontmatter still reads `approved_by: auto` from before T14 and the T13 `amended` lines, so `auto-approve.mjs --check` has to run on the final plan, as the Re-plan step says.
  - T14 (non-blocking): the proof still doesn't grep the `## Decisions` row's "Written by" cell, where T7 added the session, so a twin copy that skips it passes; adding `grep -n "the session" templates/install/.prism/architect/_toolkit/plan-authoring.md` closes it.
  - plan (non-blocking): the read gate on routed paths stopped `bundles.mjs` a fourth time, so bundles stays unrun; I checked the file lists by hand, and every path `git status` shows modified is in T13's `files` and inside an Affected systems glob, with the two curated twins left to T14.

## Decisions

- **Accepted AC adjustment: `prism-intent` runs on Opus too.** Hunter's model-tier call on 2026-11-28, the same one that put spec on Opus, sets intent at Opus minimum, and the generated `.claude/agents/prism-intent.md` read `sonnet`. It changes two acceptance criteria, so it was built as a proposal, and Hunter accepted the Proposed AC-1 and AC-2 below on 2026-11-28 ("Accept"). They replace the intent's AC-1 and AC-2 for grading. Leaving intent on `sonnet` lost because the ticket exists to fix model defaults before the 1.0.0 publish. prism-architect verdict: proceed with changes; intent-level, local, not blocking (one map line, one generated file, one changelog clause, no later part).
  - AC-1 Original: review and spec on Opus, architect on Opus, implement inherits, challenge, docs, and verify on Sonnet, with seven files in its Evidence. Proposed: adds `prism-intent` on Opus, and its Evidence reads eight files, `.claude/agents/prism-{review,spec,intent,architect,implement,challenge,docs,verify}.md` → `opus`, `opus`, `opus`, `opus`, `inherit`, `sonnet`, `sonnet`, `sonnet`.
  - AC-2 Original: the suite pins the review and spec entries to Opus. Proposed: it also pins `prism-intent` to Opus.
  - → no promotion needed (the map and the reason for each entry live in the `CLAUDE_AGENT_MODEL_DEFAULTS` comment in `scripts/ai-skills/generate-skills.ts`, pinned by `claude-agent-def.test.ts`, and the 1.0.0 entry in `CHANGELOG.md` names the change)
- **`plan-authoring.md`'s Decisions cell names mid-ticket bug root causes.** A confirmed root cause for an in-scope bug is neither a scope change nor an open question, so the cell is false once the four bug-home places change, and a diverged architect-doc claim is Major. Calling the root cause a scope change to fit the old cell lost, because it misnames it and the cell exists to keep routine choices out. prism-architect verdict: proceed with changes; not intent-level (a doc the change makes false), not blocking. `prism-spec` added the doc and its four mirrors to Affected systems (c1685417), and T7 carries the edit.
  - → promoted to `.prism/architect/_toolkit/plan-authoring.md`
- **OPEN — follow-up, not this ticket: the post-compact note drops mid-ticket bug root causes.** `.prism/architect/_toolkit/hook-runtime.md` (Compaction arms) and `scripts/ai-skills/hooks/compact-handoff.mjs` tell a folder plan to record only scope changes and open questions after a compaction. They sit outside the intent's four named places. **Default path (used until resolved):** a follow-up PR off `main` after this merges, per `.prism/rules/followup-scope.md`, listed in this PR body.
  - → no promotion needed (an open follow-up for a PR off `main`, listed in this PR body; `hook-runtime.md` and `compact-handoff.mjs` stay as written until that PR resolves it)
- **T4's proof doesn't check the AC-5 flat-plan rewrite.** The AC-change clause shares one physical line with existing "plan folder" text, so no grep separates main from the branch; AC-5 is human-graded by the review instead.
  - → no promotion needed (a limit of this plan's own proof; review rounds 1 and 2 graded AC-5 by reading)
- **An architect-question `blocked` re-dispatch gets no cap of its own in T6.** Each one carries a new verdict, so it can't repeat on the same question, and adding a cap or a Limits clause spends always-on words the intent asked to keep for the route itself. Counting it toward the 2 environment re-dispatches lost because AC-6 says it doesn't count.
  - → promoted to `.prism/rules/workflow.md`
- **The install twins of `ticket-workflows.md` and `plan-authoring.md` take a hand edit (T14).** `.ai-skills/definitions/seed-curation.json` marks both `curated`, so `pnpm prism:build` never rewrites them, and the spec's Mirrors paragraph calling the `ticket-workflows.md` twin "a generated mirror" is wrong on that point. Leaving the twins stale lost, because consumers install them and AC-12 would hold only in PRISM's own tree.
  - → no promotion needed (the Curated seed twins section of `.prism/architect/_toolkit/install-layout.md` already says the build never rewrites a curated file)
- **The 1.0.0 changelog names the three roles moving to Opus.** 1.0.0 is unpublished and consumers read its entry to learn what changed, so one line follows from the outcome. A separate release note lost because the entry is where the existing model line already sits.
  - → no promotion needed (the `CHANGELOG.md` line is the record)
- **OPEN — TBD, needs Hunter input.** A small ticket has no `## Debugged Issues` and its builder never edits `plan.md`, so the intent's folder-plan bug home doesn't say who writes a mid-ticket root cause there. **Default path (used until resolved):** `prism-implement` names it in its closing summary and the session records it as a `## Decisions` entry, the same route a standard build's report paragraph takes.
  - → no promotion needed (open until Hunter rules; the default path is built in the small-ticket bullet of `.ai-skills/skills/prism-implement/shared.md` and stays until then)

## Verification

verdict: done
base: 44276593
head: abdda479

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.bvrcznGZ7s/typecheck.log |
| test | pass | /tmp/tmp.bvrcznGZ7s/test.log |
| lint | pass | /tmp/tmp.bvrcznGZ7s/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.bvrcznGZ7s/build.log |
| spec | pass | /tmp/tmp.bvrcznGZ7s/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at b1cc52e8: clean, 1 decision
- review round 2 at abdda479: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-583.md
