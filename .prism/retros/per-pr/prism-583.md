# Retro — prism-583

**Target:** .prism/plans/prism-583/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; review: review round 1 at b1cc52e8: clean, 1 decision; amended: T13
**Generated:** 2026-11-28
**Graded at:** c3546157

## Charter coverage

Review and verify ran at abdda479, and the commits after it (`a0c6b3fa`, `c3546157`) touch only the plan folder, so the evidence below holds at the PR head.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with four deviations, each recorded as a plan Decision or caught in review. See the fidelity gap section. | intent.md acceptance criteria, plan `## Decisions`, diff against `origin/main`. I re-ran the machine-evidence checks for AC-1 (the eight `model:` lines read `opus`, `opus`, `opus`, `opus`, `inherit`, `sonnet`, `sonnet`, `sonnet`), AC-4 and AC-10 (each old clause matches once on `main` and zero times on the branch), and AC-12 (every remaining `Debugged Issues` hit in the three named files is scoped to a flat plan). I read AC-7, AC-8, AC-9, and the AC-5 and AC-6 text against the files. | AC-3 (the walk-through of both challenge-loop cases) is graded by the two review rounds and not re-walked here. AC-2 and AC-11 rest on the verify record. |
| 2. Were there issues or bottlenecks? | Yes. Challenge round 1 blocked on 3 findings and round 2 resolved them. A re-plan that added T14 then drew rounds 3 and 4. The read gate on routed paths stopped `bundles.mjs` in all four rounds, so it never ran. | plan `## Challenge`, plan `## Review`, plan commit history | The cost of the extra rounds in time is not recorded anywhere. |
| 3. What improvements could we make? | Two action items below. | plan `## Decisions`, `## Challenge`, grep over the install docs | none |
| 4. Did we follow the code standards? | Yes for the code and rule changes. Three plan commits dropped section-sign citations after approval, which the existing citation lesson already covers. | verify lint pass, review rounds 1 and 2 (clean), commits `684723a8`, `23e14c10`, `17583f04` | The standards check is the review's REVIEW.md passes. I did not re-run them. |
| 5. Did we do anything wrong or could we have done better? | Yes. The spec asserted the install twin of `ticket-workflows.md` is a generated mirror, which was false. The model-tier call reached the spec after the intent was approved, which is why AC-1 needed an adjustment. | spec.md Mirrors paragraph, plan `## Decisions`, challenge rounds 1 and 3, T13 `amended` lines | none |
| 6. Are the tests passing? | Locally yes: typecheck, test, lint, build, and spec checks all pass at abdda479. CI pending on c3546157 for both `prism-check (ubuntu-latest)` and `prism-check (windows-latest)`. | plan `## Verification`, `gh pr checks 588` | Both CI legs had not finished when this retro ran, and the session's watcher owns them. |

## Fidelity gap

- **Scope grew by one role.** The intent's AC-1 named seven agent files and said "any other role changed" is UNMET. Hunter's model-tier call put `prism-intent` on Opus as well. It was built as a proposed AC adjustment, and Hunter accepted it on 2026-11-28. Review round 1 recorded it as its one decision item, and round 2 came back clean after the acceptance. The Decision's Proposed AC-1 and AC-2 replace the intent's for grading.
- **The spec called a curated file a generated mirror.** The spec's Mirrors paragraph said the `ticket-workflows.md` install twin "gets no hand edit". `.ai-skills/definitions/seed-curation.json` marks both twins curated, so the build never rewrites them. The intent had listed "whether any seed twin is curated" as an unchecked unknown, and the spec then stated the opposite as fact. Challenge round 3 flagged the stale sentence, the build left the twins unchanged, and T14 hand-edited both. T13 carries two `amended` lines recording it.
- **The bug-home change reached a fifth and sixth place.** The intent named four places. Challenge round 1 found that `plan-authoring.md`'s Plan Section Ownership cell would be false once they changed, so T7 edited it. Review round 1 then found the small-ticket bug-home clause sat under a bullet only a standard build reads, and `abdda479` moved it into the small-ticket bullet.
- **AC-10 holds for one doc only.** `docs/ai-skills/compatibility.md` no longer claims Codex auto-loads the `.codex/` mirrors. `.prism/architect/_toolkit/install-layout.md` line 12 still says each platform's "auto-load mechanism surfaces" the copied rules and architect docs, and `cross-reference-checks.md` line 9 makes an auto-load claim about citations. The PR body already lists both as out of scope and bound for a cleanup. I read all of line 12 and only the start of line 9.

## Action Items

- Fix the Codex auto-load wording in `install-layout.md` and `cross-reference-checks.md`, checking each claim against what the two docs actually describe — proposed owner: Clove → a follow-up PR off `main` per `.prism/rules/followup-scope.md`, no new ticket (the PR body says "cleanup ticket", and the scope is the same thread as AC-10).
- Resolve the open follow-up in the plan: `compact-handoff.mjs` and the Compaction arms of `hook-runtime.md` tell a folder plan to record only scope changes and open questions after a compaction, so a mid-ticket bug root cause is dropped — proposed owner: Clove → a follow-up PR off `main` after this merges, per the Decision's default path.

## Lessons exits

none. Two entries are older than 90 days. "AC evidence commands are code" is cited by `.prism/plans/prism-565/plan.md`, committed 2026-11-27. "A control arm that receives an always-on instruction doing the same job is not a control" was last cited by `.prism/rules/writing-voice.md` until the 2026-11-28 cut, per the prism-499 epic retro, so it is inside the window. No verdict names a file that now holds a lesson's rule, and there are no duplicates to merge.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." PR #588 had no human comments or reviews when this retro ran, so no miss rows were logged and no resolve row was appended. No open class.

## Citations

### Plan evidence

- `.prism/plans/prism-583/intent.md`: Problem, Proposed outcome, acceptance criteria AC-1 to AC-12.
- `.prism/plans/prism-583/spec.md`: Requirements, the Design section (scope changes, bug home, Mirrors paragraph).
- `.prism/plans/prism-583/plan.md`: tasks T1 to T14, the `amended` lines on T13, challenge rounds 1 to 4, the eight `## Decisions` entries, `## Verification`, `## Review`.

### Execution record

- Commits `origin/main..HEAD`: `15befd48` (T1), `06fc3a45` (T2-T5), `cc2db888` (T6-T11), `520673cf` (T14), `e1fc2e83` (T13), `abdda479` (T4 fix), `37ccc7a3` (acceptance record), plus plan-only commits.
- PR #588: open and draft, head `c3546157`, no comments and no reviews. The PR body lists the scope changes and both OPEN Decisions.
- CI: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` pending on `c3546157`.
- Verify at `abdda479`: typecheck, test, lint, build, and spec pass, and no formatter is configured.
- Review: round 1 at `b1cc52e8` clean with 1 decision, round 2 at `abdda479` clean.
- Greps on the branch and on `origin/main`: AC-1 model lines, AC-4, AC-10, AC-12, and the `install-layout.md` and `cross-reference-checks.md` auto-load hits.
