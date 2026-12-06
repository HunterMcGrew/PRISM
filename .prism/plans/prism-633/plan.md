---
title: Ship the git hooks and git gates switched on
ticket: PRISM-633
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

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
Every detected entry's `globs` ends with `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, `!.ai-skills/**`, `!REVIEW.md`, and `!AGENTS.md`, whatever `hosts` holds; a test asserts them on each tool's entry.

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

- files: scripts/ai-skills/update.ts, scripts/ai-skills/adopt.ts, scripts/ai-skills/update.test.ts, scripts/ai-skills/adopt.test.ts, scripts/ai-skills/eject.test.ts
- proof: grep -q commitCleanupPass scripts/ai-skills/update.test.ts && grep -q commitCleanupPass scripts/ai-skills/adopt.test.ts && pnpm exec tsx --test scripts/ai-skills/update.test.ts scripts/ai-skills/adopt.test.ts scripts/ai-skills/eject.test.ts
- proof fails on main: yes
- depends on: T1, T2
- behavior change: adopt then eject no longer returns the host fixture to its exact pre-adopt tree, because adopt fills `hooks` into the consumer's `.ai-skills/config.json` and eject keeps that file. The two `pre-adopt tree` tests in `eject.test.ts` allow that one modified path and check the config differs only by the filled keys.
- amended: scripts/ai-skills/eject.test.ts: the build's first `needs-replan`, since the config fill leaves ` M .ai-skills/config.json` after adopt then eject

Before starting, merge `origin/main` and confirm it holds a subject starting `PRISM-630` and ending `(part 2 of 3)`, optionally followed by ` (#<n>)` (PRISM-597 has its own part 2); with none, report `blocked`. If a test outside these files (`git-hooks-delivery`, `plan-runtime-delivery`, `hook-gate`, `cli`, `pack-adopt-doctor`) breaks on the config rewrite, report `needs-replan` naming it rather than editing it.

### T7: Describe the new defaults in the architect docs

- files: .prism/architect/_toolkit/hook-runtime.md, .prism/architect/_toolkit/git-hooks.md, .prism/architect/_toolkit/consumer-sync-flow.md, .prism/architect/_toolkit/onboarding.md, .prism/architect/onboarding.md, templates/install/.prism/architect/_toolkit/git-hooks.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/git-hooks.md, .codex/architect/_toolkit/git-hooks.md, .cursor/architect/_toolkit/git-hooks.md, .claude/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/onboarding.md, .codex/architect/_toolkit/onboarding.md, .cursor/architect/_toolkit/onboarding.md, .claude/architect/onboarding.md, .codex/architect/onboarding.md, .cursor/architect/onboarding.md
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && ! grep -q "off until" .prism/architect/_toolkit/hook-runtime.md && grep -q "exclude" .prism/architect/_toolkit/git-hooks.md
- depends on: none

The seed `consumer-sync-flow.md` is a curated twin and is edited by hand; the seed `git-hooks.md` is mirrored by the build. The seed `hook-runtime.md` has no git gates section and stays as it is.
`git-hooks.md` also documents the `!` glob form, the skip when no glob is positive, and the fixed excludes detection writes.

### T8: Describe the new defaults in the verification-commands rule

- files: .prism/rules/verification-commands.md, templates/install/.prism/rules/verification-commands.md, .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && ! grep -qE "off until|opt-in gates" .prism/rules/verification-commands.md templates/install/.prism/rules/verification-commands.md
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
- proof: pnpm run prism:crossref-lint && ! grep -rqE "off until|opt-in git gates" docs && ! grep -q "Off when absent" docs/parameterization.md
- depends on: none

### T11: Give PRISM's own config a gitHooks block and update the schema descriptions

- files: .ai-skills/config.json, .ai-skills/config.schema.json, scripts/ai-skills/git-hooks-pre-push.test.ts
- proof: grep -q crossref-lint scripts/ai-skills/git-hooks-pre-push.test.ts && ! grep -qE "Absent means every gate is off|set by hand, like features" .ai-skills/config.schema.json && pnpm exec tsx --test scripts/ai-skills/git-hooks-pre-push.test.ts scripts/ai-skills/plan-config-schema.test.ts
- proof fails on main: yes
- depends on: T12

Covers AC-9: the test reads PRISM's real `gitHooks.prePush`, checks its command and globs, and runs the pre-push module in a temp repo with that block's globs and a stub command, asserting it ran rather than skipped; the real command needs PRISM's `package.json`. `crossref-lint.ts` reads argv only for its entry guard, so the file list the hook appends is harmless.
Both `globs` descriptions in the schema name the `!` exclude form.

### T12: Read a `!` glob as an exclude in the git hooks

- files: scripts/ai-skills/hooks/git-hooks/pre-commit.mjs, scripts/ai-skills/hooks/git-hooks/pre-push.mjs, scripts/ai-skills/git-hooks-pre-commit.test.ts, scripts/ai-skills/git-hooks-pre-push.test.ts
- proof: grep -q exclude scripts/ai-skills/git-hooks-pre-commit.test.ts && grep -q exclude scripts/ai-skills/git-hooks-pre-push.test.ts && grep -q GIT_LITERAL_PATHSPECS scripts/ai-skills/git-hooks-pre-commit.test.ts && grep -q GIT_LITERAL_PATHSPECS scripts/ai-skills/git-hooks-pre-push.test.ts && pnpm exec tsx --test scripts/ai-skills/git-hooks-pre-commit.test.ts scripts/ai-skills/git-hooks-pre-push.test.ts
- proof fails on main: yes
- depends on: none

