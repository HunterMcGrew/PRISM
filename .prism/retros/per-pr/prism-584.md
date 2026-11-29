# Retro — prism-584

**Target:** .prism/plans/prism-584/plan.md
**Grain:** per-pr
**Trigger:** review: review round 2 at b4e081df: clean, 1 decision; amended: T6
**Generated:** 2026-11-29
**Graded at:** e670c74b

## Charter coverage

Git and `gh` were both reachable. CI is GitHub Actions: `prism-check (ubuntu-latest)` succeeded on `e670c74b`, and `prism-check (windows-latest)` was in progress when read, so it reads `CI pending on e670c74b`. The session's watcher owns it, and this run started none. `e670c74b` is a plan-only commit, so the source head is `db7e072b`, where verify ran.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one recorded change. AC-1 to AC-6, AC-8, and AC-9 hold. AC-7 holds as Hunter narrowed it on 2026-11-29. See the fidelity gap section. | `intent.md` acceptance criteria; `git diff origin/main...HEAD` on both skill sources, `CHANGELOG.md`, and the fixture; `recorded-round.md` | none |
| 2. Were there issues or bottlenecks? | Mild. Challenge ran 2 rounds: round 1 blocked on 2 findings, round 2 resolved. Per the plan's AC-7 Decision, three challenger runs on the fixture each gave the control task a different non-blocking reading note, which led to the AC-7 narrowing. Two source commits landed after review round 2, so the merge bar cannot pass. | plan `## Challenge`, `## Decisions`, `## Review`; `git log`; `merge-bar.mjs` output | none |
| 3. What improvements could we make? | Two action items below. | plan `## Decisions`; `merge-bar.mjs` output | none |
| 4. Did we follow the code standards? | Yes. Each task named a failing-first proof, and `git diff origin/main...HEAD` shows 0 removed lines in either skill source, so the commit gate's weakened-tests check had nothing to count. The only removed lines are in `challenge-fixture.test.ts` and `expected.md`, files this branch added. | `git diff`; `git show --stat 57d257e0 db7e072b`; plan task list | none |
| 5. Did we do anything wrong or could we have done better? | One thing. The AC-7 control clause was written broader than the checks it grades, which cost repeated tightening of T5's text and then a ruling before it settled. The clause now matches the checks. | plan `## Decisions` (AC-7 entry); commits `57d257e0`, `a3640916` | none |
| 6. Are the tests passing? | Locally yes. Verify at `db7e072b` passed typecheck, test, lint, build, and spec. I re-ran `challenge-fixture.test.ts`, `skill-loaded-lines.test.ts`, and `plan-auto-approve.test.ts` at `e670c74b`: 90 tests, 90 pass, 0 fail, and `OVER_CAP_ALLOWLIST` is still `{}`. CI: ubuntu passed. | plan `## Verification`; local test run; `gh pr view 600` | `CI pending on e670c74b` for `prism-check (windows-latest)` |

## Fidelity gap

- **AC-7's control clause changed after the intent.** The intent says the sub-bullets "do not name the control task". The recorded round names T5 once, non-blocking, as a note on how the task reads, and Hunter ruled on 2026-11-29 that the control draws no finding from the proof run or the three new checks. The plan records the ruling and keeps the intent's wording, and the T6 proof keys on `T5 (blocking)`. This is a recorded narrowing, not an unrecorded drift.
- **Two source commits follow the last review line.** Review round 2 recorded `clean, 1 decision` at `b4e081df`, which was the AC-7 question. Hunter's ruling then produced `57d257e0` (the control row in `expected.md`) and `db7e072b` (the fixture test fails on a missing proof file). Both changed files outside the plan folder after the reviewed sha, so `merge-bar.mjs` exits 1 on the verdict, on the empty `Retro:` line (filled by this close), and on those two commits. Review allows two recorded rounds, so a third cannot be recorded, and the merge is Hunter's to make by hand.
- **Shipped as planned otherwise.** `prism-plan` gained its three one-line bullets, `prism-challenge` gained the proof run and four blocking checks with the four `round <n>:` bullets untouched, and the generated copies, fixture, script test, and changelog line all landed.

## Action Items

- Read the first real challenge round after merge for how many proofs end `not run (gate)`. Challenge round 1 predicted most proofs here name routed paths, and the scratch fixture has no manifest, so the recorded dispatch could not show it — proposed owner: observation only
- When a person's ruling arrives after review round 2 and needs a source edit, say in the PR body that the merge bar cannot pass and the person merges — proposed owner: the session's PR stage, observation only (the PRISM-585 lesson already holds the rule, and PRISM-597 folds the round-cap fix in)

## Promotion cautions

none. No `## Decisions` entry was refuted by the record. The "not run (gate)" Decision is untested rather than refuted, because the scratch fixture cannot show a write-gate deny.

## Lessons exits

none. The two entries older than 90 days, "AC evidence commands are code" and "A control arm that receives an always-on instruction doing the same job is not a control", were judged the same way in the PRISM-585 retro earlier today. The first is cited by `.prism/plans/prism-565/plan.md`, committed 2026-11-27. The second was cited by `.prism/rules/writing-voice.md` until the 2026-11-28 cut, which is inside the window. No verdict here names a file holding a lesson's rule, and there are no duplicates to merge.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended. No open class.
`reconcile.mjs 600 --json` reported `clean: true`: the five inline comments on the PR are agent-marked veto points, so no human comment needed a misses-log row.

## Citations

### Plan evidence

- `.prism/plans/prism-584/intent.md`: acceptance criteria AC-1 to AC-9, the five OPEN entries.
- `.prism/plans/prism-584/plan.md`: `## Challenge` rounds 1 and 2, `## Decisions` (five entries), `## Verification` at `db7e072b`, `## Review` rounds 1 and 2.
- `.prism/plans/prism-584/spec.md`: Design, Architect verdicts, Affected systems.

### Execution record

- `retro-trigger.mjs`: `review: review round 2 at b4e081df: clean, 1 decision`, `amended: T6`, exit 0.
- `git diff origin/main...HEAD`: 27 files, 652 insertions, 0 removed lines in either skill source.
- `scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md`: `round 1: blocking 4`, T1 to T4 blocking with T1 citing the run result, T5 non-blocking only.
- `merge-bar.mjs .prism/plans/prism-584/plan.md --head e670c74b`: exit 1, three reasons.
- `gh pr view 600`: head `e670c74b`, draft, ubuntu check succeeded, windows check in progress.
