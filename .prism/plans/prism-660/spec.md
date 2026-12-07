---
title: Evidence record format
ticket: https://github.com/HunterMcGrew/PRISM/issues/660
stage: spec
status: draft
epic: epic-prism-650
child: B2b
---

## Requirements

1. `scripts/ai-skills/hooks/verify/evidence.mjs` is a zero-dependency module, importing only `node:` builtins and sibling hook modules, with the `@prism-hook-runtime` marker and an `evidence.d.mts` sidecar. It is imported, not run, and has no CLI. (B2b row; the epic's evidence record design)
2. The module's header comment is the one home of the `evidence.md` format: the `head:` line, the table's columns, the values `kind` and `result` take, and the rules for artifacts and notes. (B2b row: "the format in its header")
3. A criteria reader returns each acceptance criterion of a plan folder in file order, with its ID, its class (`machine`, `human`, or unread), its kind, and its Evidence text. It reads `intent.md`'s `## Acceptance criteria`, or `plan.md`'s `## Acceptance Criteria` when the folder holds no `intent.md`, as an epic child's doesn't. (B2b row: "the criterion and Evidence-line reader"; the epic's data flow)
4. A machine Evidence line that names no kind reads as kind `none`, so a criterion written before B2a's tag is still recorded and never reads as `missing` while a record covers it. A tag spelled with backticks reads the same as one without. (The epic's Legacy lines bullet; epic requirement 13)
5. One writer composes `evidence.md` in the plan folder: a `head:` line holding the verify run's head, then one table row per machine criterion, keyed by criterion ID, in the criteria's file order. A human criterion gets no row. (B2b row: "the one writer keyed by criterion ID"; epic requirement 2)
6. A machine criterion the report doesn't cover gets a `missing` row with artifact `none`. A row reads `missing` exactly when its artifact is `none`, and the writer and the reader both refuse a row that breaks this, so a criterion with no proof never reads as met. (B2b row: "tests for missing never reading as met"; the epic's Missing bullet)
7. `result` is `pass`, `fail`, `weak`, or `missing`, and a kind-`none` row is never `weak`. (The epic's result and Legacy lines bullets)
8. Writing the same report twice leaves the same bytes, with one row per criterion, and a report that names one criterion twice is refused. (B2b row: "tests for no duplicates at one head"; epic requirement 2)
9. An artifact is a repo-relative path, a path inside the plan folder, an `https` URL, or `none`. An absolute path or a path with a `..` segment is refused, so a temp-directory log can't be recorded. A note is one line of at most 200 characters with no `|`. (The epic's Artifacts and notes bullet; epic requirement 14)
10. The writer composes the file, reads it back through the module's own reader, and writes only when the two agree. A refused report writes nothing and throws an error naming the problem. (The epic's "only `evidence.mjs` writes it, and the same module reads it")
11. `scripts/ai-skills/verify-evidence.test.ts` proves requirements 3 to 10 on fixture folders, including an epic child's `plan.md`, a legacy Evidence line, a human criterion, and a refused report that leaves an existing `evidence.md` unchanged. (B2b row)
12. This child changes no file outside its four Affected systems lines. `verify/record.mjs`, `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts`, and `review-runtime.md` wait for B3. (Epic Merge order, group 1; Decisions on `HOOK_RUNTIME_FILES` and on `review-runtime.md`)

## Options considered

