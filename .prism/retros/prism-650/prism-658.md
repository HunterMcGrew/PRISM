# Retro — PRISM-658

**Target:** `.prism/plans/prism-658/plan.md`
**Grain:** per-pr
**Trigger:** review: review round 1 at 6176629d: clean, 2 decisions; review: review round 2 at bb2d992b: clean, 1 decision
**Generated:** 2026-12-06
**Graded at:** d4a4f051cd08948fc537282bd0599da0c69177d9

## Charter coverage

Sources: the plan folder, git history and diff against `origin/main`, PR #680 (no comments, no reviews, body only), and the PR's check rollup. CI is configured and reachable. PR #680 is a draft and not merged.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes, with one corrected design: the base worktree moved from `<git common dir>/prism-catching/` to `<toplevel>/.prism-catching/` after review round 1. All five Decisions hold, and the diff matches the plan's files plus the one added `plan-bundles.test.ts` line. AC-11 holds: `git diff --name-only origin/main...HEAD` lists none of the protected paths and does list `catching.mjs`. | Plan `## Decisions`, `## Acceptance Criteria`; diff stat | AC checkboxes are all unticked in `plan.md`, so grading rests on the review lines and verify, not on ticks |
| Were there issues or bottlenecks | Three. Review round 1 found two fix-now design faults (Jest cannot see a worktree under `.git/`; default globs match helpers). The first Windows CI run failed a path compare on the 8.3 name `RUNNER~1`. Round 2 left one decision, one minor, four nits, and a Windows watch item. | Plan `## Review`, PR body Notes, commit `d4a4f051` | The failing Windows run's log was not read; the commit message is the evidence |
| What improvements could we make | Two action items below, plus the lessons exits. | PR body Notes, challenge round 1 | none |
| Did we follow the code standards | Both review rounds recorded no Critical or Major finding. The review's per-pass detail is not kept in the plan, only the verdict line. | `## Review` lines | Pass-level results unreadable from the record |
| Did we do anything wrong or could we have done better | The spec and epic spec chose the git common dir after checking it only against `git status` and `tsx`, not against Jest. The plan's challenge rounds caught three other hazards before build (`NODE_TEST_CONTEXT`, repo-wide `git worktree prune`, a leaked hang-fixture process), so the build avoided them. | Spec Design step 3, epic Decision, review round 1 decisions, challenge rounds 1 and 2 | none |
| Are the tests passing | CI is green on both legs (`prism-check (ubuntu-latest)`, `prism-check (windows-latest)`) at `d4a4f051`. Local verify recorded `pass` on every check at `97da8f19`, one commit behind the head. | PR check rollup, `## Verification` | Verify was not re-run at `d4a4f051`; that commit changed `verify-catching.test.ts` only |

## Fidelity gap

- **Run directory.** Said: `<git common dir>/prism-catching/` (B1's `spec.md`, the epic spec's Design step 3, its Children row, and its Decision). Shipped: `<toplevel>/.prism-catching/`, per Decision 4. This retro corrected the epic spec's Design step 3, Children row, and Decision. B1's own `spec.md` and the epic's fit-review log line still carry the old path, left as the record of what was reviewed.
- **Review bar at the head.** The last review line is `round 2 at bb2d992b: clean, 1 decision`, and `d4a4f051` changed `scripts/ai-skills/verify-catching.test.ts` after it. `merge-bar.mjs` exits 1 on three counts (not a bare `clean`, source commit after the reviewed sha, empty `Retro:` line, the last of which this close clears), so a person merges.

## Action Items

- Copy every `testGlobs` match to the base side and apply the `.test`/`.spec` filter only to listing, running, and enforcing (review round 2's open decision on `catching.mjs:181`) — proposed owner: `prism-implement` → fold into PR #680 before merge, else B3 (#661) Tasks
- Kill the process group on a timed-out file, so the hang fixture and a real hung `node --test` leave no grandchild and the base worktree removes cleanly on Windows — proposed owner: `prism-implement` → ticket proposal via Nora

## Promotion cautions

- **Epic spec Decision, base checkout location** (`.prism/plans/epic-prism-650/spec.md`): it chose a worktree under the git common dir. Review round 1 (decision D1) showed jest-haste-map ignores every path containing `/.git/`, so a Jest repo would find no tests and every enforced run would read `blocked`. Corrected in this close; B3 reads the corrected text.

## Lessons exits

- Promoted: none. Expired: none (the oldest dated entry is a format example inside a code fence, and the next oldest is exactly 90 days old, not over). Merged: none.
- Updated in place: "Compare paths only when both sides come from the same source" gained the 8.3-name case and `realpathSync.native`.
- Added: "A nested `node --test` inherits `NODE_TEST_CONTEXT` and exits 0 on a failing file".

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows", so there is no open class.

## Citations

### Plan evidence

- `plan.md` `## Decisions` (five entries), `## Challenge` rounds 1 and 2, `## Review` rounds 1 and 2, `## Verification` at `97da8f19`.
- `spec.md` Design, the catching-test check, step 3.

### Execution record

- PR #680 body, section "Scope changes since the intent" and "Notes".
- PR #680 check rollup at `d4a4f051`: both legs `SUCCESS`.
- Commit `d4a4f051`: "On the Windows runner the temp-dir repo path carries the 8.3 name RUNNER~1, which the JS realpathSync keeps, while git's toplevel is the long runneradmin form".
- `git diff --stat origin/main...HEAD`: 21 files, 2142 insertions, 16 deletions.
- `.prism/architect/_toolkit/review-runtime.md` § verify/catching.mjs, the run-directory and test-name text the two promoted Decisions name.
