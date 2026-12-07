# Retro — prism-659

**Target:** .prism/plans/prism-659/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3
**Generated:** 2026-12-06
**Graded at:** b3987d2b59c796607212ddd184b5e6942c5a00de (PR #674 head)

## Charter coverage

CI source: `retroEvidence.ci` is present (github-actions) and was reachable this run. Both `prism-check` jobs (ubuntu-latest, windows-latest) read SUCCESS on b3987d2b. The PR has no comments, reviews, or inline threads, so the PR surfaces added nothing.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes. AC-1 through AC-7 and AC-9 probes re-run at head print their expected output (AC-5 prints 1 at head and 0 on `3c9ec681`). AC-8 rests on the verify run, which passed `prism:build` and `prism:check`; the working tree is clean. | `## Acceptance Criteria`, `## Verification`, diff `3c9ec681..HEAD`, probe re-run | AC-8's build-then-clean-tree probe was not re-run; verify's record at 1e5e4393 stands in, and b3987d2b adds only a plan record |
| Issues or bottlenecks | Three challenge rounds. Round 1 had two blocking items (the curated install copy the build skips; an AC-3 probe that printed 0 on the spec's own wording). Round 2 had one (T2's proof named head-only checks). Review round 1 later led to fix 2e5d7ee7: the contrast example's control used no named failing colors, so the control might not fire. | `## Challenge`, `## Review`, commit 2e5d7ee7 | none |
| Improvements | See the lesson candidates below; none needs a code change. | `## Challenge`, 2e5d7ee7 | none |
| Code standards | `prism:check` passed (verify row `spec`), which carries the plan-citations and crossref lints. One miss: 2e5d7ee7's body has bare `#666` and `#999`, against the backtick rule in the Body section of `git-conventions.md`. | `## Verification`, commit 2e5d7ee7, `git-conventions.md` | A review does not read commit bodies, so no review line covers it |
| Did we do anything wrong or could we have done better | The probe and the curated-file mistakes were caught by challenge before any build. The commit body above is the one slip that reached the branch. | `## Challenge`, 2e5d7ee7 | none |
| Tests passing | Yes. Verify's `test` row passed at 1e5e4393, and CI is green on b3987d2b. No test file was added, by Decision. | `## Verification`, `gh pr view 674` | none |

## Fidelity gap

None — shipped as planned. Two items stay open outside the diff:

- **B1's field isn't in main yet.** The template describes `preserves behavior: yes`. On `origin/main`, only the epic spec names it, and a search of `scripts/` and `.ai-skills/` finds no hit, so the task parser doesn't read it yet. The plan's first Decision covers this and asks for a refresh from `origin/main` if B1 lands before merge. I did not confirm B1's PR state, because `gh pr view 658` returned nothing.
- **The scope change is on the record.** The template carries the proof kinds and `prism-intent` doesn't, which overrides #659's "Done when". The second Decision says to list it in the PR body.

## Action Items

- Wrap or drop the bare `#666` and `#999` from 2e5d7ee7's body when the squash message is written. The commit gate blocked a reword, and `#666` is a real PR number in this repo, so it may autolink — proposed owner: the session's merge step → observation only
- Check the squash message for other bare `#N` tokens as a matter of course at merge — proposed owner: the session's merge step → observation only

## Lessons exits

none. No verdict promotes a rule that a lesson already holds. The two oldest dated entries are from 2026-09-07, which is 90 days back, not more than 90. No two entries duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed `No open class has 3 or more rows.` No open class, so no fix to propose and no resolve row appended.

## Lesson candidates (proposed, not appended)

- A probe written for a spec's wording should be run against the spec's own sentence before the plan is written. Round 1 found AC-3's probe printed 0 on the spec's text because "Evidence" sat between two matched words. Near `A plan proof that compares grep output text depends on which grep runs`, so it may be an "Also" line there.
- When a task lists a build-written copy, check `.ai-skills/definitions/seed-curation.json` first. The spec's Copies paragraph assumed the build writes every copy, and round 1 found one it skips. `install-layout.md` already owns the curated-twin rule, so this is a plan-writing check and not a new rule.

## Citations

### Plan evidence

- `## Acceptance Criteria` AC-1 through AC-9; `## Decisions` (five entries); `## Challenge` rounds 1 to 3; `## Verification` (done at 1e5e4393); `## Review` rounds 1 and 2, both clean.

### Execution record

- Diff `3c9ec681..b3987d2b`: ten source and copy paths plus the plan folder.
- Commit 2e5d7ee7 (`T1 fix: Name failing colors in the contrast example's control`).
- PR #674: draft, no comments or reviews, `prism-check` green on both runners at b3987d2b.
- `retro-trigger.mjs .prism/plans/prism-659`: exit 0, printed `challenge: round 3`.
