---
title: Trust evidence over code review
ticket: https://github.com/HunterMcGrew/PRISM/issues/650
stage: spec
status: draft
---

> Closed: 2026-12-07

## Requirements

1. Every acceptance criterion's Evidence line names one proof kind: a catching test, a before-and-after measurement, a captured screenshot or video, or a log. A `human` Evidence line names a captured artifact and never someone reading the code. (Proposed outcome 1; B2a)
2. One module writes `evidence.md` in the plan folder: one record per machine-checkable criterion, holding the criterion ID, the proof kind, the artifact, the head commit, and the result. A criterion with no proof yet gets a `missing` record, never a passing one, and a second write at the same head leaves one record per criterion. (Proposed outcome 2, open question 1; B2b, B3)
3. A catching-test check runs each new or changed test file on the base commit and at head. It fails a test file in a task marked `proof fails on main: yes`, or in a bug fix, that doesn't fail on base and pass at head, and a test file in a task marked `preserves behavior: yes` that doesn't pass on both. Every other new test is reported and never fails verify. With no per-file test command set, a run that enforces a file is `blocked` and its reason names the missing key, and onboarding proposes that command. (Proposed outcome 3, Q19, Hunter's risk-path ruling; B1, B3)
4. A test that fails on base only because the code it imports doesn't exist yet counts as catching. (Open question 2; B1)
5. The catching-test check leaves the working tree and the index as it found them, and its tests prove it. (Constraints, Regression surface "The working tree"; B1)
6. Verify runs the catching-test check and writes the evidence records on every run, and re-runs carry unchanged records the way they carry unchanged check rows. (Proposed outcome 2 and 3; B3)
7. Review grades each machine criterion from its evidence record, so missing, stale, failing, or weak evidence grades unmet whatever the code looks like. (Proposed outcome 4; B4)
8. The PR body opens with the evidence table, and the body sync keeps every section a person added. (Proposed outcome 4, Regression surface "PR bodies"; B4)
9. A `riskPaths` key in `.ai-skills/config.json`, with built-in defaults a repo can replace, names the risky areas. It uses the matcher `stopPaths` uses, and it never stops plan auto-approval. (Proposed outcome 5, open question 3; B5)
10. On a change that touches a risk path, verify runs the full test suite and enforces the change's new tests whatever the task's `proof fails on main` marker says. A task marked `preserves behavior: yes` needs its new tests to pass on base and at head, and every other task's new tests get the catching check. (Proposed outcome 5, Hunter's risk-path ruling; B5)
11. The stop-and-explain check-in for public APIs, shared types, and shared utilities comes out of every copy that holds it, as the Q18 sweep under Design lists. The dependency proposal and the destructive-git pause stay, and the Stop paths section of `plan-chain-scripts.md` names the control that now stands behind its exemption. This change lands in the same child as the checks in requirements 9 and 10. (Proposed outcome 6, Q18, open question 4, Security surface; B5)
12. A plan whose tasks are unmarked, and whose diff touches no risk path, passes verify exactly as before. A verify test on an unmarked fixture plan proves it. (Regression surface "Verify results")
13. A plan folder verified before verify writes evidence keeps being graded the old way, and its next verify run writes the file. A criterion whose Evidence line names no kind, written before the kinds existed, is graded on its procedure's result and never reads as `missing`. (Regression surface "Review grades")
14. An evidence record holds at most a short one-line excerpt of any log, and the evidence commit goes through the existing secrets gate. (Security surface "Logs in committed records")
15. The always-on rule set doesn't grow. B5's rewrite removes words from it, and no other child edits a `load: always` rule. (Constraints)
16. No child adds a package. (Constraints)
17. A plan task marks itself behavior-preserving with a `preserves behavior: yes` field, which the task parser reads and refuses beside `proof fails on main: yes`. A small plan carries the same line above `## Verification`. The plan stage and the small-ticket session write it, and `prism-plan`'s loaded lines don't grow. (Hunter's risk-path ruling; B1, B3)

## Options considered

- **Verify produces the proof and review consumes it, with the record format fixed first** — chosen. It is the intent's Approach, and a format fixed before the writer and the reader are built stops B3 and B4 from building against two different shapes.
- **A human review tier for risky changes** — rejected. Hunter ruled it out on 2026-12-06, because it puts the most expensive check on the critical path.
- **Mutation testing to measure a test's worth** — rejected. It needs a tool per language and runs far longer than running a test twice.
- **Catching judged per test case** — rejected. Telling one case's failure apart from another's means parsing each runner's output, the same per-runner cost open question 2 rejects. The check judges per test file, which any runner reports through its exit code.
- **Running the base side in place, by checking base source into the working tree** — rejected. It is the clobbering risk the intent names.
- **A base worktree in the system temp directory** — rejected. This repo's linked worktrees hold no `node_modules` and resolve packages by walking up to the main checkout (checked in `.claude/worktrees/epic-prism-650`), so a checkout under `/tmp` can't load its packages. A worktree under the git common dir walks up to the main checkout instead. A scratch-repo run confirmed that `git worktree add` under `.git/` works and leaves `git status` clean.
- **Reusing `commands.test` for the per-file run** — rejected. A slot's command runs the whole suite, and PRISM's own `run-tests.ts` globs its file list and ignores arguments. A new key holds the per-file command.
- **Putting that per-file command under `commands`** — rejected. Verify runs every key under `commands` as a check, so the slot would run as one with no file list.
- **The catching check on every risk-path test, whatever the task** — rejected by Hunter's ruling of 2026-12-06. A test that pins existing behavior before a refactor passes on base, so the check would fail it while the same change with no test passes.
- **`behavior: preserving` as the marker's spelling** — rejected. `behavior change:` is already a task field, and a second key opening with `behavior` reads as a variant of it. `preserves behavior: yes` mirrors `proof fails on main: yes`.
- **`riskPaths` as a new `stopPaths` kind** — rejected, per open question 3. Any `stopPaths` match sends the plan to a person, which brings back the human tier.
- **Running only a shared utility's consumers' tests, found through an import graph** — rejected. It needs an import reader per language, and verify already runs the whole `commands.test` suite on every source change, which covers every consumer.
- **Reading a bug fix from the tracker's `bug` label** — rejected. Verify would need `gh`, a network call, and a label reader per tracker, and a folder plan records no ticket type. The `proof fails on main: yes` marker carries it instead.
- **Checking Evidence kinds when the intent is approved** — rejected. The intent puts no new check on the approval step. A criterion with no kind is still verified: verify runs its procedure and records the result with kind `none`, and review grades that result.
- **Existing code the children reuse**, found by search: `parseTasks` in `plan/tasks.mjs` already reads `proof fails on main` into `proofFailsOnMain`; `resolveTestGlobs` gives the commit gate's test-file list; `compileMatcher` and the middle-globstar expansion in `plan/stop-paths.mjs` match stop paths; `verify/record.mjs` and `check-report.mjs` already write and check `## Verification` with a carry rule for re-runs; `sectionBody` in `plan/frontmatter.mjs` reads a plan's sections. No helper parses criterion IDs or Evidence lines today, so B2b writes that reader.

## Design

### Data flow

```text
intent.md criteria (B2a format) --> verify (B3) --+--> catching.mjs (B1): base and head runs
                                                  +--> record.mjs --> evidence.mjs (B2b) --> evidence.md
evidence.md --> review (B4) grades each criterion --> the session's PR body opens with the evidence table (B4)
riskPaths (B5) --> catching.mjs enforcement and verify's test row
```

The criteria come from `intent.md`, or from `plan.md`'s `## Acceptance Criteria` on an epic child, the same sources the Grading a criterion section of `.prism/review/intent-scope.md` names.

### The Evidence line (B2a)

The Gradeability Bar section of `.prism/templates/acceptance-criteria.md` changes the tag to `Evidence (<machine|human>, <kind>)`. A kind is one of four tokens:

- `test`: a test file. It fails on base and passes at head, or, when a `preserves behavior: yes` task lists it, passes on base and at head.
- `measurement`: a number taken before and after the change.
- `capture`: a screenshot or video, saved to a path the Evidence line names.
- `log`: output a command prints, with the expected line.

A `human` line takes `capture` only, so a person grades an artifact and never the code.

The template maps today's evidence onto the kinds. `inspected` file-state evidence (rule 3 of the Gradeability Bar) and a criterion that existing behavior still holds are `log`, unless a `preserves behavior: yes` task lists the criterion's test file, which makes it `test`. Any other `test` file that passes on base records `weak` and grades unmet, so `test` is otherwise for a criterion whose test fails without the change.

The template stays the one home of the format, per the Shared Templates section of `.prism/architect/_toolkit/plan-authoring.md`. `.prism/templates/intent.md` and `prism-intent` cite it unchanged.

### The evidence record (B2b)

`evidence.md` sits beside `plan.md`. Only `scripts/ai-skills/hooks/verify/evidence.mjs` writes it, and the same module reads it and parses the criterion IDs and Evidence lines. Its header comment holds the format, and every other file cites it. The file holds a `head:` line, the head of the verify run that last wrote it, and one table row per machine criterion: `criterion`, `kind`, `artifact`, `head` (the commit the proof ran at), `result`, and an optional `note`.

- **`result`** is `pass`, `fail`, `weak`, or `missing`. `weak` means the proof ran and passed at head but missed the proof bar, such as a `test` file that also passes on base.
- **Missing.** A machine criterion the report doesn't cover gets a `missing` row with `artifact` set to `none`.
- **Legacy lines.** A machine Evidence line that names no kind was written before B2a. Verify runs its procedure as before and records `pass` or `fail` with kind `none`, so a plan an adopting repo or an I1 child wrote earlier doesn't grade all-unmet on its first verify after B3.
- **Rows are keyed by criterion ID.** A write replaces a criterion's row, so a second run at one head leaves one row per criterion.
- **Artifacts and notes.** An artifact is a repo path, a path inside the plan folder, or an `https` URL, never a temp-directory log that is gone after the run. A `note` is one line of at most 200 characters with no `|`, which keeps a log excerpt short.

### The catching-test check (B1)

`scripts/ai-skills/hooks/verify/catching.mjs <plan.md> [--base <ref>]` is a zero-dependency module with a `.d.mts` sidecar, like the other verify scripts.

1. **Find the test files.** It takes the merge base of `--base` (default `origin/<defaultBranch>`) and `HEAD`, and lists the test files added or changed since, using `resolveTestGlobs`.
2. **Decide which are enforced, and how.** A test file is enforced to catch when a task marked `proof fails on main: yes` lists it, and enforced to preserve when a task marked `preserves behavior: yes` lists it, both read through `parseTasks`. On a small ticket's `plan.md`, which has no `## Tasks`, a `proof fails on main: yes` line above `## Verification` enforces every new or changed test file to catch, and a `preserves behavior: yes` line there enforces them to preserve. A file that tasks of both marks list is a usage error, because one file can't both fail and pass on base. B5 adds risk-path enforcement later.
3. **Run the base side.** Each run creates its own unique directory under `<toplevel>/.prism-catching/` (`<toplevel>` is `git rev-parse --show-toplevel`) and adds a detached worktree at the merge base there, with git hooks turned off for that command, so a repo's `post-checkout` hook never runs in it. Parallel verify runs share the checkout, so a fixed path would collide. It checks out every changed `testGlobs` match at its committed `HEAD` version with one `git checkout`, so a helper or fixture in a test folder goes with the tests and keeps its mode, symlink, and checkout filters (corrected at B1's retro, 2026-12-06), then runs `testFileCommand` from `.ai-skills/config.json` once per test file, with that file as the argument and the worktree root as the working directory. One call over every file returns one exit code, so the per-file verdict can't be read from it. That turning hooks off keeps `post-checkout` from running on `git worktree add` is unverified, and B1's tests prove it.
4. **Prove the base checkout works.** First it runs one control test file that is unchanged between base and head. A control that fails, or no control file at all, makes the result `blocked`, because a base checkout that can't run tests would otherwise make every test read as catching. This guard makes open question 2's default safe.
5. **Run the head side** from the current tree's root, once per test file, the same way. Then it removes its own base worktree and prunes, on success and on failure alike, and never touches another run's directory.

