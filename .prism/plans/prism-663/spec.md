---
title: "I2 B5: Handle risk with checks instead of stop-and-explain"
ticket: https://github.com/HunterMcGrew/PRISM/issues/663
stage: spec
status: draft
epic: epic-prism-650
child: B5
---

## Requirements

Each requirement cites the epic spec's B5 row, an epic requirement, or issue #663's starting criteria.

1. `plan/stop-paths.mjs` exports `DEFAULT_RISK_PATHS`, `resolveRiskPaths(config)`, and `matchRiskPath(file, riskSet)`. The risk set is `riskPaths` from `.ai-skills/config.json`, or the default when the key is absent, plus `stopPaths.contract`. A set `riskPaths` replaces the default, and `[]` turns the default off. (B5 row; epic requirement 9)
2. `resolveRiskPaths` throws on a `riskPaths` that is set but isn't an array, a non-string entry, and a pattern holding `{`, each naming `riskPaths`. Matching ignores case and uses the same middle-globstar expansion `matchStopPath` uses. No risk-path match changes what `auto-approve.mjs`, `size.mjs`, or the commit gate decide. (Epic requirement 9; epic Design, Risk paths section)
3. A file counts as a risk-path file when it matches the risk set and no `testGlobs` pattern. (Design, Which files count)
4. `catching.mjs` treats an unmarked task that lists a risk-path file, in `files` or `amended`, as if it were marked `proof fails on main: yes`, so its listed test files are enforced to catch. A task marked `preserves behavior: yes` keeps `preserve` on a risk path. (B5 row; epic requirement 10; Hunter's ruling of 2026-12-06; issue criterion 1)
5. On a plan with no tasks, a diff that changes a risk-path file enforces every listed test file to catch, unless the plan carries the `preserves behavior: yes` line, which enforces `preserve`. (Epic requirement 10; epic Design, Risk paths section)
6. `readMarkers(planText, riskSet)` adds the `catch <file>` entries requirement 4 creates, so `record.mjs`'s carry sees a plan-only change that moves a risk-path file into or out of an unmarked task. `record.mjs` passes the risk set it resolves from the current config to both calls. (B3 fit review round 2 note; epic requirement 6)
7. `catching.mjs`'s JSON gains `risk`: the sorted risk-path files the diff from the merge base to `HEAD` adds, changes, renames, or deletes, on every result. A risk-path change with no new test is reported there and never fails the check. (Epic Design, Risk paths section)
8. When the catching file's `risk` list is not empty, `record.mjs` refuses a report with no `test` row, or with a `test` row reading `n/a: not configured`, and its message says to record the row `n/a: blocked` with a `blocked: test:` entry naming `commands.test`. (Epic requirement 10; epic Decisions, the full-suite requirement)
9. A plan whose tasks carry no marker and whose diff changes no risk-path file passes `catching.mjs` and `record.mjs` exactly as before, and a test on an unmarked fixture plan proves it. (Epic requirement 12)
10. `.ai-skills/config.schema.json` describes `riskPaths` (an array of strings) and `testFileCommand` (a string). A `config-*.test.ts` test holds the schema keys present with those types. (B5 row; epic Decisions, schema entries)
11. PRISM's `.ai-skills/config.json` sets `riskPaths` to `scripts/ai-skills/hooks/**`, `scripts/ai-skills/lib/**`, and `.githooks/**`, because the default misses `scripts/ai-skills/lib/`. (Epic Design, Risk paths section, Docs and config)
12. `docs/parameterization.md` documents `riskPaths`, and its `testFileCommand` entry names a risk-path task as one more way a run enforces a file. `review-runtime.md` documents the risk enforcement, the `risk` field, the new `readMarkers` argument, and `record.mjs`'s `test` row refusal. `plan-chain-scripts.md` documents the risk-path matcher beside the stop paths. `docs/parameterization.md` also says in one line that the default's `hooks/**` matches a React app's `src/hooks/`, whose new tests get enforced to catch, so an adopting repo learns it from the doc. (B5 row; `.prism/rules/architect-doc-verification.md`; fit review round 1)
13. `prism-verify` says that a catching file with a `risk` list makes an unset `test` command `n/a: blocked`. Its Re-running section's marker-change bullet drops "A `files` change on an unmarked task leaves the markers alone" and instead counts a plan-only change that moves a risk-path file into or out of an unmarked task as a marker change, so the re-run runs `catching.mjs` and every `test`-kind criterion, matching `record.mjs`'s carry under requirement 6. The skill stays at or under 120 loaded lines. (Epic requirement 10; fit review round 1)
14. The Q18 sweep removes the public-API, shared-type, and shared-utility check-in from every copy Design, The Q18 sweep lists, and leaves the dependency proposal and the destructive-git pause in place. (Epic requirement 11; issue criteria 2 and 3)
15. The always-on rule set doesn't grow: it measures 4,991 words at f85edf95, and B5 only removes words from it. (Epic requirement 15; issue criterion 4)
16. I2's section under `[Unreleased]` in `CHANGELOG.md` covers every I2 child, with absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` links. (B5 row; epic Decisions, the changelog)
17. No new package, and no new bare copy of the phrase the `load-bearing-metaphor` registry entry counts, inside that entry's globs. (Epic requirement 16; epic Decisions, the `load-bearing` rule)
18. On a `fail` run, `addCatchingRow` in `verify/record.mjs` skips an enforced file whose outcome is `blocked` or null, so it writes no `### Failures` line for a file that never failed, matching `catching.mjs`, which leaves `blocked` files out of its misses. A `verify-record.test.ts` case feeds a `fail` catching file holding one enforced `blocked` file and asserts no Failures line names it. B5's risk enforcement makes enforced files far more common, which is why this fix rides B5. (Fit review round 1, C2)
19. In `prism-verify`'s Re-running section, the marker-change bullet and the other-plan-only-change bullet each also run every criterion with no row in `evidence.md`, a `missing` row, or a row whose kind differs from its Evidence line now. `record.mjs` never carries a `missing` row, so without this a criterion that couldn't run stays `missing` through every later re-run. (Fit review round 1, C3)
20. The `description` in `.ai-skills/skills/prism-verify/frontmatter.yml` says verify records the checks under `## Verification` and the criteria's proof in `evidence.md`, and its mirrors regenerate through the build. The current text predates B3's `evidence.md`. (Fit review round 1, C4)

### Follow-up, outside B5

The same stale summary sits in `.prism/architect/_toolkit/skills-ecosystem.md` and `docs/personas.md`, and steps 3 and 5 of the Workflow order section of `.prism/architect/_toolkit/onboarding.md` leave out `testFileCommand`, which `prism-onboard` now proposes beside `retroEvidence`. Fit review round 1 sent these three files, with their mirrors, to a follow-up PR to PRISM-661 off `main`, so they stay out of the Affected systems block below.

## Options considered

- **A narrow default `riskPaths`: hook directories and directories named for shared code** — chosen. The default is `hooks/**`, `**/hooks/**`, `.githooks/**`, `.husky/**`, `shared/**`, `**/shared/**`, `common/**`, `**/common/**`, `utils/**`, `**/utils/**`, `util/**`, and `**/util/**`. These names mean "code other code calls" in most stacks, and each root form is listed on its own because a `**/` prefix misses a root file (`plan-chain-scripts.md`, Globs section).
- **`lib/**` in the default** — rejected. In a Ruby gem, an Elixir app, and many Node packages, `lib/` holds the whole codebase, so every task there would be a risk task and the stronger checks would cover everything rather than the risky areas. PRISM names its own `scripts/ai-skills/lib/**`.
- **CI workflow paths in the default** — rejected. A workflow file has no test a catching run could enforce, so the only effect would be a `blocked` `test` row in a repo with no `commands.test`.
- **Treating a test file on a risk path as a risk-path file** — rejected. A task that only adds tests under `utils/` changes no risky code, and enforcing its backfilled tests to catch would fail them for passing on base. Requirement 3 drops `testGlobs` matches first.
- **`riskPaths` as a `stopPaths` kind** — rejected by the epic's open question 3 Decision: any stop-path match sends the plan to a person.
- **`stopPaths.dependency` in the risk set** — rejected by the epic's Risk paths section, which takes only the contract list. A dependency still goes to the person, so it needs no check standing in for one.
- **Applying risk enforcement in `readEnforcement` only, leaving `readMarkers` unchanged** — rejected. `record.mjs` compares `readMarkers` at two heads to decide whether a `test` record carries, so a plan-only commit that adds a risk-path file to an unmarked task would carry a stale record. B3's fit review asked that B5's inputs join `readMarkers`.
- **`record.mjs` rewriting the `test` row to `n/a: blocked` itself** — rejected. The verdict check would still refuse the caller's `done` report, so the caller has to read the risk list either way, and a refusal that names the fix leaves the caller as the one writer of the check rows.
- **Running only a shared utility's consumers' tests** — rejected by the epic's Options: it needs an import reader per language, and verify already runs the whole `commands.test` suite on every source change.
- **Existing code reused**, found by search: `expandMiddleGlobstars` and `compileMatcher` behind `matchStopPath`, and `checkList`'s array, string, and brace checks, all in `plan/stop-paths.mjs`. `readPlanConfig` in `plan/tasks.mjs` and `resolveTestGlobs` in `commit-gate/test-guard.mjs` are already imported by `catching.mjs`. `readChangedFiles` in `plan/size.mjs` already gives the diff with status. `readMarkers` and `readEnforcement` in `catching.mjs` and the carry compare in `record.mjs` are extended rather than copied. `measureAlwaysOnRules` in `scripts/ai-skills/rule-budget.ts` measures the rule budget.

## Design

### The risk set (`plan/stop-paths.mjs`)

`resolveRiskPaths(config)` returns the `riskPaths` list, or `DEFAULT_RISK_PATHS` when the key is absent, with `stopPaths.contract` appended, so it calls `resolveStopPaths` and throws what that throws too. `matchRiskPath(file, riskSet)` returns the first pattern a normalized, lower-cased file matches, or null. It shares the expansion with `matchStopPath` through one private helper. It leaves out `holdsGlob`, because a task's `files` can't name a directory and the diff lists only files. `auto-approve.mjs`, `size.mjs`, and the commit gate never call it, so the stop paths' approval behavior is unchanged.

### Which files count

A risk-path file matches the risk set and no `testGlobs` pattern (`resolveTestGlobs`, the reader the commit gate shares). Requirement 4 reads a task's `files` and `amended` paths, and requirement 5 reads the diff.

### Enforcement (`verify/catching.mjs`)

- **Tasks.** `readMarkers(planText, riskSet)` emits `catch <file>` for each file of an unmarked task that lists a risk-path file, beside the entries it emits today. A task marked either way already emits its own entries. A file a `preserves behavior: yes` task and an unmarked risk task both list is the existing both-modes usage error, because the two tasks ask opposite things of one test.
- **A plan with no tasks.** After it reads the diff, `runCatching` adds `catch *` when a risk-path file changed and the plan carries no `preserves behavior: yes` line. A plan-only commit can't change the diff, so the carry needs no entry for it.
- **`risk` in the output.** Every result that prints JSON carries the list, `n/a` and `blocked` included, so `record.mjs` can read it whatever happened to the test runs. A usage error still prints no JSON.
- **The risk set's source.** `runCatching` resolves it from the config it already reads, and a `riskPaths` `resolveRiskPaths` rejects is a usage error, exit 2.

### The `test` row (`verify/record.mjs`)

`record.mjs` resolves the risk set from the plan's repo config, passes it to both `readMarkers` calls, and reads `risk` from a catching file that has one. A catching file with an `error` holds no `risk`, and the run is `blocked` through the `catching` row already. A carried `catching` row reads no file, and its `test` row was judged by the run that wrote it. On a `fail` run, `addCatchingRow` counts an enforced file as missed only when its outcome is set and isn't `blocked` (requirement 18).

### The Q18 sweep

Each copy, and what changes in it, per the epic's Q18 sweep section:

- **`.prism/rules/core-principles.md`:** the stop-and-explain bullet keeps only "adding a dependency" and its reason.
- **`.prism/rules/autonomous-bug-fixing.md`:** the "One exception" sentence goes.
- **The General section of `.prism/rules/code-standards.md`:** the stop-and-explain bullet goes, and the new-dependency approval bullet stays.
- **The When a review pauses section of `REVIEW.md`:** the shared-type and public-API bullet goes, so two cases remain, and the next sentence keeps only the dependency's heads-up, still citing the General section of `code-standards.md`. That citation departs from the epic's text and stays correct, because General still holds the new-dependency approval bullet. The plan stage records it as a `## Decisions` entry so the departure is visible (fit review round 1).
- **`prism-implement`:** "a change to a public API or shared type" leaves the `needs-replan` list, and the sentence that stops for `prism-architect` goes. A contract change outside the plan is still an unlisted file and still returns `needs-replan`.
- **`prism-architect`:** the Premise gate's last sentence and the in-scope crack's last sentence go. In the Dispatched intent-level test, a shared type or public API counts only when the approved intent doesn't call for the change, the line `prism-spec` already holds.
- **`AGENTS.md`:** its two copies regenerate from the rules through the build.
- **`templates/install/AGENTS.md.tmpl`:** the "One exception" stop-and-explain sentence in its autonomous bug fixing section goes, matching `autonomous-bug-fixing.md`.
- **The Stop paths section of `plan-chain-scripts.md`:** the last paragraph names the control as `prism-spec`'s exact-line rule, the review's dependency pause, and verify's risk-path checks over `stopPaths.contract`. A short paragraph after it covers the risk-path matcher (requirement 12).
- **`docs/workflow.md`:** the review-pause bullet drops "change a shared type or public API".
- **Left alone:** `CHANGELOG.md` history, the ADRs, the shell-command fixture in `approve-guard.test.ts`, the review pass files that use the same words for other checks, and the major-finding test in `prism-challenge`, which sends a fix back through the challenge loop and never pauses for the person.

### Budgets

The always-on set measures 4,991 of 5,000 words at f85edf95 (`measureAlwaysOnRules`). The sweep removes 12 words from `core-principles.md` and 28 from `autonomous-bug-fixing.md`, about 40 in all, and adds none. `prism-verify` loads 100 of 120 lines, so requirements 13 and 19 have room, since each rewrites a bullet that exists, and `prism-implement` (73) and `prism-architect` (107) only lose lines.

### Files shared with I1

I1's A7 (#657) edits `CHANGELOG.md` and `docs/pattern-ratchet.md` while B5 runs. B5 writes `CHANGELOG.md` and not `docs/pattern-ratchet.md`, so under both epics' rule the child that starts second waits for the other's merge on `CHANGELOG.md`. I1's A2 has merged, so the schema edit is clear.

## Affected systems

```text
scripts/ai-skills/hooks/plan/stop-paths.mjs
scripts/ai-skills/hooks/plan/stop-paths.d.mts
scripts/ai-skills/plan-stop-paths.test.ts
scripts/ai-skills/hooks/verify/catching.mjs
scripts/ai-skills/hooks/verify/catching.d.mts
scripts/ai-skills/verify-catching.test.ts
scripts/ai-skills/hooks/verify/record.mjs
scripts/ai-skills/hooks/verify/record.d.mts
scripts/ai-skills/verify-record.test.ts
scripts/ai-skills/config-*.test.ts
.ai-skills/config.json
.ai-skills/config.schema.json
.prism/architect/_toolkit/review-runtime.md
.claude/architect/_toolkit/review-runtime.md
.codex/architect/_toolkit/review-runtime.md
.cursor/architect/_toolkit/review-runtime.md
templates/install/.prism/architect/_toolkit/review-runtime.md
.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
.prism/rules/core-principles.md
.claude/rules/core-principles.md
.codex/rules/core-principles.md
.cursor/rules/core-principles.mdc
templates/install/.prism/rules/core-principles.md
.prism/rules/autonomous-bug-fixing.md
.claude/rules/autonomous-bug-fixing.md
.codex/rules/autonomous-bug-fixing.md
.cursor/rules/autonomous-bug-fixing.mdc
templates/install/.prism/rules/autonomous-bug-fixing.md
.prism/rules/code-standards.md
.claude/rules/code-standards.md
.codex/rules/code-standards.md
.cursor/rules/code-standards.mdc
templates/install/.prism/rules/code-standards.md
AGENTS.md
templates/install/AGENTS.md.tmpl
REVIEW.md
templates/install/REVIEW.md
.ai-skills/skills/prism-verify/**
.claude/skills/prism-verify/**
.cursor/skills/prism-verify/**
.claude/agents/prism-verify.md
.codex/agents/prism-verify.toml
.ai-skills/skills/prism-implement/shared.md
.claude/skills/prism-implement/**
.cursor/skills/prism-implement/**
.claude/agents/prism-implement.md
.codex/agents/prism-implement.toml
.ai-skills/skills/prism-architect/shared.md
.claude/skills/prism-architect/**
.cursor/skills/prism-architect/**
.claude/agents/prism-architect.md
.codex/agents/prism-architect.toml
CHANGELOG.md
docs/workflow.md
docs/parameterization.md
```

## Fit review

round 1: proceed with changes
  - Requirement 13 and Design, Enforcement: the Re-running section of `prism-verify` says "A `files` change on an unmarked task leaves the markers alone", which requirement 6 makes false, because a plan-only change that moves a risk-path file into or out of an unmarked task now changes `readMarkers`; have requirement 13 rewrite that bullet so this change runs `catching.mjs` and every `test`-kind criterion, the same as `record.mjs`'s carry
  - Requirements: fold C2 and C3 in as numbered requirements, and add C4's `prism-verify/frontmatter.yml` line 5; C2 needs a `verify-record.test.ts` case where a `fail` run with an enforced `blocked` file writes no `### Failures` line for that file (`catching.mjs` skips `blocked`, `record.mjs`'s `addCatchingRow` doesn't); C3 is confirmed by `record.mjs` never carrying a `missing` row
  - Design, The Q18 sweep (`REVIEW.md`): keeping the citation of the General section of `code-standards.md` for the dependency heads-up is correct, because General still holds the dependency approval bullet; record it as a plan Decision so the departure from the epic text is visible
  - Requirement 12 (`docs/parameterization.md`): add one line saying the default's `hooks/**` also matches a React app's `src/hooks/`, whose new tests get enforced to catch, so an adopting repo learns it from the doc
  - Scope: C1, C2, C3, and C4's `prism-verify/frontmatter.yml` fit B5; C4's `docs/personas.md`, `_toolkit/skills-ecosystem.md`, and `_toolkit/onboarding.md` go to a follow-up PR to PRISM-661 off `main`; `prism-challenge` shared.md line 60 stays as is

round 2: proceed
  - Plan stage note: requirements 13 and 19 both rewrite the same marker-change bullet in the Re-running section of `prism-verify`, so give them one task, and record the code-standards citation Decision there too
