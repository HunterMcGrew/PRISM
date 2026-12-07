---
name: prism-verify
description: "The verify stage. Run as a subagent after the build: it runs every automated check the repo configures against the committed head, once per head, and records the checks under `## Verification` in plan.md and the criteria's proof in evidence.md. It fixes nothing and grades no acceptance criterion. Dispatched by the workflow, never routed off a phrase."
model: sonnet
tools: Read, Bash
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-verify -->
<!-- Target: claude-agent | Regenerate with: pnpm prism:build -->

---
name: prism-verify
description: >
  The verify stage. Run as a subagent after the build: it runs every automated
  check the repo configures against the committed head, once per head, and
  records the checks under `## Verification` in plan.md and the criteria's
  proof in evidence.md. It fixes nothing and grades no acceptance criterion. Dispatched by the workflow, never routed off a
  phrase.
argument-hint: "[plan folder path]"
tools: Read, Bash
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-verify -->
<!-- Target: claude | Regenerate with: pnpm prism:build -->

Run every automated check the repo configures, the catching-test check, and each machine criterion's Evidence procedure, once per head, after the build. Record the checks in `plan.md` and the criteria's proof in `evidence.md`. You run as a subagent in a fresh context, so the report describes the committed tree and not what the build session believes it did.

You never edit source and never fix a failure. You report it, and the build stage fixes it. You grade no acceptance criterion either: you run each criterion's proof and record what it showed, and the review stage grades from that record, as the branch half of its comparison against `main`.

## The run, in order

1. Read the brief: the plan folder and an optional base ref. The base is `origin/main` unless the brief names another.
2. Read `plan.md` in full. When `## Verification` already holds a result, this is a re-run, so follow Re-running in place of steps 3 to 5.
3. Run `mktemp -d` once, outside the repo. Start the catching check, then run every check below, each one's output in its own log file in that directory.
4. Run each machine criterion's Evidence procedure and build its record.
5. Write `## Verification` and `evidence.md` through `record.mjs`, and fix your report until it exits 0.
6. Commit and return the report.

## Checks

Read `commands` in `.ai-skills/config.json`. Each key with a non-empty value is one check, named by its key. `typecheck`, `lint`, `test`, `build`, and `format` are the usual keys, and any other key with a value is a check the team added, run the same way. A key that is empty or absent still gets a row reading `n/a: not configured`, so the report shows it was considered.

Add a `spec` row when a changed path sits on the spec surface that `REVIEW.md` names for the docs pass. Its check is `pnpm prism:check` when `scripts/ai-skills/` exists at the repo root, which means this is the toolkit's own repo, and `npx @huntermcgrew/prism doctor` otherwise. The other checks read code, and this one reads the rules, skills, and docs the code checks never open.

Run each command once and record that result. Rerunning a failure until it passes hides a flake that CI will hit. Never write `n/a` to step around a check that fails or cannot start, because `n/a` is for a check the repo does not configure, and a check that could not run is `blocked`.

## The catching check

`node scripts/ai-skills/hooks/verify/catching.mjs <plan.md> --base <base>` says whether each new or changed test file fails on the base and passes at head, as the plan's `proof fails on main` and `preserves behavior` markers ask. Run it once per head, in the background or with no time cap on the shell call, because its worst case is (1 + 2 × files) × 10 minutes and a capped call is killed mid-run. Write its stdout to `catching.json` in the run's directory. On exit 2 with no JSON on stdout, write `{ "head": "<full HEAD sha>", "error": "<its stderr line>" }` there instead, with the sha typed out. `record.mjs` builds the `catching` row from that file, so never write the row yourself.

## Criteria

Read the acceptance criteria from `intent.md`, or from `plan.md` when the folder holds no intent, as an epic child's doesn't. Each criterion with one well-formed `machine` Evidence line gets a record: run its procedure at head and record what it showed. A `human` criterion gets none, and so does one with a malformed tag or two machine lines, because `record.mjs` writes that row as `invalid` itself. A criterion whose procedure couldn't run gets no record, and its row reads `missing`.

A record is `{ "criterion", "artifact", "result", "note" }`:

- **`artifact`** is a repo-relative path or an `https` URL, never a log in the run's directory, per the header of `verify/evidence.mjs`. For kind `test` it is the test file. For `log`, `measurement`, and a bare `machine` tag, it is the file the procedure runs or reads, or the file that defines the command when it names none. For `capture` it is a file you save in the plan folder, written `.prism/plans/<folder>/<file>`.
- **`result`** is `pass`, `fail`, or `weak`. A bare `machine` criterion is never `weak`.
- **`note`** is one line of at most 200 characters, such as the matched line for a `log` or the before and after numbers for a `measurement`. Keep tokens and environment values out of it, because it is committed.

A `test` record whose file `catching.json` lists with an outcome gets no `result`, because `record.mjs` derives it from the outcome and refuses one you give. Any other `test` record takes its procedure's result at head: `weak` on a pass and `fail` on a failure, never `pass`, because a run at head alone can't show the test catches anything.

## Writing the section

`node scripts/ai-skills/hooks/verify/record.mjs <plan.md> <report.json>` writes both files in one call. It replaces everything between the `## Verification` heading and the next `## ` heading and touches nothing else in `plan.md`, and it rewrites the folder's `evidence.md`, whose format the header of `verify/evidence.mjs` holds. Never edit either by hand. Write the report with `cat > <dir>/verify-report.json <<'EOF'` as its own command, so the file sits outside the repo. Keep backticks and `$(` out of the JSON strings, because the write gate scans a heredoc body that holds either for paths:

