---
title: "I2 B5: Handle risk with checks instead of stop-and-explain"
ticket: https://github.com/HunterMcGrew/PRISM/issues/663
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-07
---

> Closed: 2026-12-07

## Acceptance Criteria

Child B5 of the I2 epic (#650), from its `## Children` B5 row and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** Given a config with `riskPaths` absent, set, set to `[]`, or malformed, When `resolveRiskPaths` and `matchRiskPath` run, Then the risk set is the default or the set list plus `stopPaths.contract`, `[]` turns the default off, a non-array, a non-string entry, or a `{` throws naming `riskPaths`, matching ignores case and expands a middle `**/` like `matchStopPath`, and `matchStopPath` matches exactly what it matched before (REQ-1, REQ-2)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/plan-stop-paths.test.ts` passes, with a case per clause, including a root-level `hooks/x.mjs` and a nested `src/utils/x.ts` matching the default · UNMET looks like: `riskPaths: "hooks/**"` accepted, or `[]` still matching `utils/x.ts`.
- [ ] **AC-2** Given an unmarked task that lists a risk-path file, When `catching.mjs` runs, Then that task's listed test files are enforced to catch, a task marked `preserves behavior: yes` keeps `preserve`, a file that matches `testGlobs` never counts as a risk-path file, and `readMarkers(planText, riskSet)` returns the added `catch <file>` entries (REQ-3, REQ-4, REQ-6)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts` passes, with a fixture task listing `src/utils/a.mjs` and its new test that passes on base reading `fail`, and a task listing only `src/utils/a.test.mjs` enforcing nothing · UNMET looks like: the passes-on-base test on the unmarked risk task reading `pass`.
- [ ] **AC-3** Given a plan with no tasks whose diff changes a risk-path file, When `catching.mjs` runs, Then every listed test file is enforced to catch, or to preserve when the plan carries the `preserves behavior: yes` line (REQ-5)
  - Evidence (machine, test): `scripts/ai-skills/verify-catching.test.ts` holds both cases and passes · UNMET looks like: a small plan's passes-on-base test reading `pass` after a change under `hooks/`.
- [ ] **AC-4** Given any `catching.mjs` run that prints JSON, When the output is read, Then it carries `risk`, the sorted risk-path files the diff adds, changes, renames, or deletes, on `pass`, `fail`, `blocked`, and every `n/a` result, and a risk-path change with no new test never makes the result `fail` (REQ-7)
  - Evidence (machine, test): `scripts/ai-skills/verify-catching.test.ts` asserts `risk` on each result kind, including a deleted `lib/shared/x.mjs` under a `shared/**` default, and passes · UNMET looks like: a `n/a: no new or changed test files` output with no `risk` key.
- [ ] **AC-5** Given a catching file whose `risk` list is not empty, When `record.mjs` gets a report with no `test` row or a `test` row reading `n/a: not configured`, Then it exits 2 naming `n/a: blocked`, a `blocked: test:` entry, and `commands.test`, and writes neither file; and When a plan-only commit moves a risk-path file into or out of an unmarked task, Then no `test`-kind row carries (REQ-6, REQ-8)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/verify-record.test.ts` passes, with a refusal case asserting `plan.md` and `evidence.md` keep their bytes and a carry case built in a temp git repo · UNMET looks like: a `done` report written with `test` reading `n/a: not configured` beside a non-empty `risk`.
- [ ] **AC-6** Given a plan whose tasks carry no marker and whose diff changes no risk-path file, When `catching.mjs` runs and `record.mjs` writes its output, Then both behave exactly as before this change and the section passes `checkReport` (REQ-9)
  - Evidence (machine, test): the unmarked-fixture case in `scripts/ai-skills/verify-record.test.ts` runs both scripts on a temp repo whose diff touches only `src/app.mjs` and passes · UNMET looks like: a non-zero exit, an enforced file, or a `checkReport` problem.
- [ ] **AC-7** Given a `fail` catching file holding an enforced file whose outcome is `blocked` or null, When `record.mjs` adds the `catching` row, Then no `### Failures` line names that file (REQ-18)
  - Evidence (machine, test): a case in `scripts/ai-skills/verify-record.test.ts` passes, and on the base commit the same case fails · UNMET looks like: `- catching: tests/slow.test.mjs` under Failures for a file that timed out.
- [ ] **AC-8** `.ai-skills/config.schema.json` describes top-level `riskPaths` as an array of strings and `testFileCommand` as a string, the schema validator refuses a non-array `riskPaths` and a non-string `testFileCommand`, and PRISM's `.ai-skills/config.json` sets `riskPaths` to `scripts/ai-skills/hooks/**`, `scripts/ai-skills/lib/**`, and `.githooks/**` (REQ-10, REQ-11)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/config-risk-paths-key.test.ts` passes, and on the base commit it fails · UNMET looks like: `riskPaths: "x"` passing `validateConsumerConfigAgainstSchema`.
- [ ] **AC-9** `docs/parameterization.md` documents `riskPaths` with its default, the `src/hooks/` line, and the replace and `[]` behavior, and its `testFileCommand` row names a risk-path task as a way a run enforces a file; `review-runtime.md` documents the risk enforcement, `risk`, `readMarkers(planText, riskSet)`, and the `test` row refusal; `plan-chain-scripts.md` documents the risk-path matcher beside the stop paths (REQ-12)
  - Evidence (machine, log): `grep` finds each item in its file, every architect-doc mirror matches its source, and `pnpm prism:crossref-lint` exits 0 · UNMET looks like: a `riskPaths` row that never says `hooks/**` matches `src/hooks/`.
- [ ] **AC-10** `prism-verify` says a catching file with a `risk` list makes an unset `test` command `n/a: blocked`, its Re-running marker-change bullet counts a plan-only move of a risk-path file into or out of an unmarked task as a marker change and no longer says a `files` change on an unmarked task leaves the markers alone, both plan-only bullets run every criterion with no row, a `missing` row, or a changed kind, its `description` names `evidence.md`, and it loads at most 120 lines (REQ-13, REQ-19, REQ-20)
  - Evidence (machine, log): `grep` over `.ai-skills/skills/prism-verify/shared.md` and `frontmatter.yml` finds each clause and no longer finds the old sentence, the generated copies match, and `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` passes · UNMET looks like: the old "leaves the markers alone" sentence still present.
- [ ] **AC-11** No copy the spec's Q18 sweep lists still asks to stop and explain before a public API, shared type, or shared utility changes, and the dependency proposal and the destructive-git pause stay in each copy that held them (REQ-14)
  - Evidence (machine, log): `git grep` for the removed sentences over every listed copy prints nothing where it prints at least one line on the base commit, `grep` still finds the dependency and destructive-git lines, and `pnpm exec tsx scripts/ai-skills/build.ts --check` exits 0 · UNMET looks like: `AGENTS.md` still holding the autonomous-bug-fixing "One exception" sentence.
- [ ] **AC-12** The always-on rule set measures below 4,991 words, its count at f85edf95 (REQ-15)
  - Evidence (machine, measurement): `measureAlwaysOnRules(".prism/rules").total` is below 4991 at head · UNMET looks like: a total of 4,991 or more.
- [ ] **AC-13** I2's section under `[Unreleased]` in `CHANGELOG.md` covers every I2 child, B1 through B5, and every link in it is an absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` URL (REQ-16)
  - Evidence (machine, log): the section names `catching.mjs`, `evidence.md`, the `Evidence (` tag, the PR body's evidence section, `preserves behavior`, and `riskPaths`, and no link in `[Unreleased]` starts with `docs/`, `.prism/`, or `../` · UNMET looks like: a relative `docs/parameterization.md` link.
- [ ] **AC-14** The change adds no package and no bare copy of the phrase the `load-bearing-metaphor` registry entry counts (REQ-17)
  - Evidence (machine, log): `git diff --name-only` against the merge base lists no `package.json` or lockfile, and `pnpm prism:patterns` exits 0 · UNMET looks like: a pattern ratchet failure.

## Tasks

Group 1: T1
Group 2: T2
Group 3: T6
Group 4: T7
Group 5: T8

### T1: Add the risk set and its matcher to `stop-paths.mjs`

- files: scripts/ai-skills/hooks/plan/stop-paths.mjs, scripts/ai-skills/hooks/plan/stop-paths.d.mts, scripts/ai-skills/plan-stop-paths.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-stop-paths.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

`matchRiskPath` shares the middle-globstar expansion with `matchStopPath` through one private helper and leaves out `holdsGlob`; every existing `matchStopPath` case stays as written.

### T2: Describe `riskPaths` and `testFileCommand` in the schema and set PRISM's `riskPaths`

- files: .ai-skills/config.schema.json, .ai-skills/config.json, scripts/ai-skills/config-risk-paths-key.test.ts
- proof: test -f scripts/ai-skills/config-risk-paths-key.test.ts && pnpm exec tsx --test scripts/ai-skills/config-risk-paths-key.test.ts && pnpm exec tsx --test scripts/ai-skills/config-defaults.test.ts
- proof fails on main: yes
- depends on: none

Model the test on `config-patterns-key.test.ts`, validating through `validateConsumerConfigAgainstSchema`; both keys are top-level schema properties.

### T3: Enforce risk-path tasks and report `risk` in `catching.mjs`

- files: scripts/ai-skills/hooks/verify/catching.mjs, scripts/ai-skills/hooks/verify/catching.d.mts, scripts/ai-skills/verify-catching.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1

`readMarkers`'s `riskSet` argument is optional and adds nothing when absent, so `record.mjs`'s calls and the existing cases hold until T4.
`risk` reads the whole diff with deletions, while the listed-test list keeps dropping `D`; a `riskPaths` that `resolveRiskPaths` rejects is a usage error, exit 2.

### T4: Pass the risk set to the carry, refuse an unrun `test` row, and skip blocked misses in `record.mjs`

- files: scripts/ai-skills/hooks/verify/record.mjs, scripts/ai-skills/hooks/verify/record.d.mts, scripts/ai-skills/verify-record.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-record.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1, T3

A catching file with no `risk` key, an older one or an `error` file, reads as an empty list; resolve the risk set once from the plan's repo config and pass it to both `readMarkers` calls.

### T5: Teach `prism-verify` the risk `test` row and the corrected re-run rules

- files: .ai-skills/skills/prism-verify/shared.md, .ai-skills/skills/prism-verify/frontmatter.yml, .claude/skills/prism-verify/SKILL.md, .cursor/skills/prism-verify/SKILL.md, .claude/agents/prism-verify.md, .codex/agents/prism-verify.toml
- proof: f=.ai-skills/skills/prism-verify/shared.md && s="$(awk '/^## Re-running/{f=1;next} /^## /{f=0} f' "$f")" && test -n "$s" && ! grep -Fq 'change on an unmarked task leaves the markers alone' "$f" && for k in risk 'unmarked task' 'proof fails on main' 'preserves behavior' "small plan's marker lines" 'carry the'; do printf '%s\n' "$s" | grep -Fq "$k" || exit 1; done && test "$(printf '%s\n' "$s" | grep -c 'missing')" -ge 2 && grep 'risk' "$f" | grep -Fq 'n/a: blocked' && grep -q 'evidence.md' .ai-skills/skills/prism-verify/frontmatter.yml && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: T3, T4

Rewrite the existing Re-running bullets in place; the skill loads 100 of 120 lines, and the `test` row note belongs beside the `verdict` bullet that already reads `catching.json`. The greps after the first read only the `## Re-running after a later commit` section, so a bullet that drops its unchanged routing fails the proof.

### T6: Remove the stop-and-explain check-in from the rules and `AGENTS.md`

- files: .prism/rules/core-principles.md, .claude/rules/core-principles.md, .codex/rules/core-principles.md, .cursor/rules/core-principles.mdc, templates/install/.prism/rules/core-principles.md, .prism/rules/autonomous-bug-fixing.md, .claude/rules/autonomous-bug-fixing.md, .codex/rules/autonomous-bug-fixing.md, .cursor/rules/autonomous-bug-fixing.mdc, templates/install/.prism/rules/autonomous-bug-fixing.md, .prism/rules/code-standards.md, .claude/rules/code-standards.md, .codex/rules/code-standards.md, .cursor/rules/code-standards.mdc, templates/install/.prism/rules/code-standards.md, AGENTS.md, templates/install/AGENTS.md.tmpl
- proof: ! git grep -nF -e 'when the fix touches a public API' -e 'Stop and explain before changing' -e 'if the fix touches a public API' -- .prism/rules .claude/rules .codex/rules .cursor/rules templates/install/.prism/rules AGENTS.md templates/install/AGENTS.md.tmpl && grep -F 'adding a dependency' .prism/rules/core-principles.md | grep -Fq 'blast radius' && grep -Fq 'own the investigation end to end' .prism/rules/autonomous-bug-fixing.md && grep -Fq 'Do not introduce new dependencies without approval' .prism/rules/code-standards.md && for r in core-principles autonomous-bug-fixing code-standards; do cmp ".prism/rules/$r.md" "templates/install/.prism/rules/$r.md" || exit 1; done && pnpm exec tsx -e 'import("./scripts/ai-skills/rule-budget.ts").then(async (m) => { if ((await m.measureAlwaysOnRules(".prism/rules")).total >= 4991) process.exit(1) })'
- depends on: none

The `core-principles.md` bullet keeps "adding a dependency" and its blast-radius reason. Edit only `.prism/rules/` and regenerate the rest with `pnpm exec tsx scripts/ai-skills/build.ts`, not `pnpm prism:build`, which also runs the whole test suite and rewrites every bundle's mirrors. `templates/install/AGENTS.md.tmpl` is hand-edited: its "One exception" sentence goes, per the Q18 sweep Decision below.

### T7: Drop the public-API and shared-type stops from `prism-implement` and `prism-architect`

- files: .ai-skills/skills/prism-implement/shared.md, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml, .ai-skills/skills/prism-architect/shared.md, .claude/skills/prism-architect/SKILL.md, .cursor/skills/prism-architect/SKILL.md, .claude/agents/prism-architect.md, .codex/agents/prism-architect.toml
- proof: i=.ai-skills/skills/prism-implement/shared.md && a=.ai-skills/skills/prism-architect/shared.md && ! grep -Fq 'public API or shared type' "$i" && test "$(grep -cF 'returns `needs-replan`' "$i")" -eq 1 && b="$(grep -F 'returns `needs-replan`' "$i")" && for k in "a file outside the tasks' lists" 'an acceptance criterion the tasks cannot meet' 'proves the plan wrong'; do printf '%s' "$b" | grep -Fqi "$k" || exit 1; done && ! grep -Fq 'redesigning a public interface or shared type' "$a" && ! grep -Fq 'changes the blast radius' "$a" && grep 'Premise gate' "$a" | grep -Fq 'deletion test' && grep 'Flag architecture' "$a" | grep -Fq 'followup-scope.md' && d="$(grep '^- \*\*Dispatched' "$a")" && for k in 'call for' 'an acceptance criterion' 'Affected systems' 'a dependency'; do printf '%s' "$d" | grep -Fq "$k" || exit 1; done && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm prism:patterns
- depends on: none

The Dispatched intent-level list keeps a shared type and a public API only where the approved intent doesn't call for the change; leave the existing bare "load-bearing convention" line alone, because the baseline counts it.

### T8: Narrow the review pause to a dependency and destructive git

- files: REVIEW.md, templates/install/REVIEW.md, docs/workflow.md
- proof: ! grep -Eqi 'shared type|public API' REVIEW.md && grep 'heads-up' REVIEW.md | grep -Fq 'dependency' && grep -Fq 'one of two things' REVIEW.md && grep 'heads-up' REVIEW.md | grep -Fq 'code-standards.md' && grep -Fq 'needs destructive git' REVIEW.md && grep -Fq 'adds a dependency' REVIEW.md && cmp REVIEW.md templates/install/REVIEW.md && ! grep -Fq 'change a shared type or public API' docs/workflow.md && test "$(grep -c 'destructive git' docs/workflow.md)" -eq 1 && w="$(grep 'destructive git' docs/workflow.md)" && for k in 'add a dependency' 'scope change'; do printf '%s' "$w" | grep -Fq "$k" || exit 1; done && pnpm prism:crossref-lint
- depends on: none

The sentence after the list keeps only the dependency's heads-up, naming neither a shared type nor a public API, and still cites the General section of `code-standards.md`, per the Decision below.

### T9: Document the risk enforcement in `review-runtime.md`

- files: .prism/architect/_toolkit/review-runtime.md, .claude/architect/_toolkit/review-runtime.md, .codex/architect/_toolkit/review-runtime.md, .cursor/architect/_toolkit/review-runtime.md, templates/install/.prism/architect/_toolkit/review-runtime.md
- proof: f=.prism/architect/_toolkit/review-runtime.md && grep -Fq '"risk"' "$f" && m="$(grep -F 'readMarkers(planText, riskSet)' "$f")" && for k in 'catch <file>' 'preserve <file>' 'catch *'; do printf '%s' "$m" | grep -Fq "$k" || exit 1; done && ! grep -Fq 'readMarkers(planText)' "$f" && grep -Fq 'blocked: test:' "$f" && cmp "$f" templates/install/.prism/architect/_toolkit/review-runtime.md && pnpm prism:crossref-lint
- depends on: T3, T4

Walk every changed claim against `catching.mjs` and `record.mjs` per `.prism/rules/architect-doc-verification.md`, and add `risk` to the output example in the catching section.

### T10: Document the risk-path matcher and the new control in `plan-chain-scripts.md`

- files: .prism/architect/_toolkit/plan-chain-scripts.md, .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
- proof: f=.prism/architect/_toolkit/plan-chain-scripts.md && grep -Fq 'matchRiskPath' "$f" && grep -Fq 'resolveRiskPaths' "$f" && ! grep -Fq 'shared type, or public API behind it' "$f" && test "$(grep -c 'A glob line never clears a stop path' "$f")" -eq 1 && c="$(grep 'A glob line never clears a stop path' "$f")" && for k in 'exact-line' 'dependency pause' 'risk-path checks' 'intent.md'; do printf '%s' "$c" | grep -Fq "$k" || exit 1; done && cmp "$f" templates/install/.prism/architect/_toolkit/plan-chain-scripts.md && pnpm prism:crossref-lint
- depends on: T1, T3

The Stop paths section's last paragraph, the one holding "A glob line never clears a stop path", names the control as `prism-spec`'s exact-line rule, the review's dependency pause, and verify's risk-path checks over `stopPaths.contract`.

### T11: Document `riskPaths` in `docs/parameterization.md`

- files: docs/parameterization.md
- proof: grep 'riskPaths' docs/parameterization.md | grep -Fq 'src/hooks/' && r="$(grep '^| `testFileCommand`' docs/parameterization.md)" && printf '%s' "$r" | grep -Fqi 'risk' && for k in 'proof fails on main' 'preserves behavior' 'blocked'; do printf '%s' "$r" | grep -Fq "$k" || exit 1; done && pnpm prism:crossref-lint
- depends on: T1, T2, T3, T4

### T12: Write I2's `CHANGELOG.md` section

- files: CHANGELOG.md
- proof: s="$(awk '/^## \[Unreleased\]/{f=1;next} /^## \[[0-9]/{f=0} f' CHANGELOG.md)" && for k in catching.mjs evidence.md 'Evidence (' 'preserves behavior' riskPaths; do printf '%s' "$s" | grep -Fq "$k" || exit 1; done && ! printf '%s' "$s" | grep -Eq '\]\((docs/|\.prism/|\.\./)' && pnpm prism:patterns && ! git diff --name-only "$(git merge-base origin/main HEAD)" | grep -Eq '(^|/)package\.json$|pnpm-lock\.yaml$' && pnpm exec tsx scripts/ai-skills/build.ts --check
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11

Read B1 to B4's merged PRs (#680, #674, #676, #694, #687) for what shipped; the section says what an adopting repo sees after `prism update`, as the sections above it do.
The whole-tree `build.ts --check` runs here, once every mirror task has regenerated; a stale mirror it names goes back to its task as a `T<n> fix:` commit, not into this one.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 3
  - T2 (blocking): the proof passes on the pre-change tree (exit 0, `ℹ pass 16`, `ℹ fail 0`), because `tsx --test` silently skips a missing `scripts/ai-skills/config-risk-paths-key.test.ts` when a second file is named, so a misnamed or never-written test still passes; run the new file in its own `tsx --test` call or add `test -f` for it
  - T7 (blocking): the `- **Dispatched` intent-level line is reworded, and the proof checks only that it says `call for`, so it still passes when the line drops an acceptance criterion, the spec's approach or Affected systems, or a dependency; also grep that line for `a dependency` and `Affected systems`
  - T8 (blocking): the pause list is reworded, and the proof never checks its unchanged half: dropping `adds a dependency` from `REVIEW.md` or `destructive git` from `docs/workflow.md` still passes, though AC-11 says both pauses stay; grep for each
  - T5 (non-blocking): `grep -c missing` at 2 or more passes with one bullet changed (it is 1 on base), but requirement 19 changes both plan-only bullets, so require 3; `grep -Fq '"risk"'` forces a quoted JSON key into skill prose where `` `risk` `` reads naturally; the `evidence.md` grep over the two agent files already passes on base (9 matches each) and proves nothing that `build.ts --check` doesn't
  - T5 (non-blocking): it documents T3's `risk` field and T4's `test` row refusal with `depends on: none`, so its text can drift from the code it describes; T9 depends on T3 and T4 for the same reason
  - T10 (non-blocking): the proof checks that the old control sentence is gone but not that the new one names `prism-spec`'s exact-line rule, the dependency pause, and the risk-path checks
  - plan (non-blocking): `templates/install/AGENTS.md.tmpl` line 93 still holds the "One exception" stop-and-explain sentence; it sits outside the Q18 list and AC-11, and no adopt or update code reads it (only `crossref-lint.ts` scans it), so record it as left alone or send it to a follow-up
  - plan (non-blocking): T5, T6, T7, T8, T9, and T10 can build at once in one worktree, and each proof runs `build.ts --check` over the whole tree, so one bundle's half-edited source fails another's proof; T6's note to regenerate with `pnpm prism:build` also runs the whole test suite and rewrites every bundle's mirrors, so `pnpm exec tsx scripts/ai-skills/build.ts` is the narrower command
  - T1, T3, T4 (non-blocking): each proof passes on base (`ℹ pass 29`, `ℹ pass 50`, `ℹ pass 29`, `ℹ fail 0`), as expected before their new cases exist; `build.ts --check` does exit 1 on a stale generated copy, rule, skill, agent, seed twin, `REVIEW.md` twin, or `AGENTS.md`, per its `changedPaths` check, and passes on base
round 2: blocking 1
  - T5 (blocking): the rewritten Re-running bullets route each change to its re-run, and the proof greps the whole file, so it can't fail when their unchanged half is dropped; a copy of `shared.md` with the old sentence removed, `risk` and two `missing` lines added, "or a small plan's marker lines" deleted, and the "carry the `catching` row" clause deleted passes the grep half (exit 0); scope the greps to the Re-running section and require `proof fails on main`, `preserves behavior`, `small plan's marker lines`, and `carry the` there
  - plan (non-blocking): nothing scopes a criterion to a part, and `.prism/review/intent-scope.md` makes the `evidence.md` row the grade, so Part 1's verify writes `fail` rows for AC-9, AC-11, AC-12, and AC-13 and its review has to grade them unmet, which keeps Part 1 off a bare `clean` and leaves its merge to an architect merge ruling or the person; say in the stack-cut Decision how Part 1's review reports those four, such as an accepted AC adjustment grading them on Part 2's head, or plan the merge ruling
  - T10 (non-blocking): Part 1 ships `matchRiskPath` and `resolveRiskPaths`, but the `plan-chain-scripts.md` paragraph on them waits for Part 2 beside the control sentence; `.prism/plans/prism-630/plan.md` moved such a paragraph into the part that changed the code, so consider a Part 1 task for the matcher paragraph and keep only the control sentence in Part 2
  - T8 (non-blocking): the sentence after the pause list, "A dependency, a shared type, and a public API need a heads-up", can stay and the proof still passes, though AC-11 removes that check-in; add `! grep -Fq 'a shared type, and a public API' REVIEW.md`
  - T9 (non-blocking): `commands.test` already appears once in `review-runtime.md` on base, so that clause proves nothing about the `test` row refusal AC-9 asks for; grep a phrase only the refusal paragraph holds
  - plan (non-blocking): Part 1 builds T5 and T9 side by side and Part 2 builds T6, T7, T8, and T10 side by side, and each proof runs `build.ts --check` over the whole tree, so one bundle's unregenerated source still fails another's proof; the prism:build Decision narrowed the command but not the overlap
  - T1, T3, T4 (non-blocking): each proof still passes on base (T1 and T4 `ℹ pass 29`, `ℹ fail 0`; T3 exit 0), as expected before their new cases exist; T2 and T5 to T12 exit 1 on base, and no proof changed the tree
round 3: blocking 3
  - T7 (blocking): the `needs-replan` bullet in `prism-implement` is a reworded routing row, and the proof's `grep -Fq 'needs-replan'` matches three lines of the file, so it can't fail when the bullet drops its unchanged cases; a copy whose bullet reads only "A build that proves the plan wrong returns `needs-replan`", dropping "a file outside the tasks' lists" and "an acceptance criterion the tasks cannot meet", passes the grep half (exit 0); grep that bullet's own line for both phrases and "proves the plan wrong"
  - T8 (blocking): the heads-up sentence after the pause list is reworded, and `grep -Fq 'code-standards.md' REVIEW.md` already matches line 54 (the Removal and rename completeness citation), so dropping the General citation the Decision keeps still passes; the `docs/workflow.md` bullet can also drop "A file outside the plan goes to the architect as a scope change instead" and pass; a copy with both dropped passes the grep half (exit 0); check `grep 'heads-up' REVIEW.md | grep -Fq 'code-standards.md'` and grep the workflow bullet for `scope change`
  - T11 (blocking): the `testFileCommand` row is reworded to add a risk-path task, and the proof greps that row only for `risk`, so a row cut to "The command a risk-path task uses." passes the grep half (exit 0) while losing the two markers it adds beside and the `blocked` consequence; grep the row for `proof fails on main`, `preserves behavior`, and `blocked` too
  - plan (non-blocking): round 2's T5 finding is fixed (the section-scoped keys are all on base, and dropping one fails), the stack is reverted to one PR with no Part lines, T8 and T9 exit 1 on base, and `build.ts --check` runs only in T12; the first wave bundles T1, T2, T6, T7, and T8, five writers against the workflow rule's three, so the session dispatches them in two waves
  - T1, T3, T4 (non-blocking): each proof still passes on base (T1 and T4 `ℹ pass 29`, `ℹ fail 0`; T3 `ℹ pass 50`, `ℹ fail 0`), as expected before their new cases exist; T2 and T5 to T12 exit 1 on base; 12 proofs ran, none skipped, and none changed the tree
round 4: resolved 3
  - T7 (non-blocking): round 3's finding is fixed; exactly one line of `prism-implement`'s `shared.md` holds "returns `needs-replan`" (line 27 on base), and the proof greps that line for all three cases; on copies, the intended edit passes the grep half (exit 0) and a bullet cut to "A build that proves the plan wrong returns `needs-replan`." fails it (exit 1)
  - T8 (non-blocking): round 3's finding is fixed; on copies, the intended `REVIEW.md` and `docs/workflow.md` edits pass the grep half (exit 0), a heads-up line without its `code-standards.md` citation fails it (exit 1), and a workflow bullet without "as a scope change instead" fails it (exit 1)
  - T11 (non-blocking): round 3's finding is fixed; the base `testFileCommand` row already holds `proof fails on main`, `preserves behavior`, and `blocked`, so a row cut to "The command a risk-path task uses." fails the grep half (exit 1) and the intended edit passes it (exit 0)
  - plan (non-blocking): the line-scoped greps in T6, T7, T9, and T10 each key on a line that holds the anchor phrase on base, and every twin the proofs `cmp` is byte-identical on base, so a correct build can pass them
  - T1, T3, T4 (non-blocking): each proof still passes on base (T1 and T4 `ℹ pass 29`, `ℹ fail 0`; T3 `ℹ pass 50`, `ℹ fail 0`), as expected before their new cases exist; T2 and T5 to T12 exit 1 on base; 12 proofs ran, none skipped, and none changed the tree

## Decisions

- **B5 ships as one PR.** `prism-architect` reversed his round-1 stack cut after challenge round 2, for three reasons. No rule scopes a criterion to a part, so Part 1's review would grade AC-9 and AC-11 to AC-13 unmet and could never reach a bare `clean`, as prism-630's stack needed Hunter to merge both parts by hand. One PR keeps the checks and the sweep in one squash, so `main` never drops the stop-and-explain check-in before the checks that replace it land. And the separate policy review assumed a human code-review tier the trust model doesn't have. The two-part stack lost on those grounds. The reversal is listed in the PR body so Hunter can veto it, and a follow-up issue should let a criterion name the part that grades it.
  - → no promotion needed (this ticket's stack call; the general gap, a criterion that can name the part grading it, is a follow-up listed in the retro report)
- **The Q18 sweep covers every copy of the removed sentences, including `templates/install/AGENTS.md.tmpl`.** Its line 93 still holds the autonomous-bug-fixing "One exception" sentence, and `.prism/rules/core-principles.md` says a removal sweeps every reference across docs, rules, and templates, so T6 lists it. This follows from the approved outcome, so it is a scope change recorded here rather than a new fit review; `spec.md`'s Affected systems doesn't name the file yet, so `prism-spec` adds its exact path before approval. Leaving it lost because a fresh install would then still tell agents to stop and explain.
  - → no promotion needed (the sweep-every-reference rule already lives in `.prism/rules/core-principles.md`)
- **Mirror tasks regenerate with `pnpm exec tsx scripts/ai-skills/build.ts`, and the whole-tree `build.ts --check` runs once, in T12.** T5 to T10 build side by side in one worktree, and `build.ts --check` reads every source, so one bundle's in-flight edit would fail another's proof. `pnpm prism:build` is never a proof or a step, because it also runs the whole test suite and rewrites every bundle's mirrors. Keeping the check in each task and excusing another bundle's failure lost, because a proof that a builder may wave off proves nothing.
  - → no promotion needed (a build tactic for parallel bundles in one worktree; T12's proof shows it)
- **`REVIEW.md` keeps citing the General section of `.prism/rules/code-standards.md` for the dependency heads-up.** That departs from the epic's sweep text and stays correct, because General still holds the new-dependency approval bullet after T6 removes its stop-and-explain bullet (fit review round 1). Dropping the citation lost because the heads-up would then name no rule behind it.
  - → no promotion needed (`REVIEW.md` itself carries the citation)
- **Scope changes since the intent, all from fit review round 1:** the Re-running marker-change bullet in `prism-verify` is rewritten for risk-path moves (REQ-13); `addCatchingRow` skips `blocked` and null enforced files (REQ-18); both plan-only re-run bullets run `missing` and kind-changed criteria (REQ-19); and `prism-verify`'s frontmatter description names `evidence.md` (REQ-20). The same stale description in `docs/personas.md` and `.prism/architect/_toolkit/skills-ecosystem.md`, and the missing `testFileCommand` in steps 3 and 5 of the Workflow order in `.prism/architect/_toolkit/onboarding.md`, go to a follow-up PR to PRISM-661 off `main`, because they are B3's leftovers in files B5 doesn't otherwise touch.
  - → no promotion needed (the shipped changes are in the diff and PR body; the leftovers go to the PRISM-661 follow-up)
- **The first runnable group has five writers, so the session sends them in batches of at most three.** T1, T2, T6, T7, and T8 have no dependencies, and `.prism/rules/workflow.md` caps writers at three at once, each on files no other writer touches; the five tasks' file lists don't overlap, so any split works. Raising the cap lost because it is a workflow rule, not this ticket's call.
  - → no promotion needed (`.prism/rules/workflow.md` already caps writers at three)
- **`CHANGELOG.md` is shared with I1's A7 (#657), which hasn't started.** Per the epic's Files shared with I1 rule, whichever child starts second waits for the other's merge. Default path: B5 builds now and A7 waits for B5's merge; if A7 merges first, B5 merges `origin/main` before T12.
  - → no promotion needed (a one-time merge-order wait; the PR body names the #697 overlap)

## Verification

verdict: done
base: 8f22394a40fb9584ecaa8a92c2f2081cb3f4236f
head: 87278f3fa8761c985747cfa13a91d53f114de7cf

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.Mb4SS1dHxk/typecheck.log |
| lint | pass | /tmp/tmp.Mb4SS1dHxk/lint.log |
| test | pass | /tmp/tmp.Mb4SS1dHxk/test.log |
| build | pass | /tmp/tmp.Mb4SS1dHxk/build.log |
| format | n/a: not configured | .ai-skills/config.json |
| patterns | pass | /tmp/tmp.Mb4SS1dHxk/patterns.log |
| spec | pass | /tmp/tmp.Mb4SS1dHxk/spec.log |
| catching | pass | /tmp/tmp.Mb4SS1dHxk/catching.json |

### Failures

- none

## Review

- review round 1 at 42f05558: 0 critical, 1 major, 2 minor, 1 nit
- review round 2 at 5aad6c7d: clean

## PR Readiness

Retro: .prism/retros/prism-650/prism-663.md
