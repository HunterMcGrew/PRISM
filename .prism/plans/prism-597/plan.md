---
title: Fix doc drift and process gaps from the 2026-11-28 audit
ticket: PRISM-597
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-29
---

> Closed: 2026-12-01

## Tasks

Part 1 of 3: T1-T11
Part 2 of 3: T12-T17
Part 3 of 3: T18-T19

Part 1 (doc drift, the review-round merge rule, P5's lessons, and the pack test) opens now. Part 2 (the hook-runtime claims, the consumer-hook split, and the small-ticket test-line record) opens after PR #596 and PRISM-593's branch merge. Part 3 (the challenge skill's citation rule) opens after PR #600 merges. If PR #600 merges before both of the others, parts 2 and 3 swap, which needs a plan edit to their Part lines.

Each part ends in a build task (T11, T17, T19) that owns the generated copies, so every path belongs to one task. A build task commits only the listed paths `git status -s` shows changed, because `plan/commit.mjs` rejects an unchanged path, and reports any other changed path as `unlisted:`. The four curated seed twins are edited by hand beside their canonical files (T1, T3, T4, T15), because the build skips them.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-597/plan.md`):

Group 1: T1, T2, T4 (architect context `_toolkit/spec-editing.md`, `guides/writing-a-rule.md`).
Group 2: T3 (`_toolkit/architecture-doc-shape.md`, `_toolkit/documentation.md`, `_toolkit/spec-editing.md`, `guides/writing-an-architect-doc.md`).
Group 3: T5 (no routed docs).
Group 4: T6 (`_toolkit/architecture-doc-shape.md`, `_toolkit/documentation.md`).
Group 5: T7 (`_toolkit/architecture-doc-shape.md`, `_toolkit/documentation.md`, `_toolkit/install-layout.md`).
Group 6: T8 (`_toolkit/audit-workflow.md`, `_toolkit/plan-authoring.md`, `_toolkit/spec-editing.md`, `guides/writing-a-plan.md`).
Group 7: T9 (`_toolkit/audit-workflow.md`, `_toolkit/lesson-promotion.md`).
Group 8: T10 (`_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
T11 waits on T1-T4, and parts 2 and 3 print their groups once the part before them merges.

### T1: Part 1 — the verify stage owns the build step (D1)

- files: .prism/rules/verification-commands.md, templates/install/.prism/rules/verification-commands.md
- proof: ! grep -n "owned by Briar" .prism/rules/verification-commands.md && ! grep -n "owns the build step" templates/install/.prism/rules/verification-commands.md && grep -n "prism-verify" .prism/rules/verification-commands.md templates/install/.prism/rules/verification-commands.md
- depends on: none

The twin carries an older sentence ("Briar (self-review) owns the build step ... stop at step 4"), so it is its own hand edit, not a copy of the canonical fix.
Name only checks `prism-verify/shared.md` runs; the new text must not promise a check it skips.

### T2: Part 1 — flat-plan merge bar and review's 2-round cap (D2, D3)

- files: .prism/rules/git-conventions.md, .prism/rules/workflow.md
- proof: grep -n "No issues found" .prism/rules/git-conventions.md && grep -n "round 2" .prism/rules/workflow.md .prism/rules/git-conventions.md && ! grep -rn "at most 3 rounds" .prism/rules && npx tsx --test scripts/ai-skills/rule-budget.test.ts
- depends on: none

Word the Limits sentence so it never reads "at most 3 rounds" (for example "Review runs at most 2 rounds, per `REVIEW.md`, and every other stage at most 3, except the challenge's confirm round"), so AC-3's grep comes back empty; the merge sentence covers both a Critical or Major open after round 2 and a source commit after the last recorded round.
Both rules are always-on with about 220 words of headroom, so replace text where you can and let `rule-budget.test.ts` and `prism:check` be the gate.

### T3: Part 1 — Clove and Eli only commit on a folder-plan branch (D4)

- files: .prism/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md, docs/personas.md
- proof: for f in .prism/architect/_toolkit/skills-ecosystem.md templates/install/.prism/architect/_toolkit/skills-ecosystem.md docs/personas.md; do test "$(grep -c "only commit" "$f")" -ge 2 || exit 1; done
- proof fails on main: yes
- depends on: none

Say "only commit" (or "only commits") once for Clove and once for Eli in each file, because the proof counts that phrase and "folder-plan branch" already appears on main. The Clove row keeps its clause about the main session flipping the PR ready; on a flat plan both still ship their own draft PR.

### T4: Part 1 — branch lookup uses the configured prefix (D5)

- files: .prism/rules/branch-plan.md, templates/install/.prism/rules/branch-plan.md
- proof: ! (grep -rn "thr-NNNN" .prism .ai-skills AGENTS.md templates/install | grep -v -e "^.prism/archived" -e "^.prism/retros" -e "^.prism/audits" -e "^.prism/plans")
- depends on: none

Write the literal token `${TICKET_PREFIX_LOWERCASE}-NNNN`; the build renders it, and the twin keeps the raw token for install-time substitution.
The `.claude`, `.codex`, and `.cursor` copies still match until T11 rebuilds them.

### T5: Part 1 — README tree lists REVIEW.md and .githooks (D6)

- files: README.md
- proof: grep -n "REVIEW.md" README.md && grep -n "\.githooks/" README.md && grep -n "\.agents/.*gitignored" README.md
- depends on: none

### T6: Part 1 — what-prism-writes lists the hook state files (D7)

- files: docs/what-prism-writes.md
- proof: grep -n "architect-route-state" docs/what-prism-writes.md && grep -n "git-gates-state" docs/what-prism-writes.md && grep -n "\.lock" docs/what-prism-writes.md
- depends on: none

Copy the four `.gitignore` lines from `HOOK_STATE_GITIGNORE_LINES` in `scripts/ai-skills/update.ts` exactly; the `.lock` directory has no ignore line, so its row says only when it is created and removed.
Bump the page's `last_updated` frontmatter, and add no persona output such as `.prism/audit-state.json`.

### T7: Part 1 — compatibility pages name the agent skill type (D8)

- files: .ai-skills/docs/compatibility.md, docs/ai-skills/compatibility.md
- proof: ! grep -n "persona skills only" .ai-skills/docs/compatibility.md docs/ai-skills/compatibility.md && for f in .ai-skills/docs/compatibility.md docs/ai-skills/compatibility.md; do grep -q 'type: "agent"' "$f" || exit 1; done
- depends on: none

The two pages are written separately, not mirrored, so edit each in its own words against `roles.json` and the `utility` exclusion in `generate-skills.ts`.

### T8: Part 1 — mark the two superseded sentences in prism-499's spec (D10)

- files: .prism/plans/prism-499/spec.md
- proof: test "$(grep -c "Superseded by PRISM-544:" .prism/plans/prism-499/spec.md)" = 2 && pnpm -s prism:plan-citations && pnpm -s prism:retro-line
- depends on: none

The marker opens the commit-gate table row's reason cell and the would-be-tree bullet, with the original wording kept after it; add no section sign.

### T9: Part 1 — PRISM-585 lesson changes (P5)

- files: .prism/lessons.md
- proof: grep -n "grep the base" .prism/lessons.md && grep -n "whole text" .prism/lessons.md
- depends on: none

Narrow the approve-guard half of the "whole text" lesson to the same-piece rule and keep the write-gate half for interpreter heredocs; read the entries around each change first so neither duplicates one.

### T10: Part 1 — a failed npm pack fails the pack test in CI (P4)

- files: scripts/ai-skills/pack-adopt-doctor.test.ts
- proof: npx tsx --test scripts/ai-skills/pack-adopt-doctor.test.ts
- proof fails on main: yes
- depends on: none
- behavior change: a failed `npm pack` now fails the test when `CI` is set instead of skipping, so `packRepo`'s `return null` lines and the unconditional `t.skip` branch are rewritten

Put the fail-or-skip choice in a small helper in the same file with its own cases (`CI` non-empty fails with the pack output, unset or empty skips), because a harness run with npm off `PATH` also loses `npx`.
`packRepo` returns the failure text instead of `null`, so the failure message carries the spawn error or the exit status and stderr.

### T11: Part 1 — regenerate part 1's mirrors and AGENTS.md

- files: .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc, .claude/rules/git-conventions.md, .codex/rules/git-conventions.md, .cursor/rules/git-conventions.mdc, templates/install/.prism/rules/git-conventions.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, .claude/rules/branch-plan.md, .codex/rules/branch-plan.md, .cursor/rules/branch-plan.mdc, AGENTS.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md
- proof: pnpm prism:build && pnpm prism:check
- depends on: T1, T2, T3, T4

A `.codex/config.toml` change means `AGENTS.md` crossed a 64 KiB step; report it as `unlisted:` rather than committing it.

### T12: Part 2 — prism update keeps a consumer hook inside a PRISM group (D9e)

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts
- proof: npx tsx --test scripts/ai-skills/update.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none

`mergeHookEventEntries` is private, so the positive control is the mixed-group case failing on main (`proof fails on main`), not a copy of the old logic; add cases only, because an edited existing line in `update.test.ts`, an import included, counts as a removed test line.
Re-read the hook-registration cases after PRISM-593 merges; a split group keeps the old matcher and every other key, so a second run changes nothing and a `deliver: false` run keeps the consumer hook.

### T13: Part 2 — a small plan's behavior change line allows an edited test line (P3)

- files: scripts/ai-skills/hooks/commit-gate/checks.mjs, scripts/ai-skills/hooks/commit-gate/checks.d.mts, scripts/ai-skills/hooks/commit-gate/test-guard.mjs, scripts/ai-skills/hooks/commit-gate/test-guard.d.mts, scripts/ai-skills/commit-gate-test-guard.test.ts, scripts/ai-skills/commit-gate-checks.test.ts
- proof: npx tsx --test scripts/ai-skills/commit-gate-test-guard.test.ts scripts/ai-skills/commit-gate-checks.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: the case "on a small branch, a removed test line's deny names going on as a standard ticket as its remedy" asserts the remedy never mentions `behavior change`; the new small-branch remedy names the plan line, so that one assertion flips while every standard-ticket case stays unchanged

Re-read `test-guard.mjs`, `checks.mjs`, and `commit-gate-test-guard.test.ts` after PR #596 merges, because it changes them for the closed-plan skip.
The line counts only outside an HTML comment, with a test for the comment case, because the template's own example sits in one; `SMALL_TICKET_REMEDY` stays as the size check's remedy.

### T14: Part 2 — document the small plan's behavior change line (P3)

- files: .prism/templates/plan-small.md, .prism/architect/_toolkit/plan-chain-scripts.md, docs/troubleshooting.md, .ai-skills/skills/tdd/shared.md
- proof: for f in .prism/templates/plan-small.md .prism/architect/_toolkit/plan-chain-scripts.md docs/troubleshooting.md .ai-skills/skills/tdd/shared.md; do grep -qF 'behavior change:` line in `plan.md' "$f" || exit 1; done
- proof fails on main: yes
- depends on: T13

Each file names the record as "a `behavior change:` line in `plan.md`", the phrase the proof matches, since plain "behavior change" already appears in three of the four on main.
The template's example stays inside its comment, so a fresh small plan carries no live line.

### T15: Part 2 — hook-runtime states the four D9 behaviors and the P3 line (D9a, D9c, D9d, D9e, P3)

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: grep -n "push --delete" .prism/architect/_toolkit/hook-runtime.md && grep -n "600" .prism/architect/_toolkit/hook-runtime.md && grep -n "pushVerificationTimeoutMs" templates/install/.prism/architect/_toolkit/hook-runtime.md
- depends on: T12, T13

Re-read the Git gates and Switches parts after PRISM-593 merges, then sort every changed claim as verified, diverged, or missing against `hook.mjs`, `git-gates.mjs`, `commit-gate.mjs`, `brief-gate.mjs`, the registration templates, and `update.ts`.
D9d is doc-only: call 600 seconds the current default on both hosts (Claude Code's was reportedly 60 before 2.1.3; confirm against its changelog before citing a version), cite each page read 2026-11-29 for only what it says about local hooks, and add no `timeout` key; D9a stays marked unprobed.

### T16: Part 2 — PRISM-595 lesson changes (P6)

- files: .prism/lessons.md
- proof: grep -n "trigger condition" .prism/lessons.md && grep -n "Review allows two recorded rounds" .prism/lessons.md
- depends on: T9

Take the fallback-trigger candidate from `.prism/retros/per-pr/prism-595.md` as it lands on `main`, and widen the two-rounds lesson to a Major left open after round 2 in place rather than adding a second entry.

### T17: Part 2 — regenerate part 2's mirrors

- files: .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md, .claude/templates/plan-small.md, .codex/templates/plan-small.md, .cursor/templates/plan-small.md, templates/install/.prism/templates/plan-small.md, .claude/skills/tdd/SKILL.md, .cursor/skills/tdd/SKILL.md
- proof: pnpm prism:build && pnpm prism:check
- depends on: T14, T15

### T18: Part 3 — the challenge skill carries the plan-folder citation rule (P2)

- files: .ai-skills/skills/prism-challenge/shared.md
- proof: grep -n "see Decision" .ai-skills/skills/prism-challenge/shared.md && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

Re-read `shared.md` after PR #600 merges and place the line in the merged text; the skill must stay within its loaded-line cap.

### T19: Part 3 — regenerate part 3's mirrors

- files: .claude/skills/prism-challenge/SKILL.md, .cursor/skills/prism-challenge/SKILL.md, .claude/agents/prism-challenge.md, .codex/agents/prism-challenge.toml
- proof: pnpm prism:build && pnpm prism:check
- depends on: T18

## Challenge

round 1: blocking 3
  - T10 (blocking): the task edits lines of `scripts/ai-skills/pack-adopt-doctor.test.ts` that predate the branch (`packRepo`'s `return null` lines and the `t.skip` branch), and the file matches the repo's `testGlobs`, so the commit gate's weakened-tests check denies the commit unless the task carries `behavior change:`
  - T3 (blocking): the proof passes on main, because `folder-plan branch` already appears once in each `skills-ecosystem.md` copy, so `grep -c` exits 0 before any edit; grep for a phrase the new Clove and Eli text adds
  - T14 (blocking): the proof passes on main, because `behavior change` already appears in `plan-chain-scripts.md`, `troubleshooting.md`, and `tdd/shared.md`; only `plan-small.md` has none, so match the new small-plan wording in each file
  - T15 (non-blocking): the 600 s default is verified for Claude Code's current hook page, but a changelog entry puts the change from 60 s at 2.1.3, so an older consumer install keeps 60 s and the doc should say "current"; the Codex quote on a `PreToolUse` timeout sits in the managed-hooks part of its page, and Claude Code 2.1.295 and later offers `onFailure: "block"`, an option the D9(d) Decision never weighs
  - T13 (non-blocking): one plan-wide `behavior change:` line lets a small ticket remove lines from any test file once a reason is written, where a task's line covers only the files the task lists; the gotcha should say the reviewer reads the line against the diff
  - T12 (non-blocking): `mergeHookEventEntries` is not exported, so the "positive control against the base function" has nothing to call, and a copy of the old logic in the test proves nothing; `proof fails on main: yes` is the real control. An edited import line in `update.test.ts` counts as a removed test line, so keep the change to added cases or add `behavior change:`

round 2: resolved 3
  - plan (non-blocking): the file has no `## Decisions` heading, so the eight Decision bullets sit inside `## Challenge` where the retro's verdict step and the PR-body scope-change list will not find them; the template puts the heading between `## Challenge` and `## Verification`
  - T7 (non-blocking): `grep -c 'type: "agent"' a b` exits 0 when only one of the two compatibility pages matches, so the proof can pass with AC-8 half met; loop over each file as T3 does
  - T3 (non-blocking): the architect doc for handoff routing, `.prism/architect/_toolkit/closing-messages.md`, still has the Eli row "Done (docs ship via author-ships flow)", which reads as Eli shipping on a folder plan; sweep it with D4 or record why it stays

## Decisions

- **The four curated seed twins are hand-edited.** `templates/install/` copies of `verification-commands.md`, `branch-plan.md`, `skills-ecosystem.md`, and `hook-runtime.md` are marked `curated` in `.ai-skills/definitions/seed-curation.json`, so the build skips them and they are edited by hand per `.prism/architect/_toolkit/install-layout.md`. This narrows the intent's line that `templates/install/` copies are regenerated and never hand-edited; leaving the twins stale was rejected because a curated twin carries no drift check, so the consumer copy would keep the false sentence.
  - → no promotion needed (the hand-edit rule for curated twins already lives in `.prism/architect/_toolkit/install-layout.md`, under its curated seed twins heading; this entry only applied it to four files)
- **AC-5's grep also leaves out `.prism/plans`.** The criterion's own text scopes it to "no rule, skill, or architect doc", and closed plans such as `epic-prism-consumer-boundary.md` quote `thr-NNNN` as history. The intent is unchanged; rewriting closed plans' history was rejected because those lines are records, not lookup patterns.
  - → no promotion needed (it scopes one criterion's grep for this ticket and says nothing about how the system works)
- **X3's closure names both matchers.** PRISM-593 changes only the Claude template, so the PR body says the git gates register on `Bash|PowerShell` on Claude Code and `^Bash$` on Codex. A one-matcher closure was rejected because it would be false for Codex.
  - → no promotion needed (PR-body wording; `.prism/architect/_toolkit/hook-runtime.md` already states `Bash|PowerShell` on Claude Code and `^Bash$` on Codex in its git-gates paragraph)
- **workflow.md's Limits sentence names the confirm round as the exception.** `prism-plan` numbers confirm rounds 4 and up, so a flat "at most 3" is false for the challenge too. The always-on set measured 4,777 of the 5,000 words `scripts/ai-skills/rule-budget.ts` allows at d743d22a, so T2 replaces text where it can and the build check is the gate. Leaving the exception out was rejected because it recreates the drift D3 fixes.
  - → promoted to `.prism/rules/workflow.md`
- **P3 scope additions.** The tdd skill and `docs/troubleshooting.md` name the new line, because both tell a reader what to do about an edited test. One plan-wide `behavior change:` line covers every test file the branch changes; a per-file form was rejected because the template and parser would both grow for a ticket capped near 100 product lines. That line is broader than a task's, which covers only the files the task lists, so the review reads it against every test file the diff changes. The existing remedy test's one assertion changes, so T13 carries `behavior change:`. D3's merge sentence also covers a source commit after round 2, the PRISM-595 case.
  - → promoted to `.prism/architect/_toolkit/plan-chain-scripts.md`, as corrected: the shipped line counts only on a plan whose task list parses and is empty, and only there does the deny name it as a remedy (review fixes c6d0446b and 08ad3572), which `.prism/architect/_toolkit/hook-runtime.md` also states in its commit-gate paragraph
- **D9(d) is doc-only.** Claude Code and Codex both default an unset hook `timeout` to 600 seconds today, per their hook pages read on 2026-11-29, above the gate's 240-second worst case, so no registration changes. Claude Code builds before 2.1.3 defaulted to 60 seconds, per its official changelog (checked 2026-12-01), and a kill there lets the push run, the same fail-open the gate already chooses when its own budget runs out, so the doc names the older default rather than the registration pinning one. Adding a `timeout` key was rejected because it changes two installed templates and their tests to cover only old host builds. Claude Code's `onFailure: "block"` was rejected because it never fires on a slow lint, since `git-gates.mjs` stops a command at its own budget and allows with exit 0. It fires only when the host kills the hook, which a budget above 300,000 ms allows, or when the hook can't start, and then it blocks every `Bash|PowerShell` call.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`, as corrected: the doc says a budget of 300,000 ms or more lets the host kill the gate, because a budget of exactly half the 600-second timeout already reaches it, where this entry says "above 300,000 ms" (review round 2 fix c2faba31)
- **The review's regressions pass reads a small plan's `behavior change:` line.** `.prism/review/regressions.md` gains one checklist line: on a small plan, read the line against each test file the diff changes, and flag a removal it doesn't explain. The intent's Security surface lets P3 loosen the weakened-tests check only "through an explicit written record a reviewer reads", and `hook-runtime.md`, `plan-small.md`, and `test-guard.mjs` say the review reads it, but no pass did. The build copies the pass file into each platform's `review/` area and the install seed, so those copies ride the same commit. Leaving the check to reviewer judgment was rejected because one line can allow a removal from any test file.
  - → promoted to `.prism/review/regressions.md`
- **Four files outside part 2's task file lists are corrected in part 2's review fixes.** `docs/what-prism-writes.md`, `docs/ai-skills/compatibility.md`, `docs/parameterization.md`, and the `hooks.pushVerificationTimeoutMs` description in `.ai-skills/config.schema.json` restate the commit gate's task-subject allowance or the push gate's timeout limit, so the small plan's `behavior change:` line (P3) and the 300,000 ms limit (D9d) made them false. Correcting them follows from the approved outcome, doc claims that match the gates. Leaving them for a follow-up was rejected because the PR would ship docs that contradict its own gate.
  - → no promotion needed (a scope record for part 2's review fixes; the four corrected docs are the durable home of their claims)
- **`.prism/lessons.md` belongs to two tasks.** T9 (part 1) and T16 (part 2) both edit it, and T16 depends on T9, because P6's source retro exists only after PR #596 merges. Folding P5 into part 2 was rejected because nothing blocks it now.
  - → no promotion needed (task sequencing for this ticket only)
- **closing-messages.md's Eli row stays out of this ticket.** Its "Done (docs ship via author-ships flow)" reads as Eli shipping on a folder plan, the same drift as D4, but the intent's D4 names only `skills-ecosystem.md` and `docs/personas.md` and the spec's Affected systems leaves the file out. The PR body names it as a follow-up; widening the spec for one cell was rejected because the row is a routing suggestion, not a rule a session acts on.
  - → no promotion needed (superseded: follow-up PR #605 corrected the Eli row in `.prism/architect/_toolkit/closing-messages.md`)
- **AC-16 is met by the PR stage, not a task.** The PR body closes X1, X2, X3, and P1 and lists every resolved entry and scope change, per `.prism/references/shipping-flow.md`, and a PR body is not a file a task can claim. Each part's PR body carries the list.
  - → no promotion needed (met in PR #613's body; it says where one criterion is graded and nothing about how the system works)

## Verification

verdict: done
base: 1706d91b
head: 387426db

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.SaGickddzF/typecheck.log |
| test | pass | /tmp/tmp.SaGickddzF/test.log |
| lint | pass | /tmp/tmp.SaGickddzF/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.SaGickddzF/build.log |
| spec | pass | /tmp/tmp.SaGickddzF/spec.log |

### Failures

- none

## Review

- review round 1 at 6eeecfc7 (part 1 of 3): clean
- review round 1 at 79d59828 (part 2 of 3): 0 critical, 2 major, 4 minor, 1 nit
- review round 2 at 57f7e089 (part 2 of 3): 0 critical, 2 major, 1 minor, 2 nit
- review round 1 at 066d44e5 (part 3 of 3): clean

## PR Readiness

Retro: .prism/retros/per-pr/prism-597.md
