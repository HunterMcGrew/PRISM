# Retro — prism-681

**Target:** .prism/plans/prism-681/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 4aefb525: 0 critical, 1 major, 4 minor, 1 nit
**Generated:** 2026-12-06
**Graded at:** b58d5f3d

## Charter coverage

Verify ran at `3a8f843b` and passed. Review round 1 at `4aefb525` found 1 Major and 4 Minor, fixed in `d9c0c535..3a8f843b`. Round 2 at `466f7fd5` read `clean`, with one Minor left open and listed in the PR body. The commit after it, `b58d5f3d`, touches only the plan folder. `merge-bar.mjs --head b58d5f3d` exited 1 before this close with one reason, the empty `Retro:` line. PR #690 has no issue comments, reviews, or inline threads. CI passed on `b58d5f3d` for both `prism-check (ubuntu-latest)` and `prism-check (windows-latest)`.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one recorded widening. AC-1 to AC-4 each have a named case in `review-merge-bar.test.ts` (clean merge passes and skips what it brought in, hand-resolved conflict fails with a non-empty remerge-diff asserted in the test, a source commit after a clean merge fails alone, no `origin` ref fails, `defaultBranch: trunk` moves the exemption both ways), and the existing non-default-branch merge case is unchanged. AC-5 met: `git grep remerge-diff` hits all four named files, and the stale-phrase grep outside plans, retros, and CHANGELOG prints nothing. AC-6 rests on the verify `build` and `spec` rows and green CI. The widening: `defaultBranch` is read from the config at the reviewed sha, not the working tree (Decision 2). | intent.md AC-1 to AC-6, `git diff origin/main...HEAD`, the test names in `review-merge-bar.test.ts`, both `git grep` runs at `b58d5f3d` | I did not run AC-1's "fails when the exemption is removed" mutation or AC-5's positive control against `origin/main`. |
| 2. Were there issues or bottlenecks? | One Major in round 1: the first build read `defaultBranch` from the working tree, which the branch controls, so a later commit could name its own branch and widen its own skip. Round 1's Minors added the octopus-merge failure, tests pinning the config read and a failing `--remerge-diff`, the empty-`defaultBranch` fallback, and exact doc wording. Round 2 came back clean. | plan `## Review`, Decision 2, commit subjects `d9c0c535..3a8f843b` | The plan keeps one line per round, so I read the Minors' content from the fix commits' subjects. |
| 3. What improvements could we make? | Two items below. | round 1's Major, round 2's open Minor, `.prism/lessons.md` | none |
| 4. Did we follow the code standards? | Yes. `size.mjs origin/main` reads `small`. The one product file is `merge-bar.mjs`. The rule edit to `git-conventions.md` is named by Decision 1 for the spec-scope lint, and generated copies show no drift. | `size.mjs`, plan Decisions, verify `spec` and `build` rows | none |
| 5. Did we do anything wrong or could we have done better? | Round 1's Major is a second incident of an existing lesson, "When a guard's loosening is gated on a value the same commit can write, test the gate with that value flipped inside the commit" (2026-12-01, PRISM-597 part 2). The intent's Security surface checked the local `origin` ref but not the config value the branch can commit. And one guarded input, a hand edit during a merge with no conflict, shipped without a test. | lessons.md, intent.md Security surface, round 2's open Minor in the PR body | none |
| 6. Are the tests passing? | Verify at `3a8f843b` recorded typecheck, lint, test, build, and spec as pass, format not configured. CI passed on `b58d5f3d` on Ubuntu and Windows. | plan `## Verification`, `gh pr view 690` | I did not rerun the checks locally or open the verify logs under `/tmp`. |

## Fidelity gap

- **`defaultBranch` is read at the reviewed sha.** The intent said only "from config". Decision 2 records the change and its reason, and the PR body lists it as a scope change the person can veto.
- **An octopus merge fails without a remerge-diff call.** The intent didn't name the case. Round 1 added it because git computes no remerge-diff for a merge of more than two parents, so it stays inside REQ-3's "everything else still fails".
- **One guarded input has no test.** A merge of the default branch that has no conflict but gains a hand edit during the merge is handled by the code (the round 2 reviewer checked it in a scratch repo and the bar exits 1), but no case pins it. The PR body lists it.

## Action Items

- Add a test case that runs `git merge --no-ff --no-commit main`, adds a file, commits, and asserts exit 1 naming the merge, with an optional `-s ours` case, in `scripts/ai-skills/review-merge-bar.test.ts`. A source commit now would put a commit after the clean review and fail the merge bar on this PR — proposed owner: Clove → a follow-up PR off `main` with no new ticket, per `.prism/rules/followup-scope.md` (same file, same thread, one small PR)
- Promote the lesson "When a guard's loosening is gated on a value the same commit can write, test the gate with that value flipped inside the commit" into the review pass that checks guards, now that it has a second incident, and fold in the round 2 reviewer's suggestion as its how-to-apply: for each input a security check reads, run one mutant that changes only that input and confirm a test fails. A separate lesson for the mutant idea would duplicate this one. It changes spec content, which never rides an unrelated ticket — proposed owner: `prism-review` pass files → ticket proposal via Nora

## Lessons exits

none. The oldest entries are dated 2026-09-07, which is 90 days before today and not older than 90 days, so none expires. Neither Decision verdict names a file that now holds a lesson's general rule: `review-runtime.md` holds this ticket's instance of the at-the-reviewed-sha read, not the lesson's rule. No two entries duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended, and `.prism/metrics/review-misses.jsonl` has no change on this branch. No open class.

## Citations

### Plan evidence

- `.prism/plans/prism-681/intent.md`: Problem, Proposed outcome, Approach, Regression surface, Security surface, AC-1 to AC-6, Open questions.
- `.prism/plans/prism-681/plan.md`: two Decisions, `## Verification` at `3a8f843b`, and `## Review` lines for rounds 1 and 2.

### Execution record

- Commits `origin/main..HEAD`: `68aa4891` (the build), `d9c0c535..3a8f843b` (round 1 fixes), plus plan-only commits.
- Review: round 1 at `4aefb525` (1 Major, 4 Minor, 1 nit), round 2 at `466f7fd5` (clean, one Minor left open in the PR body).
- PR #690: open and draft, head `b58d5f3d`, no comments, reviews, or threads. CI: Ubuntu and Windows passed.
- `size.mjs origin/main`: `small`. `merge-bar.mjs .prism/plans/prism-681/plan.md --head b58d5f3d` before the close: exit 1, the empty `Retro:` line only.
