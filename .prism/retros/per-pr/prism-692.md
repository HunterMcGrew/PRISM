# Retro — prism-692

**Target:** .prism/plans/prism-692/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 1 at 0d4038ad: 1 critical, 4 major, 0 minor, 4 nit; review: review round 2 at 9fad60ae: 0 critical, 2 major, 2 minor, 3 nit
**Generated:** 2026-12-07
**Graded at:** ba8cdb91cdcc480950742b41bcd8fede7586aa51

## Charter coverage

Verify ran at `ebf197f6`. The two commits after it (`a6086df0`, `ba8cdb91`) are plan-folder commits only, and the last source commit is `efd52221`, so the evidence below holds at the PR head.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes for all seven acceptance criteria, with the deviations in the fidelity gap section. Each one is a plan Decision, and the three that change the approved outcome are on the PR body's veto list. | intent.md criteria AC-1 to AC-7, `evidence.md` (all seven rows `pass` at `ebf197f6`), plan `## Decisions`, the PR body | I read `evidence.md` and the doc text. I did not re-run the AC probes, and I grepped `hook-runtime.md` for ten distinctive phrases from the Decisions' promotions (each prints a line). |
| 2. Were there issues or bottlenecks? | Yes. Challenge round 1 and round 2 each blocked on three findings, and round 3 resolved three more, so the fix loop ran. Review round 1 returned 1 critical and 4 major, and round 2 returned 2 major, 2 minor, and 3 nit. The Decisions show what two of them were: a heredoc naming 600 directories took 9.4 s against 15 ms on base, and a probe that threw let a routed write through. | plan `## Challenge`, plan `## Review`, Decisions on the caps and on the probes | The per-finding text lives in the review chat and is not in the plan, so I could name only the findings the Decisions quote. |
| 3. What improvements could we make? | Two action items below, and four lessons the run surfaced, which the close step placed in `.prism/lessons.md`. | plan `## Decisions`, `## Challenge`, the lessons the session handed over | none |
| 4. Did we follow the code standards? | Yes by the review record: no finding is left open, and the architect ruling at `a6086df0` says all four round 2 findings are fixed and the diff matches each claimed fix. | plan `## Review`, the architect ruling quoted there, the PR body | The standards check is the review's REVIEW.md passes. I did not re-run them, and I did not read the review rounds' finding text. |
| 5. Did we do anything wrong or could we have done better? | Yes. The plan's first proofs passed on the base commit, so challenge rounds 1 and 2 blocked on them, and the spec's no-cap design shipped a 9.4 s hook that review round 1 caught. The intent also named the wrong cause for the no-leading-`cd` case. | plan `## Challenge` rounds 1 and 2, Decisions on the caps and on the no-leading-`cd` cause | none |
| 6. Are the tests passing? | Partly. At `ebf197f6`, typecheck, lint, patterns, and catching pass, and `hook-gate.test.ts` reads 175 pass, 0 fail. Test, build, and spec fail, each on `scripts/ai-skills/approve-guard.test.ts` alone, a file the branch does not touch. CI pending on `ba8cdb91` for `prism-check (ubuntu-latest)` and `prism-check (windows-latest)`. | plan `## Verification`, `evidence.md`, the architect ruling, `gh pr view 707` | The 14 approve-guard failures are attributed to the `+` in this worktree's path, and nobody has run the file from a plus-free path, so that cause is unconfirmed. Both CI legs had not finished when this retro ran, and the session's watcher owns them. The `windows-latest` leg is the first run of the symlink and junction cases. |

## Fidelity gap

- **The intent's cause for the no-leading-`cd` case was wrong.** It said `git -C <subdir>` passes because only `cwd` or above counts as reaching it. `resolveLeadingCdBase` returns null without a leading `cd`, so `checkStepCanReachCwd` never runs. The directory-value base covers both forms, and a Decision records the correction.
- **Scope grew past the session checkout.** Directory values become bases in any checkout, not only the session's. Read credit narrowed from the intent's three `cd` forms to `cd -- <dir>` alone, because `>`, `{`, and `}` fail the read-safe class before any `cd` is read. Deleting or moving a directory can now gate. Each is a Decision and each is on the PR body's veto list.
- **The spec's cost design did not survive measurement.** The spec reduced value paths to unique values and set no cap. Review round 1 measured 9.4 s at head against 15 ms on base for a heredoc naming 600 directories, and round 2 found 8 piped `cd`s with a 4,000-line heredoc ran out of memory. The shipped design has two caps, `MAX_VALUE_PATHS` and `MAX_VALUE_READINGS`, that deny an oversized command, and `hook-runtime.md` documents both.
- **Names and a reason in the spec are stale.** The spec and task T1 call the new `Segment` field `commandWords`, and review renamed it `wordsWithoutRedirects` in `ec73aa1d`. The spec's Design also says no stdin text adds a base "because a heredoc or here-string body never holds an argument a base would place", which the shipped behavior contradicts for a heredoc fed to a shell. The Decision on value bases governs, and `spec.md` was left as written because no person approves it.
- **Two gaps beyond the spec's list were found in challenge round 3 and documented.** A shell-fed heredoc body that does not tokenize, and a `cd` inside a `bash -c` string, both stay ungated.

## Action Items

- Reproduce the 14 `approve-guard.test.ts` failures from a worktree path with no `+` and from one with it, to confirm or drop the cause the PR body gives — proposed owner: Sasha → ticket proposal via Nora (it is outside this ticket's scope and a hook test, not the write gate).
- Confirm the `windows-latest` run lists the symlink and junction cases as run and not skipped on EPERM — observation only, since the session's watcher already reads that leg.

## Promotion cautions

- **Filesystem probes never throw.** Its last sentence says no cap is set on value paths, "because a cap would drop a base silently and let a write through". Review round 1's 9.4 s measurement refuted that. The Decision on the candidate count replaced the no-cap line with caps that deny instead of dropping candidates, and `hook-runtime.md` states the caps. The verdict records the correction, and the plan text is left as it was.

## Lessons exits

none. The oldest entry in `.prism/lessons.md` dates from 2026-10-17, so none is past the 90-day line. No verdict names a file that now holds a lesson's rule, and no two entries duplicate each other. The session handed over four lessons, which the close step placed in `.prism/lessons.md` as new entries and as one fold into an existing entry.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." `.prism/metrics/review-misses.jsonl` does not exist yet, and PR #707 had no human comments or reviews when this retro ran, so no resolve row was appended. No open class.

## Citations

### Plan evidence

- `.prism/plans/prism-692/plan.md`: `## Challenge` rounds 1 to 3, the twelve `## Decisions` entries, `## Verification`, and `## Review` with the architect ruling at `a6086df0`.
- `.prism/plans/prism-692/intent.md`: acceptance criteria AC-1 to AC-7, and the Problem section's cause for the no-leading-`cd` case.
- `.prism/plans/prism-692/spec.md`: REQ-1 to REQ-9, the Design paragraphs on directory values, and the Fit review lines.
- `.prism/plans/prism-692/evidence.md`: seven `pass` rows at `ebf197f6`.

### Execution record

- `git log origin/main..HEAD`: task commits `ca9ce8ed`, `1be74b2f`, `23b5b976`, review-fix commits `ec73aa1d`, `a418b95a`, `5ef28147`, `4a02dbc0`, `9d5b4d83`, `efd52221`, and the plan record commits around them.
- `git diff --stat origin/main...HEAD`: 15 files, of which `hook.mjs` and `hook-gate.test.ts` carry most of the change, and the four `hook-runtime.md` copies carry 10 changed lines each.
- `gh pr view 707`: draft, head `ba8cdb91`, no comments or reviews, both `prism-check` legs in progress. The PR body lists the three scope changes and the proposal for the veto review.