- **The caller carries unchanged records, and the writer rewrites the whole file** — chosen. It matches `verify/record.mjs`, whose docs say `prism-verify` carries unchanged rows into the report "so the script never merges". Keying by ID makes duplicates impossible without reading the old file.
- **The writer merges the report into the existing file** — rejected. An old row for a criterion the report skipped would compete with the epic's Missing rule, which says that criterion reads `missing`. B3 can still carry rows, by reading the old file through the module's reader.
- **The report carries each record's kind** — rejected. The kind comes from the criterion's Evidence line, so a report kind could only agree with it or contradict it. The writer takes the kind from the criteria reader.
- **A CLI mode** — rejected. B3's `verify/record.mjs` imports the writer, and review reads the markdown table itself. No caller would run it as a command.
- **The format documented in `review-runtime.md` now** — rejected by the epic. B1 holds that doc in group 1, so the format lives in the module header until B3 adds the doc section.
- **Frontmatter for `evidence.md`** — rejected. A bare `head:` line matches the `head:` line in `## Verification`, which B4 compares against to call evidence stale.
- **Throwing on an unreadable tag or a repeated criterion ID** — rejected. Verify would come back `blocked` on an approved intent, which stops the run for a defect review can report. Those criteria get a `missing` row instead (Design, Unreadable criteria).
- **Existing code**, found by search: `sectionBody` in `plan/frontmatter.mjs` reads a section with HTML comments removed and stops at the next `#` or `##` heading outside a fence, so it covers the `### Behavioral` subsections. `review/lines.mjs` already imports it from `../plan/`, so the cross-directory import has a precedent. `verify/record.mjs` holds the sha pattern and the cell checks this writer repeats. Its helpers are private, and B2b doesn't own that file, so the module keeps its own small copies. No helper parses criterion IDs or Evidence lines today. The only match for `AC-` patterns under `scripts/ai-skills/` is a challenge fixture.

## Design

### The file

```text
<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: 1a2b3c4d

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/verify-evidence.test.ts | 1a2b3c4d | pass |  |
| AC-2 | none | scripts/ai-skills/verify-record.test.ts | 0f9e8d7c | pass | carried |
| AC-3 | log | none | 1a2b3c4d | missing |  |
```

- `head:` is the verify run's head. A row's `head` is the commit its proof ran at, which differs for a record B3 carried from an earlier run.
- `kind` is `test`, `measurement`, `capture`, `log`, or `none`, plus `invalid` on a row the writer filled for an unreadable criterion.
- Shas match `^[0-9a-f]{7,40}$` once trimmed, as in `verify/record.mjs`.
- No cell holds a line break or `|`. No cell holds `§` or `see Decision:` either, because `plan-folder-citations.ts` reads every `.md` file in a plan folder and would fail the build on a note quoting either.

### Exports

- **`parseCriteria(text)`** reads a criteria section's text and returns `{ id, evidenceClass, kind, evidence, problem }` per criterion.
- **`readCriteria(planFolder)`** picks the file and heading per requirement 3, through `sectionBody`. A missing section reads as no criteria.
- **`composeEvidence(criteria, report)`** validates the report and returns the file text. It throws `EvidenceShapeError`.
- **`parseEvidence(text)`** returns `{ head, rows }` and throws `EvidenceShapeError` on a malformed table row, a bad `result`, `kind`, or sha, a `missing` row whose artifact isn't `none` or the reverse, or a repeated criterion. The header and separator rows, the comment, and blank lines are skipped. B3 reads the old file through it to carry records.
- **`writeEvidence(planFolder, report)`** runs `readCriteria`, `composeEvidence`, and `parseEvidence` on the result, then writes `<planFolder>/evidence.md`.

The report is `{ head, records }`, where each record is `{ criterion, artifact, head, result, note? }`. Other fields are ignored, as `verify/record.mjs` ignores them. A record that names no machine criterion, names a criterion twice, or names an unreadable criterion is refused.

### Reading a criterion

- **The criterion line** is a list item opening `- [ ]`, `- [x]`, or `- [X]`, then `**AC-<id>`, where `<id>` is letters and digits joined by single hyphens. So `**AC-3**`, `**AC-3.**`, `**AC-3 — text**`, and `**AC-RC-5**` all read, and those are the shapes PRISM's existing plans use.
- **The Evidence line** is the first indented `- Evidence (<tag>)` sub-bullet before the next criterion line. Lines inside a code fence are skipped.
- **The tag** splits on `,` and `+`, with backticks stripped and case ignored. A token is a class (`machine`, `human`) or a kind (`test`, `measurement`, `capture`, `log`). `machine` anywhere makes the criterion machine, which covers the one existing `machine` + `human` line. No kind token reads as `none`.
- **No class**, because the criterion has no Evidence line or its tag has no class token, leaves the class unread, and the criterion gets no row. Review grades it ungradeable, as `.prism/review/intent-scope.md` already does for a criterion that carries no evidence.

### Unreadable criteria

