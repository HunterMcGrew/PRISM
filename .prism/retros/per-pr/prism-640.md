# Retro — PRISM-640

**Target:** .prism/plans/prism-640/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 1303e7f0: 0 critical, 2 major, 2 minor, 1 nit; review: review round 2 at 8e638756: 0 critical, 2 major, 0 minor, 2 nit
**Generated:** 2026-12-06
**Graded at:** a43b0b299a925d67f11d45187a43606db3b131fc

## Charter coverage

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes, with three recorded route changes. AC-1 to AC-4 and AC-9 are met: the new `fit review` tests sit in a 204-test run of `plan-auto-approve.test.ts` and `plan-approve.test.ts` that passed with 0 failures when rerun on this head. AC-5 is met by the same run, and the resume row names only `standard or epic child` folders. AC-6 is met: the fit-review row sits between the `no spec.md` row and the `no plan.md` row. AC-7 and AC-8 are met: `prism-architect` names the four questions, the three verdicts, the narrower intent-level test, and the 3-round limit, and `prism-spec` carries the search step and `## Options considered`. AC-10 held at 986e9c42 (`spec` check pass) | `## Verification`, `intent.md` criteria read against the diff (`auto-approve.mjs`, `workflow.md`, `prism-architect/shared.md`, `prism-spec/shared.md`), test rerun | AC-10 on the PR head is `CI pending on a43b0b29` |
| Were there issues or bottlenecks | Yes. Review needed both rounds and each found 2 majors, and both were the same defect: the fit-review reader failing open on a decorated round line. The fix after round 2 (47e532e7) had no reviewer read, so `merge-bar.mjs` fails and a person merges. The spec itself took 3 fit-review rounds. Challenge round 1 blocked once and round 2 resolved it | `## Review`, `## Challenge`, `spec.md` `## Fit review`, PR body | The review reports' per-finding text is not in the record beyond the PR body's summary |
| What improvements could we make | The reader's guard against skipped lines was widened one variant per round. See Action Items | `## Review`, commits 443384d7 and 47e532e7 | none |
| Did we follow the code standards | Yes by the review's verdicts: no finding cites a standards miss, and the always-on rule budget held after a trim (`0fd46205`). The `prism-spec` skill loads 119 lines and `prism-plan` 118, both under the 120 cap | `## Review`, `measureSkillLoad`, PR body | none |
| Did we do anything wrong or could we have done better | Three things. (1) The first reader recognized only lines starting `round`, so a failing line with a bullet or markup left an earlier `proceed` as the highest round, which is the fail-open the spec's Design said the reader avoids. (2) `plan-chain-scripts.md` claimed indented lines are ignored, which `sectionBody`'s trim made false for the first line, found in round 2. (3) The spec's Design still holds two routes the build changed | `## Review`, T1 fixes 443384d7 and 47e532e7, T6 fix 89f4670f, `spec.md` Design | none |
| Are the tests passing | Verify passed typecheck, test, lint, build, and spec at 986e9c42, and the only later commit changes `plan.md`. A local rerun of the two plan-script suites passed 204 of 204 | `## Verification`, local rerun | `CI pending on a43b0b29`: `prism-check` on ubuntu and windows were in progress when graded |

## Fidelity gap

Shipped what the plan said, apart from these divergences, each recorded in `## Decisions` and none refuting one:

- **The plan stage's route changed.** The spec's Design says `prism-plan` runs the fit review "from the resume table" and re-plans when `## Fit review` holds any round before the passing one. It shipped as a direct dispatch (the row skips an approved plan) and an ordering test on when `plan.md` was first committed. `spec.md` was not updated, so it and the shipped skill disagree. Observation only: the spec is the planning record and the Decisions override it.
- **A file outside Affected systems changed.** `prism-spec/frontmatter.yml` took a one-line description fix after review round 2, recorded as a Decision. Observation only.
- **Merge-bar wording left `workflow.md`.** The Advancing paragraph no longer states the inline-post and merge-bar sentences and defers to `git-conventions.md` `Who merges`, to fit the rule budget. The PR body flags it for veto. Observation only.

## Action Items

- Read 47e532e7 (the reader's one-rule `FIT_REVIEW_ATTEMPT` test) and 89f4670f before merging, since no review round read either — proposed owner: person (merge gate)
- Measure the first real spec reviews against the intent's open `Unknown` about Dispatched mode's reliability at spec time, starting with `prism-499`'s review — proposed owner: observation only

## Lessons exits

none. The oldest entry is dated 2026-09-07, 90 days ago and not older than that, and no entry's rule moved into a file a verdict names.

## Review-miss classes

no open class (`reconcile.mjs --classes`: no open class has 3 or more rows).

## Citations

### Plan evidence

- `plan.md` `## Decisions`, `## Challenge` (round 1 blocking 1, round 2 resolved 1), `## Verification` (head 986e9c42), `## Review` (rounds 1 and 2)
- `spec.md` `## Requirements`, `## Options considered`, `## Design` (the plan-stage paragraph), `## Fit review` (round 1 and 2 `proceed with changes`, round 3 `proceed`)
- `intent.md` `## Acceptance criteria` AC-1 to AC-10 and the `Unknown` on the Approach

### Execution record

- Draft PR #648 at a43b0b29: no comments or reviews; `prism-check` ubuntu and windows in progress
- Commits 443384d7, 47e532e7 (T1 fixes), 42b88173, 89f4670f (T6 fixes), db3feb65 (T4 fix), 2286cce3, cf012b6c, b0e8bc81, 0fd46205
- `scripts/ai-skills/hooks/plan/auto-approve.mjs` `checkFitReview`; `.prism/rules/workflow.md` resume row; `.ai-skills/skills/prism-architect/shared.md` `## Spec review`; `.ai-skills/skills/prism-spec/shared.md`
- `retro-trigger.mjs` exit 0 with the two review reasons; `reconcile.mjs --classes`
