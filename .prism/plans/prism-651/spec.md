---
title: Pattern registry, baseline, and ratchet engine
ticket: https://github.com/HunterMcGrew/PRISM/issues/651
stage: spec
status: draft
epic: epic-prism-649
child: A1
---

## Requirements

1. A validator reads the registry text, `.prism/patterns.json`, shaped `{ "schemaVersion": 1, "entries": [ ... ] }`, with each entry holding `id`, `regex`, optional `flags`, `globs`, optional `lintRule`, `replacement`, `exemplar`, and `reason`. It reports every problem, not just the first, and each problem names the entry's `id` (or its position when the `id` itself is bad) and the field. It rejects: text that is not JSON, a `schemaVersion` other than 1, an unknown key at either level, an `id` that is not kebab-case or repeats, a `regex` that does not compile or matches the empty string, a flag outside `i`, `m`, `s`, and `u`, a `globs` value that is not a non-empty list of strings, a glob or `exemplar` that is absolute, has a `..` segment, holds `{`, or holds `\`, and an empty or missing `replacement`, `exemplar`, or `reason`. (Epic Requirement 1; A1 row: registry format and validator)
2. A validator reads the baseline text, `.prism/patterns-baseline.json`, shaped `{ "schemaVersion": 1, "counts": { "<id>": <n> } }`, where every count is a non-negative integer. It rejects anything else, naming the key at fault. (Epic Requirement 2; A1 row: baseline format)
3. `ratchet.mjs` with no flag runs the full scan. It counts each entry over every git-tracked file its globs match, totals the counts, and compares each total to the baseline. It fails, exit 1, when a total rises above its baseline, falls below it (a looser baseline), or has no baseline count, when the baseline holds an id the registry does not, when an exemplar is missing or matches its own regex, and when an entry runs past its time budget. A malformed registry or baseline, a usage error, or a directory outside a git repo exits 2. With no registry it prints one line and exits 0. (Epic Requirements 2 and 13; Design: engine)
4. Every failure names the entry, the counts involved, and the entry's `replacement`, `exemplar`, and `reason`. A rise or a looser baseline also lists each file that holds a match, with its count, so the agent can find the copies, and a looser baseline names `ratchet.mjs --update` as the fix. (Epic Requirement 3)
5. `ratchet.mjs --update` rewrites the baseline: it lowers a count that fell, adds a new entry at its current count, and drops an id the registry no longer holds. It never raises an existing count. A risen count or a timed-out entry keeps its old value, the rest of the update is still written, and the command exits 1 naming each one. It writes only when the bytes change, with keys sorted, tab indent, and a final newline. With no registry it writes nothing and exits 0. (Epic Requirements 2 and 6)
6. `ratchet.mjs --report --json` prints `{ "schemaVersion": 1, "entries": [ { "id", "count", "baseline", "exemplar", "timedOut" } ] }` and exits 0 whatever it finds. `count` is a number, or `null` for an entry that timed out. `baseline` is a number, or `null` when the baseline has no count for the entry. `exemplar` is `"ok"`, `"missing"`, `"matches-own-pattern"`, or `"unknown"`. A missing exemplar reads `"missing"` even when the entry timed out, because that check needs no regex. A present exemplar on a timed-out entry reads `"unknown"`. With no registry it prints an empty `entries` list. A malformed registry or baseline still exits 2, because no finding can be reported from a file that does not parse. `--report` without `--json` is a usage error. (Epic Design: engine; feeds A6, #655)
7. Each entry's matching runs under a time budget that a catastrophic-backtracking regex cannot outlast. The full scan's budget is 10 seconds per entry, and `--timeout-ms <n>` sets another. A test with a catastrophic regex proves the scan reports that entry as timed out and returns close to the budget. (Epic Requirement 13)
8. The engine exports a synchronous counter the commit gate can import (#652). It takes entries, a list of files each given as a path with or without its text, and a budget, and returns per-entry, per-file counts plus the ids that timed out. It honors the same budget, and a test with a catastrophic regex proves it returns within the budget. (Epic Requirements 4 and 13; Decision: A1 adds the engine to `HOOK_RUNTIME_FILES`)
9. The engine reads only files git tracks under the repo root. It skips an index entry of mode `120000` (a symlink) or `160000` (a submodule), a working-tree path that is not a regular file, and a file whose first 8,000 bytes hold a NUL byte. The registry and the baseline are never scanned. An `exemplar` git does not track, or that is a symlink, reads as missing. (Epic Requirement 14)
10. A `lintRule` is validated as a string and otherwise ignored, so PRISM never runs a linter. (Epic Requirement 15)
11. The engine is one zero-dependency `.mjs` module at `scripts/ai-skills/hooks/patterns/ratchet.mjs`, with the `@prism-hook-runtime` marker, a `.d.mts` sidecar, and the realpath entry guard the plan-chain commands use. It passes `tsc -p scripts/ai-skills/tsconfig.hooks.json`. No package is added. (Epic Requirement 16)
12. `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts` lists `patterns/ratchet.mjs`. A test proves an update delivers it to `.claude/hooks/patterns/ratchet.mjs` with the marker and without its sidecar, that a second update leaves it untouched, and that the delivered copy runs in the consumer layout. (Epic Decision: A1 adds the engine to `HOOK_RUNTIME_FILES`; A1 row)
13. `.prism/architect/_toolkit/pattern-ratchet.md` documents the formats and the engine. The live manifest and `manifest.base.json` route it from `scripts/ai-skills/hooks/patterns/**`, `.prism/patterns.json`, and `.prism/patterns-baseline.json`, and the consumer stub routes it from the two `.prism/` paths. Every claim in it is checked against the source. (A1 row: `pattern-ratchet.md` with its routes and seed entry; epic Design: house rules)
14. No `load: always` rule changes, and no registry or baseline file is created. (Epic Requirement 17; `.prism/rules/lazy-artifacts.md`)
15. The Delivery path paragraph of `.prism/architect/_toolkit/hook-runtime.md` gains a clause saying the list also carries the engine under `patterns/`, which `pattern-ratchet.md` covers. The paragraph also names `patterns/` among the modules that run as `node <file>` and need no executable bit. The seed copy, `templates/install/.prism/architect/_toolkit/hook-runtime.md`, is `curated` in `seed-curation.json`, so the build doesn't mirror it, and it gets the same edit by hand in the same commit. (A1 row: the `HOOK_RUNTIME_FILES` line; fit review round 1)

## Options considered

- **Chosen: run each entry's matching in a child `node` process through `spawnSync` with `timeout` and `killSignal: "SIGKILL"`.** A process kill interrupts any regex, and `spawnSync` keeps the counter synchronous. The commit gate's checks are all synchronous (`commit-gate/checks.mjs` has no `async` function), so the counter #652 imports has to be too.
- **Rejected: an in-process `RegExp` with no budget.** It can't be interrupted once it starts backtracking, so a bad registry entry would hang the gate until the host kills it, which fails Epic Requirement 13.
- **Rejected: a `worker_threads` worker ended with `terminate()`.** Waiting on a worker synchronously takes `Atomics.wait` plumbing. Whether `terminate()` stops a regex that is mid-backtrack on Node 20, the version CI pins, is unproven. The builder may switch to it only if the catastrophic-regex tests in Requirements 7 and 8 pass with it on both CI platforms.
- **Rejected: V8's experimental linear-time regex engine.** It needs a Node flag on every process that runs the engine, and it accepts only part of the JavaScript regex syntax, so it would limit what an entry can match.
- **Reused: `compileMatcher` in `scripts/ai-skills/hooks/lib/match.mjs`** for globs, the one glob dialect PRISM uses (plan-chain-scripts.md, Globs section).
- **Reused: `runGit` in `scripts/ai-skills/hooks/commit-gate/tree.mjs`** for `git ls-files` and `git rev-parse`. It already has the 5-second timeout and the 256 MB buffer, and `plan/size.mjs` imports it the same way.
- **Reused: the hand validation in `plan/stop-paths.mjs`**, which names the key and value at fault, as the model for the validator's messages. Glob rejection follows two existing rules. A brace is rejected because braces never expand (plan-chain-scripts.md, Stop paths section). A backslash is rejected because path checks read forward slashes (plan-chain-scripts.md, Tasks and subjects section).
- **Rejected: reading file contents from the index with `git cat-file` for the full scan.** CI's checkout matches HEAD, and a local run should count uncommitted edits, so the scan reads the working tree. The commit gate gets blob text from #652's own reads and passes it to the counter.
- **Searched: no engine exists yet.** The tree has no `patterns.json`, baseline, or ratchet module. `OVER_CAP_ALLOWLIST` in `scripts/ai-skills/skill-loaded-lines.test.ts` shrinks the same way a baseline does, but it is one hard-coded list inside one test, not something an engine can reuse.

## Design

**Module.** `scripts/ai-skills/hooks/patterns/ratchet.mjs` is both the library and the command. It finds the repo root with `git rev-parse --show-toplevel` from the working directory, and reads `.prism/patterns.json` and `.prism/patterns-baseline.json` there. In PRISM it runs as `node scripts/ai-skills/hooks/patterns/ratchet.mjs`, and in a consumer as `node .claude/hooks/patterns/ratchet.mjs`. Exit codes follow the plan-chain convention (plan-chain-scripts.md, Invocation section): 0 passes, 1 when a condition fails, 2 on a usage error or a file that doesn't parse.

**Exports.** These are the shapes #652 builds against. The builder may rename them, and the `.d.mts` sidecar is the contract.

- `parseRegistry(text)` returns `{ registry, problems }`, where each problem is `{ entry, field, message }` and `registry` is `null` whenever there is a problem. It touches no disk and runs no git, so the gate can validate the would-be tree's blob.
- `parseBaseline(text)` has the same shape.
- `entryCoversPath(entry, path)` is true when one of the entry's globs matches the path and the path is not the registry or baseline.
- `countFiles(entries, files, { root, timeoutMs })` takes files as `{ path, text? }` and returns `{ counts: { [id]: { [path]: n } }, timedOut: string[] }`. A file without `text` is read from the working tree under `root`, so the full scan never pushes the whole repo through a pipe. A file with `text` is counted as given, which is how the gate counts HEAD and would-be blobs.

**Counting.** The regex is compiled with the entry's flags plus `g`, and a file's count is the number of matches `matchAll` finds in its UTF-8 text. A zero-width match counts. So a lookahead entry counts the places it matches, and a pattern such as `\b` that passes the empty-string check produces counts large enough to notice at once.

One child process runs per entry. It is this same module, started with `process.execPath` on its own realpath (`fileURLToPath(import.meta.url)`) and a reserved argument, so the gate starts the same copy it imported. The usage parser keeps that argument out of the user-facing commands. The child reads the entry and its files on stdin as JSON and prints counts as JSON. `spawnSync` gets a 256 MB `maxBuffer`, as `runGit` does, so a large count payload isn't misreported as a timeout. A child killed at its budget marks that entry as timed out, and its counts are discarded, not partly used. The exemplar's self-match check runs inside the same child, so it is under the same budget. Whether the exemplar exists is checked in the parent, with no regex.

**Full scan.** It lists tracked files with `git ls-files -s -z`, which shows each entry's mode, so symlinks and submodules are dropped before any read. A path that shows up at several merge stages is counted once. It keeps the paths each entry's globs cover, counts them, and compares totals to the baseline. Then it checks each exemplar: tracked as a regular file, present on disk, and holding zero matches of its own regex, whether or not the entry's globs cover it.

**`--update`.** It reuses the scan's counts and changes only what Requirement 5 allows. Sorted keys mean two branches that touch different entries change different lines and merge cleanly (epic Design: baseline).

**Validation rules worth knowing.** Unknown keys are rejected, so a typo such as `flag` for `flags` fails loudly. Otherwise it would quietly turn case-insensitive matching off. A regex that matches the empty string is rejected, because it would count every position in a file. `g` and `y` are left off the flag list, because the engine adds `g` itself and `y` changes how matches are counted. A brace in a glob is rejected because braces never expand (plan-chain-scripts.md, Stop paths section). A backslash is rejected because the path checks read forward slashes, so a backslash path would slip past them (plan-chain-scripts.md, Tasks and subjects section).

**Delivery.** One line goes into `HOOK_RUNTIME_FILES`, and `HOOK_RUNTIME_ENTRY_POINTS` is left alone, because the engine runs as `node <file>` and needs no executable bit (hook-runtime.md, Hook runtime section). `update.ts` is shared with I2's B3, which waits for this child's merge (epic Merge order, Files shared with the I2 epic), so A1 changes nothing else in that file. The delivery test copies `plan-runtime-delivery.test.ts`'s fixture into a `pattern-ratchet*.test.ts` file instead of editing a shared test. hook-runtime.md's Delivery path paragraph lists what `HOOK_RUNTIME_FILES` carries, and that doc owns delivery, so it gets the clause in Requirement 15 in the same change as the list.

**Decision: the hook-runtime.md delivery clause moves from A2's row to A1.** The epic gives hook-runtime.md to A2 for its Commit gate section. The delivery clause describes A1's own `HOOK_RUNTIME_FILES` line, though, and without it the doc's account of the list is out of date from A1's merge until A2's. This follows from the approved outcome and changes no intent-level scope. A2 still owns the Commit gate section. Because A1 merges before A2 starts, both edits never hold the file at once. The plan carries this entry under its `## Decisions`.

**Architect doc and routes.** `pattern-ratchet.md` covers the registry and baseline formats, the commands and their exit codes, the time budget and why it uses a child process, and the path-safety rules. It opens with a scope statement that sends delivery to hook-runtime.md (writing-an-architect-doc.md, Open with a scope statement). The commit gate's part is #652's to add. The doc is a new topic doc with its own route, because no existing doc covers the subject without widening (writing-an-architect-doc.md, Where new content goes). It ships to consumers, the way `plan-chain-scripts.md` does. It stays unclassified in `seed-curation.json`, and the build mirrors it into the seed (install-layout.md, The templates/install seed surface section). So the text names no unshipped path other than the runtime under `scripts/ai-skills/hooks/`, no maintainer command such as a `pnpm prism:*` script, and no PRISM ticket ID, which the seed literal guard fails on (consumer-sync-flow.md). The consumer stub gets only the two `.prism/` routes, because a consumer's `.claude/hooks/` is deliberately unrouted (hook-runtime.md, Write gate section). The base and stub routes also keep the doc inside the ship closure that `ship-closure.ts` computes from those two tables. The platform copies of the doc and manifests come from `pnpm prism:build`.

**Edges.** An empty `entries` list is valid and the scan passes. An entry whose globs match no file counts 0. A tracked file deleted from the working tree counts 0. A missing baseline file with a registry present fails every entry as having no baseline count, and `--update` creates the file.

## Affected systems

```text
scripts/ai-skills/hooks/patterns/**
scripts/ai-skills/pattern-ratchet*.test.ts
scripts/ai-skills/__fixtures__/pattern-ratchet/**
scripts/ai-skills/update.ts
.prism/architect/_toolkit/pattern-ratchet.md
.claude/architect/_toolkit/pattern-ratchet.md
.codex/architect/_toolkit/pattern-ratchet.md
.cursor/architect/_toolkit/pattern-ratchet.md
templates/install/.prism/architect/_toolkit/pattern-ratchet.md
.prism/architect/manifest.json
.claude/architect/manifest.json
.codex/architect/manifest.json
.cursor/architect/manifest.json
templates/install/.prism/architect/manifest.stub.json
.prism/architect/_toolkit/manifest.base.json
.claude/architect/_toolkit/manifest.base.json
.codex/architect/_toolkit/manifest.base.json
.cursor/architect/_toolkit/manifest.base.json
templates/install/.prism/architect/_toolkit/manifest.base.json
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
```

## Fit review

round 1: proceed with changes
  - Design section (Delivery) and Affected systems: A1 adds one clause to hook-runtime.md's Delivery path paragraph naming `patterns/` and pattern-ratchet.md, lists it with the `node <file>` modules, adds hook-runtime.md's 5 copies (seed copy hand-edited, it is curated), and records the move from A2's row as a Decision
  - Requirement 6 and Design section (Counting): a timed-out entry reports `count: null` and an `exemplar` state of `"unknown"` in `--report --json`, because A6 builds on that shape in parallel
  - Design section (Counting): the child is this module run through `process.execPath` on its own realpath with a reserved argument, and `spawnSync` gets a 256 MB `maxBuffer` as `runGit` does
  - Options considered and Design section (Validation rules): cite plan-chain-scripts.md's Tasks and subjects section for rejecting backslashes, and its Stop paths section only for braces
round 2: proceed