Tests cover a staged `.claude/settings.json` skipped by `!.claude/**` beside a matched `src/` file, the `--all` mode, the pre-push `base...sha` diff, and a list of only excludes skipping with a notice.
Each hook's `runGit` also passes `--no-literal-pathspecs`, leaving the env untouched; a commit and a push run under `GIT_LITERAL_PATHSPECS=1` with an unformatted or lint-failing file still fail.

### T13: Exclude package-manager lockfiles from the detected formatter globs

- files: scripts/ai-skills/lib/detect-git-hooks.ts, scripts/ai-skills/detect-git-hooks.test.ts, .prism/architect/_toolkit/git-hooks.md, templates/install/.prism/architect/_toolkit/git-hooks.md, .claude/architect/_toolkit/git-hooks.md, .codex/architect/_toolkit/git-hooks.md, .cursor/architect/_toolkit/git-hooks.md
- proof: grep -q npm-shrinkwrap scripts/ai-skills/detect-git-hooks.test.ts && grep -q npm-shrinkwrap .prism/architect/_toolkit/git-hooks.md && pnpm exec tsx --test scripts/ai-skills/detect-git-hooks.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T2, T7

The Prettier entry gains `!**/pnpm-lock.yaml`, `!**/package-lock.json`, and `!**/npm-shrinkwrap.json` from their own constant, placed before the PRISM excludes so a detected list still ends with those. The Biome and lint entries stay as they are, and a test asserts both halves. The seed `git-hooks.md` is mirrored by the build.

### T14: Skip a push-gate slot only when the git hook runs the same command

- files: scripts/ai-skills/hooks/git-gates.mjs, scripts/ai-skills/git-gates.test.ts, .ai-skills/config.json, scripts/ai-skills/git-hooks-pre-push.test.ts, .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md
- proof: grep -q "runs a different command" scripts/ai-skills/git-gates.test.ts && pnpm exec tsx --test scripts/ai-skills/git-gates.test.ts scripts/ai-skills/git-hooks-pre-push.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T11, T13
- behavior change: PRISM's own `gitHooks.prePush.globs` becomes `["**/*"]`, so the `git-hooks-pre-push.test.ts` assertion on PRISM's real globs changes with it, and the existing push-gate skip tests in `git-gates.test.ts`, whose hook command differed from `commands.lint`, switch to an equal command so they still test the shim check
- amended: scripts/ai-skills/git-gates.test.ts: challenge round 6 found the proof's `same command` grep already matched an older test title, so it now greps a title only the new tests carry

`runPushGate` skips a `commands.lint` or `commands.format` slot only when the installed git hook's command, trimmed, equals the slot's command, trimmed. Tests cover lint and format with an equal and a different command. `hook-runtime.md` says the skip happens when the git hook runs the same command; the matching `git-hooks.md` sentence goes with the T7 review fixes.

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

