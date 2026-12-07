# Retro — PRISM-658

**Target:** `.prism/plans/prism-658/plan.md`
**Grain:** per-pr
**Trigger:** review: review round 1 at 6176629d: clean, 2 decisions; review: review round 2 at bb2d992b: clean, 1 decision; review: review round 3 at 0feb1390: 0 critical, 1 major, 2 minor, 2 nit
**Generated:** 2026-12-06 (first close at `d4a4f051`, rerun at `c85a095a` after Hunter's ruling on review round 2's open decision and the third review round)
**Graded at:** c85a095a288f4f4e77f0df9ddd967bac369cc1ae

## Charter coverage

Sources: the plan folder, git history and diff against `origin/main`, PR #680 (draft, no comments or reviews, body only), and its check rollup. CI is configured and reachable. PR #680 is open, a draft, and `CONFLICTING` with `main`, so no check has run on the current head.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes, with two changes after build, both recorded as Decisions. The base worktree moved from `<git common dir>/prism-catching/` to `<toplevel>/.prism-catching/` after review round 1, and, on Hunter's ruling, `catching.mjs` now copies every changed `testGlobs` match to base (`fb5b1dfc`), as a hook-free `git checkout` of the committed `HEAD` version (`e38dae8f`), with the `.test`/`.spec` filter limiting only listing, running, and enforcing. All six Decisions hold. AC-11 holds: the diff lists none of `package.json`, a lockfile, `update.ts`, `config.json`, `config.schema.json`, `hook-runtime.md`, or a `.prism/rules/` file, and lists `catching.mjs`. | Plan `## Decisions`, `## Acceptance Criteria`; `git diff origin/main...HEAD` (24 files, 2348 insertions, 21 deletions) | AC checkboxes are all unticked in `plan.md`, so grading rests on the review lines and verify, not on ticks |
| Were there issues or bottlenecks | Four. Review round 1 found two fix-now design faults (Jest cannot see a worktree under `.git/`; default globs match helpers). The first Windows CI run failed a path compare on the 8.3 name `RUNNER~1`. Round 2 left one decision, which Hunter ruled on. Round 3 found one Major (the architect doc said the timeout kill reaches the shell and its children; it reaches only the process `spawnSync` started) and two Minor (the `git show` copy lost file modes, symlinks, submodule entries, and checkout filters), fixed in `e38dae8f` and `e5cc541c`. `record.mjs` accepts only rounds 1 and 2, so round 3 was recorded by hand. | Plan `## Review`, `## Decisions`; commits `d4a4f051`, `e38dae8f`, `e5cc541c` | The failing Windows run's log was not read; the commit message is the evidence. The plan does not say what became of the two round-3 nits |
| What improvements could we make | Three action items below, plus the lessons exits. | Plan `## Review`, PR body Notes | none |
| Did we follow the code standards | Rounds 1 and 2 recorded no Critical or Major finding. Round 3's one Major was a wrong claim in an architect doc, which `architect-doc-verification.md` rates Major, and it was fixed in `e5cc541c`. The per-pass detail is not kept in the plan, only the verdict line. | `## Review` lines, commit `e5cc541c` | Pass-level results unreadable from the record |
| Did we do anything wrong or could we have done better | Two things. The spec and epic spec chose the git common dir after checking it only against `git status` and `tsx`, not against Jest. The first fixture design wrote head blobs with `git show` and `writeFileSync`, which lost modes and symlinks, and the doc described the timeout kill from how a shell works and not from a run. The plan's challenge rounds caught three other hazards before build (`NODE_TEST_CONTEXT`, repo-wide `git worktree prune`, a leaked hang-fixture process). | Spec Design step 3, epic Decision, review rounds 1 and 3, challenge rounds 1 and 2 | none |
| Are the tests passing | Local verify recorded `pass` on every check at `38dd9a36`, the head the fixes landed on, and the record commit `c85a095a` is plan-only. CI was green on both legs (`prism-check (ubuntu-latest)`, `prism-check (windows-latest)`) at `d4a4f051` and has not run since: the PR conflicts with `main`, so CI waits for the main session's merge of `origin/main`. | `## Verification`, PR check rollup (empty on the head) | CI pending on `c85a095a`; the session's watcher owns it |

