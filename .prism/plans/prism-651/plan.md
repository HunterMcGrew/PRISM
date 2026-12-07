---
title: Pattern registry, baseline, and ratchet engine
ticket: https://github.com/HunterMcGrew/PRISM/issues/651
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3

### T1: Build the ratchet engine with its validator, counter, and commands

- files: scripts/ai-skills/hooks/patterns/ratchet.mjs, scripts/ai-skills/hooks/patterns/ratchet.d.mts, scripts/ai-skills/pattern-ratchet-validate.test.ts, scripts/ai-skills/pattern-ratchet-scan.test.ts, scripts/ai-skills/pattern-ratchet-budget.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-validate.test.ts scripts/ai-skills/pattern-ratchet-scan.test.ts scripts/ai-skills/pattern-ratchet-budget.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

Tests build fixture repos in a temp dir at run time (a committed symlink or submodule is fragile on Windows CI), scrub `GIT_DIR`, `GIT_INDEX_FILE`, and `GIT_WORK_TREE` as `commit-gate-tree.test.ts` does, and skip only the symlink case where `fs.symlinkSync` throws.
The child process is this module run through `process.execPath` on its own realpath with a reserved argument, never `node` from PATH, so the commit gate later starts the same copy it imported.

### T2: Deliver the engine through HOOK_RUNTIME_FILES

- files: scripts/ai-skills/update.ts, scripts/ai-skills/pattern-ratchet-delivery.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-delivery.test.ts
- proof fails on main: yes
- depends on: T1

Add only the one list line, because I2's B3 edits update.ts after this merges. Copy the fixture approach from plan-runtime-delivery.test.ts rather than editing that file.

### T3: Document the engine and route it

- files: .prism/architect/_toolkit/pattern-ratchet.md, .claude/architect/_toolkit/pattern-ratchet.md, .codex/architect/_toolkit/pattern-ratchet.md, .cursor/architect/_toolkit/pattern-ratchet.md, templates/install/.prism/architect/_toolkit/pattern-ratchet.md, .prism/architect/manifest.json, .claude/architect/manifest.json, .codex/architect/manifest.json, .cursor/architect/manifest.json, templates/install/.prism/architect/manifest.stub.json, .prism/architect/_toolkit/manifest.base.json, .claude/architect/_toolkit/manifest.base.json, .codex/architect/_toolkit/manifest.base.json, .cursor/architect/_toolkit/manifest.base.json, templates/install/.prism/architect/_toolkit/manifest.base.json, .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: grep -c "patterns/" and grep -c "pattern-ratchet.md" on .prism/architect/_toolkit/hook-runtime.md and templates/install/.prism/architect/_toolkit/hook-runtime.md each print at least 1; grep -c -e "scripts/ai-skills/hooks/patterns/" -e ".prism/patterns.json" -e ".prism/patterns-baseline.json" prints 3 or more on .prism/architect/manifest.json and .prism/architect/_toolkit/manifest.base.json; grep -c -e ".prism/patterns.json" -e ".prism/patterns-baseline.json" prints 2 or more on templates/install/.prism/architect/manifest.stub.json; then tsx scripts/ai-skills/build.ts --check, pnpm run prism:verify-manifest, pnpm run prism:ship-closure, and pnpm run prism:crossref-lint each exit 0
- proof fails on main: yes
- depends on: T1, T2

Edit the canonical files, the stub, and the curated seed hook-runtime.md by hand, then run `pnpm prism:build` to write every platform copy and mirrored seed copy; the seed literal guard fails on a PRISM ticket ID or a `pnpm prism:*` command in the shipped doc.

## Acceptance Criteria

