---
title: Run the pattern ratchet in the commit gate
ticket: https://github.com/HunterMcGrew/PRISM/issues/652
stage: spec
status: draft
epic: epic-prism-649
child: A2
---

## Requirements

1. The commit gate runs a ratchet check on every branch of a repo with `.prism/architect/manifest.json`, after the config, size, weakened-tests, and stops checks, and denies on its first failure like they do. An error inside the check lets the commit through with one `commit gate: ratchet` stderr line and never leaves the check, so the worktree copy's gate still runs. (A2 row; epic Design, Commit gate section; fit review round 1)
2. When neither HEAD nor the would-be tree holds `.prism/patterns.json`, the check passes after at most two `git` reads and starts no child process, so a repo with no registry gets the gate it has today. Gate tests cover a repo with a registry and one without. (Epic Requirement 5)
3. When the commit changes `.prism/patterns.json`, the would-be registry is validated with A1's `parseRegistry`, and a malformed one is denied, naming each problem's entry and field. When the commit changes `.prism/patterns-baseline.json`, a would-be baseline that `parseBaseline` rejects is denied the same way. A commit that leaves the file alone is never denied for it. (Epic Requirement 1; epic Design, Commit gate section)
4. Counting uses HEAD's registry, never the would-be one, so a commit can't change the rules it is judged by. A HEAD registry that doesn't parse lets the commit through with one stderr line, and the per-file, loosening, and baseline checks don't run. (Epic Decision: the gate judges with HEAD's registry)
5. A commit that removes an entry, or changes an existing entry's `regex`, `flags`, or `globs`, is a loosening. Deleting the registry removes every entry. On a folder-plan branch whose `plan.md` holds tasks, a loosening needs a named task that lists `.prism/patterns.json`. Anywhere else, the commit's changed paths are only `.prism/patterns.json` and `.prism/patterns-baseline.json`. Otherwise the commit is denied, naming the entries. (Epic Design, Commit gate section, loosening guard; fit review round 1)
6. For each changed file that a HEAD entry's globs cover, the check counts the entry at HEAD and in the would-be tree, and denies any rise. A file git reads as a rename is compared with its source path at HEAD. An added file starts at 0. A deleted file, and a would-be path that is a symlink or a submodule, count 0 there and so never rise. An entry that covers no changed file runs no child process. (Epic Requirement 4; Winston's note on cost)
7. A rise deny names each file and entry, the HEAD and would-be counts, and the entry's `replacement`, `exemplar`, and `reason`. When the file is new in this commit, the remedy also says to commit a pure rename first if the file is a renamed copy. (Epic Requirement 3; epic Design, rename bullet)
8. A commit that raises an existing entry's count in the baseline is denied, unless the same commit adds that entry to the registry or changes its detector. A count that is absent at HEAD is not an existing count. (Epic Decision: the gate denies a raised baseline count)
9. A fall passes silently: no stderr line, no allow decision, and no file written. (Epic Requirement 6)
10. One budget, `RATCHET_BUDGET_MS = 5000`, bounds the whole check from its start: the git reads, the rename diff, the blob reads, and the counting. Each count share is rounded down to whole milliseconds. A share below `RATCHET_MIN_SHARE_MS = 200` marks the remaining entries timed out without starting a child. An entry that times out lets the commit through with one stderr line naming it. A check that runs out of time before counting passes with its stderr line. A test with a catastrophic-backtracking regex proves the gate returns a pass within the budget plus a small margin. (Epic Requirement 13; epic Design, timeout bullet; fit review round 1)
11. The check reads only the blobs of changed paths that some HEAD entry covers, plus the registry and baseline at HEAD and in the would-be tree, so its cost grows with the commit and not with the repo. The blobs come from one `git cat-file --batch` call, so a large commit costs one git process, not two per file. (Epic Requirement 4; fit review round 1)
12. `.ai-skills/config.schema.json` documents an optional string slot `commands.patterns`. A test runs three configs through `validateConsumerConfigAgainstSchema`, as `config-ci-key.test.ts` does: PRISM's own `.ai-skills/config.json`, PRISM's config with `commands.patterns` set, and the config `buildHostRepo` writes. Each validates. (Epic Requirement 7; fit review round 1)
13. The Commit gate section of `.prism/architect/_toolkit/hook-runtime.md` describes the ratchet check, and the gate's part goes into `.prism/architect/_toolkit/pattern-ratchet.md`. Every new claim is checked against the source. The hand-curated seed copy of `hook-runtime.md` gets the same edit in the same commit. (A2 row; `.prism/rules/architect-doc-verification.md`)
14. No `load: always` rule changes, no package is added, and no registry or baseline file is created. (Epic Requirements 16 and 17)

