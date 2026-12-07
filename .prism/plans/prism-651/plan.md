---
title: Pattern registry, baseline, and ratchet engine
ticket: https://github.com/HunterMcGrew/PRISM/issues/651
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3

### T1: Build the ratchet engine with its validator, counter, and commands

- files: scripts/ai-skills/hooks/patterns/ratchet.mjs, scripts/ai-skills/hooks/patterns/ratchet.d.mts, scripts/ai-skills/pattern-ratchet-validate.test.ts, scripts/ai-skills/pattern-ratchet-scan.test.ts, scripts/ai-skills/pattern-ratchet-budget.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-validate.test.ts scripts/ai-skills/pattern-ratchet-scan.test.ts scripts/ai-skills/pattern-ratchet-budget.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

Tests build their fixture repos in a temp dir at run time, with no committed fixture tree, because a committed symlink and submodule entry are fragile on the Windows CI leg. Skip only the symlink case where `fs.symlinkSync` throws.
The child process is this module run through `process.execPath` on its own realpath with a reserved argument, never `node` from PATH, so the commit gate later starts the same copy it imported.

### T2: Deliver the engine through HOOK_RUNTIME_FILES

- files: scripts/ai-skills/update.ts, scripts/ai-skills/pattern-ratchet-delivery.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-delivery.test.ts
- proof fails on main: yes
- depends on: T1

Add only the one list line, because I2's B3 edits update.ts after this merges. Copy the fixture approach from plan-runtime-delivery.test.ts rather than editing that file.

### T3: Document the engine and route it

- files: .prism/architect/_toolkit/pattern-ratchet.md, .claude/architect/_toolkit/pattern-ratchet.md, .codex/architect/_toolkit/pattern-ratchet.md, .cursor/architect/_toolkit/pattern-ratchet.md, templates/install/.prism/architect/_toolkit/pattern-ratchet.md, .prism/architect/manifest.json, .claude/architect/manifest.json, .codex/architect/manifest.json, .cursor/architect/manifest.json, templates/install/.prism/architect/manifest.stub.json, .prism/architect/_toolkit/manifest.base.json, .claude/architect/_toolkit/manifest.base.json, .codex/architect/_toolkit/manifest.base.json, .cursor/architect/_toolkit/manifest.base.json, templates/install/.prism/architect/_toolkit/manifest.base.json, .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: pnpm run prism:build && pnpm run prism:check
- depends on: T1, T2

Edit the canonical files, the stub, and the curated seed hook-runtime.md by hand, then let `pnpm prism:build` write every platform copy and the mirrored seed copies.
The seed literal guard fails on a PRISM ticket ID or a `pnpm prism:*` command in the shipped doc, so the doc names neither.

## Acceptance Criteria

