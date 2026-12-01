# Retro — prism-597

**Target:** .prism/plans/prism-597/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 79d59828 (part 2 of 3): 0 critical, 2 major, 4 minor, 1 nit; review: review round 2 at 57f7e089 (part 2 of 3): 0 critical, 2 major, 1 minor, 2 nit
**Generated:** 2026-12-01
**Graded at:** ad5e0a88

## Charter coverage

The ticket shipped as a stack of three PRs: part 1 as #603 (merged 2026-11-29), part 2 as #611 (merged 2026-12-01), and part 3 as #613 (open, head `ad5e0a88`). Follow-up PR #605 (merged 2026-12-01) fixed four doc leftovers part 1's body named. None of the four PRs has an issue comment, a review object, or an inline thread, so every finding below comes from the plan, the commits, the PR bodies, and CI.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with three recorded narrowings. Every live item in the intent is fixed or closed in #613's body. At `ad5e0a88` I re-ran AC-1 (no "owned by Briar", `prism-verify` named), AC-3 (no "at most 3 rounds" in `.prism/rules`, round-2 sentences in both rules), AC-5 (no `thr-NNNN` outside records), AC-11 (2 markers), and AC-12 (rule present, `87de7b42` is an ancestor of `7d8e9d19`). The narrowings: D9(d) shipped doc-only where the intent expected a `timeout` key, because both hosts default to 600 s; the P3 allowance counts only on a taskless plan; and four part-1 leftovers went to #605 instead of riding part 1. | intent.md AC-1 to AC-17, plan.md Decisions, `git log` of all three part branches, PR bodies of #603, #605, #611, #613 | I did not re-run the human-evidence criteria (AC-2, AC-4, AC-6 to AC-9, AC-15, AC-16). I took them from part 1's clean review round, part 2's two rounds and fixes, and part 3's clean round. |
| 2. Were there issues or bottlenecks? | Yes, two. Challenge round 1 was blocking 3: T10 lacked `behavior change:`, and T3's and T14's proofs passed on `main`. Part 2's review read 2 Majors in round 1 and 2 more in round 2. Four source commits after round 2 (`08ad3572`, `e8e70d65`, `c2faba31`, `91152501`) were never re-reviewed, so `merge-bar.mjs` failed and Hunter merged #611 by hand. | plan.md Challenge and Review, part 2 branch log, #611 body "Fixed after review round 2" | The plan keeps one line per review round, so I read the findings' content only from fix-commit subjects and the #611 body. I can't tell which round-1 fixes answered the two Majors and which answered the Minors. |
| 3. What improvements could we make? | Two action items below, and three lessons added to `.prism/lessons.md`. | the narrowing and Major evidence above | none |
| 4. Did we follow the code standards? | Mostly. Task and fix commits use the `T<n>:` and `T<n> fix:` forms, review fixes are separate commits, and part 2's scope changes are in the PR body. One gap: the taskless narrowing of P3 is listed as a scope change in #611's and #613's bodies, but `plan.md` has no `## Decisions` entry for it, which `.prism/rules/workflow.md` asks for on a change that follows from the outcome. | plan.md Decisions, #611 and #613 bodies, `c6d0446b`, `08ad3572` | none |
| 5. Did we do anything wrong or could we have done better? | Yes, on P3. The intent's Security surface says the loosening holds "only through an explicit written record a reviewer reads". The first build gated the allowance on `size: small`, which the commit being judged can set, and no review pass read the line. Fixing that took four commits across two rounds: `c6d0446b` (gate on a taskless plan), `08ad3572` (the remedy read the old condition), `e8e70d65` (a regressions-pass line), and `c2faba31` (state the taskless rule in the doc). Challenge round 1 had flagged the plan-wide line's breadth as non-blocking, so the risk was visible before the build. | intent.md Security surface, plan.md Challenge round 1 (T13), part 2 commits | none |
| 6. Are the tests passing? | Yes. CI `prism-check` passed on ubuntu and windows at `ad5e0a88` (#613), and at the merged heads of #603, #605, and #611. Verify recorded pass for typecheck, test, lint, build, and spec at `387426db`; the two later commits touch only the plan folder. | `gh pr view` check rollups, plan.md Verification | I ran no test locally. |

## Fidelity gap

- **P3's allowance shipped narrower than the plan's Decision.** The Decision says one plan-wide line covers every test file the branch changes. The shipped rule (`c6d0446b`, `08ad3572`) counts the line only on a plan whose task list parses and is empty, and only there does the deny name it. `hook-runtime.md` and `plan-chain-scripts.md` state the shipped rule, and the PR bodies list it, but no plan Decision does.
- **D9(d) landed doc-only.** The intent's architect ruling expected a `timeout` key. The Decision records why, since both hosts default to 600 s, above the 240 s worst case. That follows the ruling's own condition ("if a default is shorter"), so it is a recorded call and not drift.
- **Part 1 left four doc claims wrong**, which #605 fixed off `main` as a follow-up per `.prism/rules/followup-scope.md`.

## Action Items

- Record a scope change in `## Decisions` in the same commit as the code change, not only in the PR body. Here the taskless narrowing reached two PR bodies and two architect docs and never the plan. Observation only: the plan closes now, and the promoted docs hold the rule.
- If a second ticket loosens a guard and review finds the gate keyed on a value the judged commit can write, add that check to `.prism/review/security.md` so the review asks it every time. For now the lesson holds it — proposed owner: Nora → ticket proposal on recurrence, per the recurrence trigger in `.prism/architect/_toolkit/lesson-promotion.md`.

## Promotion cautions

- **P3 scope additions.** The execution record narrowed the Decision's "one plan-wide line covers every test file" to taskless plans. Its verdict promotes it as corrected to `plan-chain-scripts.md`, which states the narrowed rule.
- **D9(d) is doc-only.** The Decision says a budget "above 300,000 ms" lets the host kill the gate. Round 2's fix `c2faba31` found that exactly 300,000 ms already reaches the 600 s timeout. `hook-runtime.md` says "300,000 ms or more", and the verdict promotes it as corrected.

## Lessons exits

- **Promoted:** "Review allows two recorded rounds, so a fix after round 2 forfeits the merge bar." Its rule now lives in `.prism/rules/workflow.md` (Limits and Advancing) and the Who merges part of `.prism/rules/git-conventions.md`, and the verdict on the Limits Decision names `workflow.md`. Both rules say review runs at most 2 rounds, that a Critical or Major open after round 2 goes in the PR body and inline, and that a source commit after the last round fails the merge bar, so a person merges. Part 2 of this ticket is the third incident of the pattern.
- **Expired:** none. The two entries older than 90 days stay. "AC evidence commands are code" (2026-07-22) is cited by `.prism/plans/prism-565/plan.md`, last changed 2026-11-27. "A control arm that receives an always-on instruction doing the same job is not a control" (2026-08-02) was cited in `.prism/rules/writing-voice.md` until commit `396e7465` on 2026-11-28, which is inside the window.
- **Merged:** none. The new "narrow the remedy too" entry points at the reworded-sentence entry as the same family instead of merging, because that one covers doc sentences and this one covers code conditions.

The three new entries were added by the session's request: narrow the remedy with the allowance, test a gate with its value flipped inside the commit, and build worktree paths from the worktree's own top level. This skill otherwise proposes candidates without appending them.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." `.prism/metrics/review-misses.jsonl` does not exist. No open class, and no resolve row was appended.

## Citations

### Plan evidence

- `.prism/plans/prism-597/intent.md`: Problem D1 to D10 and P1 to P6, Approach rulings, Security surface for P3, AC-1 to AC-17.
- `.prism/plans/prism-597/plan.md`: Part lines, T13 and T14 gotchas, Challenge rounds 1 and 2, the eleven Decisions, Verification at `387426db`, four Review lines.

### Execution record

- Part 1, `huntermcgrew/prism-597-fix-doc-drift-and-process-gaps`: T1 to T11 at `83e77dbd` to `93511142`, review round 1 at `6eeecfc7` clean, squash `046a6eff` (#603).
- Part 2, `huntermcgrew/prism-597-part-2-hooks-and-small-plan-tests`: T12 to T17 at `4d6a270d` to `54d9ecdb`; round 1 at `79d59828` (2 major), fixes `c6d0446b`, `ab30696f`, `27fa739a`, `5ef5d8a4`, `6fa9fd81`, `57f7e089`; round 2 at `57f7e089` (2 major), fixes `08ad3572`, `e8e70d65`, `c2faba31`, `91152501`; squash `1706d91b` (#611).
- Follow-up #605: `2df6b591`, `badb9c98`.
- Part 3, `huntermcgrew/prism-597-part-3-challenge-citations`: T18 `7d8e9d19`, T19 `387426db`, review round 1 at `066d44e5` clean, head `ad5e0a88` (#613).
- PRs #603, #605, #611, #613: no issue comments, reviews, or inline threads; `prism-check` ubuntu and windows passed on each head.
