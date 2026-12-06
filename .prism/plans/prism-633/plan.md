---
title: Ship the git hooks and git gates switched on
ticket: PRISM-633
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T7
Group 3: T8
Group 4: T9
Group 5: T10
Group 6: T12
Then T2 and T3 in parallel after T1, and T11 after T12; then T6; then T4 and T5 in parallel.

### T1: Add the shared config-defaults module and its absent-key merge

- files: scripts/ai-skills/lib/config-defaults.ts, scripts/ai-skills/config-defaults.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/config-defaults.test.ts
- proof fails on main: yes
- depends on: none

Tests cover each key judged on its own: a present `false`, an entry with `"command": ""`, a non-object `hooks` or `gitHooks`, no empty `gitHooks: {}`, the tab and space indent read, the final newline kept, no write when nothing is added, and `--dry-run` writing nothing.

### T2: Detect the formatter and linter into gitHooks entries

- files: scripts/ai-skills/lib/detect-git-hooks.ts, scripts/ai-skills/lib/propose-commands.ts, scripts/ai-skills/detect-git-hooks.test.ts, scripts/ai-skills/propose-commands.test.ts
- proof: test -f scripts/ai-skills/detect-git-hooks.test.ts && pnpm exec tsx --test scripts/ai-skills/detect-git-hooks.test.ts scripts/ai-skills/propose-commands.test.ts
- proof fails on main: yes
- depends on: T1

Confirm the npm (`npx --no --`) and bun runner spellings against each tool's own docs; never install or download a package to check. Build each fixture repo in a temp dir, as `propose-commands.test.ts` does, so no fixture file needs listing.
Every detected entry's `globs` ends with the spec's fixed excludes (`!.claude/**` and the rest), whatever `hosts` holds; a test asserts them on each tool's entry.

### T3: Carry hooks and gitHooks through the onboarding config layer

- files: scripts/ai-skills/lib/onboarding-config.ts, scripts/ai-skills/lib/onboarding-types.ts, scripts/ai-skills/onboarding-config.test.ts
- proof: grep -q gitHooks scripts/ai-skills/onboarding-config.test.ts && pnpm exec tsx --test scripts/ai-skills/onboarding-config.test.ts
- proof fails on main: yes
- depends on: T1

`defaults` unset fills nothing, so the existing byte-level `writeOnboardingConfig` tests pass unchanged.

### T4: Write the hooks booleans and detected gitHooks from prism init

- files: scripts/ai-skills/init.ts, scripts/ai-skills/init.test.ts
- proof: grep -q gitHooks scripts/ai-skills/init.test.ts && pnpm exec tsx --test scripts/ai-skills/init.test.ts
- proof fails on main: yes
- depends on: T2, T3

Covers AC-1, AC-2, and AC-3 on the Prettier plus ESLint, bare, formatter-only, and linter-only fixtures, plus the none-detected line.

### T5: Accept the blocks in onboard write-config and report gitHooks from prism detect

- files: scripts/ai-skills/onboard.ts, scripts/ai-skills/detect.ts, scripts/ai-skills/onboard.test.ts, scripts/ai-skills/detect.test.ts
- proof: grep -q gitHooks scripts/ai-skills/onboard.test.ts && grep -q gitHooks scripts/ai-skills/detect.test.ts && pnpm exec tsx --test scripts/ai-skills/onboard.test.ts scripts/ai-skills/detect.test.ts
- proof fails on main: yes
- depends on: T2, T3

Covers AC-4: answers with both blocks round-trip, a block the answers omit keeps the one on disk, and a new config with no `hooks` answer gets both booleans.
The answers check accepts an entry whose `command` is `""` with no `globs`, because that is the documented off switch.

### T6: Fill absent defaults from prism update and prism adopt

- files: scripts/ai-skills/update.ts, scripts/ai-skills/adopt.ts, scripts/ai-skills/update.test.ts, scripts/ai-skills/adopt.test.ts
- proof: grep -q commitCleanupPass scripts/ai-skills/update.test.ts && grep -q commitCleanupPass scripts/ai-skills/adopt.test.ts && pnpm exec tsx --test scripts/ai-skills/update.test.ts scripts/ai-skills/adopt.test.ts
- proof fails on main: yes
- depends on: T1, T2

Before starting, merge `origin/main` and confirm it holds PRISM-630's `(part 2 of 3)` squash subject; with none, report `blocked`. If a test outside these files (`git-hooks-delivery`, `plan-runtime-delivery`, `hook-gate`, `cli`, `eject`, `pack-adopt-doctor`) breaks on the config rewrite, report `needs-replan` naming it rather than editing it.