## Options considered

- **Chosen: the check lives in `commit-gate/checks.mjs` as `RATCHET_CHECK`, importing A1's `patterns/ratchet.mjs`.** `checks.mjs` already ships in `HOOK_RUNTIME_FILES`, and A1 delivers the engine, so a consumer gets the check with no new list line.
- **Rejected: a module of its own, `commit-gate/ratchet.mjs`, as `test-guard.mjs` is.** It reads better, but it needs a `HOOK_RUNTIME_FILES` line in `scripts/ai-skills/update.ts`, which I2's B3 also edits in its group 2, so the epic's shared-file rule would make one wait for the other. Fit review round 1 confirmed the trade.
- **Reused: `buildWouldBeIndex` and `runGit` in `commit-gate/tree.mjs`.** The would-be tree's hash names every blob the check reads, as `changesDependencyEntry` and `readSmallIntent` in `checks.mjs` already do. `runGit` gains three options the ratchet needs: `input` for stdin, `timeoutMs` in place of the fixed `GIT_TIMEOUT_MS`, and `encoding`. Each defaults to today's behavior, so the other callers don't change. When `input` is given, stdin becomes `"pipe"`, because with stdin `"ignore"` Node drops the input, `git cat-file --batch` prints nothing, and both registries would read as absent, so the check would pass every commit. The batch reads pass `trim: false`, so the last blob keeps its trailing whitespace.
- **Chosen: one `git cat-file --batch` call per read step.** The `--raw` diff prints both sides' blob SHAs, so one process returns every blob. One `git show` per side per file could spend the union child's 18 seconds on process starts in a large commit.
- **Rejected: reading `cat-file --batch` output as UTF-8.** Its headers give sizes in bytes, and UTF-8 decoding changes string length on any invalid byte. The call reads `latin1`, where one byte is one character, slices by size, and decodes each blob as UTF-8.
- **Reused: `findNamedTasks`, `claimsFile`, `NO_TASK_REASON`, and `NO_TASK_REMEDY`.** The loosening guard asks the same question `checkStops` asks of a contract path, so it uses the same readers and the same no-task wording.
- **Reused: A1's `parseRegistry`, `parseBaseline`, `entryCoversPath`, and `countFiles`.** `countFiles` takes text, so the gate counts HEAD and would-be blobs without touching the working tree. It runs one child per entry with a per-entry budget and no total deadline, so the gate divides its own budget.
- **Rejected: reusing `readChangedPaths`.** It passes `--no-renames`, which the weakened-tests and stops checks rely on. The ratchet check runs its own `git diff --cached --raw -M -z HEAD` against the would-be index, which also gives each side's mode.
- **Rejected: counting a file's HEAD and would-be text in one `countFiles` call.** Files are keyed by path, so one call can't hold two texts for one path. Two calls per covered entry is the cost Winston named.
- **Rejected: one `countFiles` call per side holding every covered entry.** `countFiles` runs its entries one after another under one `timeoutMs`, so each child would get the time left over twice the entry count, and a child that finishes fast would hand no time forward. Past about a dozen covered entries the share would fall under the minimum and every entry would go uncounted. One call per entry per side starts the same number of children and lets each share grow as earlier children finish fast.
- **Rejected: a budget per child with no total, or a total for counting alone.** The worktree union runs this check in the main checkout's copy and then in the worktree's, both inside the 18-second child deadline (`TIMED_GATE_DEADLINE_MS` in `lib/worktree-union.mjs`). Two 5-second totals plus the gate's other git calls fit inside it only if each total covers the check's git reads too.
- **Rejected: a stderr line on a fall.** The epic found no verified channel that carries a note to the agent without granting permission, so the line may reach no one, and the full scan's looser-baseline failure is the note (epic Requirement 6).

