# Retro — prism-663

**Target:** .prism/plans/prism-663/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; review: review round 1 at 42f05558: 0 critical, 1 major, 2 minor, 1 nit
**Generated:** 2026-12-07
**Graded at:** 6c1985ce (draft PR #698 head; `## Verification` and `evidence.md` were recorded at 87278f3f, and only `plan:` commits follow it)

## Charter coverage

The evidence sources were git and the PR's `gh` surfaces (`ci` present, `github-actions`). PR #698 has 0 issue comments, 0 reviews, and 0 inline comments, so no human thread exists to read. Machine criteria were graded from `evidence.md`, as `.prism/review/intent-scope.md` directs, with AC-11 spot-checked by hand.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes. AC-1 to AC-14 each have a `pass` row at 87278f3f, and every `## Decisions` entry held. | `evidence.md`; a re-run `git grep` for the removed sentences, plus the "blast radius deserves" phrase, finds nothing outside plans, retros, and the changelog at head | AC-1 to AC-10 and AC-12 to AC-14 were not re-run here. |
| Were there issues or bottlenecks? | Yes, in planning and in the sweep. Four challenge rounds: round 1 blocked on 3 proofs that could pass without the change, round 2 on a whole-file grep in T5, round 3 on three reworded rows whose greps couldn't fail when an unchanged half was dropped, round 4 resolved. Review round 1 raised 1 Major, 2 Minor, and 1 nit, fixed in six `T<n> fix` commits. | `## Challenge`, `## Review`, commits 7ceaece3 to 87278f3f | The plan doesn't record which round-1 finding was the Major. |
| What improvements could we make? | See Action Items. | `## Challenge`, commit f122c230 | none |
| Did we follow the code standards? | Yes. Review round 2 recorded `clean` at 5aad6c7d. The diff adds no package manifest or lockfile, and verify's typecheck, lint, test, build, patterns, spec, and catching rows all pass. | `## Review`, `## Verification`, `git diff --name-only origin/main...HEAD` | none |
| Did we do anything wrong or could we have done better? | The Q18 sweep's proof grepped three exact sentences, so `AGENTS.md`'s paraphrased row ("stop only when the blast radius is wide") passed T6 and was caught only in review. The challenge rounds again spent most of their time on proofs that could pass when part of an edit was dropped. | commit f122c230, T6 proof, `## Challenge` rounds 1 to 3 | none |
| Are the tests passing? | Yes. Verify recorded `test` as `pass` at 87278f3f, and `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` both succeeded on 6c1985ce. | `## Verification`, `gh pr view 698` check rollup | none |

0 of 6 unanswered.

## Fidelity gap

Shipped as planned, with the review-round additions the PR body lists and one Minor left open.

- **The sweep missed a paraphrase.** T6 listed `AGENTS.md`, but its proof searched for exact sentences, and the row that paraphrased the stop survived until review round 1 (f122c230). The Decision to sweep every copy held. Its proof just couldn't see a copy worded differently.
- **One Minor is still open.** Line 76 of `docs/parameterization.md` puts `.githooks/**` and `.husky/**` in a sentence ending "at the root and at any depth", but `DEFAULT_RISK_PATHS` in `plan/stop-paths.mjs` matches both at the root only. `CHANGELOG.md` and the schema were corrected (87278f3f, 23931400). The PR body lists this line as left open so the merge bar holds at the reviewed head.

## Action Items

- Fix the root-only wording for `.githooks/**` and `.husky/**` in line 76 of `docs/parameterization.md`, folded into the PRISM-661 follow-up PR off `main` that already takes B3's leftovers. Proposed owner: `prism-implement`, follow-up PR with no new ticket.
- Let a criterion name the stack part that grades it, so an earlier part's review can reach a bare `clean`. This is the gap the one-PR Decision names. Proposed owner: `prism-plan` and `REVIEW.md`, as a ticket proposal via Nora. No issue is filed yet.

## Lessons exits

none. The oldest dated lesson entry is from 2026-10-17, under 90 days old. No verdict this run promotes to a file that a lesson's rule now lives in, and no two lesson headings repeat.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed `No open class has 3 or more rows.` No open class.

## Lesson candidates

Proposed, not appended: a removal sweep's proof should search for the idea as well as the exact sentences, such as a keyword like "blast radius" or "stop and explain", because a paraphrased copy passes an exact-sentence grep (f122c230).

## Citations

### Plan evidence
- `.prism/plans/prism-663/plan.md`: `## Acceptance Criteria` (AC-1 to AC-14), `## Challenge` (rounds 1 to 4), `## Decisions` (seven entries), `## Verification` (verdict `done`, head 87278f3f), and `## Review` (round 1 at 42f05558 unclean, round 2 at 5aad6c7d `clean`).
- `.prism/plans/prism-663/evidence.md`: 14 rows, all `pass`, at 87278f3f.

### Execution record
- Draft PR #698, head 6c1985ce: 0 comments, 0 reviews, both `prism-check` jobs succeeded. The PR body Notes list the scope changes and the open Minor.
- Review-fix commits: 7ceaece3, 23931400, f122c230, 2ae2976d, 87347d70, 1b41c958, and 87278f3f.
- `git diff origin/main...HEAD`: 62 files, with no package manifest or lockfile among them.