### T7: Describe the new defaults in the architect docs

- files: .prism/architect/_toolkit/hook-runtime.md, .prism/architect/_toolkit/git-hooks.md, .prism/architect/_toolkit/consumer-sync-flow.md, .prism/architect/_toolkit/onboarding.md, .prism/architect/onboarding.md, templates/install/.prism/architect/_toolkit/git-hooks.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/git-hooks.md, .codex/architect/_toolkit/git-hooks.md, .cursor/architect/_toolkit/git-hooks.md, .claude/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/onboarding.md, .codex/architect/_toolkit/onboarding.md, .cursor/architect/_toolkit/onboarding.md, .claude/architect/onboarding.md, .codex/architect/onboarding.md, .cursor/architect/onboarding.md
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && ! grep -q "off until" .prism/architect/_toolkit/hook-runtime.md && grep -q "exclude" .prism/architect/_toolkit/git-hooks.md
- depends on: none

The seed `consumer-sync-flow.md` is a curated twin and is edited by hand; the seed `git-hooks.md` is mirrored by the build. The seed `hook-runtime.md` has no git gates section and stays as it is.
`git-hooks.md` also documents the `!` glob form, the skip when no glob is positive, and the fixed excludes detection writes.

### T8: Describe the new defaults in the verification-commands rule

- files: .prism/rules/verification-commands.md, templates/install/.prism/rules/verification-commands.md, .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && ! grep -q "off until" .prism/rules/verification-commands.md templates/install/.prism/rules/verification-commands.md
- depends on: none

The seed copy is a curated twin and is edited by hand, with the same sentence change as the source.

### T9: Propose gitHooks from prism detect in the onboarding skill

- files: .ai-skills/skills/prism-onboard/shared.md, .claude/skills/prism-onboard/SKILL.md, .cursor/skills/prism-onboard/SKILL.md, .claude/agents/prism-onboard.md, .codex/agents/prism-onboard.toml
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check && ! grep -q "merge .retroEvidence. and .gitHooks." .ai-skills/skills/prism-onboard/shared.md && ! grep -q "Merge the block into" .ai-skills/skills/prism-onboard/shared.md && grep -q "retroEvidence" .ai-skills/skills/prism-onboard/shared.md
- depends on: none

Question 9 has its own hand-merge sentence ("Merge the block into `.ai-skills/config.json` yourself") besides the write step's, and both go.
Covers AC-10. A declined hook is written as `{ "command": "" }`, because an absent entry is refilled by the next update.

### T10: Update the user docs and the changelog

- files: docs/parameterization.md, docs/troubleshooting.md, docs/ai-skills/compatibility.md, docs/adopt-prism.md, docs/what-prism-writes.md, docs/adopting-into-existing-repos.md, CHANGELOG.md
- proof: pnpm run prism:crossref-lint && ! grep -rq "off until" docs && ! grep -q "Off when absent" docs/parameterization.md
- depends on: none

### T11: Give PRISM's own config a gitHooks block and update the schema descriptions

- files: .ai-skills/config.json, .ai-skills/config.schema.json, scripts/ai-skills/git-hooks-pre-push.test.ts
- proof: grep -q crossref-lint scripts/ai-skills/git-hooks-pre-push.test.ts && ! grep -q "Absent means every gate is off" .ai-skills/config.schema.json && pnpm exec tsx --test scripts/ai-skills/git-hooks-pre-push.test.ts scripts/ai-skills/plan-config-schema.test.ts
- proof fails on main: yes
- depends on: T12

Covers AC-9: the test runs the pre-push module with PRISM's real `gitHooks.prePush` on a push that changes a `.md` file and asserts the command ran, not the skip notice. `crossref-lint.ts` ignores its argv, so the file list the hook appends to a command with no `{files}` is harmless.
Both `globs` descriptions in the schema name the `!` exclude form.

### T12: Read a `!` glob as an exclude in the git hooks

- files: scripts/ai-skills/hooks/git-hooks/pre-commit.mjs, scripts/ai-skills/hooks/git-hooks/pre-push.mjs, scripts/ai-skills/git-hooks-pre-commit.test.ts, scripts/ai-skills/git-hooks-pre-push.test.ts
- proof: grep -q exclude scripts/ai-skills/git-hooks-pre-commit.test.ts && grep -q exclude scripts/ai-skills/git-hooks-pre-push.test.ts && pnpm exec tsx --test scripts/ai-skills/git-hooks-pre-commit.test.ts scripts/ai-skills/git-hooks-pre-push.test.ts
- proof fails on main: yes
- depends on: none

