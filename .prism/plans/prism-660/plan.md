---
title: Evidence record format
ticket: https://github.com/HunterMcGrew/PRISM/issues/660
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Acceptance Criteria

Child B2b of the I2 epic (#650), from its `## Children` B2b row and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. The issue body's starting criteria are superseded by the epic row, per the spec's Decisions.

- [ ] **AC-1** Given the hook runtime source, When `scripts/ai-skills/hooks/verify/evidence.mjs` is read, Then line 1 carries the `@prism-hook-runtime` marker, it imports only `node:` builtins and relative runtime modules, it has an `evidence.d.mts` sidecar the type check accepts, and it has no CLI entry. (REQ-1)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/verify-evidence.test.ts` passes with a source-text case asserting line 1 holds `@prism-hook-runtime`, every `from` specifier, on any line, starts with `node:` or `.`, and the file holds no `process.argv`; `test -f scripts/ai-skills/hooks/verify/evidence.d.mts` exits 0; `pnpm prism:check-types` exits 0. Neither file exists on `main`.
- [ ] **AC-2** Given the module's header comment, When read, Then it states the `evidence.md` format (the `head:` line, the six columns, the `kind` and `result` values, the artifact and cell rules), the carry rule (a carried record stays only when its old row's kind equals the criterion's current kind), the grading rule (met only on a `pass` row whose artifact isn't `none`, and kind `invalid` is ungradeable and owned by `prism-intent`), the problem precedence in all three ranks, and that a person's list reads `humanEvidence`. (REQ-2)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/verify-evidence.test.ts` passes with a source-text case that cuts `evidence.mjs` at its first line starting `import ` and asserts the text before it holds `carried`, `ungradeable`, `humanEvidence`, `repeated criterion ID`, `malformed Evidence tag`, and `more than one machine Evidence line`.
- [ ] **AC-3** Given a plan folder, When `readCriteria` runs, Then it reads `intent.md`'s `## Acceptance criteria`, or `plan.md`'s `## Acceptance Criteria` when the folder holds no `intent.md`; returns each criterion in file order with its ID, class, kind, machine Evidence text, every human line in `humanEvidence`, and its problem; reads every Evidence sub-bullet in the criterion's scope in either machine and human order; ends a scope at the next top-level list item or heading, so a withdrawn item with no checkbox ends the criterion above it; matches tags exactly per the spec's tag table, a bare `(machine)` or `(human)` reading as kind `none`; and sets the fixed problem text for a malformed tag, more than one machine line, and a repeated ID, with the repeated ID winning over a malformed tag. (REQ-3, REQ-4, REQ-8)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/verify-evidence.test.ts` passes, with a named case for each outcome above, each of the seven malformed tag shapes in the spec's Tests and fixtures section, and a repeated-ID-plus-malformed-tag case whose note is `repeated criterion ID`. The test file doesn't exist on `main`.
- [ ] **AC-4** Given criteria and a report, When `writeEvidence` writes `evidence.md`, Then the file holds the comment, a `head:` line with the full trimmed head, and one row per machine criterion and per criterion with a problem in file order; a machine criterion the report skips reads `missing` with artifact `none`; a problem criterion gets one `invalid` / `none` / `missing` row and a record naming it is ignored; a well-formed human criterion and one with no Evidence line get no row; a folder with no row writes the header-only table, which `parseEvidence` reads back as no rows; a second write of the same report leaves identical bytes; and a report naming one criterion twice, a `pass` record with artifact `none`, a kind-`none` `weak` record, and a record naming a human criterion are each refused. (REQ-5, REQ-6, REQ-7, REQ-8, REQ-9)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/verify-evidence.test.ts` passes, with a named case for each outcome above, and a case where `parseEvidence` refuses a hand-edited `missing` row turned to `pass`. UNMET looks like: a `missing` or `invalid` row that reads `pass`, or two rows for one ID.
- [ ] **AC-5** Given a report with artifacts and notes, When it is composed, Then an `https` URL is accepted unchecked; a repo-relative path to an existing file, a plan-folder file spelled `.prism/plans/<folder>/<file>` included, is accepted; an absolute, `..`, or `/tmp` path, a path holding a backslash such as `..\secret`, a path naming no file, and a directory on a `pass` row are refused; a `.git` file counts as the repo root; with no `.git` above the plan folder a `pass` path row is refused naming the plan folder and the missing `.git` while a report of only `missing` and `https` rows composes; a note over 200 characters, a `|`, a section sign inside or outside backticks, a mixed-case `See decision:`, and a bad sha are refused; and every refusal leaves an existing `evidence.md` byte-identical. (REQ-10, REQ-11, REQ-12)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/verify-evidence.test.ts` passes, with a named case for each outcome above, and the no-`.git` case fails with a message naming any `.git` it finds above its temp folder before it asserts.
- [ ] **AC-6** Given the branch diff, When compared with `origin/main`, Then every changed file outside `.prism/plans/prism-660/` sits inside the spec's four Affected systems lines, and `scripts/ai-skills/hooks/verify/record.mjs`, `scripts/ai-skills/update.ts`, and `.prism/architect/_toolkit/review-runtime.md` are unchanged. (REQ-14)
  - Evidence (machine): `git diff --name-only origin/main...HEAD -- . ':!.prism/plans/prism-660'` prints only paths under `scripts/ai-skills/hooks/verify/evidence.`, `scripts/ai-skills/verify-evidence.test.ts`, and `scripts/ai-skills/__fixtures__/evidence/`.
- [ ] **AC-7** Given the PR head, When CI runs, Then `pnpm prism:check` passes on both platforms. (REQ-1, REQ-14)
  - Evidence (machine): the PR's check rollup shows the `prism:check` job green on ubuntu and windows.

## Tasks

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-660/plan.md`):

