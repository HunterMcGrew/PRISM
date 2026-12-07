---
title: Verify collects evidence and runs the catching-test check
ticket: https://github.com/HunterMcGrew/PRISM/issues/661
stage: spec
status: draft
epic: epic-prism-650
child: B3
---

## Requirements

Each requirement cites the epic spec's B3 row, an epic requirement, or a coordinator item. Coordinator items 2a to 2f are the open review findings in the Notes section of PR #676 (B2b).

1. Verify runs `scripts/ai-skills/hooks/verify/catching.mjs` once per head, with `--base` set to the verify run's base, and records it as a `catching` row in `## Verification`. (B3 row; epic requirement 6)
2. An enforced file that misses its mode makes the `catching` row `fail`, with one `### Failures` line per such file naming it. A catching run that is `blocked`, or that exits 2 without JSON, makes the row `n/a: blocked` with a `blocked: catching: <why>` line, so the verdict is `blocked`. `n/a: <reason>` results are recorded as given. `record.mjs` refuses a catching file whose `head` differs from the report's head, so output left from an earlier head can't fill the row or the test records. (B3 row; issue #661 criterion 2; epic requirement 3; fit review round 1)
3. Verify runs each machine criterion's Evidence procedure and hands every result to `verify/record.mjs` in the same report as the check rows. One `record.mjs` call writes `## Verification` and, through `writeEvidence`, `evidence.md`, and it writes neither file when either is refused. (B3 row; epic requirements 2 and 6)
4. `evidence.md`'s `head:` line and every row filled this run carry the report's head. A second run at the same head leaves one row per criterion. (Issue #661 criteria 1 and 3; epic requirement 2)
5. A `test`-kind record's result comes from the catching output when its artifact is a file that output lists with an outcome, per the table under Design, Test records. A `test`-kind record with no such outcome is never `pass`. (B3 row: "`preserve` files' records"; epic Design, Verify section)
6. A re-run carries a record from the old `evidence.md`, marked `carried`, only when every path changed between that file's `head:` and the report's head sits inside the plan folder, and only when the old row's kind equals the criterion's current kind, per the carry rule in the header of `verify/evidence.mjs`. Any change outside the plan folder carries no record. A `test`-kind record and the `catching` row carry only when the plan's enforcement markers are also unchanged: each task's `files` (amended paths included) with its `proof fails on main` and `preserves behavior` fields, or on a plan with no tasks its two marker lines. The test is on those fields and lines, not on `plan.md` changing, because every verify commit changes `plan.md`. When the markers changed, `record.mjs` refuses a report without a `catching` file, and it never carries a `test` record when the report names one, so a marker change reaches `catching.mjs` and every `test`-kind criterion. (B3 row; epic requirement 6; coordinator item 2, the carry rule; fit review round 1)
7. Verify's commit stages `plan.md`, `evidence.md`, and every plan-folder artifact a row names that this run created or changed, in one `plan: record verification` commit. (Epic Design, Verify section; coordinator item 2)
8. A plan whose tasks carry no marker, and whose small-plan lines carry none, passes verify as before: `catching.mjs` exits 0 on it and `record.mjs` writes a `done` section that `check-report.mjs` passes. A test on an unmarked fixture plan proves both. (B3 row; epic requirement 12)
9. A folder verified before B3, with `## Verification` and no `evidence.md`, gets the file on its next verify run, with every machine criterion's procedure run. A legacy kind-`none` line is recorded `pass` or `fail`, never `missing`. (Epic requirement 13)
10. `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts` lists `verify/catching.mjs` and `verify/evidence.mjs`, so `prism update` delivers both, and the delivery tests name both. `.prism/review/intent-scope.md` already cites `verify/evidence.mjs`, so this lands before any release. (B3 row; coordinator item 1)
11. `review-runtime.md` gains an `evidence.mjs` section that cites the module header for the format instead of restating it, documents `record.mjs`'s new report fields, carry, and git read, and drops the "PRISM's tree only" lines for `catching.mjs`. Every claim is checked against source. (B3 row)
12. PRISM's `.ai-skills/config.json` gains a top-level `testFileCommand` of `node --import tsx --test` and changes nothing else. (B3 row; coordinator item 3)
13. `docs/parameterization.md` documents `testFileCommand`, and its entry says that with the key unset, every `test` criterion records `weak` (or `fail` when its test fails at head) and grades unmet under B4's review, and a run that enforces a file is `blocked`, so an adopting repo learns from the doc why its criteria fail. `docs/what-prism-writes.md` lists the two new runtime files, `evidence.md`, the per-run `.prism-catching/` directory, and the `/.prism-catching/` line `catching.mjs` adds to `.git/info/exclude`. (B3 row; fit review round 1)
14. `prism-onboard` proposes `testFileCommand` beside `commands.test` for the person to confirm, saying that without it every `test` criterion grades unmet, and merges it into the config after the write, as it does `retroEvidence`. (B3 row; epic requirement 3)
15. `prism-plan`'s existing bug-task line adds the `proof fails on main: yes` marker and says a task that changes no behavior gets `preserves behavior: yes` only when its tests call names that exist on base. The `.prism/templates/plan.md` sentence on `proof fails on main` names `preserves behavior` with the same condition. Neither file grows a line, so `prism-plan` stays at or under 118 loaded lines. (B3 row; epic requirement 17)
16. `prism-implement`'s small-ticket line writes `proof fails on main: yes` above `## Verification` on a bug ticket, or `preserves behavior: yes` on a ticket that changes no behavior and whose tests call names that exist on base. `.prism/templates/plan-small.md` documents both lines, with that condition, beside `behavior change:`. (B3 row; epic requirement 17)
17. The `.git` refusal in `checkArtifact` tests every segment of the path from the real repo root to the artifact's real path, case-insensitively, so `vendor/lib/.git/config` and a symlink into `.git` are refused. Containment uses that same relative path instead of a string prefix, so artifact `.` no longer reads as escaping the root. (Coordinator items 2a and 2b)
18. `composeEvidence` refuses a hand-built criterion with `evidenceClass: "machine"` and a null `kind` or `evidence`, naming its ID, instead of giving it no row. (Coordinator item 2c)
19. `verify-evidence.test.ts` tests each of `parseEvidence`'s own refusals (a second `head:` line, no `head:` line, a non-row line, a wrong cell count, a bad ID, kind, or result, and a kind-`none` `weak` row), a CRLF file, a numbered item ending a criterion's scope, and an `http://` artifact. Every refusal assertion matches on the writer's own message wording. (Coordinator items 2d, 2e, and 2f)
20. No new package, no edit to a `load: always` rule, and no new bare copy of the phrase the `load-bearing-metaphor` pattern-registry entry counts, in any file under that entry's globs. (Epic requirements 15 and 16; coordinator item 4)

## Options considered

- **`record.mjs` derives the `catching` row and the `test`-kind results from the catching output** — chosen. The issue's done condition, "fails on an enforced non-catching test" and "records the catching-test result", can only be tested on a script, and review grades from the row without re-running anything (the Grading a criterion section of `.prism/review/intent-scope.md`), so a mapping the agent applies by hand is the one step nothing checks.
- **The agent writes the `catching` row and every record's result from a table in the skill** — rejected for the reason above.
- **The agent carries records into the report, as it carries check rows** — rejected. Verify writes the file's `head:` line at the current head, so a record carried across a source change passes B4's stale test while holding proof from an older tree. `record.mjs` gates the carry on a `git diff` instead, which is the same plan-folder exemption B4's stale test and `review/merge-bar.mjs` use.
- **No carry, every record re-run on every verify run** — rejected. Epic requirement 6 asks for the carry, and a plan-only re-run would run `catching.mjs` again, up to (1 + 2 × files) × 10 minutes (`review-runtime.md`, The timeout).
- **Re-running `catching.mjs` whenever `plan.md` changed** — rejected. Every verify commit changes `plan.md`, so no re-run would ever carry. The markers `catching.mjs` reads are the input that changes its output, so the carry keys on them.
- **Running `catching.mjs` inside `record.mjs`** — rejected. That worst case would sit inside a write step, and `review-runtime.md` says a caller runs the check in the background or with no time cap.
- **Saving each `log` run's output in the plan folder as its artifact** — rejected. A committed log can hold a token or environment value, which epic requirement 14 keeps to a one-line excerpt. A `log` row points at the file the command runs or that defines it, and its note holds the matched line.
- **An evidence CLI beside `record.mjs`** — rejected. One call writing both files is what stops a run from skipping the evidence (epic Decisions, open question 1), and `evidence.mjs` has no CLI by design.
- **`check-report.mjs` also checks `evidence.md`** — rejected. `record.mjs` composes both from one report and reads the evidence back through `parseEvidence` before writing, and B4's stale test already covers a hand-edited file.
- **`commands.test` as PRISM's per-file command** — rejected by the epic's `testFileCommand` Decision: `run-tests.ts` ignores its arguments. `node --import tsx --test` is the form B1's spec ran to exit 0 inside a base worktree of PRISM.
- **A `- preserves behavior: yes` line in the plan template's example task** — rejected. `prism-plan` with its template loads 118 of 120 lines (`measureSkillLoad`, checked on this branch), so the marker goes into the existing sentence.
- **Existing code reused**, found by search: `readCriteria`, `composeEvidence`, `parseEvidence`, and `writeEvidence` in `verify/evidence.mjs`; `runGit` in `commit-gate/tree.mjs`, which `catching.mjs` already imports; `validateVerifyReport`, `composeVerificationSection`, and `checkReport`, which `record.mjs` already chains; and the `CatchingOutput` shape in `catching.d.mts`. Every module `catching.mjs` and `evidence.mjs` import is already in `HOOK_RUNTIME_FILES`.

## Design

### The run

The verify skill's run gains two steps before it writes the section, and the write step takes both files.

1. **Catching.** Run `node ${HOOK_RUNTIME_DIR}/verify/catching.mjs <plan.md> --base <base>` once per head, in the background or with no shell time cap, writing its stdout to a file in the run's log directory outside the repo. On exit 2 with no JSON, write `{ "head": "<git rev-parse HEAD>", "error": "<the stderr line>" }` there instead, so the head check below covers that file too.
2. **Criteria.** Read the criteria from `intent.md`, or `plan.md` on an epic child, as `readCriteria` does. For each well-formed machine criterion, run its Evidence procedure at head and build a record. A human criterion, and one whose Evidence tag the writer will mark `invalid`, gets no record.
3. **Write.** Hand `record.mjs` one report holding the rows, the records, and the catching file's path.
4. **Commit.** `plan.md`, `evidence.md`, and each plan-folder artifact this run created or changed, in one `commit.mjs` call. `commit.mjs` refuses a named path with no change, so a carried artifact is not named.

### Artifacts by kind

An artifact is a repo path or an `https` URL, never a temp-directory log, per the module header.

- **`test`:** the test file.
- **`log`, `measurement`, and legacy `none`:** the file the procedure runs or reads, or the file that defines the command when it names none, the same rule verify's Failures lines use. The note holds the matched line, or the before and after numbers, within the 200-character limit.
- **`capture`:** a file the run saves under the plan folder, written `.prism/plans/<folder>/<file>`, committed with the record.

### The report

`record.mjs <plan.md> <report.json>` takes the report it takes today plus two fields:

- **`records`**, required: an array of `{ criterion, artifact, result?, note? }`. `record.mjs` sets each record's `head` to the report's head. An empty array is valid, and every machine criterion it leaves out reads `missing` unless carried.
- **`catching`**, optional: the path of the file step 1 wrote. With it, `record.mjs` adds the `catching` row, its Failures lines, and its blocked entry itself. Without it, the report's rows must already hold a carried `catching` row, which `record.mjs` accepts only when the carry under Carry holds, markers included. A report with both, or neither, is refused.

A catching file whose `head` differs from the report's head is refused, naming both, because output left from an earlier head would fill the row and the test records with another tree's results. The row's evidence cell is the catching file's path. A report whose verdict disagrees with a derived blocked entry is refused by the existing verdict check, so the agent reads the catching output before it sets the verdict.

### Test records

A record for a `test`-kind criterion whose artifact is a file the catching output lists with a non-null outcome takes its result from this table, and a `result` given for it is refused:

| outcome | file enforced `preserve` | any other file |
| --- | --- | --- |
| `catches` | `fail` | `pass` |
| `passes-on-base` | `pass` | `weak` |
| `fails-at-head` | `fail` | `fail` |
| `blocked` | `missing`, artifact `none` | `missing`, artifact `none` |

Its note names the outcome, or for `blocked` the catching `why`, cut to 200 characters. A `test` record with no such outcome, because its file is unchanged on the branch, `testFileCommand` is unset, or the control stopped the run, carries the agent's head-only result, and `pass` is refused there, because a head run alone can't show the test catches anything. The agent records `weak` for a head pass and `fail` for a head failure. So with `testFileCommand` unset, every `test` criterion grades unmet under B4, which the key's `docs/parameterization.md` entry and onboarding's proposal both say.

### Carry

`record.mjs` reads the old `evidence.md` through `parseEvidence` before it composes. It carries only when all of these hold:

- the old file exists and parses, and its `head:` names a commit
- `git diff --name-only <old head> <report head>`, run through `runGit` from the repo root, lists no path outside the plan folder. The plan folder is its path from the repo root with a trailing `/`, as `merge-bar.mjs` computes it.

Then each old row is carried, with note `carried` and its own `head`, when its criterion is still a well-formed machine criterion, its kind equals the criterion's current kind and isn't `invalid`, its result isn't `missing`, its path artifact still names a file, and the report holds no record for it. A record in the report always wins. An old file that doesn't parse, or a `git` call that fails, carries nothing and prints one stderr line naming why, because the run still writes a correct file.

**Markers.** `catching.mjs` reads which test files it enforces from `plan.md`, so a plan-only commit can flip a file's mode and with it the right result for its record and the `catching` row. `catching.mjs` exports `readMarkers(planText)`, which returns the enforcement inputs as a sorted list of `catch <file>` and `preserve <file>` entries: each task's `files` and amended paths paired with its `proof fails on main` and `preserves behavior` fields, and on a plan with no tasks `catch *` or `preserve *` for each marker line outside HTML comments. `readEnforcement` builds its map from that list, so the two can't disagree. `record.mjs` compares `readMarkers` of `plan.md` at the old `head:` (`git show <old head>:<plan path>` through `runGit`) with the current `plan.md`. A difference, or a read or parse that fails, counts as changed. Then:

- a report without a `catching` file is refused, naming the change, so the run has to re-run the check
- no `test`-kind row is carried

Separately, whenever the report names a `catching` file, no `test`-kind row is carried, because the fresh output decides every test record and a carried one could disagree with it.

So the skill's re-run section says: after a change outside the plan folder, run `catching.mjs` and every criterion. After a plan-only change that edits a task's `files`, `proof fails on main`, or `preserves behavior` field, or a small plan's marker lines, run `catching.mjs` and every `test`-kind criterion, and carry the rest. After any other plan-only change, carry the check rows as today, and run only the criteria with no row in `evidence.md` or whose row's kind differs from their Evidence line, plus `catching.mjs` and every `test`-kind criterion when one of those is kind `test`. A folder with no `evidence.md` runs `catching.mjs` and every criterion.

### Order of the write

`record.mjs` validates the report, reads the criteria, checks the catching file's head and the markers, derives the catching row and the test results, applies the carry, composes `evidence.md` through `composeEvidence`, composes the section and runs `checkReport`, and only then writes `evidence.md` and `plan.md`. Any refusal exits 2 and writes neither. `record.mjs` now reads local git as well as local files, which `review-runtime.md`'s Invocation section says.

### The skill

`prism-verify` loads 70 lines, so the additions fit under 120. The Definition of Done's "the only commit touches `plan.md`" becomes the three-part file set in requirement 7.

### Evidence module fixes

Requirements 17 to 19 are contained in `evidence.mjs` and its test, and change no exported signature. The header's artifact paragraph says every segment is checked.

## Affected systems

Every line is in the epic spec's Affected systems block. Coordinator items 1 to 3 need no line beyond it: `update.ts` and its tests, `evidence.mjs` and its test and fixtures, and `.ai-skills/config.json` are all there.

```text
scripts/ai-skills/hooks/verify/record.mjs
scripts/ai-skills/hooks/verify/record.d.mts
scripts/ai-skills/verify-record.test.ts
scripts/ai-skills/hooks/verify/evidence.mjs
scripts/ai-skills/hooks/verify/evidence.d.mts
scripts/ai-skills/verify-evidence.test.ts
scripts/ai-skills/__fixtures__/evidence/**
scripts/ai-skills/hooks/verify/catching.mjs
scripts/ai-skills/hooks/verify/catching.d.mts
scripts/ai-skills/verify-catching.test.ts
scripts/ai-skills/__fixtures__/catching/**
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/plan-runtime-delivery.test.ts
scripts/ai-skills/plan-templates.test.ts
.ai-skills/config.json
.prism/architect/_toolkit/review-runtime.md
.claude/architect/_toolkit/review-runtime.md
.codex/architect/_toolkit/review-runtime.md
.cursor/architect/_toolkit/review-runtime.md
templates/install/.prism/architect/_toolkit/review-runtime.md
.prism/templates/plan.md
.claude/templates/plan.md
.codex/templates/plan.md
.cursor/templates/plan.md
templates/install/.prism/templates/plan.md
.prism/templates/plan-small.md
.claude/templates/plan-small.md
.codex/templates/plan-small.md
.cursor/templates/plan-small.md
templates/install/.prism/templates/plan-small.md
.ai-skills/skills/prism-verify/**
.claude/skills/prism-verify/**
.cursor/skills/prism-verify/**
.claude/agents/prism-verify.md
.codex/agents/prism-verify.toml
.ai-skills/skills/prism-plan/shared.md
.claude/skills/prism-plan/**
.cursor/skills/prism-plan/**
.ai-skills/skills/prism-implement/shared.md
.claude/skills/prism-implement/**
.cursor/skills/prism-implement/**
.claude/agents/prism-implement.md
.codex/agents/prism-implement.toml
.ai-skills/skills/prism-onboard/shared.md
.claude/skills/prism-onboard/**
.cursor/skills/prism-onboard/**
.claude/agents/prism-onboard.md
.codex/agents/prism-onboard.toml
docs/parameterization.md
docs/what-prism-writes.md
```

## Fit review

round 1: proceed with changes
  - Design, Carry, and the skill's re-run text: `catching.mjs` reads enforcement from `plan.md`, so a plan-only commit that edits a task's `files`, `proof fails on main`, or `preserves behavior` field, or a small plan's marker lines, flips a test file's mode and with it the `pass`, `weak`, or `fail` its record and the `catching` row should read; as written both carry unchanged. Make that change reach `catching.mjs` and every `test`-kind criterion, and have `record.mjs` never carry a `test` record when the report names a `catching` file. Key it on those fields and lines, not on `plan.md` changing, because the verify commit itself always changes `plan.md`
  - Design, The report (`catching`): refuse a catching file whose `head` differs from the report's head, so output left from an earlier head can't fill the row and the test records
  - Requirement 13 and Design, Test records: say in the `testFileCommand` entry of `docs/parameterization.md` that with the key unset every `test` criterion records `weak` and grades unmet under B4, so an adopting repo learns why from the doc and from onboarding's proposal

round 2: proceed
  - Note for the plan stage, no revision needed: `readEnforcement` keeps filtering `readMarkers`' entries to the listed files before its both-modes check, as it does today, so a file marked both ways that the diff doesn't touch stays outside the usage error; B5's risk-path inputs join `readMarkers` the same way, so the carry sees them