**Output.** It prints JSON with one entry per file: `catches` (fails on base, passes at head), `passes-on-base`, `fails-at-head`, or `blocked`, each with its enforcement: `catch`, `preserve`, or none.

**Exit codes.** 0 when every enforced file meets its mode, a `catch` file catching and a `preserve` file passing on base, or none is enforced. 1 when a `catch` file doesn't catch, a `preserve` file fails on base, or any enforced file fails at head. 2 on a usage or config error, or a blocked run while a file is enforced. With no `testFileCommand` set and nothing enforced, the result is `n/a: not configured`. With no `testFileCommand` set and a file enforced, the run is `blocked`, and its reason names `testFileCommand` and `.ai-skills/config.json`, so the person knows which key to set.

**The marker.** B1 adds `preserves behavior` to the fields `parseTasks` reads in `plan/tasks.mjs`, with its sidecar and tests, and the parser throws on a task that carries it beside `proof fails on main: yes`. The Tasks and subjects section of `plan-chain-scripts.md` lists the field. `plan-folder-citations.ts` keeps its own `TASK_FIELD_KEYS` list, so B1 adds the key there and to its test, or the lint counts the field as a gotcha line and fails a task that also has two.

**Constraints.** A file that fails on base for any reason, a missing import included, counts as catching (open question 2), and so fails a `preserve` file. The tests pin `git status --porcelain` and the index's tree hash as unchanged across a run. `review-runtime.md` documents the script, beside `verify/record.mjs` and `check-report.mjs`, because the manifest already routes `scripts/ai-skills/hooks/verify/**` there.