Group 1: T1

### T1: Add verify/evidence.mjs, its sidecar, tests, and fixtures

- files: scripts/ai-skills/hooks/verify/evidence.mjs, scripts/ai-skills/hooks/verify/evidence.d.mts, scripts/ai-skills/verify-evidence.test.ts, scripts/ai-skills/__fixtures__/evidence/intent-folder/intent.md, scripts/ai-skills/__fixtures__/evidence/epic-child/plan.md, scripts/ai-skills/__fixtures__/evidence/human-only/intent.md, scripts/ai-skills/__fixtures__/evidence/malformed/intent.md
- proof: npx tsx --test scripts/ai-skills/verify-evidence.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none

Import `sectionBody` from `../plan/frontmatter.mjs` and keep private copies of the sha pattern, cell checks, and `findRepoRoot` (with an `existsSync` test so a `.git` file counts), and refuse any artifact holding `\`, as the task parser does, so Windows can't resolve `..\x` outside the repo; any fixture beyond the four listed is an inline string in the test, because an unlisted file is `needs-replan`.
The test reads `evidence.mjs` as text for AC-1 and AC-2 (marker on line 1, `node:` or relative imports only, no `process.argv`, and the six header phrases before the first line starting `import `), and the no-`.git` case first walks up from its temp folder and fails naming any `.git` it finds.

## Challenge

round 1: blocking 1
  - T1 (blocking): no task proof covers AC-2, and AC-1's marker, import, and no-CLI clauses. T1's proof is the test run plus `pnpm prism:check-types`, and neither reads the header comment or the file's first line. Add assertions to `scripts/ai-skills/verify-evidence.test.ts` that read `evidence.mjs` as text: line 1 carries `@prism-hook-runtime`, the leading comment block before the first `import` holds `carried`, `ungradeable`, `humanEvidence`, `more than one machine Evidence line` and all three problem ranks, and the file has no `process.argv`
  - AC-1 (non-blocking): the import grep `grep -hE '^import .* from "[^.n]'` skips any package whose name starts with `n`, such as `nanoid`, and misses a multi-line import whose `from` sits on a later line; `head -1` has no pass condition, since it prints a line whatever it holds. Pipe `head -1` into `grep -q @prism-hook-runtime` and match the import form with the `from` clause on any line
  - AC-2 (non-blocking): each `grep -n` proves a word occurs somewhere in the file, and the "before the first `import`" clause is left for the reader to compare line numbers. The three problem ranks have no grep at all. The test assertions asked for in T1 close this
  - AC-7 (non-blocking): it cites `(REQ-13)`, but REQ-13 in `spec.md` is the test-file requirement, which AC-3, AC-4, and AC-5 already grade. AC-7 is the CI gate and has no spec requirement of its own, so cite `(REQ-13)` on AC-3 to AC-5 or drop the cite here. AC-6 and AC-7 are diff and CI level, so no task proof can cover them, and review grades them
  - plan (non-blocking): proofs ran 1 of 1, the `npx tsx --test` half, from the worktree root: exit 1, `Could not find 'scripts/ai-skills/verify-evidence.test.ts'`, so `proof fails on main: yes` holds, and `git status --porcelain` stayed empty. The `pnpm prism:check-types` half was not run, because the first half already fails the chain
round 2: resolved 1
  - AC-2 (non-blocking): T1 and AC-2 cut `evidence.mjs` "at its first `import`", but spec requirement 1 has the header say the module is "imported, not run", so a plain-text cut ends the header early and drops the phrases after it. Cut at the first line that starts `import ` instead, such as `/^import\s/m`, and keep the header words `import` and `imports` free of that line start
  - AC-5 (non-blocking): the refusal cases name `..` and `/tmp` only in forward-slash spelling. A `..\secret` artifact isn't a `..` segment when split on `/`, but on the windows CI leg it resolves outside the repo root, and the ubuntu leg can't see it. Add a backslash case, `..\x` or `.prism\plans\x`, that is refused or normalized, and say which in the module header
  - plan (non-blocking): proofs ran 1 of 1, the `npx tsx --test` half, from the worktree root: exit 1, `Could not find 'scripts/ai-skills/verify-evidence.test.ts'`, so `proof fails on main: yes` holds, and `git status --porcelain` stayed the same. The `pnpm prism:check-types` half was not run for the same reason. No aggregate proof was left unrun. AC-6 and AC-7 are diff and CI level, so review grades them

## Decisions

- **The Evidence tag is matched exactly, and a malformed tag gets an `invalid` row whatever class it seems to claim.** B2a fixed the spelling, and a row is the one place a defect verify finds reaches a person through review and the PR body; throwing lost because it stops verify on an approved intent.
  - → no promotion needed (the rule and its precedence are stated in the header of `scripts/ai-skills/hooks/verify/evidence.mjs`, the one home of the format, and the epic spec has B3 add `evidence.mjs`'s section to `review-runtime.md`)
- **With no `.git` above the plan folder, composing refuses only a report that needs a path checked.** A guessed root resolves every `.prism/plans/<folder>/<file>` artifact against the wrong directory, so a fallback root lost.
  - → no promotion needed (the rule is stated in the header of `scripts/ai-skills/hooks/verify/evidence.mjs`, the one home of the format, and the epic spec has B3 add `evidence.mjs`'s section to `review-runtime.md`)
- **Issue #660's body is superseded by the epic's B2b row.** These criteria come from the epic row and the spec, and the PR body says the issue's Done-when is superseded; editing the tracker lost because the epic spec is the record.
  - → no promotion needed (the epic's `spec.md` records the supersession and the PR body says it; nothing here describes how the system works going forward)

## Verification

verdict: done
base: b2c96283
head: 3b783b6f

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify2/typecheck.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify2/test.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify2/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify2/build.log |

### Failures

- none

## Review

- review round 1 at 48b0c197: clean
- review round 2 at b903826c: clean

## PR Readiness

Retro: none — no trigger
