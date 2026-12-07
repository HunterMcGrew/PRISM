---
title: Run the pattern ratchet in the commit gate
ticket: https://github.com/HunterMcGrew/PRISM/issues/652
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

<!--
Copy this file to .prism/plans/<ticket>/plan.md as is, then fill each section. Only a script changes status.

Leave status at draft. Only the auto-approval script, or the approval script after the person approves, changes it.
-->

## Tasks

<!--
One task per heading. Task IDs are appended and never renumbered, so a citation to T3 stays true.
Above the first task, record the parallel groups the bundle check (plan/bundles.mjs in the hook runtime) prints, one line per group, such as "Group 1: T1, T2". Rerun it after any task change.
On a ticket shipped as a stack of PRs, put one line per part above the groups, such as "Part 1 of 2: T1-T4", listing every task in exactly one part, so the build offers one part at a time.

### T1: <summary>

- files: <paths this task changes, one path per entry, with no globs or directories>
- proof: <the command that shows the task works>
- proof fails on main: yes
- depends on: <task IDs, or none>
- behavior change: <only when an existing test changes, say what and why>

"proof fails on main" is optional. Add it when the proof is a test that fails before this task lands.
Below the fields, write at most two lines of gotchas: what the builder would otherwise get wrong.
-->

Group 1: T1
Group 2: T5

### T1: Give runGit stdin input, a per-call timeout, and an encoding

- files: scripts/ai-skills/hooks/commit-gate/tree.mjs, scripts/ai-skills/hooks/commit-gate/tree.d.mts, scripts/ai-skills/commit-gate-tree-run-git.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/commit-gate-tree-run-git.test.ts && pnpm exec tsx --test scripts/ai-skills/commit-gate-tree.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

With `input` set, stdin becomes `"pipe"`, because with `"ignore"` Node drops the input and `git cat-file --batch` prints nothing; the test feeds it a `<rev>:<path>` name and asserts both the blob and a `missing` line for an absent path come back.

### T2: Add RATCHET_CHECK with the registry reads, validation, and the loosening and baseline guards

- files: scripts/ai-skills/hooks/commit-gate/checks.mjs, scripts/ai-skills/hooks/commit-gate/checks.d.mts, scripts/ai-skills/commit-gate-ratchet.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1

Take the import names from A1's merged `scripts/ai-skills/hooks/patterns/ratchet.d.mts`, re-read at build start, since A1 may have renamed exports after this plan was written.
The loosening guard asks for a named task only when `ctx.tasks` holds at least one task; a branch with no plan, or a plan folder with no `plan.md` or no tasks, takes the registry-and-baseline-only path.

### T3: Count each covered changed file at HEAD and in the would-be tree, under the budget

- files: scripts/ai-skills/hooks/commit-gate/checks.mjs, scripts/ai-skills/hooks/commit-gate/checks.d.mts, scripts/ai-skills/commit-gate-ratchet-count.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet-count.test.ts && pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T2

Budget proofs, with `RATCHET_BUDGET_MS` and `RATCHET_MIN_SHARE_MS` exported from `checks.mjs` and `checks.d.mts`: an entry `^(a+)+$` over 40 `a` characters and a `!` passes with its `commit gate: ratchet` line in under the budget plus 2 seconds; and 13 healthy entries covering one modified file (at HEAD and in the would-be tree, so 26 calls and a first even share of 192 ms; an added file makes only 13 calls and never reaches the floor) with the rise in the last entry still deny, a case skipped on Windows, where a `node` child can take longer than 200 ms to start.
The batch output is read as `latin1` and sliced by the header's byte size, each blob decoded with `Buffer.from(slice, "latin1").toString("utf8")`; a test blob holds a multibyte character and a trailing newline. Run the diff with `--no-abbrev`, because `--raw` otherwise prints 7-character SHAs, which can be ambiguous and would make AC-12's stdin check pass on nothing.

### T4: Run the ratchet check last in the commit gate

- files: scripts/ai-skills/hooks/commit-gate.mjs, scripts/ai-skills/commit-gate-ratchet-cli.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet-cli.test.ts && pnpm exec tsx --test scripts/ai-skills/commit-gate.test.ts scripts/ai-skills/commit-gate-checks.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T3

The CLI cases run on a branch with no plan, because the ratchet runs on every branch: a registry repo denies a rise through the deny envelope, the same repo passes a rise committed while `MERGE_HEAD` exists, and a repo with no registry passes as before; also change "four checks" to "five checks" in the `commit-gate.mjs` header and the `checks.mjs` module JSDoc, which T6's greps don't cover.
The order case uses a malformed `.ai-skills/config.json` beside a rise, asserting the config reason wins, because the stops check can't deny on a plan-less branch.

### T5: Document the commands.patterns slot in the config schema

- files: .ai-skills/config.schema.json, scripts/ai-skills/config-patterns-key.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/config-patterns-key.test.ts
- proof fails on main: yes
- depends on: none

`validateConsumerConfigAgainstSchema` already accepts any string slot, so the assertion that fails on main reads `commands.properties.patterns.type` from the schema document; validate the root `buildHostRepo` returns (it is async) and remove its temp dir after.

### T6: Document the ratchet check in hook-runtime.md and pattern-ratchet.md

- files: .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, .prism/architect/_toolkit/pattern-ratchet.md, .claude/architect/_toolkit/pattern-ratchet.md, .codex/architect/_toolkit/pattern-ratchet.md, .cursor/architect/_toolkit/pattern-ratchet.md, templates/install/.prism/architect/_toolkit/pattern-ratchet.md
- proof: grep -c "five checks" prints at least 1 and grep -c "four checks" prints 0 on .prism/architect/_toolkit/hook-runtime.md and templates/install/.prism/architect/_toolkit/hook-runtime.md; grep -c "RATCHET_BUDGET_MS" and grep -c "pure rename" each print at least 1 on .prism/architect/_toolkit/pattern-ratchet.md; then pnpm exec tsx scripts/ai-skills/build.ts --check, pnpm run prism:crossref-lint, and pnpm run prism:ship-closure each exit 0; git diff --name-only origin/main...HEAD -- .prism/rules package.json pnpm-lock.yaml .prism/patterns.json .prism/patterns-baseline.json prints nothing, and git diff --name-only origin/main...HEAD lists scripts/ai-skills/hooks/commit-gate/checks.mjs as the positive control
- proof fails on main: yes
- depends on: T3, T4

Edit the canonical docs and the curated seed `hook-runtime.md` by hand, then run `pnpm prism:build` to write the platform copies and the mirrored seed `pattern-ratchet.md`; the seed literal guard fails on a PRISM ticket ID or a `pnpm prism:*` command in a shipped doc.
Name the registry and baseline by basename, as A1's `pattern-ratchet.md` does, because `crossref-lint` reads a code-span path to a missing file as dangling and `scripts/ai-skills/crossref-lint.ts` is outside Affected systems.

## Acceptance Criteria