### Verify (B3)

- **One report, two files.** Verify runs `catching.mjs` once per head and records it as a `catching` row in `## Verification`. It runs each machine criterion's Evidence procedure and hands the results in the same report it gives `verify/record.mjs`, which writes `## Verification` and, through `evidence.mjs`, `evidence.md`. Because one call writes both files, a verify run can't skip the evidence.
- **Records for `test` kinds** come from the catching output: `catches` is `pass`, `passes-on-base` is `weak`, and `fails-at-head` is `fail`. For a `preserve` file, `passes-on-base` is `pass` and `catches` is `fail`.
- **Re-runs** use the existing carry rule: any source change reaches `catching` and every record, and a plan-only commit reaches none.
- **The commit** stages `plan.md` and `evidence.md` together.
- **Delivery and PRISM's config.** B3 adds `verify/catching.mjs` and `verify/evidence.mjs` to `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts`, documents `evidence.mjs` in `review-runtime.md`, and sets PRISM's own `testFileCommand`.
- **An adopting repo's `testFileCommand`.** B3's `prism-plan` line starts marking bug tasks, and an unset key with an enforced file is `blocked`, so the key has to reach a repo before its first marked bug ticket. B3 documents the key in `docs/parameterization.md`, and `prism-onboard` proposes it beside `commands.test` for the person to confirm. The onboarding answers file has no such field, so the skill merges the key into the config after the write, as it does `retroEvidence`. `prism-onboard` loads 60 of its 120 lines, so the added lines fit.
- **The markers' producers.** `prism-plan`'s existing line on a bug's failing-test task gains the `proof fails on main: yes` marker, and the same line says a task that changes no behavior gets `preserves behavior: yes` only when its tests call names that exist on base. A rename, move, or signature change stays unmarked, because its changed tests fail on base. The `.prism/templates/plan.md` sentence that says when to add `proof fails on main` names `preserves behavior` with the same condition, so neither file grows a line. `prism-implement`'s small-ticket line writes the `proof fails on main: yes` line on a bug ticket, or the `preserves behavior: yes` line on a ticket that changes no behavior and whose tests call names that exist on base, and `plan-small.md` documents both, with that condition, beside `behavior change:`.

### Review and the PR body (B4)

- **Where grading changes.** The Grading a criterion section of `.prism/review/intent-scope.md` changes only when the plan folder holds `evidence.md`.
- **Met and unmet.** A machine criterion is met only when its row reads `pass`. `missing`, `fail`, and `weak` are unmet. A legacy row with kind `none` is graded on its `pass` or `fail` like any other.
- **Stale evidence.** A file whose `head:` differs from the `head:` under `## Verification` is stale, and every criterion it covers grades unmet with that reason.
- **Human criteria** stay ungraded and go on the PR body's list awaiting a person, each with its `capture` artifact.
- **A folder without `evidence.md`** was verified before B3 and is graded the way it is today.
- **The PR body.** `.prism/templates/pr-description.md` gains an `## Evidence` section, the first after the divider. Its placeholder says "Delete this section" on a branch with no plan folder, and `reconcile.mjs` never requires a heading whose placeholder says that, so `## Evidence` is optional on every branch. `.prism/references/shipping-flow.md` is what writes it on a folder-plan branch, building the table from `evidence.md` on every body sync, so B4 tests the shipping flow's write and not a `reconcile.mjs` requirement. The AC lives in the ticket tracker section of `.prism/rules/pr-description.md` narrows to criterion text, because the table carries IDs, kinds, artifacts, and results and not the criteria's words.

### Risk paths (B5)