Child A1 of the pattern ratchet epic (#649), from its `## Children` row A1 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] AC-1: Given a registry text that breaks any rule in REQ-1 or REQ-10, When `parseRegistry` reads it, Then it returns `registry: null` and one problem per fault, each naming the entry's `id` (or its position) and the field, and a valid registry returns no problems. (REQ-1, REQ-10)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-validate.test.ts` holds one failing-input case per rule, each asserting the named `id` and field, one case with three faults asserting three problems, and a valid case with every optional field set.
- [ ] AC-2: Given a baseline text that is not `{ "schemaVersion": 1, "counts": { "<id>": <non-negative integer> } }`, When `parseBaseline` reads it, Then it returns `baseline: null` and a problem naming the key at fault. (REQ-2)
  - Evidence (machine): the same test file covers a negative count, a fractional count, a string count, an unknown top-level key, and a wrong `schemaVersion`, each asserting the key named.
- [ ] AC-3: Given a fixture repo with a registry and baseline, When `ratchet.mjs` runs with no flag, Then it exits 0 when every total equals its baseline, exits 1 on a rise, a looser baseline, a missing baseline count, a baseline id the registry lacks, a missing exemplar, or an exemplar matching its own regex, exits 2 on a malformed registry or baseline, a usage error, or a directory outside git, and exits 0 with one line when no registry exists. (REQ-3, REQ-4)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-scan.test.ts` runs the command in temporary git repos, one case per exit path, asserting the exit code, and that each exit-1 message names the entry, the counts, the `replacement`, `exemplar`, and `reason`, each matching file with its count on a rise or a looser baseline, and `--update` on a looser baseline.
- [ ] AC-4: Given counts that fell, rose, are new, and are retired, When `ratchet.mjs --update` runs, Then the baseline lowers the fallen count, adds the new entry, drops the retired id, keeps the risen and timed-out counts at their old values, exits 1 naming those, writes sorted keys with tab indent and a final newline, and leaves the file's bytes and mtime alone when nothing changed. (REQ-5)
  - Evidence (machine): the scan test file asserts the written baseline's exact bytes for the mixed case, exit 1 with the risen id named, an unchanged mtime on a second run, and no file written when no registry exists.
- [ ] AC-5: Given a registry, When `ratchet.mjs --report --json` runs, Then it prints `{ schemaVersion: 1, entries: [{ id, count, baseline, exemplar, timedOut }] }` and exits 0 whatever it finds, with `count: null` and `exemplar: "unknown"` for a timed-out entry whose exemplar exists, `exemplar: "missing"` for a missing exemplar even when timed out, `baseline: null` for an entry with no count, and an empty list with no registry, and exits 2 on a malformed registry or baseline and for `--report` without `--json`. (REQ-6)
  - Evidence (machine): the scan test file parses stdout with `JSON.parse` and asserts each field per case, including a rise case that still exits 0.
- [ ] AC-6: Given an entry with a catastrophic-backtracking regex such as `^(a+)+$` over a file of 40 `a` characters and a `!`, When the full scan runs with `--timeout-ms 500`, and When `countFiles` runs with `timeoutMs: 500`, Then each reports that entry as timed out, the scan exits 1 naming it, and each returns in under 5 seconds while a healthy entry beside it still counts correctly. (REQ-7, REQ-8)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-budget.test.ts` measures elapsed time with `performance.now()` and asserts both the timed-out id and the healthy entry's count. A plain in-process `RegExp` on that input does not return, so a pass proves the budget and not a fast regex.
- [ ] AC-7: Given a fixture repo holding a tracked symlink, a submodule entry, an untracked file, a file with a NUL byte in its first 8,000 bytes, the registry and baseline themselves, and an `exemplar` that is untracked or a symlink, When the full scan counts an entry whose globs cover all of them and whose regex matches their text, Then none of them is counted and the untracked or symlinked exemplar reads as missing. (REQ-9)
  - Evidence (machine): the scan test file asserts a total equal to the count from the regular tracked files alone, and a positive control in the same repo asserts a regular tracked file with the same text is counted.
- [ ] AC-8: The engine is one zero-dependency module at `scripts/ai-skills/hooks/patterns/ratchet.mjs`, with the `@prism-hook-runtime` marker on its first line, a `.d.mts` sidecar, and the realpath entry guard, and no package is added. (REQ-11)
  - Evidence (machine): `pnpm run prism:check-types` exits 0, `git diff origin/main -- package.json pnpm-lock.yaml` prints nothing, and every `import` in the module names a `node:` builtin or a relative runtime path.
- [ ] AC-9: Given a consumer fixture, When `prism update` runs, Then `.claude/hooks/patterns/ratchet.mjs` exists with the marker and no `.d.mts`, a second update leaves its bytes and mtime unchanged, and the delivered copy runs in the consumer layout and prints its no-registry line. (REQ-12)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-delivery.test.ts` asserts each of the three, and removing the `HOOK_RUNTIME_FILES` line fails the first.
- [ ] AC-10: `pattern-ratchet.md` documents the formats, commands, exit codes, time budget, and path rules with every claim checked against the source; a path under `scripts/ai-skills/hooks/patterns/`, `.prism/patterns.json`, and `.prism/patterns-baseline.json` each route to it in the live and base manifests, with the two `.prism/` routes in the consumer stub; and `hook-runtime.md`'s Delivery path paragraph names `patterns/` in the canonical and seed copies. (REQ-13, REQ-15)
  - Evidence (machine): `pnpm run prism:check` exits 0, covering seed drift, manifest coverage, ship closure, and the crossref lint. Evidence (human): the review's source-verification pass on the doc finds no diverged or missing claim.
- [ ] AC-11: No `load: always` rule changes, and neither `.prism/patterns.json` nor `.prism/patterns-baseline.json` is created. (REQ-14)
  - Evidence (machine): `git diff --name-only origin/main` lists no `.prism/rules/` file and no `.prism/patterns*.json` file.

## Challenge

## Decisions

- **The hook-runtime.md delivery clause moves from A2's row to A1.** The epic gives `hook-runtime.md` to A2 for its Commit gate section, but the clause describes A1's own `HOOK_RUNTIME_FILES` line, and without it the doc's list of what the runtime carries is wrong from A1's merge until A2's. Leaving it to A2 lost because the architect-doc rule grades that enumeration gap Major. A2 still owns the Commit gate section, and A1 merges before A2 starts, so the two edits never hold the file at once. Fit review rounds 1 and 2 by `prism-architect` ruled it follows from the approved outcome and is not intent-level.
- **Scope change against the epic's A1 row: the five copies of `.prism/architect/_toolkit/hook-runtime.md` join this child's Affected systems.** They carry the clause above. The epic spec's Affected systems already lists all five, so the child stays inside the epic's bounds.

## Verification

## Review

## PR Readiness

Retro:
