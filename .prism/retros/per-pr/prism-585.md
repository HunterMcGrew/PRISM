# Retro — prism-585

**Target:** .prism/plans/prism-585/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; challenge: round 5; amended: T2; amended: T5
**Generated:** 2026-11-29
**Graded at:** 765af1df

## Charter coverage

Verify ran at `6b066a0a` and review round 2 at `28ef40a0`. Source commits followed round 2's clean line, so the PR head is not the reviewed head. Review round 3 at `64549db1` found one Major, fixed in `a93e7d03`, and `record.mjs` refused to record it because it caps review at two rounds. The `765af1df` commit touches only the plan folder.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with three deviations, each recorded or findable. See the fidelity gap section. AC-3 held: `approve-guard.test.ts` shows 205 added and 0 removed lines against `origin/main`, and the header names the accepted denies. AC-1 and AC-3 were met against their accepted adjustments. | intent.md acceptance criteria and its two adjustments, plan `## Decisions`, `git diff --numstat origin/main...HEAD`, `approve-guard.mjs` header, PR #594 body | I did not re-run AC-4 to AC-6 against a diff of the spelling change, and took AC-1 and AC-2 from the test suite and the plan's replay Decisions. |
| 2. Were there issues or bottlenecks? | Yes. Challenge ran 5 rounds. Round 1 blocked on a plan whose target arm was wrong, round 2 on a spec that still contradicted Hunter's ruling, and rounds 3 to 5 added controls and header lines. T1 returned `needs-replan`, which amended T2 and T5. Seven fix commits then landed after round 2's clean line (five before round 3 and two after), and the third review round was refused. | plan `## Challenge`, plan `## Review`, commit log `origin/main..HEAD`, PR body | none |
| 3. What improvements could we make? | Two action items below. | plan `## Decisions`, PR body open items | none |
| 4. Did we follow the code standards? | Yes for the code: each fix wrote its failing cases first (the PR body counts 20 of 28 new approve-guard cases failing on base), and the one removed-line change to tests sits under T3's `behavior change:` line. The plan-folder citation check is run before the commit that carries this report. | plan T3, `git diff --numstat`, verify lint pass, PR body | The "20 of 28" count is from the PR body and was not re-run. |
| 5. Did we do anything wrong or could we have done better? | Yes. The intent scoped the fix to the top-level unreadable fallback, an arm no recorded deny reached, and the replay found it. The session then read workflow.md's three-round stage cap as covering review, so round 3 was refused. The plan's Decision on the same-piece rule says an `approve.m*` known miss "is gone", though the base header listed none. | intent.md Problem, plan `## Decisions` and `## Challenge` round 4, `.prism/lessons.md` entries added in `1b61d1b7` and `6b066a0a`, `git show origin/main:scripts/ai-skills/hooks/approve-guard.mjs` | none |
| 6. Are the tests passing? | Locally yes. Verify at `6b066a0a` passed typecheck, test, lint, build, and spec, and no formatter is configured. I re-ran the three hook test files at `765af1df`: 697 tests, 696 pass, 0 fail, 1 skipped. CI pending on `765af1df` for `prism-check (ubuntu-latest)` and `prism-check (windows-latest)`. | plan `## Verification`, `npx tsx --test` on the three files, `gh pr view 594` | Both CI legs had not finished when this retro ran. The Windows leg matters here, because the write-gate tests are path-sensitive. |

## Fidelity gap

- **The fix moved from one arm to three.** The intent narrowed only the top-level unreadable fallback. The T1 replay showed the recorded denies fire in the depth-0 glob test and the nested catch in `namesApprove`, never the top-level one. Hunter ruled twice on 2026-11-28 ("Yes, widen it", "Yes, use it everywhere"), and the intent's AC-1 and AC-3 carry accepted adjustments. Shipped as ruled.
- **A review change is missing from the plan's Decisions.** The PR body says every scope change since the intent is a plan Decision, and lists "Review closed `less`/`more` `+` operands and leading backslashes". The plan's `## Decisions` has no entry for it, so a reader of the plan alone would not see that T4's diff also changed `normalizeShellSeparators`. The change itself is reviewed (rounds 1 and 2) and documented in hook-runtime.md.
- **The accepted false deny is wider than the spec says.** Spec requirement 4 names a command "not read-only" that names the script. The PR body notes that the guard denied read-only commands in that shape before this change too, and the header says so.
- **One Decision sentence is false as written.** The same-piece Decision says "The `approve.m*` known miss is gone". Challenge round 4 found the base header listed no such miss, and `git show origin/main:...approve-guard.mjs` has no match. The promoted doc text does not repeat it.

## Action Items

- Align workflow.md's "a stage runs at most 3 rounds" with review's two-round cap in `REVIEW.md` and `record.mjs`, and record the missing review-scope Decision or fix the PR body's claim that it is recorded — proposed owner: Clove → ticket proposal via Nora (the PR body already names a cleanup ticket, and a rule edit cannot ride this PR per `.prism/rules/followup-scope.md`)
- Read CI on `765af1df`, the Windows leg especially, before Hunter merges — observation only (the session's `watch-ci.mjs` owns it)

## Lessons exits

none. Two entries are older than 90 days, and neither exits. "AC evidence commands are code" is cited by `.prism/plans/prism-565/plan.md`, committed 2026-11-27. "A control arm that receives an always-on instruction doing the same job is not a control" was cited by `.prism/rules/writing-voice.md` until the 2026-11-28 cut (commit `396e7465`), which is inside the window. No verdict names a file that now holds a lesson's rule, and there are no duplicates to merge.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended. No open class.

## Lesson candidates

Proposed, not appended.

- Revise "The approve guard and the write gate read a Bash command's whole text, heredoc bodies and grep patterns included" in `.prism/lessons.md`. This ticket fixed its approve-guard half: a mention passes unless one whitespace-free piece holds a glob character and `approve`, or the text names `approve.mjs`. The write-gate half still holds for interpreter heredocs.
- When a Decision says a list entry "is gone", grep the base for the entry when writing it. Challenge round 4 corrected the task text for the absent `approve.m*` miss, and the Decision kept the sentence.

## Citations

### Plan evidence

- `.prism/plans/prism-585/intent.md`: Problem, Proposed outcome, AC-1 to AC-9, the two accepted adjustments.
- `.prism/plans/prism-585/spec.md`: requirements 1 to 12 and the Design section.
- `.prism/plans/prism-585/plan.md`: tasks T1 to T6, the `amended` lines on T2 and T5, challenge rounds 1 to 5, the ten `## Decisions` entries, `## Verification`, `## Review`.

### Execution record

- Commits `origin/main..HEAD`: `a4b51629` (T1), `2fb88bd7` (T3), `f2e30e42` (T4), `73bc977b` (T2), `9a3357e2` (T5), `4e717198` (T6), 10 fix commits after review rounds, and plan-only commits.
- Review: round 1 at `2cc7777f` clean, round 2 at `28ef40a0` clean, round 3 at `64549db1` found one Major (the consumer hook-runtime.md and `auto-approve.mjs`), fixed in `a93e7d03`, and was not recorded. The PR body describes all three.
- PR #594: open and draft, head `765af1df`. CI: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` in progress.
- Verify at `6b066a0a`: typecheck, test, lint, build, and spec pass.
- Local re-run at `765af1df`: `npx tsx --test` over `approve-guard.test.ts`, `hook-gate.test.ts`, and `hook-gate-read-credit.test.ts`, 696 of 697 pass and 1 skipped.
- `git diff --numstat origin/main...HEAD -- scripts/ai-skills/approve-guard.test.ts`: 205 added, 0 removed.