- **The key.** `riskPaths` is a top-level array of globs in the manifest route syntax. A set list replaces the built-in default, which names generic shared-code and hook directories at the root and at any depth. B5's spec fixes the list.
- **Code and matching.** `resolveRiskPaths` and `matchRiskPath` live in `plan/stop-paths.mjs`, beside the stop-path matcher whose expansion and checks they reuse: a brace, a non-string entry, or a list that isn't an array is a config error.
- **The risk set** is `riskPaths` plus `stopPaths.contract`, so a repo that opts into contract paths gets the stronger checks on them too.
- **Enforcement.** A task that lists a risk-path file has its test files enforced by `catching.mjs`, whatever its `proof fails on main` marker says: to preserve when the task is marked `preserves behavior: yes`, and to catch otherwise. On a small ticket whose diff touches a risk path, every new or changed test file is enforced the same way, to preserve when `plan.md` carries the `preserves behavior: yes` line.
- **The full suite.** On a risk-path change, verify's `test` row can't read `n/a: not configured`. It is `blocked`, because the stronger check can't run. The suite itself already runs on every source change.
- **A risk-path change with no new test** is reported in the catching output and doesn't fail. Failing it would add scope the intent doesn't carry.
- **Docs and config.** B5 adds `riskPaths` and `testFileCommand` to `.ai-skills/config.schema.json`, documents `riskPaths` in `docs/parameterization.md` beside B3's `testFileCommand` entry, and sets PRISM's own `riskPaths` only if the default misses PRISM's hook runtime and libraries.
- **The changelog.** B5 writes I2's section under `[Unreleased]` in `CHANGELOG.md`, covering every child, with absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` links per `.prism/architect/_toolkit/npm-packaging.md`.

### The Q18 sweep (B5)

Each copy, and what changes in it:

- **`.prism/rules/core-principles.md`:** the stop-and-explain bullet keeps only "adding a dependency".
- **`.prism/rules/autonomous-bug-fixing.md`:** the "One exception" sentence goes. `core-principles.md` still holds the dependency proposal.
- **The General section of `.prism/rules/code-standards.md`:** the stop-and-explain bullet goes. "Do not introduce new dependencies without approval" stays.
- **The When a review pauses section of `REVIEW.md`:** the shared-type and public-API bullet goes, along with its citation of the General section of `code-standards.md`. The dependency and destructive-git pauses stay.
- **`prism-implement`:** "a change to a public API or shared type" leaves the `needs-replan` list, and the sentence that stops for `prism-architect` goes. A contract change outside the plan is still an unlisted file and still returns `needs-replan`.
- **`prism-architect`:** two clauses hold the check-in, and both go. One is the Premise gate's last sentence, "If don't proceed would mean redesigning a public interface or shared type, stop and tell the person before anything is built." The other ends the in-scope crack sentence: "If fixing an in-scope crack changes the blast radius (shared types, public APIs), stop and tell the person first." In the dispatched intent-level test, a shared type or public API counts only when the approved intent doesn't call for the change, which matches `prism-spec`'s existing line.
- **`AGENTS.md`:** its two copies, from `core-principles.md` and `autonomous-bug-fixing.md`, sit in the generated tier-1 rule block, so the build regenerates them from the rules and nobody edits them by hand.
- **The Stop paths section of `plan-chain-scripts.md`:** the last paragraph names the control as `prism-spec`'s exact-line rule, the review's dependency pause, and verify's risk-path checks over `stopPaths.contract`.
- **`docs/workflow.md`:** the review-pause bullet drops "change a shared type or public API". The intent's list leaves out this copy, but `core-principles.md` asks a removal to sweep every reference.
- **Left alone:** `CHANGELOG.md` history, the ADRs, the shell-command fixture in `scripts/ai-skills/approve-guard.test.ts`, and the review pass files that use the same words for other checks.

### Budgets

**The always-on rules.** `measureAlwaysOnRules` puts them at 4,993 of 5,000 words on `origin/main` at 4fb9a824, which includes #664 and #665. #641 is expected to add its 7-word routing line, and its fit review measured the result at up to 5,000, so expect the set to sit at about 5,000 when B5 starts. The Q18 text B5 removes is 11 words in `core-principles.md` and 28 in `autonomous-bug-fixing.md`, so B5 frees about 39 words and adds none. `code-standards.md` is `load: paths`, and `acceptance-criteria.md` and `pr-description.md` aren't always-on either. Every child's verify `build` row runs the ceiling check.

**Skill lines**, measured with `measureSkillLoad`:

| Skill | Loaded lines | Room under 120 |
| --- | --- | --- |
| `prism-verify` | 70 | 50 |
| `prism-review` | 52 | 68 |
| `prism-implement` | 73 | 47 |
| `prism-architect` | 99 | 21 |
| `prism-onboard` | 60 | 60 |
| `prism-plan`, with `.prism/templates/plan.md` | 118 | 2 |
| `prism-intent`, with `.prism/templates/intent.md` | 118 | 2 |

So B3 extends `prism-plan`'s existing bug line and the template's sentence on `proof fails on main` instead of adding lines, and B2a leaves `intent.md` and `prism-intent` alone.

## Affected systems

