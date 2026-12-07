---
title: Catching-test check (fails on base, passes at head)
ticket: https://github.com/HunterMcGrew/PRISM/issues/658
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2, T3
Group 3: T4

### T1: Read the `preserves behavior` task field in `parseTasks`

- files: scripts/ai-skills/hooks/plan/tasks.mjs, scripts/ai-skills/hooks/plan/tasks.d.mts, scripts/ai-skills/plan-tasks.test.ts, scripts/ai-skills/plan-bundles.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-tasks.test.ts scripts/ai-skills/plan-bundles.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

Write the both-marks throw test and a `preserves behavior: yes, partly` case (reads false) before the parser change; `preservesBehavior` is required in the sidecar, and the `task()` factory in `plan-bundles.test.ts` sets it to `false`.

### T2: Count `preserves behavior` as a field in the plan-folder prose lint

- files: scripts/ai-skills/plan-folder-citations.ts, scripts/ai-skills/plan-folder-citations.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-folder-citations.test.ts
- proof fails on main: yes
- depends on: T1

The failing test is a task carrying `preserves behavior: yes` plus two gotcha lines, which the lint fails today because it reads the field as a third prose line.

### T3: Add `verify/catching.mjs`, the catching-test check

- files: scripts/ai-skills/hooks/verify/catching.mjs, scripts/ai-skills/hooks/verify/catching.d.mts, scripts/ai-skills/verify-catching.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1

Delete `NODE_TEST_CONTEXT` from every child test env, since an inherited `child-v8` makes a nested `node --test` exit 0 on a failing file; run `git worktree prune` only after a failed `git worktree remove`, since prune is repo-wide; when cleanup still fails, print one stderr line naming the leftover dir and keep the JSON output and exit code. Carry the `@prism-hook-runtime` marker and realpath entry guard, keep `withBaseWorktree`'s `run(treeDir)` synchronous, and add nothing to `HOOK_RUNTIME_FILES` or `.ai-skills/config.json` (B3 owns both).
Tests write every fixture, the hang fixture included, into scratch repos in the system temp dir at runtime (nothing under `scripts/ai-skills/__fixtures__/catching/`), as `.test.mjs` files under `node --test`, plus a case where a failing file reads non-zero; only the requirement 12 case adds a worktree to the real repo (removed in a `finally`), and its and AC-5's no-leftover checks read only entries under `<toplevel>/.prism-catching/`. The requirement 13 case runs two child CLI processes (in-process calls run serially), and the hang fixture exits on its own a few seconds past its short timeout, because the `spawnSync` kill leaves the grandchild `node --test` running.

### T4: Document `catching.mjs` and the new task field

- files: .prism/architect/_toolkit/review-runtime.md, .claude/architect/_toolkit/review-runtime.md, .codex/architect/_toolkit/review-runtime.md, .cursor/architect/_toolkit/review-runtime.md, templates/install/.prism/architect/_toolkit/review-runtime.md, .prism/architect/_toolkit/plan-chain-scripts.md, .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
- proof: grep -q "## verify/catching.mjs" .prism/architect/_toolkit/review-runtime.md && grep -q "preserves behavior" .prism/architect/_toolkit/plan-chain-scripts.md && grep -q "## verify/catching.mjs" templates/install/.prism/architect/_toolkit/review-runtime.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T1, T3