Tests cover a staged `.claude/settings.json` skipped by `!.claude/**` beside a matched `src/` file, the `--all` mode, the pre-push `base...sha` diff, and a list of only excludes skipping with a notice.

## Challenge

round 1: blocking 7
  - T2 (blocking, major): the detected preCommit and prePush globs (JS family, `**/*.json`, `**/*.md`, `**/*.yaml`) also match files PRISM writes into the repo: `.claude/settings.json`, `.ai-skills/config.json` and `.prism/.sync-manifest.json` (tab-indented JSON from `update.ts` and the config writer), `.claude/hooks/**/*.mjs`, `.prism/**/*.md`, `.claude/skills/**/SKILL.md`. A consumer on default Prettier fails the first commit of `prism init` or `prism adopt` output and of every update that rewrites them, and the printed `fix` command reformats PRISM-owned files so the next `prism update` backs them up as `.bak` and restores them. The git hook builds each glob as a `:(glob)` pathspec, so it cannot express an exclude. The spec never names this, and AC-7 smoke commits only a hand-made bad file, not adopt's own output. The fix changes the spec approach (narrow the globs, write ignore lines, or teach the hook an exclude), so it is major.
  - T2 (blocking): the proof `pnpm exec tsx --test scripts/ai-skills/detect-git-hooks.test.ts scripts/ai-skills/propose-commands.test.ts` exits 0 with `pass 9` and `fail 0` on the current tree, because tsx skips the missing `detect-git-hooks.test.ts` when another file is listed. It carries `proof fails on main: yes`. A task that adds no test still passes.
  - T3 (blocking): the proof passes on the current tree (exit 0, `pass 26`, `fail 0`) because `onboarding-config.test.ts` already exists and the new tests don't. Add a precondition that fails until a new test exists, such as a `grep -q` for the new test name before the run.
  - T4 (blocking): same pass on the current tree for `init.test.ts` (exit 0, `pass 9`, `fail 0`).
  - T5 (blocking): same pass on the current tree for `onboard.test.ts` and `detect.test.ts` (exit 0, `pass 19`, `fail 0`).
  - T6 (blocking): same pass on the current tree for `update.test.ts` and `adopt.test.ts` (exit 0, `pass 135`, `fail 0`).
  - T11 (blocking): same pass on the current tree for `git-hooks-pre-push.test.ts` and `plan-config-schema.test.ts` (exit 0, `pass 19`, `fail 0`).
  - T7, T8, T9 (non-blocking): each proof runs `pnpm prism:build`, which chains into `pnpm run prism:test`, so none was run. Narrow to `pnpm exec tsx scripts/ai-skills/build.ts --check` after the doc edits. T9's grep also covers only the write-step sentence, not question 9's "Merge the block into `.ai-skills/config.json` yourself".
  - plan (non-blocking): detection reads `package.json` only, so a fresh clone or worktree with no install gets `pnpm exec prettier`, which exits 1 and fails the commit (`.prism/architect/_toolkit/git-hooks.md` says a package-runner miss does not skip). Add a no-install clone case to the AC-7 and AC-8 smoke step, or detect an installed binary.
  - T10, T11 (non-blocking): the `off until` grep misses `docs/parameterization.md` ("Off when absent") and the schema `hooks` description ("Opt-in git gates ... Absent means every gate is off"), so requirement 12 can pass green with them unchanged. Widen the grep.
  - T6 (non-blocking): the spec says this task carries `behavior change:` for existing update and adopt tests, but the plan omits it. A grep of both test files found no whole-config or tree assertion, so it is not blocking.
  - plan (non-blocking): the PRISM-630 part 2 wait is a Decision with no check, and the resume table starts implement right after approval. Add a preflight to T6, or drop the wait.
  - T3 (non-blocking): the spec type `GitHooksPreCommit` requires `globs`, but the documented off switch `{ "command": "" }` has none and the schema allows that. Make `globs` optional in the answers type-check.
  - plan (non-blocking): the AC `pnpm prism:check` passes has no task proof, and AC-7 and AC-8 are human evidence run in the smoke step. Record both results under `## Verification`.

## Decisions