```text
scripts/ai-skills/hooks/verify/catching.mjs
scripts/ai-skills/hooks/verify/catching.d.mts
scripts/ai-skills/verify-catching.test.ts
scripts/ai-skills/__fixtures__/catching/**
scripts/ai-skills/hooks/verify/evidence.mjs
scripts/ai-skills/hooks/verify/evidence.d.mts
scripts/ai-skills/verify-evidence.test.ts
scripts/ai-skills/__fixtures__/evidence/**
scripts/ai-skills/plan-folder-citations.ts
scripts/ai-skills/plan-folder-citations.test.ts
scripts/ai-skills/hooks/verify/record.mjs
scripts/ai-skills/hooks/verify/record.d.mts
scripts/ai-skills/verify-record.test.ts
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/plan-runtime-delivery.test.ts
scripts/ai-skills/plan-templates.test.ts
scripts/ai-skills/hooks/plan/tasks.mjs
scripts/ai-skills/hooks/plan/tasks.d.mts
scripts/ai-skills/plan-tasks.test.ts
scripts/ai-skills/hooks/plan/stop-paths.mjs
scripts/ai-skills/hooks/plan/stop-paths.d.mts
scripts/ai-skills/plan-stop-paths.test.ts
scripts/ai-skills/review-reconcile.test.ts
scripts/ai-skills/review-reconcile.fixtures.json
scripts/ai-skills/config-*.test.ts
.ai-skills/config.json
.ai-skills/config.schema.json
.prism/architect/_toolkit/review-runtime.md
.claude/architect/_toolkit/review-runtime.md
.codex/architect/_toolkit/review-runtime.md
.cursor/architect/_toolkit/review-runtime.md
templates/install/.prism/architect/_toolkit/review-runtime.md
.prism/architect/_toolkit/plan-authoring.md
.claude/architect/_toolkit/plan-authoring.md
.codex/architect/_toolkit/plan-authoring.md
.cursor/architect/_toolkit/plan-authoring.md
templates/install/.prism/architect/_toolkit/plan-authoring.md
.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
.prism/templates/acceptance-criteria.md
.claude/templates/acceptance-criteria.md
.codex/templates/acceptance-criteria.md
.cursor/templates/acceptance-criteria.md
templates/install/.prism/templates/acceptance-criteria.md
.prism/templates/plan.md
.claude/templates/plan.md
.codex/templates/plan.md
.cursor/templates/plan.md
templates/install/.prism/templates/plan.md
.prism/templates/plan-small.md
.claude/templates/plan-small.md
.codex/templates/plan-small.md
.cursor/templates/plan-small.md
templates/install/.prism/templates/plan-small.md
.prism/templates/pr-description.md
.claude/templates/pr-description.md
.codex/templates/pr-description.md
.cursor/templates/pr-description.md
templates/install/.prism/templates/pr-description.md
.prism/rules/acceptance-criteria.md
.claude/rules/acceptance-criteria.md
.codex/rules/acceptance-criteria.md
.cursor/rules/acceptance-criteria.mdc
templates/install/.prism/rules/acceptance-criteria.md
.prism/rules/pr-description.md
templates/install/.prism/rules/pr-description.md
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
REVIEW.md
templates/install/REVIEW.md
.prism/review/intent-scope.md
.claude/review/intent-scope.md
.codex/review/intent-scope.md
.cursor/review/intent-scope.md
templates/install/.prism/review/intent-scope.md
.prism/references/shipping-flow.md
.claude/references/shipping-flow.md
.codex/references/shipping-flow.md
.cursor/references/shipping-flow.md
templates/install/.prism/references/shipping-flow.md
.ai-skills/skills/prism-verify/**
.claude/skills/prism-verify/**
.cursor/skills/prism-verify/**
.claude/agents/prism-verify.md
.codex/agents/prism-verify.toml
.ai-skills/skills/prism-review/**
.claude/skills/prism-review/**
.cursor/skills/prism-review/**
.claude/agents/prism-review.md
.codex/agents/prism-review.toml
.ai-skills/skills/prism-plan/shared.md
.claude/skills/prism-plan/**
.cursor/skills/prism-plan/**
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
.ai-skills/skills/prism-onboard/shared.md
.claude/skills/prism-onboard/**
.cursor/skills/prism-onboard/**
.claude/agents/prism-onboard.md
.codex/agents/prism-onboard.toml
CHANGELOG.md
docs/what-prism-writes.md
docs/workflow.md
docs/parameterization.md
```

## Children

Each child is a standard ticket with its own GitHub issue under #650. Its plan folder is `.prism/plans/prism-<issue>/`, named for that issue, and its spec's `child:` line is the ID in the first column. A child can't share the epic's number, because a `prism-650-*` branch resolves to this folder.

| ID | Issue | Delivers | Group | Depends on |
| --- | --- | --- | --- | --- |
| B1 | #658 | `verify/catching.mjs` and its sidecar: base and head runs, one call per test file, in a per-run worktree under `<toplevel>/.prism-catching/` added with hooks off, the control run, `testFileCommand` and a blocked reason that names it, `catch` and `preserve` enforcement from task markers and the small-plan lines, the `preserves behavior` field in `plan/tasks.mjs`, the Tasks and subjects section of `plan-chain-scripts.md`, and `TASK_FIELD_KEYS` in `plan-folder-citations.ts` and its test, JSON output and exit codes, tests that pin the tree and index, and its section in `review-runtime.md` | 1 | none |
| B2a | #659 | The `Evidence (<machine\|human>, <kind>)` tag and the four kinds in `acceptance-criteria.md`'s Gradeability Bar, a `human` line limited to `capture`, and the matching lines in `plan-authoring.md` | 1 | none |
| B2b | #660 | `verify/evidence.mjs` and its sidecar: the format in its header, the criterion and Evidence-line reader, the one writer keyed by criterion ID with `missing` rows, and tests for no duplicates at one head and for missing never reading as met | 1 | none |
| B3 | #661 | Verify runs `catching.mjs` and writes `evidence.md` through `record.mjs` in one report, the carry rule for records, `preserve` files' records, the two `HOOK_RUNTIME_FILES` lines, `evidence.mjs`'s section in `review-runtime.md`, both markers in the existing lines of `prism-plan`, `.prism/templates/plan.md`, `prism-implement`, and `plan-small.md`, PRISM's `testFileCommand`, `prism-onboard` proposing it beside `commands.test`, its `docs/parameterization.md` entry, `docs/what-prism-writes.md`, and an unmarked fixture plan that still passes | 2 | B1, B2b |
| B4 | #662 | Review grades from `evidence.md` (met only on `pass`, a stale file unmet, a folder without the file graded the old way), the `## Evidence` section that opens the PR body, the shipping-flow sync, the narrowed AC section in `pr-description.md`, and `docs/workflow.md` | 2 | B2b |
| B5 | #663 | `riskPaths` in `stop-paths.mjs` and in the schema with `testFileCommand`, risk-path enforcement in `catching.mjs` (`preserve` for a task marked `preserves behavior: yes`, `catch` otherwise) and verify's `test` row, the `riskPaths` entry in `docs/parameterization.md`, the Q18 sweep of every copy in the Design list, and I2's `CHANGELOG.md` section | 3 | B1, B3, B4, and I1's A2 merged |