Child A2 of the pattern ratchet epic (#649), from its `## Children` row A2 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. Test cases build temporary git repos and import the check or run the hook as the existing commit-gate tests do.

- [ ] **AC-1** Given a repo with a registry, When a commit on a branch with no plan raises an entry's count in a file, Then the commit gate denies it with the ratchet's reason, and the ratchet runs after the config, size, weakened-tests, and stops checks. (REQ-1)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet-cli.test.ts` holds a CLI case on a plan-less branch asserting a deny envelope naming the entry, and a case whose commit both carries a malformed config and raises a count, asserting the config reason. · UNMET looks like: the rise passes, or the order case returns the ratchet reason.
- [ ] **AC-2** Given an error inside the ratchet check, When the gate runs, Then the commit passes with one stderr line starting `commit gate: ratchet`, and the error never leaves the check. (REQ-1)
  - Evidence (machine): `scripts/ai-skills/commit-gate-ratchet.test.ts` runs `RATCHET_CHECK.run` on a context that makes a git read throw and asserts a null result and exactly one stderr line with that prefix. · UNMET looks like: a thrown error or no stderr line.
- [ ] **AC-3** Given a repo with no registry at HEAD or in the would-be tree, When any commit runs through the gate, Then it passes after at most two git reads and starts no counting child. (REQ-2)
  - Evidence (machine): `scripts/ai-skills/commit-gate-ratchet.test.ts` builds the context first, then puts a recording `git` shim first on PATH (skipped on Windows) so only calls inside `RATCHET_CHECK.run` count, and asserts a pass, two or fewer calls, and no `diff` call, which counting needs before any child starts; the existing `commit-gate.test.ts` cases, none of which has a registry, still pass. · UNMET looks like: a third git call, or any existing gate case changing its decision.
- [ ] **AC-4** Given a commit that changes the registry or the baseline into a file A1's validator rejects, When the gate runs, Then it denies, quoting each problem as `<entry> <field>: <message>`, leaving out a null entry or field (a file-level problem shows its message alone) and not repeating an entry A1's message already starts with, and a commit that leaves a malformed file untouched is never denied for it. (REQ-3)
  - Evidence (machine): the ratchet test holds a malformed-registry case and a malformed-baseline case asserting the quoted entry and field, and a case with a malformed HEAD registry the commit doesn't touch asserting a pass. · UNMET looks like: a pass on a malformed would-be file, or a deny naming no field.
- [ ] **AC-5** Given HEAD's registry, When a commit adds a new entry and copies of its pattern in one commit, Then the gate passes, because counting uses HEAD's registry; and a HEAD registry that doesn't parse lets any commit through with one stderr line. (REQ-4)
  - Evidence (machine): the ratchet test asserts the pass for the new-entry commit, and for the unparseable HEAD registry a pass on a commit that adds copies of a pattern, with one `commit gate: ratchet` line. · UNMET looks like: a deny on either commit.
- [ ] **AC-6** Given a commit that removes an entry, changes its `regex`, `flags`, or `globs`, or deletes the registry, When it lands on a folder-plan branch with tasks and no named task lists `.prism/patterns.json`, or elsewhere with any path besides the registry and baseline, Then the gate denies, naming the entries, with a remedy that offers only the path that branch allows (a named task on a task branch, a registry-and-baseline-only commit elsewhere). Entries compare by `regex`, by `flags` with an absent value read as `""`, and by `globs` as a set, so reordering globs is not a loosening. (REQ-5)
  - Evidence (machine): the ratchet test covers each loosening kind denied, a named task listing the registry passing, and a registry-and-baseline-only commit on a plan-less branch passing. · UNMET looks like: any loosening kind passing unguarded, or the allowed shapes denied.
- [ ] **AC-7** Given a covered changed file, When the commit raises an entry's count in it, Then the gate denies; a pure rename of a file with copies passes, an added file starts at 0, and a deleted file or a would-be symlink counts 0. (REQ-6)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/commit-gate-ratchet-count.test.ts` holds one case per shape, the rename case using `git mv` with both paths named, and the symlink case staged with `git update-index --cacheinfo 120000,<sha>,<path>` into the test's own temp index under `GIT_INDEX_FILE`, passed to the check as `ctx.index`, since the gate never reads the shared index; that way it runs on Windows without `core.symlinks`. · UNMET looks like: a rename with unchanged copies denied, or an added file with copies passing.
- [ ] **AC-8** Given a rise, When the gate denies, Then the reason lists `<path>: <id> <head> -> <would-be>` for each rise and the remedy names the entry's `replacement`, `exemplar`, and `reason` once, adding the pure-rename remedy when the file is new in the commit. (REQ-7)
  - Evidence (machine): the count test asserts the exact reason line and each remedy field, and the pure-rename text on a new-file case and its absence on an edited-file case. · UNMET looks like: a missing field, or the rename text on an edited file.
- [ ] **AC-9** Given a commit that raises an existing entry's count in the baseline, When the same commit neither adds the entry nor changes its `regex`, `flags`, or `globs`, Then the gate denies, naming the id and both counts; a count absent at HEAD passes. (REQ-8)
  - Evidence (machine): the ratchet test holds the denied raise, the raise passing beside a `regex` change, and a new id's count passing. · UNMET looks like: the hand raise passing.
- [ ] **AC-10** Given a commit that lowers a count, When the gate runs, Then it passes with no stderr line and writes no file. (REQ-9)
  - Evidence (machine): the count test asserts a pass, empty captured stderr, and an unchanged `git status --porcelain` before and after. · UNMET looks like: any stderr output or a changed status.
- [ ] **AC-11** Given an entry whose regex backtracks catastrophically, When the gate runs, Then it passes with a stderr line naming the entry within the 5-second budget plus 2 seconds; and given 13 healthy entries covering one modified file, the last one's rise is still counted and denied. (REQ-10)
  - Evidence (machine): the count test measures elapsed time with `performance.now()` for the first case and asserts the deny for the second; a third case puts a `git` shim that sleeps past the budget on PATH (skipped on Windows) and asserts a pass with one `commit gate: ratchet` line before any counting. A plain in-process `RegExp` on that input does not return, so a pass proves the budget. · UNMET looks like: the first case running past 7 seconds, or the second passing.
- [ ] **AC-12** Given a commit changing several covered files, When the gate counts them, Then every blob comes from one `git cat-file --batch` call, and only changed paths some HEAD entry covers are read. (REQ-11)
  - Evidence (machine): the count test reuses the recording PATH shim (skipped on Windows), which saves each call's stdin and passes it through to the real git by absolute path, since a shim that swallows stdin makes both registries read as absent, on a commit of at least five covered files and one uncovered file, asserting exactly two `cat-file --batch` calls (registry read and blob read) and that the uncovered file's blob SHA appears in no recorded stdin. · UNMET looks like: a `git show` per file, or the uncovered blob read.
- [ ] **AC-13** The config schema documents an optional string slot `commands.patterns`, and PRISM's config, PRISM's config with the slot set, and the config `buildHostRepo` writes each validate. (REQ-12)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/config-patterns-key.test.ts` asserts the property's type is `"string"` and validates all three. · UNMET looks like: the property missing from the schema, or a validation throw.
- [ ] **AC-14** The Commit gate section of `hook-runtime.md` describes five checks with the ratchet last, the HEAD-registry rule, and the fail-open cases, and `pattern-ratchet.md` holds a commit-gate section covering the rename-aware diff, both guards, the budget, the silent fall, the new-entry gap, and the two detector-change paths, with the seed copies matching. (REQ-13)
  - Evidence (machine): T6's grep checks fail on main and pass on the branch, and `tsx scripts/ai-skills/build.ts --check` exits 0. Evidence (human): the review's source-verification pass finds no diverged or missing claim in either doc.
- [ ] **AC-15** No `load: always` rule changes, no package is added, and no registry or baseline file is created. (REQ-14)
  - Evidence (machine): `git diff --name-only origin/main...HEAD -- .prism/rules package.json pnpm-lock.yaml .prism/patterns.json .prism/patterns-baseline.json` prints nothing, with `git diff --name-only origin/main...HEAD` listing the changed gate files as a positive control. · UNMET looks like: any path printed by the first command.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 2
  - T1 (blocking): the proof passes on the unchanged tree despite `proof fails on main: yes`; run from the worktree root, `commit-gate-tree.test.ts` gives exit 0 and `pass 12 fail 0`, because the new cases don't exist yet; put the new runGit cases in a new test file listed under files so the proof fails on main
  - T4 (blocking): same defect; `commit-gate.test.ts` plus `commit-gate-checks.test.ts` give exit 0 and `pass 109 fail 0` on the unchanged tree; put the ratchet CLI cases in a new file such as scripts/ai-skills/commit-gate-ratchet-cli.test.ts (it matches the `commit-gate*.test.ts` Affected systems glob) and list it
  - T3 (non-blocking): the 13-entry case exercises the 200 ms floor only when the file is modified (present at HEAD and in the would-be tree), which makes 26 count calls and a first share of 192 ms; an added file makes 13 calls and a 384 ms share, so a floor-less build would pass; say "modified file" in the Budget proofs line, and note that 13 healthy children inside 200 ms each is timing-sensitive on a loaded Windows runner
  - T2, T3, T4 (non-blocking): T3's files omit scripts/ai-skills/hooks/commit-gate/checks.d.mts, and T2 never says it exports RATCHET_BUDGET_MS and RATCHET_MIN_SHARE_MS, which T3's test imports, so T3 could hit an unlisted file; also only T1 and T2 run `pnpm run prism:check-types`, though tsconfig.hooks.json checks every hooks `.mjs`; name the two exports in T2 and add check-types to the T3 and T4 proofs
  - AC-3 and AC-12 (non-blocking): the git shim counts spawns only, so "starts no counting child" is not observed (it is a node child); have the test build the context before putting the shim on PATH so only calls inside RATCHET_CHECK.run count, and have the shim record stdin so "the uncovered blob SHA is never requested" is checkable; both are skipped on Windows
  - T6 (non-blocking): AC-15's positive control (`git diff --name-only origin/main` listing the gate files) is not in the proof, and the proof diffs against the tip of origin/main, which already differs from the branch's merge base, so a later main change to package.json or pnpm-lock.yaml would fail it; use `origin/main...HEAD` and add the positive control
  - T3 (non-blocking): the would-be-symlink case in AC-7 needs `git update-index --cacheinfo 120000,<sha>,<path>` or a skip, because Windows git checks out symlinks as plain files without core.symlinks
  - T2 (non-blocking): AC-4's `<entry> <field>: <message>` is undefined for a file-level problem, where A1's entry and field are both null (invalid JSON), and A1's message already starts with the entry; say to omit the null parts and not repeat the label

round 2: blocking 3
  - T1 (blocking): the proof still passes on the unchanged tree; run from the worktree root, `tsx --test scripts/ai-skills/commit-gate-tree-run-git.test.ts scripts/ai-skills/commit-gate-tree.test.ts` gives exit 0 and `pass 12 fail 0`, because the test runner skips a missing file when another operand exists; chain the commands so the new file runs alone first, `tsx --test <new file> && tsx --test <existing file> && pnpm run prism:check-types`, which fails on main with `Could not find`
  - T4 (blocking): same defect; the three-file proof gives exit 0 and `pass 109 fail 0` on the unchanged tree; run scripts/ai-skills/commit-gate-ratchet-cli.test.ts alone first, then `&&` the two existing files
  - T3 and AC-12 (blocking): `git diff --cached --raw -M -z` prints abbreviated blob SHAs (checked on git 2.56.1: 7 characters, and `--full-index` leaves raw output abbreviated while `--no-abbrev` prints 40), so "the uncovered blob SHA appears in no recorded stdin" passes vacuously against a full SHA, and a short prefix can be ambiguous in a large repo; add `--no-abbrev` to the diff command in T3 and have the test compare full SHAs
  - T3 (non-blocking): the same missing-file masking returns once T2 has landed, because scripts/ai-skills/commit-gate-ratchet.test.ts then exists and the count test is skipped; chain the count test alone first
  - T4 and AC-1 (non-blocking): the gotcha puts every CLI case on a plan-less branch, but there the stops check can deny only a flag deny, which returns before the index is built, or `no-paths`, which leaves the would-be tree equal to HEAD, so a commit that fails stops and raises a count needs a folder-plan fixture (a contract path with no named task); a malformed `.ai-skills/config.json` proves the order on a plan-less branch
  - T3 and AC-7 (non-blocking): the gate builds its would-be index from the working tree and never reads the shared index, so `git update-index --cacheinfo` on the shared index is not seen; have the test build its own temp index under `GIT_INDEX_FILE`, run update-index there, and pass it as `ctx.index`
  - T2 (non-blocking): say how the loosening guard compares an entry (an absent `flags` equal to `""`, `globs` as written or as a set), and drop the spec's Deny text offer of "a commit holding only the registry and baseline" on a branch whose plan holds tasks, since REQ-5 allows it only elsewhere
  - AC-11 (non-blocking): the fail-open path where the check runs out of time before counting has no test; add a case with a `git` shim that sleeps past `RATCHET_BUDGET_MS` (skipped on Windows) asserting a pass and one `commit gate: ratchet` line
  - plan (non-blocking): T1 to T6 change 21 files (10 are build mirrors), past the 10-file stack threshold, and the plan holds no Part lines and no Decision either way; ask `prism-architect` for the cut verdict and record it

round 3: resolved 3
  - T4 (non-blocking): no task tells the builder to change "four checks" to "five checks" in the header of scripts/ai-skills/hooks/commit-gate.mjs (lines 10 and 43) and in the module JSDoc of scripts/ai-skills/hooks/commit-gate/checks.mjs, which the spec's Docs paragraph requires, and T6's grep covers only the docs; add a gotcha line to T4
  - T3 (non-blocking): AC-12's recording git shim must pass stdin through to the real git (for example `tee` it to a file, then run the real git by absolute path), because `runGit` feeds the `cat-file --batch` names over stdin and a shim that swallows it makes both registries read as absent, so the count test would pass on nothing

## Decisions

<!--
One entry per scope change or open question. Lead each entry with a bold title, then the reason.
A routine implementation choice goes in the commit message, not here.
At close, add a verdict line under each entry: "→ promoted to <path>" or "→ no promotion needed (<reason>)".
-->

- **Ship as one PR, no stack.** The change passes the 10-file threshold, but 10 of its 21 files are build copies of `hook-runtime.md` and `pattern-ratchet.md`, and T1-T4 and T6 have no value until T4 wires the check into the commit gate, so it falls under the exception for parts with no value on their own. T5 (the `commands.patterns` slot) has no reader yet and stays in, since a separate two-file PR adds a review cycle and gains no parallelism. T2's dependency on A1 (#651, PR #678) is epic merge order, not a stack cut. prism-architect verdict, 2026-12-06: one PR; list this cut in the PR body so the person can veto it.
  - → no promotion needed (a one-time PR cut for this ticket, and the record does not refute it: the change shipped as one PR)
- **Hunter ordered a confirming review round past the two-round cap: "Record and merge, and do the same for any later PR in this exact situation".** Round 2's Major was fixed in 9608c091 after the last allowed round, so no review had read the fix and the merge bar failed. A fresh review then read 3beb0075..e8015b1e, the fix, the plan and retro commits, and the merge of `origin/main`, checked the changed sentence against `countEachEntry`, ran the gate against the real registry, and found nothing. `review/record.mjs` refuses a round past 2, so the round 3 line is written by hand, as on PR 680. Round 2's open Minor, the missing manifest route from `commit-gate/checks.mjs` to `pattern-ratchet.md`, stays a follow-up PR off `main`.
  - → no promotion needed (a ruling on this PR; PRISM-683 adds the general rule for what review leaves open)

## Verification

verdict: done
base: d062af51
head: 9608c091

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.w4yVo4h0GS/check-types.log |
| test | pass | /tmp/tmp.w4yVo4h0GS/test.log |
| lint | pass | /tmp/tmp.w4yVo4h0GS/crossref-lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.w4yVo4h0GS/build.log |
| spec | pass | /tmp/tmp.w4yVo4h0GS/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at b69773df: clean
- review round 2 at 3beb0075: 0 critical, 1 major, 1 minor, 0 nit
- review round 3 at e8015b1e: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/prism-649/prism-652.md