## Design

**Where it runs.** `GATE_CHECKS` in `commit-gate.mjs` becomes config, size, weakened tests, stops, ratchet. Last, because it is the slowest. `RATCHET_CHECK` wraps its body in a `try` and turns any error into a pass with one `commit gate: ratchet` stderr line, as `checkSize` catches its own. A throw that left `runGate` would land in `main()`'s catch in `commit-gate.mjs`, which skips `judgeWorktreeCopy`, so one ratchet fault in the main checkout's copy would cancel the worktree copy's whole gate. It reads `ctx.index`, `ctx.paths`, `ctx.repoRoot`, `ctx.planFolder`, `ctx.tasks`, `ctx.namedTasks`, and `ctx.noTaskNamed`, and needs nothing new in `loadContext`. A merge, cherry-pick, or revert in progress gets only the flag denies, so the ratchet skips it, and the full scan in CI is what catches a rise there.

**Steps, in order.**

1. Note the deadline, start plus `RATCHET_BUDGET_MS`. Read the registry and the baseline at HEAD and at `index.treeHash` in one `git cat-file --batch` call, naming each as `<rev>:<path>`. A name git prints as `missing` is absent. Both registries absent: pass.
2. When `.prism/patterns.json` is in `ctx.paths`, parse the would-be registry and deny on problems. Same for the baseline.
3. Parse HEAD's registry. On problems: one stderr line, pass.
4. Loosening guard (Requirement 5). Compare HEAD's entries with the would-be entries by `id`. A would-be registry that is absent counts as every entry removed.
5. Baseline guard (Requirement 8). Compare HEAD's counts with the would-be counts by `id`. A HEAD baseline that is missing or doesn't parse skips this step, since there is nothing to compare against.
6. Per-file counting (Requirement 6). Run `git diff --cached --raw -M -z HEAD` with `GIT_INDEX_FILE` set to the would-be index. For each record, take the would-be path and mode and the HEAD path and mode, the HEAD path being the rename source for an `R` record. Keep records whose would-be side is a regular file (mode `100644` or `100755`) and that a HEAD entry covers at the would-be path. Read the would-be blobs, and the HEAD blobs whose side is a regular file the entry covers, in one `git cat-file --batch` call keyed by the SHAs the diff printed. For each covered entry, call `countFiles` once with that entry and the HEAD texts it covers and once with the would-be texts, each keyed by the side's own path. Map HEAD counts back to the would-be path through the rename.
7. Deny on any rise, else pass.

**Budget.** Every git call in the check passes the time left before the deadline, rounded down to whole milliseconds, as `runGit`'s `timeoutMs`. A git call that would get less than `RATCHET_MIN_SHARE_MS`, or that Node kills at its `timeoutMs`, ends the check with a pass and its stderr line. Before each `countFiles` call, one per entry per side, the check divides the time left evenly over the calls still to make and rounds the share down, so time a fast child leaves unused passes to the next. A share below `RATCHET_MIN_SHARE_MS` marks every remaining entry timed out without calling `countFiles`, because A1's `countFiles` throws a `RangeError` on a `timeoutMs` that isn't a positive integer, and 200 ms leaves `node` room to start. An entry that times out on either side is dropped from the comparison, so a partial count never denies.

**Deny text.** The reason lists each rise as `<path>: <id> <head> -> <would-be>`, and the remedy names each entry's replacement, exemplar, and reason once. The loosening deny names the removed or changed ids and asks for a task that lists `.prism/patterns.json` or a commit holding only the registry and baseline. The baseline deny names each raised id and its two counts. A malformed would-be registry or baseline quotes each problem as `<entry> <field>: <message>`.

**Fail-open lines.** Each stderr line starts `commit gate: ratchet` so it reads like the gate's lookup line, and names the entries or file at fault.