## Merge order

B1, B2a, and B2b run in parallel. Then B3 and B4 run in parallel, then B5.

- **Group 1 owns disjoint files.** B1 alone writes `review-runtime.md`, `plan-chain-scripts.md`, `plan/tasks.mjs`, and `plan-folder-citations.ts` and its test in this group, and B2b's format lives in its module's header until B3 adds the doc section.
- **B3 waits for B1 and B2b**, because it wires both modules into verify.
- **B4 waits for B2b only.** It grades from the format B2b writes and the kinds this spec fixes, so it doesn't wait for B2a.
- **B3 and B4 own disjoint files.** B3 holds the verify side, `prism-onboard`, `docs/parameterization.md`, and `docs/what-prism-writes.md`. B4 holds the review side, the PR template and its rule, `shipping-flow.md`, and `docs/workflow.md`.
- **B5 waits for B1 and B3**, whose scripts it extends. It also waits for B4, which holds `REVIEW.md` and `docs/workflow.md` before B5's sweep edits them.
- **B5 is one PR, or the last part of a stack.** The Q18 sweep lands with the risk checks, so no merge on main leaves neither in place.

**Files shared with the I1 epic (#649).** These follow the rule both epic specs use: for any file both epics need, the child that starts second waits for the other's merge.

- B5 starts its `.ai-skills/config.schema.json` and `config-*.test.ts` edits after I1's A2 merges, as both specs fix.
- B3 and I1's A1 both list `scripts/ai-skills/update.ts` and `update.test.ts`.
- B3, B5, and I1's A4 all list `.ai-skills/config.json`. A4 and B3 could start together, so the coordinator starts them one after the other, and the second waits for the first's merge.
- B3 and I1's A3 both list `docs/what-prism-writes.md`, and B4, B5, and A3 all list `docs/workflow.md`.
- B5 and I1's A3 and A7 all write `CHANGELOG.md`, under the same rule: whichever starts second waits for the other's merge.
- No I2 child edits `hook-runtime.md`, so B1 never waits on A2. B1 documents its script in `review-runtime.md`, which no I1 child lists.

## Decisions

- **Open question 1 is settled on its default: `evidence.md` in the plan folder, written only by `verify/evidence.mjs`.** `plan.md` stays short, and verify has no Edit or Write tool, so a script is already how it records results. `record.mjs` calls the writer from the same report that writes `## Verification`, so a verify run can't write one file without the other.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (its verify/evidence.mjs section names that module's header as the one home of the format, and its verify/record.mjs section composes and checks both files before writing either)
- **Open question 2 is settled on its default: any base failure counts as catching, a missing import included.** Telling an import error from a failed assertion needs per-runner parsing. A control run of one unchanged test file on the base checkout comes first, and the run is `blocked` when the control fails. Without the control, a base checkout that can't load its packages would make every test read as catching.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/catching.mjs section, The control and Outcomes: any base failure, an import the base lacks included, reads `catches`)
- **Open question 3 is settled on its default: a top-level `riskPaths` key, not a `stopPaths` kind.** A stop-path match sends the plan to a person, which brings back the human tier Hunter ruled out. The risk set also takes in `stopPaths.contract`, so the Stop paths exemption's contract half has a check behind it once the review's pause on shared types is gone.
  - → promoted to `.prism/architect/_toolkit/plan-chain-scripts.md` (the Stop paths section: the risk set stops nothing and takes in `stopPaths.contract`)
- **Open question 4 is settled on its default: the Q18 sweep reaches every copy, `docs/workflow.md` included.** That copy was missing from the intent's list, and a search for the phrases found it. The dependency proposal and the destructive-git pause stay. A contract change the approved intent doesn't call for still goes to the person, as an intent change, which is the line `prism-spec` already holds.
  - → no promotion needed (a one-time sweep that landed in #698; the control left behind the Affected systems exemption is stated in the Stop paths section of `plan-chain-scripts.md`)
- **Q19's "bug fixes" means a bug ticket's test carries the `proof fails on main: yes` marker.** A folder plan records no ticket type, and reading the tracker's label would put `gh` and the network into verify. The plan stage marks a bug's failing-test task, and the session writes the marker line into a small bug ticket's `plan.md`. The miss is a bug ticket whose producer forgets the marker. Its test is still reported, and a `test` criterion whose file doesn't catch still grades unmet in review.
  - → no promotion needed (the marker's producers, `prism-plan`'s bug-task line and `prism-implement`'s small-ticket line, carry the rule where it acts, graded `pass` in B3's `evidence.md`; rejecting the tracker label was a one-time design call)
- **Verify enforces only Q19's set and the tasks marked `preserves behavior: yes`, and review grades every `test` criterion on whether it caught.** A `test` criterion whose file passes on base gets a `weak` record and grades unmet, unless a `preserves behavior: yes` task lists the file. Verify doesn't fail it, so unmarked plans keep passing verify, as Q19 asks.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/record.mjs section, the Test records table: `passes-on-base` is `weak` unless the file is enforced `preserve`)
- **Hunter's ruling (2026-12-06): on a risk path, the check splits by task type.** In his words: "Risk-path task that changes behavior: new tests must fail on old code. Task marked behavior-preserving: new tests must pass on BOTH old and new code, proving the refactor kept behavior." It answers the fit review's question about a test that pins existing behavior on a risk path, which the catching check alone would fail.
  - A task is marked with a `preserves behavior: yes` field beside `proof fails on main`, and a small plan with the same line above `## Verification`, where `verify/record.mjs` leaves it alone. The spelling mirrors `proof fails on main: yes` and stays clear of the `behavior change:` field.
  - The mark is enforced wherever it is set, not only on a risk path, because a person who marks a refactor has asked for that proof, and a mark that worked only on risk paths would make the plan stage know the risk set. Unmarked plans are unaffected.
  - Only a task whose tests call names that exist on base is marked. A test that calls a name the refactor creates, renames, moves, or re-signs fails on base, so the mark would fail verify. An interface-changing refactor stays unmarked, and on a risk path its changed tests catch on their own.
  - B1 owns the field and the check, B3 the producers and the records, and B5 the risk-path split.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/catching.mjs section, Which files are enforced: an unmarked task listing a risk-path file enforces `catch`, a `preserves behavior: yes` task enforces `preserve`)
