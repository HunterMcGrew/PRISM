# Intent conformance and scope

Does the diff deliver what the intent asked for, and nothing it didn't? Trigger: always. It reads structural `not reached` when no `intent.md` and no `## Acceptance Criteria` in `plan.md` exist. On an epic child, whose folder holds no `intent.md`, the intent in this pass and every other pass file is the epic's `intent.md`, in the folder its `spec.md`'s `epic:` line names.

Its enumeration unit, severity, finding shape, and coverage line are in `REVIEW.md`.

## Checklist

- **Grade every acceptance criterion.** Grade each one per § `Grading a criterion`. An unmet criterion is a finding. An ungradeable one names what would make it gradeable.
- **Non-functional constraints.** Check the diff against each constraint `intent.md`'s proposed outcome names, such as contrast, performance, or type safety. A diff that breaks one is a finding.
- **Out-of-scope changes.** Work the plan didn't specify, with no stated reason anywhere, is a finding of kind "out-of-scope change".
- **Re-test each "leave it alone" Decision.** For each Decision that leaves code unchanged, ask what breaks if the unchanged code and the new code drift apart. A real answer is a finding.

## Grading a criterion

**Where the criteria come from.** On a plan folder, read the criteria under `intent.md`'s acceptance criteria heading, per `.prism/templates/intent.md` § `Acceptance criteria`. A folder with no `intent.md`, such as an epic child, keeps them in `plan.md`'s `## Acceptance Criteria`, so read those. On a flat plan, read the plan's `## Acceptance Criteria`. The review never edits criteria in either file, so a criterion that reads wrong is a finding.

**When the plan folder holds `evidence.md`, grade each machine criterion from its row in that file.** Verify writes it beside `plan.md`, in the format the header of `verify/evidence.mjs` gives. A folder without it was verified before the record existed, so it is graded by the bullets below, as written.

- **Check that the record is current first.** This is the one place the stale test is written. Grading asks it at the reviewed head. `REVIEW.md`'s After a fix step 1 and the shipping flow's step 1 ask it at HEAD to decide whether verify runs again, and the shipping flow's step 6 asks it at the pushed head for the PR body's Stale line. The record is stale when any of these holds:
  - `evidence.md`'s `head:` line differs from the `head:` line under `plan.md`'s `## Verification`, or either is absent
  - the table can't be read in the format `verify/evidence.mjs` gives
  - the evidence head names no commit, so `git cat-file -e <evidence head>^{commit}` fails
  - `git diff --name-only <evidence head> <checked head>` lists a path outside the plan folder. The plan folder is its path from the repo root with a trailing `/`, as `review/merge-bar.mjs` computes it, so a sibling folder that shares the name as a prefix stays outside. This matches merge-bar's plan-folder exemption, so `plan:` commits, verify's own record, and review records never make the proof stale. A tree diff can't see a commit subject, so there is no counterpart to merge-bar's `retro:` exemption, and a `retro:` commit outside the plan folder costs one more verify run. A diff and not a commit walk, because a change made and then reverted leaves the proof true.
- **A stale record grades every machine criterion unmet,** with one reason that names the test that failed and says to re-run verify at the reviewed head. Stale proof is fixed by a verify run, never by a code change, so the reason never points at the code.
- **Otherwise each machine criterion takes its grade from the row with its ID.**
  - A row of kind `invalid`, whose result is always `missing`, is ungradeable as a defect in the criterion, and goes to the criterion's owner under the owner rule below. Its kind sets the grade, whatever its result.
  - Met only on a `pass` row whose artifact isn't `none`.
  - Unmet on a `fail`, `weak`, or `missing` row of any other kind, and the grade quotes the row's result and note.
  - Unmet as missing evidence when the criterion has no row, because a record that can't show proof shows none.
  - A row whose ID names no current criterion is ignored.
  - A legacy row of kind `none`, from a bare `Evidence (machine):` line, is graded on its `pass` or `fail` like any other row.
- **The row is the grade.** The review never re-runs the criterion's procedure or reads the code to change a grade the row sets, and it never decides `weak` itself, because verify already judged the proof. The grade cites the row's criterion, result, artifact, and head, which makes it `executed` evidence.
- **Human lines stay ungraded.** Each `human` Evidence line goes on the list awaiting a person as its criterion ID and the Evidence text in the criterion's `humanEvidence` (`readCriteria` in `verify/evidence.mjs`), which reads a `(human, capture)` line and a legacy `(human)` line alike, never the criterion's top-level kind. A criterion with both kinds is graded from its machine row and still listed for its human line.

**Each grade is met, unmet, or ungradeable, with the evidence behind it.** Follow the criterion's own Evidence sub-bullet.

- **Met.** The Evidence ran or was inspected and showed what the criterion says. Name the command and its result, or the file and line. A `human` Evidence line is never graded met by the reviewer. Only a person grades it, so it goes on a short list of criteria awaiting human verification, never graded and never dropped.
- **Unmet.** The Evidence ran and showed something else. Quote the observation that contradicts the criterion.
- **Ungradeable.** The review could not reach a verdict. Name the reason:
  - an evidence command that errors, can't run in the worktree, or disagrees with itself across two runs is a harness failure, never unmet, because a signal that can't run is not a failing signal
  - an evidence source that names a command or path that no longer resolves is a dead reference
  - a criterion that is vague, unfalsifiable, or carries no evidence, with none derivable from its text, is a defect in the criterion

A criterion defect is a defect in the current plan, so it is not follow-up work. Record it as an open finding, and the criterion's owner sharpens it: `prism-intent` on a plan folder, `prism-plan` on an epic child's folder or a flat plan. The rest of the review goes on with the gradeable criteria.

**No confidence grades.** A per-criterion confidence dial is the partial-credit escape hatch a three-way grade exists to remove. Type the evidence instead: `executed` (re-runnable) beats `inspected` (file state), which beats `demonstrated` (self-reported). A review where every grade rests on `demonstrated` evidence is a rubber stamp.

**A disputed unmet.** When the author believes an unmet grade misreads the criterion, the fix is not a code change with no requirement behind it. Both readings go to the criterion's owner, who sharpens the criterion, and the next round grades the corrected version. Two competent readers reaching opposite grades means the criterion is ambiguous.

**Where the grades go.** Grades go in the review's report to the session. An unmet criterion is a finding. Criteria awaiting a person are listed in the PR body. On a plan folder they go in its `## Evidence` section, which the PR stage writes. A flat plan's branch never writes that section, so on a flat plan the author lists them elsewhere in the body.

Stack checks for this pass, when the repo has them: `.prism/review/stack/intent-scope.md`.