A machine tag with an unknown token or two kinds, and an ID that appears on more than one criterion, sets `problem`. The writer gives that ID one row: kind `invalid`, artifact `none`, result `missing`, and the problem as its note, such as `unknown Evidence token: tset`. Review then grades it unmet and the PR body shows why, and the run is never stopped for it. A repeated ID gets the row when any criterion carrying it is machine.

### Tests and fixtures

`scripts/ai-skills/verify-evidence.test.ts` imports the module, writes into temp copies of folders under `scripts/ai-skills/__fixtures__/evidence/`, and covers:

- one row per machine criterion in file order, and byte-identical output from a second write of the same report
- a criterion absent from the report reading `missing` with artifact `none`
- a `pass` record with artifact `none` refused, and a hand-edited `missing` row turned to `pass` refused by `parseEvidence`
- a legacy `(machine)` line and a backticked tag reading as kind `none`, and a kind-`none` `weak` record refused
- a human criterion getting no row, and a record naming it refused
- an epic child folder read from `plan.md`'s `## Acceptance Criteria`
- an unknown kind token and a repeated ID producing an `invalid` `missing` row
- absolute, `..`, and `/tmp` artifacts, an over-long note, a `|`, a `§`, and a bad sha each refused, with an existing `evidence.md` left unchanged

## Affected systems

```text
scripts/ai-skills/hooks/verify/evidence.mjs
scripts/ai-skills/hooks/verify/evidence.d.mts
scripts/ai-skills/verify-evidence.test.ts
scripts/ai-skills/__fixtures__/evidence/**
```

## Fit review

round 1: proceed with changes
  - Open question 1 (invalid-kind rows instead of throwing), Design, Unreadable criteria section and the report paragraph under Exports: accept the default, with one change. A record naming an unreadable criterion makes the writer refuse the whole report, and B3 sends a record for every machine criterion, so verify would come back `blocked`; the writer ignores a record for a criterion with a `problem`, so the `invalid` / `none` / `missing` row stands. The header comment says kind `invalid` marks a defect in the criterion itself, so B4 grades it ungradeable, owned by `prism-intent`, as the intent-scope review pass treats criterion defects
  - Open question 2 (kind from the Evidence line, not the report): accept. `parseEvidence` returns each row's kind, so B3 can drop a carried record whose old kind differs from the criterion's current Evidence line; add that sentence to the Exports bullet for `parseEvidence`
  - Open question 3 (criteria with no class get no row), Design, Reading a criterion section ("No class" bullet): accept only for a criterion with no Evidence line at all. A tag present with no class token, such as `Evidence (test)`, is malformed like an unknown token: set `problem` and give it the `invalid` / `missing` row
  - Open question 4 (issue #660's body is out of date): agree. The epic's B2b row and its Merge order group-1 bullet supersede the issue; the plan stage writes this child's `## Acceptance Criteria` from the epic row, not the issue's starting criteria, and the PR body says the issue's Done-when is superseded. No tracker edit
  - Design, Exports section (`composeEvidence` and `writeEvidence`): move the read-back through `parseEvidence` into `composeEvidence`, so composing validates and `writeEvidence` is read, compose, write. B3 has `record.mjs` write both files from one report and must validate `evidence.md` before writing either
  - Design, The file section (the `head:` bullet and the example): write `head:` and each row's `head` as the trimmed value given, never shortened, because `verify/record.mjs` writes the full trimmed head under `## Verification` and B4 calls the file stale when the two differ; the example's short shas invite a cut
  - Requirement 9 and the Artifacts and notes bullet: a path artifact is always repo-relative, and a plan-folder file is written `.prism/plans/<folder>/<file>`. Refuse a path artifact on a `pass`, `fail`, or `weak` row that names no file at write time, with the repo root found by walking up to `.git` as `review/record.mjs` does; URLs stay unchecked
  - Design, The file section (last bullet): match `see Decision:` case-insensitively, as `DECISION_MARKER_REGEX` in `plan-folder-citations.ts` does, and refuse a section sign anywhere in a cell
  - Design, Reading a criterion section (The Evidence line bullet) and Tests and fixtures section: end a criterion's scope at any top-level list item, not only the next criterion line, because the prism-598 intent has a withdrawn AC-6 item with no checkbox. Pin down the file with no machine criteria: the `head:` line plus a header-only table, and test that `parseEvidence` reads it back