- **The catching check judges each test file, not each test case.** Any runner reports a file's result through its exit code, and a case-level verdict needs per-runner parsing. The cost is that a file holding one catching case and one useless new case reads as catching.
  - → no promotion needed (`review-runtime.md` the verify/catching.mjs section, The command, already runs one call per file; the per-case alternative stays in this spec's Options considered)
- **The base checkout is a detached worktree in a unique per-run directory under `<toplevel>/.prism-catching/`, added with git hooks off (corrected at B1's retro, 2026-12-06).** A worktree in the system temp directory can't reach the repo's installed packages, and one directly in the working tree shows up as untracked, so the run appends `/.prism-catching/` to `info/exclude` and leaves `.gitignore` alone. The git common dir, this Decision's first choice, lost to B1's review: jest-haste-map ignores every path containing `/.git/`, so a Jest repo found no tests there and every enforced run read `blocked`. Known gap: Jest doesn't read gitignore, so a concurrent Jest run in the same checkout, or a stale leftover, can collect the copies. Parallel verify runs share the checkout, so each run removes only its own directory. B1's tests prove that turning hooks off stops `post-checkout` on `git worktree add`, and that a TypeScript test runs in a worktree of PRISM itself.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/catching.mjs section, The base side, as corrected at B1's retro, with the jest-haste-map reason)
- **The per-file test command is a top-level `testFileCommand` key, with the test file paths appended as arguments.** Verify runs every `commands` key as a check, and `commands.test` runs the whole suite. Appending the paths fits the runners named in the intent's Unknown without a placeholder syntax.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/catching.mjs section, The command: `testFileCommand` with the quoted path appended after one space)
- **The schema entries for `testFileCommand` and `riskPaths` land in B5.** I1's A2 holds `config.schema.json` in its group 2, and B5 is the one I2 child that runs after A2's merge. Until then the validator accepts the key unlisted, because it doesn't enforce `additionalProperties`.
  - → no promotion needed (merge sequencing; both keys sit in `.ai-skills/config.schema.json` at `ea5d9103`)
- **B3 adds both new modules to `HOOK_RUNTIME_FILES`.** It is the child that makes the delivered verify skill call them, so no merge on main delivers a skill that names an undelivered script. That keeps `update.ts` out of group 1, where B1 and B2b would both need it.
  - → no promotion needed (merge sequencing between B1, B2b, and B3; it shipped in #694)
- **B1 documents `catching.mjs` in `review-runtime.md`, and `evidence.mjs`'s section waits for B3.** The manifest routes `scripts/ai-skills/hooks/verify/**` to `review-runtime.md`, and `hook-runtime.md` would make B1 wait on I1's A2. Only one group-1 child can hold `review-runtime.md`, so B2b's format lives in its module's header until B3 documents the module.
  - → no promotion needed (merge sequencing; both modules have their sections in `review-runtime.md`)
- **A plan folder with no `evidence.md` is graded the old way.** That plan was verified before B3, and its next verify run writes the file. A plan verified after B3 always has one, because one `record.mjs` call writes both files.
  - → promoted to `.prism/review/intent-scope.md` (grading section: a folder without `evidence.md` was verified before the record existed and is graded by the bullets as written)
- **The full-suite requirement reuses `commands.test`.** Verify already runs the whole suite on every source change. B5 makes an unset `test` command `blocked`, not `n/a`, on a risk-path change.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md` (the verify/record.mjs section, The `test` row beside a risk list: `n/a: not configured` is refused and an unrun suite reads `n/a: blocked`)
- **The always-on rule set shrinks by about 39 words.** It measures 4,993 on `origin/main` at 4fb9a824, and is expected to sit at about 5,000 after #641. B5 removes 11 words from `core-principles.md` and 28 from `autonomous-bug-fixing.md`, and no I2 child adds always-on text. B2a's and B4's rule edits stay in `acceptance-criteria.md`, which is `load: paths`, and `pr-description.md`, which is `load: skill`.
  - → no promotion needed (a budget snapshot for this epic; `wc` shows 40 words removed, `core-principles.md` 148 to 136 and `autonomous-bug-fixing.md` 92 to 64)
- **B5 writes I2's `CHANGELOG.md` section under `[Unreleased]`.** The outcome ships to adopting repos, and `.prism/architect/_toolkit/npm-packaging.md` says the changelog is the one release note an installed package carries, because `docs/` isn't in the package. B5 is the last child, so it can describe every child's change at once.
  - → no promotion needed (a one-time delivery call; I2's section landed under `[Unreleased]` in #698)
- **`prism-plan` and `prism-intent` each load 118 of their 120 lines, and both counts include their template.** So B3 extends `prism-plan`'s existing bug-task line, and the template's sentence on `proof fails on main`, for both markers instead of adding lines, and B2a leaves `intent.md` and `prism-intent` alone. An `OVER_CAP_ALLOWLIST` entry with its reason is the fallback.
  - → no promotion needed (a line-budget snapshot that steered B2a and B3; the cap itself lives in the build check)
- **Once I1's A4 (#653) merges, write `load-bearing` inside A4's globs only in backticks or right after a double quote.** A4's ratchet entry fails a new bare copy of the phrase and reads those two forms as a quotation. A child that removes an existing copy inside those globs runs `ratchet.mjs --update` and lists `.prism/patterns-baseline.json` in its spec's Affected systems, so the baseline shrinks with the removal, and a second child that needs the baseline waits for the first one's merge. The known copies sit in files a child of either epic edits: 1 in `.prism/rules/pr-description.md`, which B4 edits, 1 in the `prism-architect` skill, which B5 edits, and 3 in `audit-workflow.md`, which I1's A6 edits. Each count is for the source file, and the build repeats it in that file's generated copies. I1's A3 owns the `commands.patterns` row in `.prism/rules/verification-commands.md`, and no other child edits that row. Children run in parallel, so without this rule two children editing the same baseline or row collide, and a new bare copy fails CI only after A4 lands.
  - → no promotion needed (cross-epic coordination; I1's A4 ratchet now enforces the phrase rule)

## Fit review

round 1: proceed with changes
  - intent-level: Proposed outcome 5 and Requirement 10 enforce the catching check on a risk path's new tests whatever the marker says, so a new test that pins existing behavior there (a characterization test before a refactor, or backfilled coverage) passes on base and fails verify, while the same change with no new test passes (Design, Risk paths section); recommended ruling: a risk-path task that changes behavior keeps the catching check, and a task marked behavior-preserving instead needs its new tests to pass on base and at head; this touches B5 only, so groups 1 and 2 can run while the person rules
  - Design, The catching-test check section, steps 3 and 5: run `testFileCommand` once per test file on each side, because one invocation over every file returns one exit code and the per-file verdict can't be read from it
  - Design, The catching-test check section, step 3: each run adds its worktree in its own unique directory under `<git common dir>/prism-catching/` and removes only that one, because parallel verify runs share the common dir; add it with git hooks off so a repo's post-checkout hook never runs there; run both sides from their worktree root
  - Design, The evidence record section (Missing) and Review section: a machine Evidence line with no kind is a legacy line, not `missing`: verify runs its procedure and records `pass` or `fail` with kind `none`, and review grades that; as written, every plan an adopting repo or an I1 child wrote before B2a grades all-unmet on its first verify after B3, which Requirement 13 doesn't cover; `missing` stays for a criterion the report doesn't cover
  - Design, The Evidence line section (B2a): the template maps today's evidence onto the four kinds: `inspected` file-state evidence (Gradeability Bar rule 3) and a criterion that existing behavior still holds are `log`, never `test`, because a `test` that passes on base grades `weak`
  - Requirements 3 and 9, Design, Verify section: say how an adopting repo gets `testFileCommand` before its first marked bug ticket, since B3's `prism-plan` line starts marking bug tasks and an unset key with an enforced file is `blocked`; recommended: the blocked `why` names the key, `prism-onboard` proposes it beside `commands.test`, and its `docs/parameterization.md` entry lands in B3 (add the onboard skill paths to Affected systems)
  - Design, The Q18 sweep section (`prism-architect`): two clauses hold the check-in, the Premise gate's "redesigning a public interface or shared type, stop and tell the person" and the in-scope crack's "stop and tell the person first"; name both, and note `AGENTS.md`'s two copies regenerate from the rules
  - Design, Review and the PR body section: `reconcile.mjs` never requires a heading whose placeholder says "Delete this section", so `## Evidence` is optional on every branch and `shipping-flow.md` is what writes it on a folder-plan branch; reword so B4 doesn't test for a requirement that won't exist
  - Decisions (always-on budget): #641's routing line is 7 words (its fit review measured 4,993 to 5,000), so say 5,000 or "about", not 4,998; nothing else changes, because no I2 child adds always-on words
  - Scope idea accepted, as a Decision: B5 writes I2's `CHANGELOG.md` section, because the outcome ships to adopting repos and the changelog is the one release note an installed package carries; add `CHANGELOG.md` to Affected systems and B5's Delivers, and list it under Files shared with I1, where A3 and A7 also write it and the child that starts second waits; match I1's note that A4 and B3 start one after the other on `.ai-skills/config.json`
round 2: proceed with changes
  - Design, The Evidence line section, against Design, Verify section (records bullet) and Decisions (Verify enforces only Q19's set): the `test` kind says the file fails on base and "never `test`" for a behavior-still-holds criterion, while verify records a `preserve` file that passes on base as `pass` and the Decision exempts it from `weak`; make the template's `test` kind also cover a file a `preserves behavior: yes` task lists, which must pass on base and at head, so the template and the records agree
  - Design, Verify section (the markers' producers) and Decisions (Hunter's ruling, the cost bullet): the producer lines say a task that changes no behavior gets `preserves behavior: yes`, but a rename, move, or signature refactor changes the names its tests call, so its changed tests fail on base and the mark fails verify; the `prism-plan` line, the `plan.md` template sentence, and `plan-small.md` mark only a task whose tests call names that exist on base, and an interface-changing refactor stays unmarked, where on a risk path its changed tests catch on their own
  - Children, B1 row, and Merge order (group 1): `plan-folder-citations.ts` keeps its own `TASK_FIELD_KEYS` list, without `preserves behavior`, so the lint counts the new field as a gotcha line and fails a task that also has two gotchas; B1 adds the key there and to its test, and the B1 row names `plan-folder-citations.ts` and its test, which sit in Affected systems with no child owning them, as B1's alone in group 1
round 3: proceed

## Retro

.prism/retros/prism-650/2026-12-07-prism-650.md
