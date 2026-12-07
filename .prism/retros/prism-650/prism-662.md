# Retro — prism-662

**Target:** .prism/plans/prism-662/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4
**Generated:** 2026-12-06
**Graded at:** af9a79b9 (draft PR #687 head; `## Verification` was recorded at 029b5014, and only `plan:` commits follow it)

## Charter coverage

The plan folder holds no `evidence.md`, because it predates B3, so every criterion was graded by hand against the diff, as the review grades a folder without that file. Retro evidence sources are git and the `gh` PR surfaces (`ci` present, `github-actions`). The PR has 0 issue comments and 0 reviews, so no human thread exists to read.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes. AC-1 to AC-11 grade met, and every `## Decisions` entry held. | Greps re-run for AC-1 to AC-5, AC-8, AC-9 (all hit as the Evidence lines say). AC-6, AC-7, AC-10, AC-11 rest on `proof-T1`, `proof-T5`, `proof-T6`, and the `build` and `spec` rows, all `pass` at 029b5014, plus clean review rounds 1 and 2. | AC-6, AC-7, AC-10, AC-11 commands were not re-run here. |
| Were there issues or bottlenecks? | Yes, in planning. Four challenge rounds: round 1 blocked on 4 proofs that passed before the change, round 2 on one proof that missed AC-2's grading outcomes, round 3 on a `date +%F` clause that fails a correct edit on a later day, round 4 resolved. The build also waited for #660 to merge. | `## Challenge`, `## Decisions`, commit log | none |
| What improvements could we make? | See Action Items. | `.ai-skills/skills/prism-retro/shared.md`, PR body Notes | none |
| Did we follow the code standards? | Yes. Review rounds 1 and 2 recorded `clean`. Round 1 raised a Minor and a nit, both fixed in `T3 fix` (02bf7f7a), and round 2 left one nit, declined and listed in the PR body. The change adds no package and the generated copies match their sources. | `## Review`, `git diff --name-only origin/main...HEAD`, `build` and `spec` rows | The `prism:check` word ceiling is named in AC-11's Evidence but has no row of its own in `## Verification`. |
| Did we do anything wrong or could we have done better? | Planning cost more than it needed to: the first three challenge rounds each found proofs that could not fail or could fail a correct edit. The build itself shipped as planned. | `## Challenge` rounds 1 to 3 | none |
| Are the tests passing? | Mostly. Verify recorded `test` as `pass` at 029b5014, and `prism-check (ubuntu-latest)` succeeded on af9a79b9. `prism-check (windows-latest)` was `CI pending on af9a79b9` when read. | `## Verification`, `gh pr view 687` check rollup | Windows result is owned by the session's CI watcher. |

0 of 6 unanswered. Question 6 stays open until the Windows check finishes.

## Fidelity gap

Shipped as planned, with two recorded additions and one open conflict outside scope.

- **Two additions, both recorded.** The build added `## Evidence` to the template's agent-owned list and `evidence.md` to the rule's PR-stage sync trigger. Neither task named them, both follow from REQ-10 and REQ-11, and the plan records them as a Decision.
- **Open conflict, out of scope.** `.ai-skills/skills/prism-retro/shared.md` still says to grade every criterion yourself against the diff, which disagrees with grading machine criteria from `evidence.md`. The plan's Decision and the PR body both list it as a follow-up.
- **A delivery gap that waits on B3.** `verify/evidence.mjs` is cited by `intent-scope.md` but is not yet in `HOOK_RUNTIME_FILES`. Per the plan's last Decision, B3 (#661) adds it, and the PR body lists the release-cut risk if B4 merges first.

## Action Items

- Make the retro skill's Grading line defer to `evidence.md` for machine criteria when the plan folder holds it, and keep "grade every criterion yourself" for a folder without it — proposed owner: `prism-implement` → ticket proposal via Nora
- Confirm B3 adds `verify/evidence.mjs` to `HOOK_RUNTIME_FILES` before any release cut — observation only, owned by B3 (#661)

## Lessons exits

none. `.prism/lessons.md` holds no entry whose rule now lives in a file a verdict names, and the oldest dated entries (2026-09-07) are exactly 90 days old, not older. No duplicates were merged.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed `No open class has 3 or more rows.` No open class.

## Citations

### Plan evidence
- `.prism/plans/prism-662/plan.md` `## Acceptance Criteria` (AC-1 to AC-11), `## Challenge` (rounds 1 to 4), `## Decisions` (ten entries), `## Verification` (verdict `done`, head 029b5014), `## Review` (rounds 1 and 2 at 2989226e and 4ea1e6ab, both `clean`).
- `.prism/plans/prism-662/spec.md` requirements 1 to 16.

### Execution record
- Draft PR #687, head af9a79b9: 0 comments, 0 reviews, `prism-check (ubuntu-latest)` success, `prism-check (windows-latest)` in progress.
- Commit 02bf7f7a `T3 fix: Grade an invalid row first and name step 6's stale check`, touching `.prism/review/intent-scope.md` and its four copies.
- `git diff origin/main...HEAD`: 21 files outside the plan folder, all inside the spec's Affected systems, none a `package.json`.
