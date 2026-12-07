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
2. The module's header comment is the one home of the `evidence.md` format: the `head:` line, the table's columns, the values `kind` and `result` take, the rules for artifacts and cells, the carry rule, and how review grades a row. The carry rule is a contract: a record carried from an earlier run stays only when its old row's kind equals the criterion's current kind. The grading rule: a criterion is met only on a `pass` row whose artifact isn't `none`, and an `invalid` row marks a defect in the criterion itself, so B4 grades it ungradeable and `prism-intent` owns the fix. (B2b row: "the format in its header"; fit review rounds 1 and 2)
3. A criteria reader returns each acceptance criterion of a plan folder in file order, with its ID, its class (`machine`, `human`, or unread), its kind, its machine Evidence text, every human Evidence line, and any problem. It reads every Evidence sub-bullet in the criterion's scope, not only the first. It reads `intent.md`'s `## Acceptance criteria`, or `plan.md`'s `## Acceptance Criteria` when the folder holds no `intent.md`, as an epic child's doesn't. (B2b row: "the criterion and Evidence-line reader"; the epic's data flow; fit review round 2)
4. The reader matches the Evidence tag exactly as B2a's template spells it: `Evidence (machine, <kind>):`, where the kind is `test`, `measurement`, `capture`, or `log`, or `Evidence (human, capture):`. A bare `Evidence (machine):` or `Evidence (human):` is a legacy line written before B2a and reads as kind `none`, so a legacy machine criterion is still recorded and never reads as `missing` while a record covers it. Any other text inside the parentheses is malformed. (The epic's Legacy lines bullet; epic requirement 13; B2a's spec, requirement 1)
5. One writer composes `evidence.md` in the plan folder: a `head:` line holding the verify run's head, then one table row per machine criterion and per criterion with a problem, keyed by criterion ID, in the criteria's file order. A well-formed human criterion and a criterion with no Evidence line get no row. When no criterion gets a row, the file still holds the `head:` line and a header-only table, because B4 grades a folder without `evidence.md` the old way. (B2b row: "the one writer keyed by criterion ID"; epic requirement 2; the epic's Decision on folders with no `evidence.md`)
6. A machine criterion the report doesn't cover gets a `missing` row with artifact `none`. A row reads `missing` exactly when its artifact is `none`, and the writer and the reader both refuse a row that breaks this, so a criterion with no proof never reads as met. (B2b row: "tests for missing never reading as met"; the epic's Missing bullet)
7. `result` is `pass`, `fail`, `weak`, or `missing`. A kind-`none` row is never `weak`, and an `invalid` row is always `missing`. (The epic's result and Legacy lines bullets)
8. A criterion with a malformed tag, more than one machine Evidence line, or an ID that more than one criterion carries gets one `invalid` row with artifact `none` and result `missing`. A record naming that ID is ignored, so the row stands and the verify run isn't stopped. A criterion with exactly one machine Evidence line is a machine criterion whichever order its human lines come in. (Fit review round 1, open questions 1 and 3; fit review round 2)
9. Writing the same report twice leaves the same bytes, with one row per criterion, and a report that names one criterion twice is refused. (B2b row: "tests for no duplicates at one head"; epic requirement 2)
10. An artifact is a repo-relative path, an `https` URL, or `none`, and a file in the plan folder is written `.prism/plans/<folder>/<file>`. An absolute path or a path with a `..` segment is refused, so a temp-directory log can't be recorded. A path artifact on a `pass`, `fail`, or `weak` row must name a regular file at write time, under the repo root. The root is the first directory above the plan folder that holds `.git`, as a file or a directory, because a worktree's `.git` is a file. With no `.git` above the plan folder, composing throws only when a path artifact needs that check, naming the plan folder and the missing `.git`. A report whose rows hold only `none` and `https` artifacts still composes. A URL is not checked. (The epic's Artifacts and notes bullet; epic requirement 14; fit review rounds 1 and 2)
11. A note is one line of at most 200 characters. No cell holds `|`, a line break, a section sign, or `see Decision:` in any case. (The epic's Artifacts and notes bullet; fit review round 1)
12. Composing validates. The composer builds the file text, reads it back through the module's own reader, and throws when the two disagree. A refused report writes nothing and throws an error naming the problem. (The epic's "only `evidence.mjs` writes it, and the same module reads it"; fit review round 1)
13. `scripts/ai-skills/verify-evidence.test.ts` proves requirements 3 to 12 on fixture folders, including an epic child's `plan.md`, a legacy Evidence line, a human criterion, machine and human Evidence lines in both orders, each malformed tag shape, a `.git` file, a folder with no `.git` above it, and a refused report that leaves an existing `evidence.md` unchanged. (B2b row)
14. This child changes no file outside its four Affected systems lines. `verify/record.mjs`, `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts`, and `review-runtime.md` wait for B3. (Epic Merge order, group 1; the epic's Decisions on `HOOK_RUNTIME_FILES` and on `review-runtime.md`)

## Options considered

- **The caller carries unchanged records, and the writer rewrites the whole file** — chosen. It matches `verify/record.mjs`, whose docs say `prism-verify` carries unchanged rows into the report "so the script never merges". Keying by ID makes duplicates impossible without reading the old file.
- **The writer merges the report into the existing file** — rejected. An old row for a criterion the report skipped would compete with the epic's Missing rule, which says that criterion reads `missing`. B3 can still carry rows, by reading the old file through the module's reader.
- **The report carries each record's kind** — rejected. The kind comes from the criterion's Evidence line, so a report kind could only agree with it or contradict it. The writer takes the kind from the criteria reader.
- **A CLI mode** — rejected. B3's `verify/record.mjs` imports the writer, and review reads the markdown table itself. No caller would run it as a command.
- **The format documented in `review-runtime.md` now** — rejected by the epic. B1 holds that doc in group 1, so the format lives in the module header until B3 adds the doc section.
- **Frontmatter for `evidence.md`** — rejected. A bare `head:` line matches the `head:` line in `## Verification`, which B4 compares against to call evidence stale.
- **Throwing on an unreadable tag or a repeated criterion ID** — rejected. Verify would come back `blocked` on an approved intent, which stops the run for a defect review can report. Refusing a record that names such a criterion is rejected for the same reason, because B3 sends a record for every machine criterion. The writer ignores those records, and the criterion keeps its `invalid` row (Design, Unreadable criteria).
- **A tolerant tag reader, accepting backticks, any case, and `machine + human`** — rejected. A search of every live and archived plan folder found 420 Evidence lines in 57 files, and every one is a bare `Evidence (machine):` or `Evidence (human):`. The backticked and `machine + human` spellings appear only in flat plans, which this module never reads. B2a pins one spelling, so a near-miss gets an `invalid` row that names the defect instead of a guess at what the author meant.
- **No row for a malformed line that looks human** — rejected (Decisions).
- **Reading only the first Evidence sub-bullet** — rejected. Live plan folders hold criteria with a machine line then a human line, such as prism-490 AC-12 and prism-537 AC-4, so a human-first order would hide the machine proof.
- **A fallback repo root when no `.git` is found** — rejected (Decisions).
- **Existing code**, found by search: `sectionBody` in `plan/frontmatter.mjs` reads a section with HTML comments removed and stops at the next `#` or `##` heading outside a fence, so it covers the `### Behavioral` subsections. `review/lines.mjs` already imports it from `../plan/`, so the cross-directory import has a precedent. `verify/record.mjs` holds the sha pattern and the cell checks this writer repeats, and `review/record.mjs` holds `findRepoRoot`, the walk up to `.git`. All three helpers are private, and B2b owns none of those files, so the module keeps its own small copies. No helper parses criterion IDs or Evidence lines today. The only match for `AC-` patterns under `scripts/ai-skills/` is a challenge fixture.

## Design

### The file

```text
<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/verify-evidence.test.ts | 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d | pass |  |
| AC-2 | none | .prism/plans/prism-660/ac-2.log | 0f9e8d7c6b5a49382716f5e4d3c2b1a098765432 | pass | carried |
| AC-3 | log | none | 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d | missing |  |
| AC-4 | invalid | none | 1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d | missing | malformed Evidence tag |
```

- **`head:`** is the verify run's head. A row's `head` is the commit its proof ran at, which differs for a record B3 carried from an earlier run. A row the writer fills, `missing` or `invalid`, takes the report's head.
- **Shas** match `^[0-9a-f]{7,40}$` once trimmed, as in `verify/record.mjs`, and are written as the trimmed value given, never shortened. `verify/record.mjs` writes the full trimmed head under `## Verification`, and B4 calls the file stale when the two differ, so a cut sha would make every file read stale.
- **`kind`** is `test`, `measurement`, `capture`, `log`, or `none`, plus `invalid` on a row the writer filled for an unreadable criterion.
- **Cells.** No cell holds `|` or a line break, which would break the row. No cell holds a section sign anywhere, backtick spans included, or `see Decision:` in any case. `plan-folder-citations.ts` reads every `.md` file in a plan folder and fails the build on either, and its `DECISION_MARKER_REGEX` ignores case. The lint skips backtick spans, but refusing the section sign everywhere keeps the writer's check to one test with no span parsing.
- **No rows.** A folder with no machine criterion and no unreadable one gets the comment, the `head:` line, and the header and separator rows, and `parseEvidence` reads it back as no rows.

### Exports

- **`parseCriteria(text)`** reads a criteria section's text and returns `{ id, evidenceClass, kind, evidence, humanEvidence, problem }` per criterion. `kind` and `evidence` come from the machine line, or from the first human line on a human criterion. `humanEvidence` lists every human line as `{ kind, evidence }` in file order, on a machine criterion too, so B4 keeps the human half. `problem` is null, or a fixed one-line reason.
- **`readCriteria(planFolder)`** picks the file and heading per requirement 3, through `sectionBody`. A missing section reads as no criteria.
- **`composeEvidence(planFolder, criteria, report)`** validates the report, builds the file text, reads it back through `parseEvidence`, and returns the text only when the two agree. It throws `EvidenceShapeError`. It reads `planFolder` only to find the repo root for the artifact check, and walks up for `.git` only when a path artifact needs checking, so a report with no path artifact composes outside a repo. Validation lives here, not in the writer, because B3's `record.mjs` writes `## Verification` and `evidence.md` from one report and has to know `evidence.md` is valid before it writes either file.
- **`parseEvidence(text)`** returns `{ head, rows }`, each row carrying its kind. It throws `EvidenceShapeError` on a malformed table row, a bad `result`, `kind`, or sha, a `missing` row whose artifact isn't `none` or the reverse, an `invalid` row that isn't `missing`, or a repeated criterion. The header and separator rows, the comment, and blank lines are skipped. B3 reads the old file through it to carry records. The header comment states the carry rule as a contract, and B3's plan takes it as a requirement: a carried record stays only when its old row's kind equals the criterion's current kind. An Evidence-line edit is a plan-only commit, the epic carries every record across plan-only commits, and the writer takes the kind from the current Evidence line, so without the rule an old proof would be labelled with the new kind. The writer can't enforce it, because it rewrites from the report and never reads the old file.
- **`writeEvidence(planFolder, report)`** reads, composes, and writes: `readCriteria`, then `composeEvidence`, then `<planFolder>/evidence.md`.

The report is `{ head, records }`, where each record is `{ criterion, artifact, head, result, note? }`. Other fields are ignored, as `verify/record.mjs` ignores them. A record naming a criterion with a `problem` is dropped first. Of the rest, a record that names no well-formed machine criterion, or names one twice, is refused. B3 can skip every criterion whose `problem` is set.

### Reading a criterion

- **The criterion line** is a list item opening `- [ ]`, `- [x]`, or `- [X]`, then `**AC-<id>`, where `<id>` is letters and digits joined by single hyphens. So `**AC-3**`, `**AC-3.**`, `**AC-3 — text**`, and `**AC-RC-5**` all read, and those are the shapes PRISM's existing plans use.
- **A criterion's scope** runs to the next top-level list item or heading, whether or not that item is a criterion. The prism-598 intent holds a withdrawn `**AC-6**` item with no checkbox, and ending the scope there keeps AC-5 from claiming its lines. Lines inside a code fence are skipped.
- **The Evidence lines** are every indented sub-bullet in the scope whose text opens with `Evidence`. A criterion can hold more than one: prism-490 AC-12 and prism-537 AC-4 each hold a machine line, then a human line.
- **The tag** on each line is the text between `Evidence (` and the `):` after it, compared exactly, case and spacing included:

| Tag | Line reads as | Kind |
| --- | --- | --- |
| `machine, test`, `machine, measurement`, `machine, capture`, or `machine, log` | machine | that kind |
| `human, capture` | human | `capture` |
| `machine` | machine | `none` |
| `human` | human | `none` |
| anything else, or no `):` | malformed | no kind |

- **The criterion's class** follows from its lines. Any malformed line sets the `malformed Evidence tag` problem. Otherwise, more than one machine line sets the `more than one machine Evidence line` problem, exactly one machine line makes it a machine criterion in either order, and only human lines make it a human criterion. A machine criterion gets a row, and a human one doesn't.
- **No Evidence line** leaves the class unread with no problem, and the criterion gets no row. Review grades it ungradeable, as `.prism/review/intent-scope.md` already does for a criterion that carries no evidence.

### Unreadable criteria

A malformed tag sets `problem` to `malformed Evidence tag`, more than one machine line sets it to `more than one machine Evidence line`, and an ID that appears on more than one criterion sets it to `repeated criterion ID` on each of them. When more than one applies, the repeated ID wins, then the malformed tag. The writer gives that ID one row: kind `invalid`, artifact `none`, result `missing`, the report's head, and the problem as its note. The note is fixed text and never quotes the line, so an author's `|` or section sign can't make the writer refuse its own row. A repeated ID gets the row whatever its classes.

The header comment states the grading consequence, because review reads the table directly and not through `parseEvidence`: a criterion is met only on a `pass` row whose artifact isn't `none`, and kind `invalid` marks a defect in the criterion itself, so B4 grades it ungradeable, owned by `prism-intent`, as the intent-scope review pass treats criterion defects. B4 cites that rule in `.prism/review/intent-scope.md`'s grading section. The PR body's evidence table then shows the row, and the run never stops for it.

### Tests and fixtures

`scripts/ai-skills/verify-evidence.test.ts` imports the module. Each case copies a folder from `scripts/ai-skills/__fixtures__/evidence/` to `<temp>/.prism/plans/<folder>/` and makes `<temp>/.git`, so the repo-root walk stops inside the temp directory and plan-folder artifacts read as `.prism/plans/<folder>/<file>`. The cases:

- one row per machine criterion in file order, and byte-identical output from a second write of the same report
- a full 40-character head written and read back unshortened
- a criterion absent from the report reading `missing` with artifact `none`
- a `pass` record with artifact `none` refused, and a hand-edited `missing` row turned to `pass` refused by `parseEvidence`
- a legacy `(machine)` line reading as kind `none`, and a kind-`none` `weak` record refused
- a well-formed human criterion getting no row, and a record naming it refused
- each malformed tag getting an `invalid` `missing` row: `(test)`, `(machine, tset)`, `(machine,test)`, `(Machine, test)`, a backticked `(machine)`, `(human, log)`, and `(machine + human)`, with a record naming one ignored and the row unchanged
- a machine line then a human line, and a human line then a machine line, each reading as a machine criterion with the machine line's kind and the human line in `humanEvidence`
- two machine lines getting an `invalid` `missing` row with the `more than one machine Evidence line` note
- a repeated ID producing one `invalid` row, with records naming it ignored
- a withdrawn item with no checkbox ending the criterion above it, in the prism-598 shape
- an epic child folder read from `plan.md`'s `## Acceptance Criteria`
- a folder with no machine criterion writing the header-only table, which `parseEvidence` reads back as no rows
- an `https` URL accepted unchecked, and an existing plan-folder file accepted
- absolute, `..`, and `/tmp` artifacts, a repo path that names no file, and a directory on a `pass` row each refused
- a `.git` file in place of the directory, as in a worktree, accepted as the repo root
- a temp folder with no `.git` above it: a `pass` row with a path artifact refused with an error naming the plan folder and the missing `.git`, and a report of only `missing` and `https` rows composing
- an over-long note, a `|`, a section sign inside and outside backticks, a mixed-case `See decision:`, and a bad sha each refused, with an existing `evidence.md` left unchanged

## Affected systems

```text
scripts/ai-skills/hooks/verify/evidence.mjs
scripts/ai-skills/hooks/verify/evidence.d.mts
scripts/ai-skills/verify-evidence.test.ts
scripts/ai-skills/__fixtures__/evidence/**
```

## Decisions

- **The Evidence tag is matched exactly, and a malformed tag gets an `invalid` row whatever class it seems to claim.** B2a's fit review fixed the tag as `Evidence (<machine|human>, <kind>):`, with a `human` line taking `capture` only. Anything else inside the parentheses is malformed, and only a bare `(machine)` or `(human)` is a legacy line with kind `none`. A malformed line that looks human, such as `(human, log)`, gets the same `invalid` / `none` / `missing` row as a malformed machine line. Review reads `evidence.md`'s table and the PR body is built from it, so a row is the one place a defect verify finds reaches a person. With no row, a broken human line would look exactly like a well-formed one. The cost is that `evidence.md` can hold a row for a criterion meant for a person, and its `invalid` kind says why. Throwing was rejected because it stops the run on an approved intent for a defect review can report.
- **With no `.git` above the plan folder, composing refuses only a report that needs a path checked.** `composeEvidence` throws `EvidenceShapeError` naming the plan folder and the missing `.git` when a `pass`, `fail`, or `weak` row carries a path artifact. A report of `none` and `https` artifacts, which covers every `missing` and `invalid` row, still composes, because no check needs the root. A fallback root was rejected, because a guessed root resolves every `.prism/plans/<folder>/<file>` artifact against the wrong directory. `.git` counts as a file or a directory, because a worktree's `.git` is a file. (Fit review round 2)
- **Issue #660's body is superseded by the epic's B2b row and its Merge order group-1 bullet.** The plan stage writes this child's `## Acceptance Criteria` from the epic row, not from the issue's starting criteria, and the PR body says the issue's Done-when is superseded. The tracker isn't edited. (Fit review round 1, open question 4)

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
round 2: proceed with changes
  - Round-1 bullets, whole spec: eight of nine landed as asked, checked against `plan-folder-citations.ts`, `verify/record.mjs`, `findRepoRoot` in `review/record.mjs`, the example shas, and the prism-598 withdrawn AC-6 item. The partial one is open question 2, next bullet
  - Design, Exports section (the `parseEvidence` bullet): make the carry rule a contract in the header comment, not an option. An Evidence-line edit is a plan-only commit, the epic's carry rule carries every record across plan-only commits, and the writer takes the kind from the current Evidence line, so it would label an old proof with the new kind. A carried record stays only when its old row's kind equals the criterion's current kind, and B3's plan takes it as a requirement
  - Design, Reading a criterion section (The Evidence line bullet) and Tests and fixtures section: read every Evidence sub-bullet in a criterion's scope, not the first. Live plan folders hold criteria with two Evidence lines, machine then human (prism-490 AC-12, prism-537 AC-4), and a human-first order would hide the machine proof. The class is machine when exactly one line is machine, in either order, and the kind comes from that line; more than one machine line gets an `invalid` row with a fixed problem text. Return the human lines too, so B4 keeps the human half. Add machine-then-human and human-then-machine fixtures
  - Decisions section, first entry (exact tag match, `invalid` row for a malformed human line): accept. B2a's spec pins the lower-case tag with a comma and one space, which matches requirement 4, and the live plan folders hold only bare `(machine)` and `(human)` legacy lines
  - The author's open question (no `.git` above the plan folder): rule for refusing, narrowly. `composeEvidence` throws `EvidenceShapeError` only when it has to check a path artifact on a `pass`, `fail`, or `weak` row, naming the plan folder and the missing `.git`; `none`, `missing`, `invalid`, and `https` rows still compose. No fallback root, because a guessed root resolves every `.prism/plans/<folder>/<file>` artifact against the wrong directory. Requirement 10 says `.git` may be a file or a directory, as in a worktree; add a fixture where `.git` is a file, and record the ruling as a Decision
  - B3, consumer (the epic's Verify section, The commit bullet): the one-report, two-files design fits. B3's plan stages every plan-folder path a row names in the same commit as `plan.md` and `evidence.md`, or `evidence.md` names a file that exists only in the verify worktree. No change to B2b
  - B4, consumer (the epic's Review and the PR body section): the stale rule is sound, but review reads the table directly, not through `parseEvidence`. The header comment states the grading consequence: met only on `pass` with an artifact other than `none`, and kind `invalid` is ungradeable, so B4 cites it in the Grading a criterion section of `intent-scope.md`
round 3: proceed
  - Round-2 bullets, whole spec: every bullet that asked for a change landed in 5da05fe5, and nothing added breaks B3 (`record.mjs` can call `readCriteria`, then `composeEvidence`, to validate before writing either file) or B4 (`humanEvidence` supplies the capture artifact for the PR body's list of criteria awaiting a person)
  - Ruling, problem precedence (repeated ID, then malformed tag, then more than one machine line), Design, Unreadable criteria section: accept, because one row per ID needs the ID-level problem to win for a deterministic note. Note for the plan stage: name the third rank in the module header and add a fixture with a repeated ID plus a malformed line whose note is `repeated criterion ID`
  - Ruling, a human-only criterion's kind and evidence come from its first human line, Design, Exports section (`parseCriteria` bullet): accept. Note for the plan stage: the header comment says B4's list of criteria awaiting a person reads `humanEvidence`, never the top-level kind and evidence fields
  - Ruling, the no-`.git` test assumes no `.git` above the OS temp directory, Design, Tests and fixtures section: accept, as `adopt.test.ts` and `git-gates.test.ts` already do. Note for the plan stage: the test first walks up from its temp folder and fails with a message naming any `.git` it finds