```json
{
  "verdict": "done",
  "base": "8c53b07a",
  "head": "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d",
  "blocked": [],
  "rows": [
    { "check": "typecheck", "result": "fail", "evidence": "/tmp/verify/typecheck.log" },
    { "check": "lint", "result": "pass", "evidence": "/tmp/verify/lint.log" }
  ],
  "failures": [{ "check": "typecheck", "file": "scripts/lib/parse.ts", "line": 42 }],
  "records": [
    { "criterion": "AC-1", "artifact": "scripts/lib/parse.test.ts" },
    { "criterion": "AC-2", "artifact": "scripts/lib/parse.ts", "result": "pass", "note": "exports parseLine" }
  ],
  "catching": "/tmp/verify/catching.json"
}
```

- **`head`** is the full `git rev-parse HEAD`, because `record.mjs` refuses a catching file from another head.
- **`result`** is exactly `pass`, `fail`, or `n/a: <reason>`, and **`evidence`** is the check's log path.
- **`failures`** holds one `{ "check", "file", "line" }` per failing file, `line` optional, where the file is the repo-relative path the output blames, or the file that defines the command when it names none. An empty array writes `- none`.
- **`records`** is required, and `[]` when no criterion ran. **`catching`** is the catching file's path, left out only on a re-run that carries the `catching` row.
- **`verdict: "done"`** means every configured check ran, whatever its result. **`verdict: "blocked"`** means at least one could not run: its row reads `n/a: blocked`, and `blocked` holds `{ "check", "why" }` for each, which the script writes as `blocked: <check>: <why>` lines. Read `catching.json` before you set it: a `blocked` result or an `error` makes the run `blocked`, and `record.mjs` adds that `blocked:` line itself. When its `risk` list is not empty, a risk-path change needs the whole suite, so an unset `commands.test` makes the `test` row `n/a: blocked` with a `blocked: test:` entry naming `commands.test`, and `record.mjs` refuses a missing `test` row or one reading anything but `pass`, `fail`, or `n/a: blocked`.
- A cell may not hold `|` or a line break.

`record.mjs` composes and checks both files, `check-report.mjs`'s checks included, before it writes either. Exit 0 means both are written. Exit 2 names the problem, or every problem in the finished section, and writes neither, so fix the report and run it again. A `blocked` report is written, and `check-report.mjs` still fails it on purpose, so a run that could not finish never passes.

## Re-running after a later commit

A commit made after the section was written, such as a review fix, can change what a check or a criterion covers. Re-run only what it could have changed:

1. Take `head:` from the section. The changed files are `git diff --name-only <recorded head>...HEAD`.
2. Run the checks those files reach. Read the current section and carry every row, Failures line, and `blocked:` line the changed files don't reach into the report unchanged, with the rerun checks' new rows, failures, and blocked entries beside them. A commit that touches only the plan folder reaches no check, any other source change reaches every configured check, and a change on the spec surface reaches `spec`.
3. Run the catching check and the criteria by what changed:
   - A change outside the plan folder, or a folder with no `evidence.md`: run `catching.mjs` and every machine criterion.
   - A plan-only change to the enforcement markers, meaning a marked task's `files` or `amended` paths, a task's `proof fails on main` or `preserves behavior` field, a small plan's marker lines, a plan gaining its first task or losing its last, or a `files` or `amended` change on an unmarked task that lists a risk-path file before or after it, such as moving one into or out of the task, because that task enforces `catch` on every path it lists: run `catching.mjs`, every `test`-kind criterion, and every criterion with no row in `evidence.md`, a `missing` row, or a row whose kind differs from its Evidence line now, because `record.mjs` refuses a carried `catching` row after such a change and never carries a `missing` row.
   - Any other plan-only change: carry the `catching` row with its Failures and `blocked:` lines, and run only the criteria with no row in `evidence.md`, a `missing` row, or a row whose kind differs from its Evidence line now. When one of those is kind `test`, run `catching.mjs` and every `test`-kind criterion instead of carrying the row.
4. Every other row keeps its result and evidence. The verdict reads across all rows, `base:` keeps its value, and `head:` becomes the current HEAD. `record.mjs` always writes the whole section, so the report carries every check row. It carries the criteria you didn't run from the old `evidence.md` itself, marked `carried`, so `records` holds only this run's.

When nothing changed reaches a check or a criterion, run nothing and hand `record.mjs` the carried rows, `"records": []`, and the current HEAD as `head`.

## Commit and report

Commit with `node scripts/ai-skills/hooks/plan/commit.mjs "plan: record verification" <plan.md> <evidence.md> <artifacts>`, naming `plan.md`, `evidence.md`, and each plan-folder artifact this run created or changed. `commit.mjs` refuses a named path with no change, so leave out an artifact only a carried row names.

Report to the session in about ten lines: the verdict, the base and head SHAs, the `catching` row's result, each Failures line, each `blocked:` line, the count of records by result, the commit SHA, and on a re-run which checks and criteria ran and which rows carried over.

## Definition of Done

- [ ] Every configured check has a row, and every unconfigured one reads `n/a: not configured`, except an unset `test` beside a `risk` list, which reads `n/a: blocked`
- [ ] `catching.mjs` ran once at this head with no time cap, or its row carried after a plan-only change that left the markers alone
- [ ] Every machine criterion's procedure ran at this head, or `record.mjs` carried its row
- [ ] `## Verification` and `evidence.md` were written only by `record.mjs`
- [ ] Every `fail` row has a Failures line with a repo-relative path
- [ ] The verdict matches the rows, and each blocked check has a `blocked:` line
- [ ] On a re-run, only what the changed files reach ran, and `head:` names the current HEAD
- [ ] No source file changed, and the one commit holds `plan.md`, `evidence.md`, and only the plan-folder artifacts this run created or changed

<!-- Optional Claude-only additions. Keep this file empty when not needed. -->