Check every claim against the landed `catching.mjs` and `tasks.mjs`, per `.prism/rules/architect-doc-verification.md`, and name the script by its PRISM-tree path only, since delivery to a consumer arrives with B3.
`review-runtime.md` documents the cleanup order (`git worktree remove --force <run dir>/tree`, then delete the run dir, which holds `no-hooks/`, with `git worktree prune` only when the remove failed), says a clear touches only runs no longer running, and states the worst case of (1 + 2 x files) x 10 min, so B3 runs `catching.mjs` in the background or without a capped shell call.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 1
  - T3 (blocking): a `node --test` or `node --import tsx --test` run spawned from inside a test inherits `NODE_TEST_CONTEXT=child-v8` and exits 0 on a failing file (observed on node v24.22.3: failing file exit 0 inherited, exit 1 once the variable is stripped), so every outcome case in `scripts/ai-skills/verify-catching.test.ts` and the requirement 12 case reads `passes-on-base` or passes vacuously; nothing says whether `catching.mjs` strips the variable from the child env (a gap two builds would fill differently), so add one gotcha line that it does, plus a case where a failing file reads non-zero
  - T3 (non-blocking): the cleanup's bare `git worktree prune` is repo-wide, and in a scratch repo it deleted the registration of an unrelated linked worktree whose directory was missing; run it only after a failed `git worktree remove`, and have the requirement 12 and AC-5 "no worktree registered" assertions look only at entries under `<git common dir>/prism-catching/`, since the real repo holds other sessions' worktrees (19 here)
  - T3 (non-blocking): the `spawnSync` timeout kill leaves the shell's grandchild running (observed: `status null`, `ETIMEDOUT` at 2004 ms, and the `node --test` child still alive), so a fixture that never exits leaks a process on every test run; have the hang fixture exit by itself after a bounded time, or kill the process group
  - T3 (non-blocking): the requirement 13 case needs two child CLI processes, because the synchronous `run(treeDir)` callback and `spawnSync` make two in-process `runCatching` calls serial, a test that cannot fail
  - T1, T2 (non-blocking): both proofs exit 0 on the pre-change tree (`pass 123 fail 0` plus `prism:check-types` exit 0, and `pass 50 fail 0`) because the new cases don't exist yet; the behavior is absent (no `preserves behavior` setter in `scripts/ai-skills/hooks/plan/tasks.mjs`, no key in `TASK_FIELD_KEYS`), so the marker holds once the red cases land first; also `scripts/ai-skills/plan-bundles.test.ts` in T1 only follows the type, so a per-file catching check would read it `passes-on-base`
  - plan (non-blocking): AC-11 and AC-12 (`pnpm prism:check`) run in no task proof, so they rest on the verify stage

round 2: resolved 1
  - T3 (non-blocking): the spec's Affected systems lists `scripts/ai-skills/__fixtures__/catching/**` but T3's files omit it, so a hang fixture built as a file there is an unlisted path and a `needs-replan`; say in the T3 gotcha that the hang fixture is written into the scratch repo by the test, or list the directory
  - T2 (non-blocking): `depends on: none`, yet the existing `TASK_FIELD_KEYS` case in `scripts/ai-skills/plan-folder-citations.test.ts` fails until T1's parser accepts the key; the import edge from that test to `scripts/ai-skills/hooks/plan/tasks.mjs` serializes the two in `bundles.mjs`, so it is safe, but `depends on: T1` would say so
  - T1, T2 (non-blocking, carried from round 1): proofs still exit 0 on the pre-change tree (`pass 123 fail 0` with `prism:check-types` exit 0, and `pass 50 fail 0`), so each marker holds only once the red cases land first; T3 exits 1 (`Could not find 'scripts/ai-skills/verify-catching.test.ts'`) and T4's first grep exits 1

## Decisions

- **`scripts/ai-skills/plan-bundles.test.ts` joins the change (`prism-architect`, 2026-12-06).** Its `task()` factory builds full `Task` literals, so a required `preservesBehavior` fails its typecheck until the factory sets the field. It follows from epic requirement 17, so the spec's Affected systems lists it; making the field optional lost because the parser always sets it, and every reader in B3 and B5 would get `boolean | undefined`.
  - → no promotion needed (the one-line factory change in `plan-bundles.test.ts` is the record, and the required field follows the type)
- **Ship B1 as one PR, not a stack (`prism-architect`, 2026-12-06).** No part has value alone: the `preserves behavior` field (T1, T2) has no reader until `catching.mjs` (T3) lands, the docs (T4) are checked against the landed script, and a `hooks/verify` script should not merge without its `review-runtime.md` section. About 11 hand-written files on one thread; the other 8 are copies regenerated by `pnpm prism:build`. Hunter can veto in the PR body.
  - → no promotion needed (a call for this PR only; the PR body lists it for veto)