**Config schema.** `commands.properties.patterns` is `{ "type": "string" }` with a description saying the verify stage runs it as the full scan, and examples `pnpm run prism:patterns` and `node .claude/hooks/patterns/ratchet.mjs`. `additionalProperties` already accepts any string slot, so a config that sets it validates today. The new test proves the property is documented as a string, and validates the three configs Requirement 12 names. The host-repo fixture keeps its config in `build-host-repo.ts`, not a file, so the test builds the repo with `buildHostRepo` and validates the root it returns. PRISM's own value is A4's, and the consumer default is A3's.

**Docs.** In `hook-runtime.md`, the Commit gate section says five checks and adds a Ratchet bullet after Stops that states when it runs, the HEAD-registry rule, and the fail-open cases, and points to `pattern-ratchet.md` for the rest. `pattern-ratchet.md`, which A1 creates, gets a commit-gate section: the rename-aware diff, the loosening and baseline guards, the budget, why a fall is silent, the new-entry gap the Edges paragraph describes, in the same words, and the detector-change paths below. A3's and A4's docs read that section. The file header of `commit-gate.mjs` and the module JSDoc of `checks.mjs` say five checks. `pattern-ratchet.md` is mirrored into the platform and seed copies by `pnpm prism:build`. `hook-runtime.md`'s seed copy is curated in `seed-curation.json`, so it gets the edit by hand.

**Depends on A1.** This spec is written against A1's spec and its in-progress `ratchet.d.mts`. A1 may rename its exports, and the merged `.d.mts` is the contract, so the build re-reads it once A1 merges and adapts the import names. The build starts from a branch that holds A1's merge.

**Edges.** An empty `entries` list passes. A registry added in this commit judges nothing, because HEAD has none, and A1's `--update` sets the new entry's count. A commit that adds an entry and new copies of its pattern together passes the gate, and nothing catches it later either: the entry lands with its `--update` count in the same change, and Requirement 8 lets a count absent at HEAD through. Those copies are grandfathered into the new baseline like every copy that predates the entry. A gate fix would be beaten by landing the copies one commit earlier, so the gap is accepted. A rename whose would-be side is a symlink counts 0. A HEAD side that is binary counts 0 through A1's NUL-byte skip.

**Detector changes that find more matches.** `--update` can't raise the entry's baseline, because A1's `--update` never raises an existing count (A1 Requirement 5). `pattern-ratchet.md`'s commit-gate section names the two paths. The commit that changes the detector may raise that entry's count by hand to what the full scan reports, which Requirement 8 allows. Or the entry is retired and re-added under a new id, which `--update` then adds at its current count.

## Affected systems

```text
scripts/ai-skills/hooks/commit-gate.mjs
scripts/ai-skills/hooks/commit-gate/checks.mjs
scripts/ai-skills/hooks/commit-gate/checks.d.mts
scripts/ai-skills/hooks/commit-gate/tree.mjs
scripts/ai-skills/hooks/commit-gate/tree.d.mts
scripts/ai-skills/commit-gate*.test.ts
scripts/ai-skills/__fixtures__/pattern-ratchet/**
.ai-skills/config.schema.json
scripts/ai-skills/config-*.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
.prism/architect/_toolkit/pattern-ratchet.md
.claude/architect/_toolkit/pattern-ratchet.md
.codex/architect/_toolkit/pattern-ratchet.md
.cursor/architect/_toolkit/pattern-ratchet.md
templates/install/.prism/architect/_toolkit/pattern-ratchet.md
```

## Fit review