## Fidelity gap

- **Run directory.** Said: `<git common dir>/prism-catching/` (B1's `spec.md`, the epic spec's Design step 3, its Children row, and its Decision). Shipped: `<toplevel>/.prism-catching/`, per Decision 4. The first close corrected the epic spec's Design step 3, Children row, and Decision. B1's own `spec.md` and the epic's fit-review log line still carry the old path, left as the record of what was reviewed.
- **Base-side copy.** Said: the base side copies in "each test file's head version" (B1's `spec.md` and the epic spec's Design step 3). Shipped: every changed `testGlobs` match is checked out at its committed `HEAD` version, per Decision 6. This rerun corrected the epic spec's step 3. B1's own `spec.md` still says the base side holds only the listed test files, left as the record of what was reviewed.
- **Review bar at the head.** The last review line is round 3, `0 critical, 1 major, 2 minor, 2 nit` at `0feb1390`, hand-recorded, and the Major and both Minor findings were fixed in commits after it (`e38dae8f`, `e5cc541c`) with no later round reading them. By the tests `merge-bar.mjs` documents, the bar fails on the verdict (not a bare `clean`) and on source commits after the reviewed sha. The `Retro:` line is filled, so that reason is cleared. A person merges. This was reasoned from the documented tests and not by running the script.

## Action Items

- Add a `review/record.mjs` path for a round past 2 that a person authorizes, so a third round is validated and not hand-written under `## Review` — proposed owner: `prism-implement` → ticket proposal via Nora
- Kill the process group on a timed-out file, so the hang fixture and a real hung `node --test` leave no grandchild and the base worktree removes cleanly on Windows. The doc now states the limit (`e5cc541c`) but the code still leaves the grandchild — proposed owner: `prism-implement` → ticket proposal via Nora
- Run CI on the merged head and have a review round read `e38dae8f` and `e5cc541c` before a person merges, because round 3's fixes have no later round and CI has not seen them — proposed owner: the session → PR body list

Resolved since the first close: the item "Copy every `testGlobs` match to the base side" landed in `fb5b1dfc` and `e38dae8f`, documented in `578efe8e` and `e5cc541c`.

## Promotion cautions

- **Epic spec Decision, base checkout location** (`.prism/plans/epic-prism-650/spec.md`): corrected at the first close, as above. B3 reads the corrected text.
- **Epic spec Design step 3, base-side copy** (same file): said it copies each test file's head version. Corrected in this rerun to the checkout of every changed `testGlobs` match. B3 and B5 read step 3 for what the base side holds.

## Lessons exits

- Promoted: none. Expired: none (the oldest dated entry is a format example inside a code fence, and the next oldest is exactly 90 days old on today's date, not over). Merged: none.
- Updated in place: "Verify a tool's behavior for each case a prose exception lists before writing it as the reason" gained the process-signal case (the `spawnSync` kill claim) and a probe rule.
- Added: "`review/record.mjs` has no path for a round past 2 that a person authorizes".
- From the first close, unchanged: "Compare paths only when both sides come from the same source" (8.3-name case) and "A nested `node --test` inherits `NODE_TEST_CONTEXT` and exits 0 on a failing file".

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows" at the first close. It was not rerun here, because no human comment landed on the PR since.

## Citations

### Plan evidence

- `plan.md` `## Decisions` (six entries), `## Challenge` rounds 1 and 2, `## Review` rounds 1 to 3, `## Verification` at `38dd9a36`.
- `spec.md` Design, the catching-test check, step 3.

### Execution record

- PR #680 (draft, `CONFLICTING`, no checks on `c85a095a`); body sections "Scope changes since the intent" and "Notes".
- PR #680 check rollup at `d4a4f051` (first close): both legs `SUCCESS`.
- Commits `fb5b1dfc` (copy every changed `testGlobs` match), `e38dae8f` (check out instead of writing blobs; round 3 Minor), `e5cc541c` (timeout-kill and checkout text; round 3 Major), `578efe8e` and `e5cc541c` (docs).
- `git diff --stat origin/main...HEAD`: 24 files, 2348 insertions, 21 deletions.
- `.prism/architect/_toolkit/review-runtime.md` § verify/catching.mjs, the base-side, timeout, and costs text the promoted Decisions name.
