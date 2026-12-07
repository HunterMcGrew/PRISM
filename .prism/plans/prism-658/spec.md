---
title: Catching-test check (fails on base, passes at head)
ticket: https://github.com/HunterMcGrew/PRISM/issues/658
stage: spec
status: draft
epic: epic-prism-650
child: B1
---

## Requirements

1. `scripts/ai-skills/hooks/verify/catching.mjs <plan.md> [--base <ref>]` is a zero-dependency runtime module with a `.d.mts` sidecar. It lists the test files added, changed, or renamed between the merge base of `--base` (default `origin/<defaultBranch>`) and `HEAD`, using `resolveTestGlobs`, and skips deleted ones. (B1 row; epic requirement 3)
2. A test file is enforced to catch when a task marked `proof fails on main: yes` lists it, and enforced to preserve when a task marked `preserves behavior: yes` lists it. On a plan with no tasks, a `proof fails on main: yes` or `preserves behavior: yes` line outside every HTML comment enforces every listed file in that mode. A file both modes reach is a usage error. Every other file is reported and never enforced. (B1 row; epic requirements 3 and 17; Q19)
3. Each test file runs once on the base side and once on the head side, one `testFileCommand` call per file, with that file's path as the argument and the side's root as the working directory. (B1 row; epic requirement 3)
4. The base side is a detached worktree at the merge base, added with git hooks off in a directory unique to the run under `<git common dir>/prism-catching/`, holding each listed test file's `HEAD` version. The run removes its own worktree and prunes, on success and on failure, and never touches another run's directory. (B1 row; epic requirement 5)
5. Before any listed file runs on base, one test file unchanged between base and head runs there as a control. A control that fails, or no control file at all, makes the run `blocked`. (B1 row; epic requirement 4, open question 2's guard)
6. A file that fails at head is `fails-at-head`. Otherwise a file that fails on base is `catches`, for any reason including a missing import, and one that passes on base is `passes-on-base`. A side that produces no exit code makes the file `blocked`. (Issue #658 done-when; epic requirement 4)
7. The script prints one JSON object naming the merge base, the head, the run's result, the control file, and one entry per test file with its enforcement and outcome. (B1 row)
8. It exits 0 when every enforced file meets its mode or none is enforced, 1 when an enforced `catch` file isn't `catches` or an enforced `preserve` file isn't `passes-on-base`, and 2 on a usage or config error or a blocked run with a file enforced. (B1 row; Q19)
9. With no `testFileCommand` in `.ai-skills/config.json` and nothing enforced, the result is `n/a: not configured` and nothing runs. With no `testFileCommand` and a file enforced, the run is `blocked`, and its reason names `testFileCommand` and `.ai-skills/config.json`. (B1 row; epic requirement 3)
10. The run leaves the working tree and the index as it found them, and a test proves it on a tree that already holds an unstaged and a staged change. (Issue #658 criterion 4; epic requirement 5)
11. Tests prove that turning hooks off stops a `post-checkout` hook on the base worktree's `git worktree add`, beside a positive control where the same hook fires on a plain `git worktree add`. (Epic Decision on the base checkout)
12. A test proves that on PRISM's own repo, a detached worktree at `HEAD` under the git common dir runs a TypeScript test file through `node --import tsx --test` to exit 0, and that cleanup leaves no worktree registered and `git status` unchanged. (Epic Decision on the base checkout)
13. Two runs started at once in one repo both finish, and neither removes the other's directory. (Epic design, base side step 3)
14. `parseTasks` reads a `preserves behavior` field into `preservesBehavior`, true only for `yes`, and throws on a task that sets both `preserves behavior: yes` and `proof fails on main: yes`. The sidecar and `plan-tasks.test.ts` cover both. `TASK_FIELD_KEYS` in `plan-folder-citations.ts` and its test carry the key, so the prose lint counts it as a field. (Epic requirement 17; B1 row)
15. `review-runtime.md` documents `verify/catching.mjs`, and the Tasks and subjects section of `plan-chain-scripts.md` lists `preserves behavior` and its throw. (B1 row)
16. The change adds no package and edits no `load: always` rule, `HOOK_RUNTIME_FILES`, `.ai-skills/config.json`, `.ai-skills/config.schema.json`, or `hook-runtime.md`. (Epic requirements 15 and 16; B1 row, with B3 and B5 owning the rest)

## Options considered

- **One `testFileCommand` call per file** — chosen. One call over every file returns one exit code, so the per-file verdict can't be read from it (epic Fit review round 1).
- **A base worktree in the system temp directory** — rejected. This repo's linked worktrees resolve packages by walking up to the main checkout, so a checkout under `/tmp` can't load them. A worktree under the git common dir walks up to the main checkout instead (epic Options considered).
- **Checking base source into the working tree** — rejected. It is the clobbering risk the intent names.
- **Turning hooks off with `-c core.hooksPath=/dev/null`** — rejected in favor of an empty directory inside the run's own directory. The coordinator verified the `/dev/null` form on 2026-12-06, but only on Linux. On Windows git reads it as a drive-root path that merely happens not to exist, while an empty directory the run owns holds no hook on every platform. Requirement 11's test proves the chosen form.
- **Judging each test case** — rejected. It needs per-runner output parsing (epic Decisions).
- **A control picked by name or by config** — rejected. The control is the first test file, in sorted path order, that the merge base's tree holds and the diff doesn't touch, so it needs no setting. The cost is that a slow or broken file sorted first slows or blocks every run.
- **Existing code reused**, found by search:
  - `readChangedFiles` in `plan/size.mjs` lists the diff with renames.
  - `resolveTestGlobs` in `commit-gate/test-guard.mjs` gives the test-file globs the commit gate and `size.mjs` read. PRISM sets `testGlobs` to `scripts/ai-skills/*.test.ts` and `scripts/ai-skills/**/*.test.ts`.
  - `compileMatcher` in `lib/match.mjs` matches those globs.
  - `parseTasks` and `readPlanConfig` in `plan/tasks.mjs` read the marks and the config.
  - `fillCommand` in `lib/command.mjs`, which the git hooks use, quotes the path for the platform's shell and appends it, the shape the epic's `testFileCommand` Decision fixes.
- **`runGit` from `commit-gate/tree.mjs` for every git call** — rejected for `git worktree add` and `git worktree remove`. It gives up after 5 seconds, and a full checkout of a large repo can take longer. The quick reads still use it.
- **Sharing the commit gate's small-plan line reader** — rejected. `BEHAVIOR_CHANGE_LINE` is private to `commit-gate/checks.mjs` and matches one key. `catching.mjs` keeps its own two patterns in the same shape: an optional `- `, the key, and `yes`, read after HTML comments are stripped.

## Design

### Flow

```text
plan.md --parseTasks / small-plan lines--> enforcement per file
merge-base(base, HEAD)..HEAD --readChangedFiles ∩ testGlobs--> test files
  --> control run on base --> base runs --> head runs --> JSON on stdout, exit code
```

1. **Read.** Resolve the repo root from the plan's directory, read the config through `readPlanConfig`, and take `testGlobs` and `testFileCommand`. A config that doesn't parse, a rejected `testGlobs`, a `testFileCommand` that is set but isn't a string, a `--base` ref with no merge base, and a `parseTasks` throw all exit 2. An empty string counts as unset.
2. **List.** Take the files `readChangedFiles(root, mergeBase, "HEAD")` reports, keep the ones a test glob matches, and drop deleted ones. A renamed file counts under its new path. With no test file left, the result is `n/a: no new or changed test files` and nothing runs.
3. **Enforce.** Map each file to `catch`, `preserve`, or none per requirement 2. A task's `files` entries match the diff paths exactly. The small-plan lines count only on a plan whose `parseTasks` returns no task, as the commit gate does for its `behavior change:` line.
4. **Base side.** Create the run directory with `mkdtemp` under `<git common dir>/prism-catching/`, and an empty `no-hooks/` directory inside it. Add the worktree with `git -c core.hooksPath=<no-hooks> worktree add --detach <run dir>/tree <merge base>`. Write each listed file's `git show HEAD:<path>` into the worktree at the same path. Run the control, then each file.
5. **Head side.** Run each file from the repo root, the current working tree.
6. **Clean up** in a `finally`: `git worktree remove --force <run dir>/tree`, `git worktree prune`, then remove the run directory. The shared `prism-catching/` directory stays, because a parallel run may be using it.

Each test run goes through `spawnSync` with `shell: true`, the command built by `fillCommand(testFileCommand, "{files}", [file])`. Its stdout and stderr are captured and dropped, so only the JSON reaches stdout. A run that returns a `null` status, from a signal or a spawn error, is `blocked`. There is no timeout, because none was asked for and verify already bounds its own run.

### Output

```json
{
  "base": "<merge-base sha>",
  "head": "<HEAD sha>",
  "result": "pass | fail | blocked | n/a: <reason>",
  "why": "<one line, or null>",
  "control": "<path, or null>",
  "files": [
    { "file": "<path>", "enforce": "catch | preserve | null", "outcome": "catches | passes-on-base | fails-at-head | blocked | null" }
  ]
}
```

- **`result`** uses the same `pass`, `fail`, and `n/a: <reason>` values a `## Verification` row takes, plus `blocked`, so B3 can turn it into a `catching` row without a mapping table.
- **`fail`** when an enforced file misses its mode. It outranks `blocked`, because a definite miss is the more useful answer.
- **`blocked`** when the control fails or is missing, when `testFileCommand` is unset and a file is enforced, or when an enforced file is `blocked`. `why` names the cause, such as `control scripts/a.test.ts exited 1 on base`. A blocked run with nothing enforced still prints `blocked` and exits 0, because Q19 keeps unenforced tests from failing verify.
- **`outcome`** is null for a file that never ran, as when the control blocked the run or the command is unset.

### The marker

`FIELD_SETTERS` in `plan/tasks.mjs` gains `"preserves behavior"`, setting `preservesBehavior` to `value === "yes"`, the way `proof fails on main` is read. The new task object starts it at `false`. After the field loop, a task with both marks throws `<id>: preserves behavior and proof fails on main can't both be yes`, because one test file can't both fail and pass on base. The `Task` interface in `tasks.d.mts` gains a required `preservesBehavior: boolean`, matching every other field the parser always sets. `scripts/ai-skills/plan-bundles.test.ts` builds `Task` objects in a local `task()` factory, so typecheck fails until that factory sets the field too. That file is outside the epic's Affected systems, and the report raises it as a scope change.

### Tests

`scripts/ai-skills/verify-catching.test.ts` builds scratch repos in the system temp directory. Their test files are zero-dependency `.test.mjs` files run with `testFileCommand: "node --test"`, because a scratch repo outside PRISM can't load `tsx`. The cases are:

- one each of `catches`, `passes-on-base`, and `fails-at-head`
- a catching test whose import doesn't exist on base
- `catch`, `preserve`, and unenforced files, each meeting and missing its mode, with the exit codes
- the small-plan lines, and a file both modes reach
- the control failing and missing
- `testFileCommand` unset, with and without an enforced file
- requirements 10, 11, and 13

Requirement 12's test runs against PRISM itself, at `HEAD` rather than `origin/main`, because CI's shallow checkout may hold no `origin/main`. It uses `node --import tsx --test`, one of the three forms the coordinator ran to exit 0 on 2026-12-06. That value is only a test fixture, and B3 sets PRISM's real `testFileCommand`.

### Docs

`review-runtime.md` gets a `## verify/catching.mjs` section beside `verify/record.mjs`, covering the CLI, the enforcement rules, the base worktree and its cleanup, the control, the output, and the exit codes. Its opening sentence and its Invocation section name the script too. The manifest routes `scripts/ai-skills/hooks/verify/**` there, and `hook-runtime.md` stays untouched, so B1 never waits on I1's A2. The Tasks and subjects section of `plan-chain-scripts.md` adds `preserves behavior` to the field list and the both-marks throw to the parser's throws. `pnpm prism:build` regenerates the host and install copies of both docs.

## Affected systems

```text
scripts/ai-skills/hooks/verify/catching.mjs
scripts/ai-skills/hooks/verify/catching.d.mts
scripts/ai-skills/verify-catching.test.ts
scripts/ai-skills/__fixtures__/catching/**
scripts/ai-skills/hooks/plan/tasks.mjs
scripts/ai-skills/hooks/plan/tasks.d.mts
scripts/ai-skills/plan-tasks.test.ts
scripts/ai-skills/plan-folder-citations.ts
scripts/ai-skills/plan-folder-citations.test.ts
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
```

## Fit review

round 1: proceed with changes
  - Affected systems block, and Design, The marker section: add `scripts/ai-skills/plan-bundles.test.ts` and keep `preservesBehavior: boolean` required in `tasks.d.mts`, recorded as a scope change that follows from epic requirement 17, because its `task()` factory builds full `Task` literals and `auto-approve.mjs` checks task files only against this spec
  - Design, Output section, and Requirement 8: a blocked run with nothing enforced reports `pass` with `why` naming the control problem, not `blocked`, because B3 would record `blocked` and fail unmarked plans; drop "without a mapping table", since a Verification row takes only `pass`, `fail`, or `n/a: <reason>`; say a usage or config error prints no JSON
  - Design, Flow section (test run): append the path with `quoteForShell` from `lib/command.mjs` instead of `fillCommand` with `{files}`, because the epic's testFileCommand Decision rejected a placeholder syntax
  - Design, Flow section (no timeout): add a fixed per-test-run timeout whose outcome is `blocked` naming the file, a hanging-file test proving the worktree is removed, and a review-runtime.md note on what a run killed from outside leaves and how to clear it
  - Design, Docs section: name only the PRISM-tree path for `catching.mjs` and say delivery arrives with verify's wiring, because `HOOK_RUNTIME_FILES` doesn't list it until B3
  - Design, Docs section, and Design, Flow section (step 4): the base side holds only the head version of the listed test files, so a test that uses a fixture or helper the diff adds or changes reads as catching; document it in review-runtime.md
  - Design, Tests section: the hook positive control sets a repo-local `core.hooksPath` the test owns, and Requirement 12's test calls an exported function that takes the command as an argument, since PRISM sets no `testFileCommand` until B3
  - Options considered, the `core.hooksPath` bullet: mark the Windows `/dev/null` claim unverified
  - Options considered, the small-plan line reader bullet: accept `yes` only as the whole value, matching `parseTasks`