- **Building waits for PRISM-630 part 2 to merge.** Part 2 changes `update.ts`, `adopt.ts`, and `doctor.ts` and adds fields to `RunUpdateSummary` that `configFill` sits beside. Building first would mean a conflict in both files and a second pass over adopt's summary reading; the session holds the build until the merge, and T6 checks for part 2's squash subject before it starts, so the wait does not rest on memory.
- **The fill re-serializes the config, like the `paths.json` merge.** `fillConfigDefaults` parses, adds absent keys, and writes with the file's own indent and final newline, the way `ensureConsumerPathDefinitions` writes `paths.json`. A hand-formatted file loses inline arrays and objects on the one run that adds keys. Splicing keys into the text lost, because a partial `hooks` block needs a position-tracking JSON scanner to save a one-time formatting change.
- **The config fill is not recorded for eject.** The install record's `json-keys` edit holds string values only, and widening it changes PRISM-630's contract and eject. After eject the added keys stay in the consumer's own `.ai-skills/config.json`, where nothing reads them once the runtime is gone.
- **The builder confirms runner and tool flags against docs and never downloads a package.** The `npx --no --` and `bun run` forms and each tool's stdin flag come from memory, not a source read. Running `npx` without `--no` to test one would fetch a package; a wrong form found later is fixed in the detection table, and the AC-7 smoke run checks the Prettier form for real.
- **`"command": ""` is a git hook's off switch.** An absent entry is refilled by the next `prism update`, so deleting an entry cannot turn a hook off. An empty command is present, so the merge leaves it, and the hooks already skip an empty command. A separate `enabled: false` flag lost, because it adds a field the hooks would need to learn to read.
- **AC-7 and AC-8 run as a smoke step after the build, not as a task.** Both are human evidence in a scratch repo, which no task can list as a file. The session runs them before review and records the result under `## Verification`; T4 and T6 carry the machine half. The smoke run also commits adopt's own output and passes the pre-commit hook, checks that Prettier leaves `AGENTS.md`'s PRISM block alone, tries a clone with no install (where `pnpm exec prettier` exits 1 and fails the commit, per `git-hooks.md`), and settles whether Prettier and Biome echo an ignored file unchanged in stdin mode.
- **Detected globs exclude PRISM's own directories, through a new `!` glob form in the git hooks.** Challenge round 1 found the detected globs also match files PRISM writes, such as tab-indented `.claude/settings.json` and `.prism/.sync-manifest.json`, so default Prettier would fail adopt's own output. `prism-architect` ruled proceed with changes: a glob starting with `!` maps to `:(exclude,glob)`, every detected entry appends `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, and `!.ai-skills/**`, and a list of only excludes skips with a notice. Narrowing the globs lost because `.claude/hooks/**/*.mjs` still matches, and writing `.prettierignore` lost because it edits a second consumer file and covers Prettier only. The ruling is intent-level but blocks nothing and ships in the same PR, so it did not go to Hunter; `prism-spec` widened Affected systems by `pre-commit.mjs`, `pre-push.mjs`, and `git-hooks-pre-commit.test.ts` (T12). The PR body lists it so Hunter can veto it.
- **PRISM's own `gitHooks.prePush` takes no excludes.** The ruling covers detected entries only, and in PRISM `.claude/`, `.codex/`, and `.cursor/` are its own build output, which `crossref-lint` already reads whatever files it is handed.
- **An off-switch entry type-checks with no `globs`.** The spec's `GitHooksPreCommit` and `GitHooksPrePush` require `globs`, but `{ "command": "" }` carries none and the schema allows it, so the answers check and the types accept a missing `globs` when `command` is empty. Requiring `"globs": []` beside it lost, because it makes the documented off switch longer for no reader.
- **T6 lists no `behavior change:`.** The spec expected one for update and adopt tests that assert the config's bytes, but neither test file holds a whole-config or tree assertion, so no existing test line is expected to go. A builder who does remove one reports `needs-replan`.
- **AC-11's grep reads past `.prism/plans/`.** Older plans (`issue-488.md`, `prism-544`, `prism-593`) say the gates are off until set, and those are records of what was true then. Editing another ticket's plan is spec content on an unrelated ticket, so the grep is graded on the rules, architect docs, seed, `docs/`, schema, and skill.
- **T4 and T5 wait for T6 through an import edge, not a declared dependency.** `init.ts`, `onboard.ts`, and `detect.ts` import `resolveSelfPrismSource` from `update.ts`, which T6 owns, so `bundles.mjs` holds them until T6 is done although neither needs its result. Moving that import out of `update.ts` to restore the three-way parallel wave lost, because it reshapes a file outside the spec's Affected systems to save one wave.
- **One PR, no stack.** The change passes the stack-split size, but no part has value alone: the merge without callers writes nothing, and the docs without the code describe behavior that isn't shipped. Part lines would also make `bundles.mjs` offer one part at a time, which serializes the build the task cut keeps parallel.

## Verification

## Review

## PR Readiness

Retro:
