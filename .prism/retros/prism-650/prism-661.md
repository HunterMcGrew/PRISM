# Retro — PRISM-661

**Target:** `.prism/plans/prism-661/plan.md`
**Grain:** per-pr
**Trigger:** challenge: round 3
**Generated:** 2026-12-07
**Graded at:** 6d9042818a3259492bb3900b126c3ab9e21a68b2 (the PR head; the local verify record `8c566a9f` on top of it is plan-only)

## Charter coverage

Sources: the plan folder (`plan.md`, `spec.md`, `evidence.md`), the epic spec's `## Decisions`, git history and the diff against the merge base, PR #694 (draft, no reviews, no issue or inline comments, body only), and its CI runs. CI is configured (`retroEvidence.ci`: GitHub Actions) and was reachable.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes. `evidence.md` at `6d904281` records `pass` on all 16 criteria, every `test` row reading `catches`. Spot checks hold: AC-12's `git diff --numstat` prints `1 0 .ai-skills/config.json`, AC-16's diff names no `package.json`, lockfile, or `.prism/rules/` file, and AC-11's `PRISM's tree only` count is 0. All five Decisions held, and none was refuted. | `evidence.md`, `## Verification`, `## Decisions`, `git diff` against the merge base (52 files, 2462 insertions, 290 deletions) | The other criteria were graded from verify's records and CI, not re-run here |
| Were there issues or bottlenecks | Two. The plan took three challenge rounds: round 1 found 3 blocking and round 2 found 2 blocking, and four of those five came from the plan's tasks colliding with two checks the epic itself added or relies on (the commit gate's weakened-tests check needing `behavior change:`, and the catching check needing a new assertion that fails on base). After review round 2 came back clean at `5d70f358`, Windows CI failed 7 carry tests (run 47766538546 at `bd14e8e5`): `os.tmpdir()` gave the 8.3 short path `RUNNER~1`, git printed the long path, and `realpathSync` keeps the short form, so the plan-folder prefix fell outside the repo. `6d904281` switched to `realpathSync.native`. | `## Challenge` rounds 1 to 3, `## Review`, CI run 47766538546 failed-test log, commit `6d904281` | none |
| What improvements could we make | Two action items below. | `## Challenge`, PR body Notes, `.prism/lessons.md` | none |
| Did we follow the code standards | Both review rounds came back clean. Round 1's 6 Minors were fixed in `192553b3`, `90716031`, and `3c451d56`. Round 2 left 3 Minors and 2 nits, listed in the PR body. | `## Review`, PR body "Open review findings after round 2" | Pass-level detail isn't kept in the plan, only the verdict line |
| Did we do anything wrong or could we have done better | Yes, the Windows failure. It was the third time the same mistake reached CI (PRISM-516, PRISM-658, and now PRISM-661), and the lesson "Compare paths only when both sides come from the same source" already said to use `realpathSync.native` for a Node path compared with git's. The second Windows lesson, "Linux-only verification lets Windows path failures reach the PR's CI", recurred with it. A lesson in prose didn't prevent it. The fix landed after the last review round, so the merge bar fails and a person merges. | `.prism/lessons.md`, commit `6d904281`, `## Review` | none |
| Are the tests passing | Yes. `prism-check` passed on both `ubuntu-latest` and `windows-latest` at `6d904281` (run 47768007199), and local verify recorded `pass` on every check there. | PR check rollup, `## Verification` | none |

## Fidelity gap

- **Review bar at the head.** The last review line is round 2 at `5d70f358`, and the source commit `6d904281` came after it with no later round reading it. `merge-bar.mjs` fails on that, so a person merges. The change is 3 lines in `record.mjs`, and CI on both platforms passed at that head.
- **A3 merged first.** Decision 3 says whichever of A3 and B3 merges second merges `origin/main` before leaving draft. A3 merged as #693 (`de01d8a5`) on 2026-12-07, after B3's head, and the branch hasn't merged it yet. Both edit `docs/what-prism-writes.md`.
- **PR body Evidence is stale.** It shows `evidence.md` at `3c451d56`. The session's push syncs it to `6d904281`.

## Action Items

- Turn the 8.3-path lesson into an architect-doc rule in `.prism/architect/_toolkit/hook-runtime.md`, the doc the manifest routes `scripts/ai-skills/hooks/**` to: a path from Node that is compared with a path from git goes through `realpathSync.native` on both sides. The lesson recurred on three tickets in three weeks, and today only the approve guard's paragraph says it. A pattern-registry entry doesn't fit, because 37 plain `realpathSync(` calls under `scripts/ai-skills/hooks/` are correct where nothing compares them with git output, and a regex can't tell the two apart. Proposed owner: `prism-implement` → ticket proposal via Nora
- Fix review round 2's open Minors in a follow-up PR off `main` after merge, per `followup-scope.md`: `record.mjs` writes a Failures line for a `blocked` enforced file that `catching.mjs` doesn't count as a miss, `prism-verify` never re-runs a criterion whose row is `missing`, absent, or changed kind after a plan-only change, and the stale summaries in the verify frontmatter, `onboarding.md`, `skills-ecosystem.md`, and `docs/personas.md`. Proposed owner: `prism-implement` → follow-up PR, no new ticket

## Lessons exits

- Promoted: none. No verdict names a file that now holds a lesson's rule.
- Expired: none. The oldest dated entries are from 2026-09-07 (issue #488). "Under `shell: true`, a missing command is never `ENOENT`" is referenced by `.prism/plans/prism-658/spec.md`, last changed 2026-12-06. "A `spawnSync` child killed on timeout can hold its cwd open on Windows" was last referenced by `.prism/plans/issue-488.md` on 2026-09-08, which is still inside the 90-day window today.
- Merged: none.
- Updated in place: "Compare paths only when both sides come from the same source" now records the PRISM-661 recurrence.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class.

## Citations

### Plan evidence

- `plan.md` `## Challenge` rounds 1 to 3, `## Decisions` (five entries), `## Verification` at `6d904281`, `## Review` rounds 1 and 2.
- `evidence.md` at `6d904281`.
- `spec.md` `## Fit review` rounds 1 and 2.
- `.prism/plans/epic-prism-650/spec.md` `## Decisions` (`HOOK_RUNTIME_FILES` in B3; `evidence.md` written only by `evidence.mjs`; the Files shared with I1 rule).

### Execution record

- PR #694 (draft): body sections "Notes", "Open review findings after round 2", and "Out of scope". No reviews, no issue comments, and no inline comments.
- CI run 47766538546 at `bd14e8e5`: `windows-latest` failed tests 3436 to 3442, the carry cases in `verify-record.test.ts`.
- CI run 47768007199 at `6d904281`: both legs passed.
- Commits `192553b3`, `90716031`, `3c451d56` (round 1 fixes) and `6d904281` (the Windows fix).
- `.prism/architect/_toolkit/review-runtime.md`, verify/record.mjs's "The `catching` row" and "One copy of the rules" paragraphs, which the promoted Decisions name.