- **AC-11 and AC-12 rest on the verify stage, not a task proof.** `pnpm prism:check` and the whole-branch diff are properties of the committed head, which `prism-verify` runs once per head; adding them to T4's proof lost because T4 would then fail on unrelated checks and repeat that run.
  - → no promotion needed (verify's once-per-head run is documented, the Verification section records `pass` for every check at 97da8f19, and CI is green on both legs at d4a4f051)
- **The base worktree lives in `<toplevel>/.prism-catching/run-XXXX/` (`prism-architect`, 2026-12-06, from review round 1).** `<toplevel>` is the `--show-toplevel` that `runCatching` resolves, and the path is kept out of git by appending `/.prism-catching/` to `git rev-parse --git-path info/exclude` once when it is missing, leaving the committed `.gitignore` untouched. jest-haste-map ignores every path containing `/.git/`, so a worktree under the git common dir finds no tests in a Jest repo and every enforced run reads `blocked`. Known gap: Jest doesn't read gitignore, so a concurrent Jest run in the same checkout, or a stale leftover, can see the copies.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md`, under verify/catching.mjs (the run directory, the `info/exclude` line, and the Jest known gap)
- **`catching.mjs` treats only `.test` and `.spec` files as tests (`prism-architect`, 2026-12-06, from review round 1).** It lists, runs, and picks controls only from `testGlobs` matches whose basename matches `/\.(test|spec)\.[^./]+$/`, narrowing only its local `isTest`; `resolveTestGlobs` stays as it is, because the commit gate shares it. The default directory globs also match helpers and fixtures, which would be enforced to fail or picked as a control that blocks every run. Known gap: `test_*.py` and `*_test.go` names read `n/a`; add those forms when a non-JS consumer appears.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md`, under verify/catching.mjs (what it lists, with the `test_*.py` and `*_test.go` gap)
- **`catching.mjs` copies every changed `testGlobs` match to base, and the `.test`/`.spec` filter limits only listing, running, and enforcing (Hunter, 2026-12-06, from review round 2's open decision).** Without this, a changed helper or fixture in a test folder stays at its base version, so a new test that imports it can fail on base for the wrong reason or not run at all. Hunter chose "Fix decision first": the change lands on this PR before merge, and a third review round reads it.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md`, under verify/catching.mjs (its base-side paragraph: every changed `testGlobs` match is checked out at its committed `HEAD` version, the `.test`/`.spec` filter limits only listing, running, and enforcing, and the costs list covers a helper outside `testGlobs`); the epic spec's Design step 3 now says the same
  - Round 3 is recorded by hand, because `review/record.mjs` accepts only rounds 1 and 2; the line is what it would have written. Its Major (the timeout kill reaches the process `spawnSync` started, not always the shell) and its Minor (the `git show` copy lost file modes, symlinks, submodule entries, and checkout filters) are fixed in e38dae8f and e5cc541c, after the reviewed sha.
  - Round 4 is also recorded by hand in `record.mjs`'s shape, at 51cb572b, under the same ruling (`prism-architect` chose a numbered round over the `confirm` form, which `REVIEW.md` does not define). It was needed because `merge-bar.mjs` fails on any merge commit after the reviewed sha, and the origin/main merge d1549c8e came after round 3. It read the fix commits, the merge's conflict resolution, and the full PR range, and came back `clean`; a result that was not clean would have gone to the PR body with no round 5.

## Acceptance Criteria

### Behavioral

- [ ] **AC-1** Given a branch whose new test file fails on the base commit and passes at head, When the catching check runs, Then that file reads `catches`, and a new test that passes on both reads `passes-on-base`, and one that fails at head reads `fails-at-head` (REQ-6)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts` → the three outcome cases pass, plus a case whose import is missing on base reading `catches` · UNMET looks like: an outcome case fails or is absent
- [ ] **AC-2** Given a task marked `proof fails on main: yes` or `preserves behavior: yes`, When its listed test file misses that mode, Then the check exits 1 with result `fail`, and an unmarked file never fails it (REQ-2, REQ-8)
  - Evidence (machine): the same test file → enforced `catch` and `preserve` cases each meeting and missing their mode assert exit 0 and 1, the small-plan line cases pass, and a file both modes reach exits 2 · UNMET looks like: an unenforced file changes the exit code, or a missed mode exits 0
- [ ] **AC-3** Given no per-file test command is configured, When a file is enforced, Then the run is `blocked`, exits 2, and its reason names `testFileCommand` and `.ai-skills/config.json`, and with nothing enforced the result is `n/a: not configured` (REQ-9)
  - Evidence (machine): the same test file → both unset-command cases pass with those results and that reason · UNMET looks like: the enforced case exits 0, or the reason omits the key
- [ ] **AC-4** Given a base checkout whose control test fails or is missing, When a file is enforced, Then the run is `blocked`, and with nothing enforced it reads `pass` with `why` naming the control problem (REQ-5)
  - Evidence (machine): the same test file → the four control cases pass · UNMET looks like: a failing control lets a file read `catches`, or an unenforced run reads `blocked`
- [ ] **AC-5** Given a tree holding a staged and an unstaged change, When the check runs, Then `git status --porcelain` and the index's tree hash are unchanged afterwards, and no worktree stays registered (REQ-4, REQ-10)
  - Evidence (machine): the same test file → the tree-and-index case passes, comparing both values before and after · UNMET looks like: either value differs or `git worktree list` shows a leftover under `<toplevel>/.prism-catching/`
- [ ] **AC-6** Given a repo whose `post-checkout` hook writes a marker, When a plain `git worktree add` runs, Then the marker appears, and When the check adds its base worktree, Then it doesn't (REQ-11)
  - Evidence (machine): the same test file → the hook case passes with both assertions · UNMET looks like: the plain add writes no marker (a broken control) or the check's add writes one
- [ ] **AC-7** Given PRISM's own repo, When a detached worktree at `HEAD` under `<toplevel>/.prism-catching/` runs a TypeScript test file through `node --import tsx --test`, Then it exits 0, and afterwards no worktree is registered and `git status` is unchanged (REQ-12)
  - Evidence (machine): the same test file → the PRISM-repo case passes · UNMET looks like: a non-zero exit, a leftover worktree, or a changed status
- [ ] **AC-8** Given two runs started at once, or a test file that never exits, When the check runs, Then both runs finish without removing each other's directory, and the hung file is killed, reads `blocked` naming the file, and its worktree is removed (REQ-13, REQ-14)
  - Evidence (machine): the same test file → the parallel case and the short-timeout hang case pass · UNMET looks like: a run fails on a missing directory, or the hang case leaves a registered worktree
- [ ] **AC-9** Given a task carrying `preserves behavior: yes`, When the plan is parsed, Then the task reads `preservesBehavior: true`, a task with both marks throws, and the prose lint counts the field as a field (REQ-15)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/plan-tasks.test.ts scripts/ai-skills/plan-folder-citations.test.ts` → the field, both-marks, and lint cases pass · UNMET looks like: the field reads false, the both-marks task parses, or the lint fails a task with the field and two gotchas

### Non-behavioral

- [ ] **AC-10** `review-runtime.md` documents `verify/catching.mjs` by its PRISM-tree path, and the Tasks and subjects section of `plan-chain-scripts.md` lists `preserves behavior` and its throw, with every generated copy current (REQ-16)
  - Evidence (machine): `grep -c "verify/catching.mjs" .prism/architect/_toolkit/review-runtime.md` is at least 1, `grep -c "preserves behavior" .prism/architect/_toolkit/plan-chain-scripts.md` is at least 1, and `pnpm exec tsx scripts/ai-skills/build.ts --check` exits 0 · UNMET looks like: a zero count or a drift failure
- [ ] **AC-11** The change adds no package and edits no `load: always` rule, `HOOK_RUNTIME_FILES`, `.ai-skills/config.json`, `.ai-skills/config.schema.json`, or `hook-runtime.md` (REQ-17)
  - Evidence (machine): `git diff --name-only origin/main...HEAD` lists none of `package.json`, `pnpm-lock.yaml`, `scripts/ai-skills/update.ts`, `.ai-skills/config.json`, `.ai-skills/config.schema.json`, `.prism/architect/_toolkit/hook-runtime.md`, or a `.prism/rules/` file, while it does list `scripts/ai-skills/hooks/verify/catching.mjs` (the positive control) · UNMET looks like: any listed path appears, or the control path is missing
- [ ] **AC-12** `pnpm prism:check` passes on the committed head (REQ-17)
  - Evidence (machine): `pnpm prism:check` → exit 0 · UNMET looks like: any non-zero step

## Verification

verdict: done
base: 1b968cf0
head: 2f01f9d2

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.JZ2uulsSsT/typecheck.log |
| test | pass | /tmp/tmp.JZ2uulsSsT/test.log |
| lint | pass | /tmp/tmp.JZ2uulsSsT/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.JZ2uulsSsT/build.log |
| spec | pass | /tmp/tmp.JZ2uulsSsT/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 6176629d: clean, 2 decisions
- review round 2 at bb2d992b: clean, 1 decision
- review round 3 at 0feb1390: 0 critical, 1 major, 2 minor, 2 nit
- review round 4 at 51cb572b: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/prism-650/prism-658.md