round 2: blocking 1
  - T2 (blocking, major): the fixed excludes miss PRISM-written markdown that the Prettier `**/*.md` glob still matches. `REVIEW.md` sits at the repo root and `prism adopt` and `prism update` deliver it, and an `AGENTS.md` carrying PRISM's generated block gets that block rewritten on every update. Run with an existing local Prettier 3.9.10 binary, `--no-config --stdin-filepath REVIEW.md` on the repo's `REVIEW.md` exits 0 and prints different bytes (42 diff lines, the table re-padded). The generated block of `AGENTS.md` fed through the same command differs on 136 of its 531 lines. So the decision's smoke step cannot pass as written ("commits adopt's own output and passes the pre-commit hook", "Prettier leaves `AGENTS.md`'s PRISM block alone"), and AC-7's second commit fails if adopt's output is staged. Fix changes the ruled exclude list in the spec: add `!REVIEW.md`, and decide whether `!AGENTS.md` is excluded or `**/*.md` leaves Prettier's default globs. `prism-architect` should rule on the `AGENTS.md` half, since it hides a consumer-owned file from their formatter.
  - T12 (non-blocking): `plan/commit.mjs` runs `git --literal-pathspecs commit`, which sets `GIT_LITERAL_PATHSPECS=1` in the environment of every hook, and `pre-commit.mjs` passes `process.env` through to its own git calls. In a scratch repo a hook run that way printed `LIT=1` and matched nothing for `:(glob)**/*.json`, where a plain commit matched the file. So on a folder-plan branch every commit through `plan/commit.mjs` skips the formatter check, and AC-7 and AC-8 as written (a person's plain `git commit`) would not show it. T12 already owns both hooks: drop that variable from the env of their git calls, add a test, and add one commit through `plan/commit.mjs` to the smoke step.
  - T8, T10, T11 (non-blocking): the `off until` greps miss other wording of the same claim: the rule's "Two opt-in gates" sentence, `docs/ai-skills/compatibility.md` "two opt-in git gates", and the schema `hooks` description's "set by hand, like features". T11's proof checks one sentence of that description. Grep `opt-in` and `set by hand` in the same files.
  - T11 (non-blocking): the test must run PRISM's `gitHooks.prePush` command, which is `pnpm run prism:crossref-lint`. In a temp repo it finds no `package.json` and fails, and in the real tree it runs the whole lint, so give the test a seam (a stub command substituted in the copied config, or a check on the `failed` notice rather than `skipped`). I did not read `crossref-lint.ts`, so the claim that it ignores its argv is unchecked.
  - T11 (non-blocking): `scripts/ai-skills/git-hooks-config.test.ts` names a test "PRISM's own config, which has no gitHooks block, still passes". It still passes after T11 and its title turns false. The file is in no task and not in Affected systems, and rewriting the line would count as a removed test line, so leave it and tell the review.
  - plan (non-blocking, carried from round 1): the `pnpm prism:check` result has no home. Name it in the `## Verification` step beside the smoke results.
  - Round 1 blocking findings, all confirmed fixed: the T3, T4, T5, T6 and T11 proofs now start with a `grep -q` that exits 1 on the current tree, and T2's `test -f` exits 1. T1's proof exits 1 with `Could not find 'scripts/ai-skills/config-defaults.test.ts'`. T12's two greps exit 1. The T7 to T10 proofs ran their parts apart: `build.ts --check` and `prism:crossref-lint` exit 0, and each task's `! grep` or `grep` conjunct exits 1 on the current tree, so none passes before its change. Proofs run: 12 of 12, none skipped, no aggregate command. `bundles.mjs` reports no duplicate claim, cycle, or unlisted file, and `auto-approve.mjs --check` fails only on the challenge rounds.

round 3: resolved 1
  - T12 (non-blocking): the proof's two `grep -q exclude` checks do not guard requirement 15. A builder who adds the `!` form and skips `--no-literal-pathspecs` and its `GIT_LITERAL_PATHSPECS=1` tests still passes. Add `grep -q GIT_LITERAL_PATHSPECS` for both test files to the proof.
  - T6 (non-blocking): origin/main holds PRISM-630 part 1 only (`11368c60`, `(part 1 of 3)`), so the preflight reports `blocked` until part 2 merges. Name the check as a grep for a subject starting `PRISM-630` and ending `(part 2 of 3)`, because `1706d91b` (PRISM-597, `(part 2 of 3)`) is already on origin/main and satisfies a bare `(part 2 of 3)` grep.
  - plan (non-blocking): the T4 and T5 import edge on `update.ts` holds both behind T6, so a part 2 that has not merged stalls them too. The Decision already accepts this, and T1 to T3 and T7 to T12 can build while T6 waits.
  - Round 2 blocking finding, confirmed fixed: the spec, T2, and the Decisions now exclude `!REVIEW.md` and `!AGENTS.md`. In a scratch repo (git 2.56.1) `:(glob)**/*.json`, `:(glob)**/*.md`, and `:(exclude,glob)` for `.claude/**`, one root `.md`, and another root `.md` left only `src/a.json`. A list of excludes alone returned the whole tree minus the excluded paths, which confirms the skip-when-no-positive-glob check. With `GIT_LITERAL_PATHSPECS=1` the same pathspecs matched nothing, and `git --no-literal-pathspecs` restored `src/a.json` for both `diff --cached` and `ls-files`. So the flag fixes the `plan/commit.mjs` case and the env still passes through. The templates/install root ships `AGENTS.md.tmpl` and `REVIEW.md` only, so no other PRISM-written root file matches the globs.
  - Proofs run: 8 open tasks' first conjuncts (T1 to T6, T11, T12) each exit 1 on the current tree, T7, T8 and T12's `! grep` or `grep` conjuncts exit 1, and `build.ts --check` and `prism:crossref-lint` exit 0. Not run: T9 and T10's grep conjuncts, which sit behind route gates for docs I did not read, and whose proof text is unchanged since round 2 ran them. No aggregate command ran, and `git status --porcelain` was unchanged after the runs. `bundles.mjs` reports no duplicate claim or cycle, and `auto-approve.mjs --check` fails only on the round 2 blocking line.

round 4: clean
  - T6 (non-blocking): the amendment holds. The proof's `grep -q commitCleanupPass` exits 1 on HEAD's `update.test.ts` and `adopt.test.ts` (0 hits each). With the build's in-progress `update.ts` and `adopt.ts`, the test run exits 1 with `ℹ fail 2`, and both failures are the `for` loop in `scripts/ai-skills/eject.test.ts` ("adopt then eject returns ... to its pre-adopt tree"), which read ` M .ai-skills/config.json` at line 1037 against an expected status without it. So "the two tests" is two cases of one loop, `eject.test.ts` is listed with `behavior change:` and sits in the spec's Affected systems, and the working diff removes no line from `update.test.ts` or `adopt.test.ts`.
  - T6 (non-blocking): the preflight says the subject ends `(part 2 of 3)`, but the real squash subject is `PRISM-630: Record what adopt changes and let eject reverse it (part 2 of 3) (#639)`, which a literal end-anchored check misses and would report `blocked`. It is met now, because `881ee09b` is in the branch history. Reword to allow GitHub's trailing ` (#<n>)`, as `plan/tasks.mjs` does for part subjects, before a re-dispatch re-runs it.
  - plan (non-blocking): the eject outcome is a choice that weakens PRISM-630 part 2's adopt-then-eject guarantee for `.ai-skills/config.json`, and `docs/what-prism-writes.md` still calls eject the inverse of adopt without saying the filled keys stay. The Decision records it, so list it in the PR body for Hunter's veto, and say it in that docs section if the review wants it.
  - Other adopt and update callers run green against the working tree: `cli`, `cli-bundle`, `cli-entry`, `git-hooks-delivery`, `plan-runtime-delivery`, `hook-gate`, `pack-adopt-doctor`, `pack-onboard`, and `doctor` each exit 0 with `fail 0`.
  - Round 3 findings, all confirmed fixed: T12's proof greps `GIT_LITERAL_PATHSPECS` in both test files, and T6 names the `PRISM-630` subject check. Proofs run: 1 of 1 open tasks (T6), 11 done tasks skipped, no aggregate command, and `git status --porcelain` unchanged after the runs. `bundles.mjs` reports T6 alone with no duplicate claim or cycle, and `auto-approve.mjs --check` passes.

round 5: clean
  - T13 (non-blocking): the Biome half changes nothing. Biome's configure guide lists `composer.lock`, `npm-shrinkwrap.json`, `package-lock.json`, `pnpm-lock.yaml`, and `yarn.lock` as protected files it never emits diagnostics for, and the Biome entry's globs (JS family, `**/*.json`, `**/*.jsonc`) never match `pnpm-lock.yaml` at all. Drop the Biome excludes and their test half, or keep them knowing they are redundant. No Biome binary is installed here, so a Biome run was not made.
  - T13 (non-blocking): the Prettier half holds. Prettier 3.9.10 (thrive's binary, `--no-config --stdin-filepath pnpm-lock.yaml`) on PRISM's `pnpm-lock.yaml` exits 0 and prints 979 differing lines. In a scratch repo (git 2.56.1) `:(exclude,glob)**/pnpm-lock.yaml`, `**/package-lock.json`, and `**/npm-shrinkwrap.json` beside `:(glob)**/*.yaml` and `**/*.json` drop the root and the nested copy of each and leave `keep.yaml` and `sub/keep.json`.
  - plan (non-blocking): the Decision's "Prettier 3.9.10 rewrites both PRISM's lockfile and thrive's" is not true of thrive's own checkout, whose `.prettierignore` lists `pnpm-lock.yaml` and `package-lock.json`. There the same stdin run on its lockfile printed 0 differing lines under the name `pnpm-lock.yaml` and 45019 under `foo.yaml`. So Prettier echoes an ignored file unchanged in stdin mode, which answers that smoke-step question for Prettier, and T13 covers repos with no ignore line. Reword the clause.
  - T13 (non-blocking): `spec.md` requirement 1 and the Prettier row of its Detection table still list globs with no lockfile excludes, and `CHANGELOG.md` says detected entries end with excludes "for the files PRISM writes". Ask `prism-spec` for one line each, so the review does not read the extra excludes as drift. I did not read `docs/`, which a route gate held, so its excludes wording is unchecked.
  - plan (non-blocking): the same class has one case no task names, from memory and not run. Yarn Berry commits `.yarn/releases/*.cjs` by default and often `.pnp.cjs`, and both match the `**/*.cjs` glob in the Prettier and ESLint entries. Decide whether that is in scope or goes in the PR body.
  - plan (non-blocking): the ruling holds and is not major. Every T13 file sits in the spec's Affected systems, no acceptance criterion names the glob list, and the detect-git-hooks test file was added on this branch, so rewriting its expected globs needs no `behavior change:`.
  - Round 4 findings carry no blocking item. Proofs run: 1 of 1 open tasks (T13), 12 done tasks skipped, no aggregate command. Its first two `grep -q` conjuncts each exit 1 on the current tree, `detect-git-hooks.test.ts` exits 0 with `pass 12` and `fail 0`, and `build.ts --check` exits 0 with `prism:check passed.` `git status --porcelain` was unchanged by the runs. `bundles.mjs` reports T13 alone with no duplicate claim or cycle, and `auto-approve.mjs --check` passes.
round 6: blocking 1
  - T14 (blocking): the proof's first conjunct passes on the pre-change tree. `grep -q "same command" scripts/ai-skills/git-gates.test.ts` exits 0 at HEAD, with 1 hit at line 303, the cleanup-pass test's message "the retry of the same command goes through". The two test files and `build.ts --check` are green at HEAD per `## Verification` (not rerun on a clean HEAD here), and a new test the grep does not name cannot make the proof fail, so the proof exits 0 before any change while the task carries `proof fails on main: yes`. Grep for a name only a new test carries, such as the exact title of the new equal-command lint test, and keep the equal and different cases for lint and format each under their own title.
  - T14 (non-blocking): its `behavior change:` text names only the `git-hooks-pre-push.test.ts` globs assertion. The skip tests in `scripts/ai-skills/git-gates.test.ts` at HEAD (the `withGitHooksRepo` cases, such as "lint is skipped and announced" and the format case near line 651) all set the hook command to `eslint {files}` against a different counting `commands.lint`, so each is rewritten to an equal command. The field is present and the file is listed, so the commit gate allows it, but the text should name them so the review reads the change as intended.
  - T14 (non-blocking): the equal-command rule is necessary but not sufficient. When the hook's command equals the slot's and the entry's globs match none of a push's files, `pre-push.mjs` skips with a notice and the gate skips too, so no lint runs. PRISM's own `["**/*"]` avoids that, and a detected entry carries `{files}` where `commands.lint` usually does not, so it rarely hits the case, though I did not check what `propose-commands.ts` writes. Say it in `hook-runtime.md` so the sentence does not promise more than it checks.
  - plan (non-blocking): `.prism/architect/_toolkit/git-hooks.md` (Relationship to the agent gates) says the gate skips when "the matching `gitHooks` command is set", which T14 makes false, and `hook-runtime.md` will say "same command". The Decision says the `git-hooks.md` sentence "goes with the T7 review fixes", but no task lists it and no proof checks it. A `T7 fix:` commit can carry it, since T7 lists the file, or add `git-hooks.md` and its four copies to T14 with a `grep -q "same command"` conjunct on it.
  - plan (non-blocking): the ruling replaces PRISM's approved `prePush.globs` default, which spec requirement 10, intent open question 1, and AC-9's evidence wording ("a push that changes a matching file") still state as `**/*.md` and `**/*.ts`. Spec requirement 9 also says the runtime readers keep their defaults, and `git-gates.mjs` now changes. Ask `prism-spec` for one line each so the review does not read them as drift, and keep it in the PR body for Hunter's veto. The ruling is not major: no acceptance criterion names the glob list, and every file sits in Affected systems.
  - plan (non-blocking): the `## Verification` AC-8 line ("With PRISM's pre-push shim installed, the gate defers to it") and the `verdict: done` table describe the tree before T14. The verify stage reruns them after T14 builds, because the skip rule they exercised changed.
  - The runner-form and write-once rulings hold. T13's Decision and the runner Decision carry no task change this round and widen nothing. Proofs run: 1 of 1 open tasks (T14), 13 done tasks skipped, no aggregate command. First conjunct exit 0 at HEAD, as above. The test conjunct, run against the working tree with a builder's four new T14 tests in `git-gates.test.ts`, exits non-zero with `ℹ pass 51` and `ℹ fail 4`, and the four failures are the builder's new equal and different command tests, so the run fails now only on unmet new tests. I did not run a clean HEAD. `build.ts --check` was not run (gate: its two architect docs were not read), and `git status --porcelain` was unchanged by the runs. The auto-approve check and `bundles.mjs` were not run, because `tasks.mjs`, `git-gates.mjs` and docs sit behind route gates, and the open task list was read from `git log` instead.

round 7: resolved 1
  - T14 (non-blocking): the equal-command rule is still necessary but not sufficient. When the git hook's command equals the slot's and the entry's globs match none of a push's files, `pre-push.mjs` skips with a notice and the gate skips too, so no lint runs. `.prism/architect/_toolkit/hook-runtime.md` line 64 does not say so, so its sentence promises slightly more than it checks. Add one clause to the hook-runtime.md sentence (and its three copies) in a review fix; PRISM's own `["**/*"]` avoids the case.
  - plan (non-blocking, carried from round 6): `spec.md` requirement 9 and requirement 10, `intent.md` open question 1, and AC-9's evidence wording still state the pre-T14 defaults (`**/*.md` and `**/*.ts`, runtime readers keep their defaults). Ask `prism-spec` for one line each, and keep the ruling in the PR body for Hunter's veto.
  - plan (non-blocking, carried from round 6): the `## Verification` AC-8 line and `verdict: done` table were recorded at bfdd6086, before T14 and the round 1 review fixes. The verify stage reruns them on the final head.
  - Round 6 blocking finding, confirmed fixed: the proof's first conjunct now greps `runs a different command`. At ef02dfc9, the tree before T14, `git show ef02dfc9:scripts/ai-skills/git-gates.test.ts | grep -c "runs a different command"` prints `0` and exits 1, so the proof fails before the change. At HEAD the grep finds the two new titles at lines 599 (lint) and 707 (format), each beside its own equal-command title at lines 576 and 689, so the old title at line 303 no longer satisfies it. The round 6 non-blocking `git-hooks.md` finding is also fixed: line 77 of `.prism/architect/_toolkit/git-hooks.md` now says the skip happens when the git hook runs the same command, and `hook-runtime.md` line 64 says the same.
  - Proofs run: 1 of 1 open tasks (T14 was built in 4cfb58fa, so its proof was judged against ef02dfc9 for its first conjunct), 13 done tasks skipped, no aggregate command. The test conjunct at HEAD exits 0 with `ℹ pass 55` and `ℹ fail 0`, and `build.ts --check` exits 0 with `prism:check passed. Generated outputs are in sync.` `git status --porcelain` was unchanged by the runs. T14's commit touches only files in its own list, and the 14 removed lines in `git-gates.test.ts` sit under its `behavior change:` field.

## Decisions

- **Building waits for PRISM-630 part 2 to merge.** Part 2 changes `update.ts`, `adopt.ts`, and `doctor.ts` and adds fields to `RunUpdateSummary` that `configFill` sits beside. Building first would mean a conflict in both files and a second pass over adopt's summary reading; the session holds the build until the merge, and T6 checks for part 2's squash subject before it starts, so the wait does not rest on memory.
  - → no promotion needed (a build-ordering call for this ticket; part 2 merged as `881ee09b`, so no constraint outlives it)
- **The fill re-serializes the config, like the `paths.json` merge.** `fillConfigDefaults` parses, adds absent keys, and writes with the file's own indent and final newline, the way `ensureConsumerPathDefinitions` writes `paths.json`. A hand-formatted file loses inline arrays and objects on the one run that adds keys. Splicing keys into the text lost, because a partial `hooks` block needs a position-tracking JSON scanner to save a one-time formatting change.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (The config fill)
- **The config fill is not recorded for eject.** The install record's `json-keys` edit holds string values only, and widening it changes PRISM-630's contract and eject. After eject the added keys stay in the consumer's own `.ai-skills/config.json`, where nothing reads them once the runtime is gone.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (The config fill)
- **The builder confirms runner and tool flags against docs and never downloads a package.** The `npx --no --` and `bun run` forms and each tool's stdin flag come from memory, not a source read. Running `npx` without `--no` to test one would fetch a package; a wrong form found later is fixed in the detection table, and the AC-7 smoke run checks the Prettier form for real.
  - → no promotion needed (a brief to the builder, not a system rule; the runner forms it confirmed live in `.prism/architect/_toolkit/git-hooks.md`)
- **`"command": ""` is a git hook's off switch.** An absent entry is refilled by the next `prism update`, so deleting an entry cannot turn a hook off. An empty command is present, so the merge leaves it, and the hooks already skip an empty command. A separate `enabled: false` flag lost, because it adds a field the hooks would need to learn to read.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Turning a hook off)
- **AC-7 and AC-8 run as a smoke step after the build, not as a task.** Both are human evidence in a scratch repo, which no task can list as a file. The session runs them before review and records the result under `## Verification`; T4 and T6 carry the machine half. The smoke run also commits adopt's own output and passes the pre-commit hook, checks that Prettier leaves `AGENTS.md`'s PRISM block alone, tries a clone with no install (where `pnpm exec prettier` exits 1 and fails the commit, per `git-hooks.md`), and settles whether Prettier and Biome echo an ignored file unchanged in stdin mode.
  - → no promotion needed (the smoke-run procedure for this ticket; its results are recorded under `## Verification`)
- **Detected globs exclude PRISM's own directories, through a new `!` glob form in the git hooks.** Challenge round 1 found the detected globs also match files PRISM writes, such as tab-indented `.claude/settings.json` and `.prism/.sync-manifest.json`, so default Prettier would fail adopt's own output. `prism-architect` ruled proceed with changes: a glob starting with `!` maps to `:(exclude,glob)`, every detected entry appends `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, and `!.ai-skills/**`, and a list of only excludes skips with a notice. Narrowing the globs lost because `.claude/hooks/**/*.mjs` still matches, and writing `.prettierignore` lost because it edits a second consumer file and covers Prettier only. The ruling is intent-level but blocks nothing and ships in the same PR, so it did not go to Hunter; `prism-spec` widened Affected systems by `pre-commit.mjs`, `pre-push.mjs`, and `git-hooks-pre-commit.test.ts` (T12). The PR body lists it so Hunter can veto it.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Excludes)
- **The excludes also cover `REVIEW.md` and `AGENTS.md`, and the hooks ignore `GIT_LITERAL_PATHSPECS`.** Challenge round 2 ran Prettier 3.9.10 on `REVIEW.md` and on `AGENTS.md`'s generated block and both reformatted, so adopt's own output still failed the hook. `prism-architect` ruled proceed with changes: add `!REVIEW.md`, which PRISM owns whole, and `!AGENTS.md`, whose block every update rewrites, at the cost of the consumer's own text there skipping the formatter. Dropping `**/*.md` from Prettier's globs lost, because the consumer's whole `docs/` tree would lose the check to protect two files. In the same ruling, each hook's `runGit` passes `--no-literal-pathspecs`, because `plan/commit.mjs` runs `git --literal-pathspecs commit`, which sets `GIT_LITERAL_PATHSPECS=1` for the hook and makes every `:(glob)` pathspec match nothing; clearing the variable from the env lost, because the env must pass through untouched for `GIT_INDEX_FILE`. Neither went to Hunter: both add behavior inside the one PR and Affected systems did not widen. The PR body lists both so Hunter can veto them.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Excludes, and the `GIT_LITERAL_PATHSPECS` paragraph)
- **The stale test title in `git-hooks-config.test.ts` is left for review.** Its test named for PRISM's config having no `gitHooks` block still passes after T11, but the title turns false. The file is in no task and rewording the line counts as a removed test line, so the review flags it as a follow-up rather than this plan widening for one title.
  - → no promotion needed (a follow-up the PR body lists; it holds no lasting design logic)
- **`pnpm prism:check` and the AC-7 and AC-8 smoke results are recorded under `## Verification`.** Neither has a task proof: `prism:check` spans every task, and the smoke runs need a scratch repo. The verify stage records `prism:check`, and the session adds the smoke results beside it before review.
  - → no promotion needed (bookkeeping for where this ticket records its evidence)
- **PRISM's own `gitHooks.prePush` takes no excludes.** The ruling covers detected entries only, and in PRISM `.claude/`, `.codex/`, and `.cursor/` are its own build output, which `crossref-lint` already reads whatever files it is handed.
  - → no promotion needed (PRISM's own config choice, which `.ai-skills/config.json` states; its `["**/*"]` globs still carry no excludes)
- **An off-switch entry type-checks with no `globs`.** The spec's `GitHooksPreCommit` and `GitHooksPrePush` require `globs`, but `{ "command": "" }` carries none and the schema allows it, so the answers check and the types accept a missing `globs` when `command` is empty. Requiring `"globs": []` beside it lost, because it makes the documented off switch longer for no reader.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Turning a hook off, "needs no `globs`")
- **T6 carries `behavior change:` for `eject.test.ts` only.** Neither `update.test.ts` nor `adopt.test.ts` asserts the whole config or tree, but the two `eject.test.ts` tests that compare the tree after adopt then eject with the tree before adopt do, and the config fill leaves `.ai-skills/config.json` modified. Those assertions now allow that one path and check the config differs only by the filled keys, per the Decision that the fill is not recorded for eject. Recording the fill so eject reverses it lost for the reason that Decision gives.
  - → no promotion needed (the test allowance for `eject.test.ts`; the behavior it follows is promoted by the eject Decision above)
- **AC-11's grep reads past `.prism/plans/`.** Older plans (`issue-488.md`, `prism-544`, `prism-593`) say the gates are off until set, and those are records of what was true then. Editing another ticket's plan is spec content on an unrelated ticket, so the grep is graded on the rules, architect docs, seed, `docs/`, schema, and skill.
  - → no promotion needed (a grading scope for this ticket's AC-11)
- **T4 and T5 wait for T6 through an import edge, not a declared dependency.** `init.ts`, `onboard.ts`, and `detect.ts` import `resolveSelfPrismSource` from `update.ts`, which T6 owns, so `bundles.mjs` holds them until T6 is done although neither needs its result. Moving that import out of `update.ts` to restore the three-way parallel wave lost, because it reshapes a file outside the spec's Affected systems to save one wave.
  - → no promotion needed (a wave-ordering tradeoff of this plan's task cut)
- **Detected formatter entries also exclude package-manager lockfiles.** The post-build smoke run found that the Prettier entry's `**/*.yaml` glob matches `pnpm-lock.yaml`, and Prettier 3.9.10 rewrites PRISM's lockfile in stdin mode (thrive's only escapes because its `.prettierignore` names it), so every commit that adds a dependency in a pnpm and Prettier repo failed the pre-commit hook. `prism-architect` ruled proceed with changes: the Prettier entry adds `!**/pnpm-lock.yaml`, `!**/package-lock.json`, and `!**/npm-shrinkwrap.json` from a constant of its own (T13), kept out of the PRISM excludes because the package manager writes these files, not PRISM. `.lock` lockfiles match no detected glob. Dropping `**/*.yaml` lost, because it takes the formatter off every YAML file the consumer wrote to protect one, and a `.prettierignore` line stays rejected for the reason given above. The ruling also named the Biome entry, but Biome's own docs list these lockfiles as files it never reports on and its globs never match the YAML one, so challenge round 5's finding dropped that half as a no-op; no Biome binary was run. It did not go to Hunter, because no acceptance criterion names the glob list and every file sits in Affected systems; the PR body lists it so Hunter can veto it.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Excludes, the lockfile sentence), as corrected: the shipped sentence also lists Biome (`a747e527`), where this Decision says that half was dropped, and its Biome stdin claim is unverified (see the retro's promotion cautions)
- **The push gate skips a slot only when the git hook runs the same command (T14).** Review round 1 found that `git-gates.mjs` skips `commands.lint` and `commands.format` whenever PRISM's pre-push shim is active and a `gitHooks` command is set, and the fill now sets one by default, so a broad `commands.lint` such as `eslint . && tsc` stopped running at push. `prism-architect` ruled proceed with changes: skip only on equal trimmed commands, and widen PRISM's own `prePush.globs` to `["**/*"]`, because PRISM's two commands are equal and a push that only renames an `.mjs` would otherwise run no crossref-lint. This widens Affected systems by `git-gates.mjs` and `git-gates.test.ts` and replaces the approved default for PRISM's globs in the intent's open question 1. Deleting the skip lost, because running the same full lint twice per push is what it exists to avoid. It did not go to Hunter, since it blocks nothing in a one-PR ticket; the PR body lists it so Hunter can veto it.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Relationship to the agent gates) and .prism/architect/_toolkit/hook-runtime.md (Git gates)
- **Detected entries are written once and not refreshed.** Review round 1 asked whether the excludes and runner strings copied into a consumer's config should refresh when PRISM changes them. `prism-architect` ruled to accept it and document it in `git-hooks.md`: deleting an entry gets the current one at the next update, and a later PRISM can migrate an entry whose globs end with the old list. Having the hook runtime apply the excludes itself lost, because it hides why a file was skipped, removes the consumer's opt-out for their own `.prism/` content, and drops PRISM's own rule edits from crossref-lint. Recording detected entries for refresh lost, because the install record holds strings only.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Detected entries are written once)
- **Yarn Berry runs tools with `yarn run --binaries-only`, and yarn classic and bun use `npx --no --`.** Review round 1 found that `bun run <tool>` runs a same-named `package.json` script before the binary, per bun's docs and a run, and yarn's `run` does the same. A script such as `"prettier": "prettier --write ."` would rewrite the tree inside a commit. `prism-architect` ruled from each tool's docs: Berry gets `--binaries-only`, and a `yarn.lock` holding `yarn lockfile v1` (classic, which has no binaries-only form) and bun fall back to `npx --no --` over their ordinary `node_modules`. `commands.*` keeps the plain runner, because running scripts is what it wants. `bunx --no-install` lost, because Biome would need its own `-p` form.
  - → promoted to .prism/architect/_toolkit/git-hooks.md (Who writes the block)
- **Review round 1 items left as they are.** `uv run ruff` exiting 2 when Ruff is missing is the documented cost of a package runner, the same as `pnpm exec`. Moving the identical `toPathspecs` and `hasPositiveGlob` into `lib/command.mjs` needs a file outside Affected systems for a code smell. Keeping CRLF on the fill's rewrite, spreading `PRISM_EXCLUDES` once, and sharing one `isPlainObject` are nits with no failing case. The stale `git-hooks-config.test.ts` title, ADR-0076's off-by-default text, and the `prism eject` note on `core.hooksPath` in `docs/what-prism-writes.md` sit outside this ticket and go in the PR body as follow-ups.
  - → no promotion needed (review triage; the follow-ups are listed in the PR body)
- **One PR, no stack.** The change passes the stack-split size, but no part has value alone: the merge without callers writes nothing, and the docs without the code describe behavior that isn't shipped. Part lines would also make `bundles.mjs` offer one part at a time, which serializes the build the task cut keeps parallel.
  - → no promotion needed (the PR shape for this ticket, recorded in the PR body)

## Verification

verdict: done
base: 881ee09b
head: 93066fce

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.3WNJpJBV2a/typecheck.log |
| lint | pass | /tmp/tmp.3WNJpJBV2a/lint.log |
| test | pass | /tmp/tmp.3WNJpJBV2a/test.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.3WNJpJBV2a/build.log |
| spec | pass | /tmp/tmp.3WNJpJBV2a/spec.log |

### Failures

- none

### Smoke (AC-7, AC-8)

Run 2026-12-06 in scratch pnpm repos with Prettier and ESLint declared, against the branch's CLI. Prettier 3.9.10 and ESLint 9.39.2 came from existing local binaries; pnpm 12's pre-run install then fetched prettier 3.10.2 and eslint 9.39.5 into the first scratch repo, so the later checks ran on those, offline.

- AC-7 (at 39565ed1): `init` wrote both `hooks` booleans as true, `gitHooks.preCommit` (`pnpm exec prettier --stdin-filepath {path}`) and `gitHooks.prePush` (`pnpm exec eslint {files}`). Committing all of adopt's output passed with no skip notice. A badly formatted `src/bad.js` failed naming the file and the `--write` fix; formatted, it passed. Pass.
- Excludes: Prettier changes `AGENTS.md` and `REVIEW.md` in stdin mode, and committing them passed; the same `AGENTS.md` text at `notes/agents-copy.md` failed. At bfdd6086, a changed `pnpm-lock.yaml` committed cleanly while the same bytes at `config/other.yaml` failed. Pass.
- `plan/commit.mjs` (sets `GIT_LITERAL_PATHSPECS=1`) on a badly formatted file failed with the not-formatted message. Pass.
- Clone with no `node_modules`: with pnpm 9 and pnpm 12 offline the commit failed, as `git-hooks.md` says, but the message lists the file as not formatted instead of naming the missing tool. With pnpm 12 online, `pnpm exec` installed the dependencies inside the commit and it passed.
- Prettier in stdin mode echoes a `.prettierignore`d file unchanged. Pass.
- AC-8, hook level only, not a live agent session: `git-gates.mjs` denied the first `git commit` once naming `cleanup-pass.md`, then allowed. At 900903c1, after `prism update`, with PRISM's pre-push shim installed and `commands.lint` (`pnpm run lint`) different from `gitHooks.prePush.command`, the push gate ran `pnpm run lint` and denied on an ESLint error, then allowed once it was fixed. Before T14 the gate deferred to the shim instead. Pass.

## Review

- review round 1 at 7ca7ee53: 0 critical, 4 major, 7 minor, 4 nit
- review round 2 at 5378965f: 0 critical, 1 major, 7 minor, 3 nit

## PR Readiness

Retro: .prism/retros/per-pr/prism-633.md