Child A1 of the pattern ratchet epic (#649), from its `## Children` row A1 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] AC-1: Given a registry text that breaks any rule in REQ-1 or REQ-10, When `parseRegistry` reads it, Then it returns `registry: null` and one problem per fault, each naming the entry's `id` (or its position) and the field, and a valid registry returns no problems. (REQ-1, REQ-10)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-validate.test.ts` holds one failing-input case per rule, each asserting the named `id` and field, one case with three faults asserting three problems, and a valid case with every optional field set.
- [ ] AC-2: Given a baseline text that is not `{ "schemaVersion": 1, "counts": { "<id>": <non-negative integer> } }`, When `parseBaseline` reads it, Then it returns `baseline: null` and a problem naming the key at fault. (REQ-2)
  - Evidence (machine): the same test file covers a negative count, a fractional count, a string count, an unknown top-level key, and a wrong `schemaVersion`, each asserting the key named.
- [ ] AC-3: Given a fixture repo with a registry and baseline, When `ratchet.mjs` runs with no flag, Then it exits 0 when every total equals its baseline, exits 1 on a rise, a looser baseline, a missing baseline count, a baseline id the registry lacks, a missing exemplar, or an exemplar matching its own regex, exits 2 on a malformed registry or baseline, a usage error, or a directory outside git, and exits 0 with one line when no registry exists. (REQ-3, REQ-4)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-scan.test.ts` runs the command in temporary git repos, one case per exit path, asserting the exit code, and that each exit-1 message names the entry, the counts, the `replacement`, `exemplar`, and `reason`, each matching file with its count on a rise or a looser baseline, and `--update` on a looser baseline.
- [ ] AC-4: Given counts that fell, rose, are new, and are retired, When `ratchet.mjs --update` runs, Then the baseline lowers the fallen count, adds the new entry, drops the retired id, keeps the risen and timed-out counts at their old values, leaves out a new entry that timed out, exits 1 naming each of those, writes sorted keys with tab indent and a final newline, and leaves the file's bytes and mtime alone when nothing changed. (REQ-5)
  - Evidence (machine): the scan test file asserts the written baseline's exact bytes for the mixed case, exit 1 with the risen and timed-out ids named, an unchanged mtime on a second run after first setting the file's mtime to a fixed past time with `utimesSync`, and no file written when no registry exists.
- [ ] AC-5: Given a registry, When `ratchet.mjs --report --json` runs, Then it prints `{ schemaVersion: 1, entries: [{ id, count, baseline, exemplar, timedOut }] }` and exits 0 whatever it finds, with `count: null` and `exemplar: "unknown"` for a timed-out entry whose exemplar exists, `exemplar: "missing"` for a missing exemplar even when timed out, `baseline: null` for an entry with no count, and an empty list with no registry, and exits 2 on a malformed registry or baseline and for `--report` without `--json`. (REQ-6)
  - Evidence (machine): the scan test file parses stdout with `JSON.parse` and asserts each field per case, including a rise case that still exits 0.
- [ ] AC-6: Given an entry with a catastrophic-backtracking regex such as `^(a+)+$` over a file of 40 `a` characters and a `!`, When the full scan runs with `--timeout-ms 500`, and When `countFiles` runs with `timeoutMs: 500`, Then each reports that entry as timed out, the scan exits 1 naming it, and each returns in under 5 seconds; a healthy entry still counts correctly under a budget of at least 2 seconds; and a budget of 0, a negative, or a fraction is rejected (exit 2 from the command, a thrown error from `countFiles`). (REQ-7, REQ-8)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-budget.test.ts` measures elapsed time with `performance.now()` and asserts the timed-out id, the healthy entry's count, and each rejected budget. A plain in-process `RegExp` on that input does not return, so a pass proves the budget and not a fast regex.
- [ ] AC-7: Given a fixture repo holding a tracked symlink, a submodule entry, an untracked file, a file with a NUL byte in its first 8,000 bytes, the registry and baseline themselves, a path tracked as a regular file whose working-tree entry was replaced by a symlink to a file outside the repo, a tracked file deleted from the working tree, and an `exemplar` that is untracked or a symlink, When the full scan counts an entry whose globs cover all of them and whose regex matches their text, Then none of them is counted and the untracked or symlinked exemplar reads as missing. (REQ-9)
  - Evidence (machine): the scan test file asserts a total equal to the count from the regular tracked files alone, and a positive control in the same repo asserts a regular tracked file with the same text is counted.
- [ ] AC-8: The engine is one zero-dependency module at `scripts/ai-skills/hooks/patterns/ratchet.mjs`, with the `@prism-hook-runtime` marker on its first line, a `.d.mts` sidecar, and the realpath entry guard, and no package is added. (REQ-11)
  - Evidence (machine): `pnpm run prism:check-types` exits 0, `git diff origin/main -- package.json pnpm-lock.yaml` prints nothing, and a case in `pattern-ratchet-validate.test.ts` reads the module's source and asserts the marker on line 1 and that every `import` names a `node:` builtin or a relative path.
- [ ] AC-9: Given a consumer fixture, When `prism update` runs, Then `.claude/hooks/patterns/ratchet.mjs` exists with the marker and no `.d.mts`, a second update leaves it untouched, and the delivered copy runs in the consumer layout and prints its no-registry line. (REQ-12)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-delivery.test.ts` asserts each of the three, reading "untouched" from the second update's per-file outcome as `plan-runtime-delivery.test.ts` does rather than from an mtime, and removing the `HOOK_RUNTIME_FILES` line fails the first.
- [ ] AC-10: `pattern-ratchet.md` documents the formats, commands, exit codes, time budget, and path rules with every claim checked against the source; a path under `scripts/ai-skills/hooks/patterns/`, `.prism/patterns.json`, and `.prism/patterns-baseline.json` each route to it in the live and base manifests, with the two `.prism/` routes in the consumer stub; and `hook-runtime.md`'s Delivery path paragraph names `patterns/` in the canonical and seed copies. (REQ-13, REQ-15)
  - Evidence (machine): T3's grep checks fail on main and pass on the branch, and `pnpm run prism:check` exits 0, covering seed drift, manifest coverage, ship closure, and the crossref lint. Evidence (human): the review's source-verification pass on the doc finds no diverged or missing claim.
- [ ] AC-11: No `load: always` rule changes, and neither `.prism/patterns.json` nor `.prism/patterns-baseline.json` is created. (REQ-14)
  - Evidence (machine): `git diff --name-only origin/main` lists no `.prism/rules/` file and no `.prism/patterns*.json` file.

## Challenge

round 1: blocking 1
  - T3 (blocking): the proof passes on the pre-change tree and has no gotcha line saying why, and it cannot fail when the hook-runtime.md clause or a route is left out; add grep checks that fail before the change, or a gotcha line stating the pass-before
  - T1 (non-blocking): the symlink clause of the file-reading rule is unproven for a path whose index mode is 100644 but whose working-tree entry is a symlink or gone; add that case to the scan test
  - T1 (non-blocking): the counter's budget is per entry with one child per entry, so the commit gate's 18-second child deadline is not bounded for a registry with several slow entries; state the semantics in the sidecar and test a total deadline
  - T1 (non-blocking): the counter's file shape carries no mode, so it is unstated whether the NUL skip and symlink skip apply to a file given with text
  - T1 (non-blocking): the unchanged-mtime assertions (scan test, delivery test) pass vacuously within one timestamp tick; set an old mtime with utimes first or assert on the update outcome
  - T3 (non-blocking): the proof chains the full test suite through the build script, so it was not run; narrow it to the single-purpose checks
  - plan (non-blocking): the baseline update rule gives a new entry that times out no old value to keep; define it
round 2: resolved 1
  - T1 (non-blocking): a zero `--timeout-ms` or `timeoutMs` turns the budget off, because `spawnSync` with `timeout: 0` runs the child unbounded (checked on Node 24: a 3-second child ran to its end), and a negative or fractional value throws a RangeError; reject anything but a positive integer in the command (exit 2) and in `countFiles`, and test a zero, since the commit gate will pass a computed remaining time
  - T1 (non-blocking): the 500 ms budget in the catastrophic-regex test also bounds the healthy entry's child, whose Node startup counts against it, so it can read as timed out on the Windows CI leg; give the healthy-entry assertion a budget of 2 seconds or more
  - T1 (non-blocking): the glob dialect in `scripts/ai-skills/hooks/lib/match.mjs` does not let `src/**/*.ts` match `src/a.ts`, so an entry silently skips those files and under-counts at baseline; no criterion pins it, so add a scan-test case and state it in `.prism/architect/_toolkit/pattern-ratchet.md`
  - T1 (non-blocking): `--update` on an entry with a missing or self-matching exemplar is unstated (writes and exits 0, or exits 1); record the choice as a Decision and add a case to the scan test
  - T1 (non-blocking): the fixture helper has to scrub `GIT_DIR`, `GIT_INDEX_FILE`, and `GIT_WORK_TREE` from the environment, as `scripts/ai-skills/commit-gate-tree.test.ts` does, or a test run from inside a git hook reads the real index
  - T3 (non-blocking): `grep -c "patterns/"` on the hook-runtime.md copies counts lines and the Delivery path paragraph is one line, so it passes with either half of the clause and cannot tell the two apart; grep two distinct phrases, one for the engine in the list and one for `patterns/` among the modules that run as `node <file>`
  - T1 (non-blocking): the no-new-package and `node:`-only import parts of AC-8 appear in no task proof, since `prism:check-types` covers only the sidecar and types; add a source-reading assertion to `scripts/ai-skills/pattern-ratchet-validate.test.ts`

## Decisions

- **The hook-runtime.md delivery clause moves from A2's row to A1.** The epic gives `hook-runtime.md` to A2 for its Commit gate section, but the clause describes A1's own `HOOK_RUNTIME_FILES` line, and without it the doc's list of what the runtime carries is wrong from A1's merge until A2's. Leaving it to A2 lost because the architect-doc rule grades that enumeration gap Major. A2 still owns the Commit gate section, and A1 merges before A2 starts, so the two edits never hold the file at once. Fit review rounds 1 and 2 by `prism-architect` ruled it follows from the approved outcome and is not intent-level.
  - → no promotion needed (the clause it describes now sits in `hook-runtime.md`'s Delivery path paragraph, and the move between two epic rows is a one-time ownership change, and A1 merges before A2 starts)
- **Scope change against the epic's A1 row: the five copies of `.prism/architect/_toolkit/hook-runtime.md` join this child's Affected systems.** They carry the clause above. The epic spec's Affected systems already lists all five, so the child stays inside the epic's bounds.
  - → no promotion needed (a bounds note inside the epic spec's Affected systems, which already lists all five copies)
- **The time budget is per entry, and the counter takes no total deadline.** Epic Requirement 13 bounds each entry, and the spec's `countFiles` takes one `timeoutMs` per entry, which the `.d.mts` states. Bounding the commit gate's whole call inside its child deadline is A2's (#652) to size, by skipping entries with no covered changed file and dividing its remaining time across the rest. A total-deadline option here lost because it would fix a gate policy before the gate exists.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Time budget (the budget bounds each entry, and a caller divides its own time)
- **A file passed to `countFiles` with `text` is counted as given, except that the NUL skip still applies.** The caller that passes text (the commit gate) reads modes from its own tree listing and drops symlinks and submodules before it calls, so the counter has no mode to check. A binary blob is binary whichever way it arrives, so the NUL rule holds for both shapes, and the `.d.mts` states both.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Library (`countFiles` counts text as given, and the NUL skip still applies)
- **A time budget must be a positive integer.** `spawnSync` treats a `timeout` of 0 as no limit and throws on a negative or a fraction, and the commit gate will pass a computed remaining time that can reach 0. Clamping 0 to 1 lost because it would hide a caller's bug behind an instant timeout.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Time budget and Library (0 is rejected because `spawnSync` treats it as no limit)
- **Registry globs keep the `compileMatcher` dialect unchanged, so `src/**/*.ts` does not match `src/a.ts`.** That is how every other PRISM glob reads, and changing it for one file would make a registry glob read differently from a route. `pattern-ratchet.md` states it with the remedy of listing `src/*.ts` too, and the scan test pins it.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Counting, with the `src/*.ts` remedy
- **`--update` with a missing or self-matching exemplar still writes the counts and exits 1 naming the exemplar.** The counts are correct either way, and the scan keeps failing until the exemplar is fixed, so refusing the write would only add a second step.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commands (`--update` still writes and exits 1)
- **`pattern-ratchet.md` names the registry and baseline by basename, not as `.prism/patterns.json` code spans.** `crossref-lint` reads a code-span path to a missing file as a dangling reference, and neither file exists until a team adds its first entry. Adding both paths to the lint's lazy-target list in `scripts/ai-skills/crossref-lint.ts` lost here because that file is outside this child's Affected systems. A2 (#652) or A6 (#655), whose docs name the paths in full, should add them.
  - → no promotion needed (a wording constraint on one doc that lasts until A2 (#652) or A6 (#655) adds the lint's lazy targets, an action item in the retro report)
- **`--update` leaves out a new entry that timed out.** It has no old count to keep, and writing 0 would set a baseline the code already exceeds. The command exits 1 naming it, the same as for an existing entry that timed out.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commands (a new entry that timed out is left out of the baseline)

## Verification

verdict: done
base: 7bb8a4bc
head: 3335a56a

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.xTDWbx8co1/typecheck.log |
| test | pass | /tmp/tmp.xTDWbx8co1/test.log |
| lint | pass | /tmp/tmp.xTDWbx8co1/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.xTDWbx8co1/build.log |
| spec | pass | /tmp/tmp.xTDWbx8co1/spec.log |

### Failures

- none

## Review

- review round 1 at fb036abe: 0 critical, 1 major, 2 minor, 3 nit
- review round 2 at 85b66f41: clean

## PR Readiness

Retro: .prism/retros/prism-649/prism-651.md