round 1: proceed with changes
  - Options considered (own module): confirmed, the check stays in checks.mjs; B3 adds lines to update.ts's HOOK_RUNTIME_FILES (I2 spec, Verify section), so a second list line would serialize A2 behind B3; drop the plan-runtime-delivery.test.ts half of the reason, because that list is a subset (lib/worktree-union.mjs is delivered and not in it)
  - Requirement 10, Options considered (budget per child), and Design, Budget section: keep the 5 s total and the even split, but RATCHET_BUDGET_MS bounds the whole check from its start, the rename diff, registry and baseline reads, and blob reads included, and a check out of time before counting fails open with its stderr line; read the blobs through one `git cat-file --batch` call keyed by the SHAs the --raw diff prints, not one `git show` per side per file, so a large commit can't spend the union child's 18 s on spawns (if that needs an `input` option on runGit, add commit-gate/tree.mjs and its .d.mts to Affected systems)
  - Design, Budget section: floor each share to an integer, and when it falls below a named minimum, mark the remaining entries timed out without calling countFiles; A1's countFiles throws a RangeError on a timeoutMs that isn't a positive integer, and that throw would bypass the ratchet's own fail-open line
  - Design, Where it runs: RATCHET_CHECK catches its own errors and passes with one `commit gate: ratchet` stderr line, as checkSize does; a throw out of runGate lands in main()'s catch in commit-gate.mjs, which skips judgeWorktreeCopy, so a ratchet fault in main's copy would also drop the worktree copy's whole gate run, not just the ratchet
  - Design, Edges (adds an entry plus copies): the gap is accepted, but "the full scan's count check is what catches it" is false; the entry lands with --update in the same change (epic Design, Proposers section) and Requirement 8 lets a count absent at HEAD through, so nothing catches it; say the copies are grandfathered into the new baseline like every copy that predates the entry, and that a gate fix would be beaten by landing the copies one commit earlier; pattern-ratchet.md's gate section says the same
  - Requirement 12 and Design, Config schema section: no consumer config file exists under scripts/ai-skills/__fixtures__/ (host-repo writes its config from build-host-repo.ts), so "every consumer fixture config" is a loop over nothing; name the configs the test validates, such as PRISM's config, a config with commands.patterns set, and the one build-host-repo.ts writes, through validateConsumerConfigAgainstSchema as config-ci-key.test.ts does
  - Requirement 9 (silent fall): confirmed; only a deny crosses the worktree union, and an allow would skip the person's permission prompt (hook-runtime.md, Worktree union section)
round 2: proceed with changes
  - Round 1: all seven items resolved; the plan-runtime-delivery reason is gone, tree.mjs and its .d.mts are in Affected systems, the budget covers the git reads, shares are floored against RATCHET_MIN_SHARE_MS, RATCHET_CHECK catches its own errors (main()'s catch in commit-gate.mjs does skip judgeWorktreeCopy), the Edges gap is restated, and buildHostRepo writes .ai-skills/config.json, so the three configs exist
  - Design, Budget section: keep the total and the floor, but call countFiles once per entry per side and recompute the share before each call; A1's countFiles runs its entries one after another under one timeoutMs, so one call per side fixes every child at the time left over 2N, a child that finishes fast hands nothing forward, and past about a dozen covered entries the share falls under 200 ms and every entry is marked timed out uncounted; per-entry calls start the same number of children
  - Options considered (runGit options): sound, each defaulting to today's behavior, with two constraints; when `input` is given runGit sets stdin to "pipe", because with stdio[0] "ignore" execFileSync drops the input (probed on Node 24, where `git cat-file --batch` printed nothing), so both registries would read as absent and the check would pass every commit; and the batch reads pass `trim: false`, or trimming cuts the last blob's trailing whitespace; "that git kills at its timeout" means a call Node kills at timeoutMs
  - Options considered (latin1, one cat-file call): confirmed; a latin1 string holds one character per byte, Buffer.from(slice, "latin1").toString("utf8") restores the blob (probed), and a `<rev>:<path>` name prints `<name> missing` for an absent file, so one call reads the registry and baseline at both sides
  - Design, Budget section (RATCHET_MIN_SHARE_MS = 200): confirmed as the floor, once shares are per entry
  - Design, For A3's and A4's docs: put this in pattern-ratchet.md's commit-gate section instead of a plan.md Decision; a folder plan's Decisions hold scope changes, open questions, and bug root causes (plan-authoring.md), and A3 and A4 never read A2's plan.md, while pattern-ratchet.md is the routed ratchet doc; name both paths, because Requirement 8 lets the commit that changes a detector raise that entry's count by hand to what the full scan reports, and retiring and re-adding under a new id is the other
