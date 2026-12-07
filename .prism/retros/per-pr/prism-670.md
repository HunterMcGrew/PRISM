# Retro — prism-670

**Target:** .prism/plans/prism-670/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 16f26987: 0 critical, 1 major, 0 minor, 0 nit
**Generated:** 2026-12-06
**Graded at:** 245e23b0

## Charter coverage

Verify ran at `4092611b` and passed. Review round 1 at `16f26987` read one Major, the build fixed it in `4092611b`, and round 2 at `2922d30e` read `clean`. Commit `245e23b0` records round 2 and touches only the plan folder, so the last review line covers every source commit on the branch. `merge-bar.mjs --head 245e23b0` exited 1 before this close with one reason, the empty `Retro:` line. The PR has no issue comments, reviews, or inline threads. `CI pending on 245e23b0` for `prism-check (windows-latest)`; `prism-check (ubuntu-latest)` passed.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one widening. AC-1 met: the grep over everything outside the plans, retros, CHANGELOG, and ADRs printed nothing. AC-3 met: `features` is absent from `.ai-skills/config.json` and from the schema's `properties`. AC-6 met: ADR-0091 exists, and ADR-0078, ADR-0087, and the ADR README all name `0091`. AC-4 and AC-7 rest on the verify rows. AC-2 and AC-5 are human-evidence criteria and wait for a person: I read the `.prism/rules/git-conventions.md` diff (no `features.` text, no "Without the flag", the open Critical or Major and the source-commit cases still hand the merge to a person, a reviewer or subagent never merges) and the CHANGELOG entry (names the removal, the consumer behavior change, and the ignored leftover key). | intent.md AC-1 to AC-7, `git diff origin/main...HEAD` for `git-conventions.md`, `hook-runtime.md`, ADR-0078, and `CHANGELOG.md`, ADR-0091, a `git grep` and a `node -e` read run at `245e23b0` | I did not open `AGENTS.md` or the install template's `git-conventions.md` for AC-2, and rely on the AC-1 grep showing no flag name there. I did not run AC-1's positive control. I did not rerun AC-4's mutation (preserve step skipped) or `pnpm prism:check`, and take AC-4 and AC-7 from the verify rows at `4092611b` and the green ubuntu job. |
| 2. Were there issues or bottlenecks? | One. Round 1 found a Major: ADR-0066 and ADR-0078 cited `docs/parameterization.md` under its Feature flags heading, which this change deletes, so the citations dangled. `4092611b` marks each citation as removed by ADR-0091. Round 2 came back clean. | plan `## Review`, commit `4092611b` message and file list, `git log origin/main..HEAD` | The plan keeps one line per round, so I read the finding's content only from the fix commit's message. |
| 3. What improvements could we make? | Two items below, one of them observation only. | the two unfixed nits, round 1's finding | none |
| 4. Did we follow the code standards? | Yes. `size.mjs origin/main` reads `small`. The one product file is `scripts/ai-skills/lib/onboarding-config.ts`, edited for comments. The test change is covered by the plan's `behavior change:` line, and the plan's Decisions name the spec paths the sweep touched, as the spec-scope lint needs. | `size.mjs`, plan Decisions and `behavior change:` line, verify `spec` row | none |
| 5. Did we do anything wrong or could we have done better? | Two small things. The AC-1 grep keys on the flag name, so it could not see a citation of the deleted section by its heading, which is how round 1's Major got through the build. And the ADR-0078 Neutral consequence still says "Consumers are unchanged. The flag is absent in their config, so the human merges." with no marker, though ADR-0091 changes exactly that. | AC-1 evidence text, round 1's fix commit, ADR-0078 line 47, CHANGELOG diff | I did not check for other ADR or doc sentences that describe the old consumer default without naming the flag. |
| 6. Are the tests passing? | Verify at `4092611b` recorded typecheck, lint, test, build, and spec as pass, and format as not configured. CI: `prism-check (ubuntu-latest)` passed on `245e23b0`. `CI pending on 245e23b0` for the Windows leg. | plan `## Verification`, `gh pr view 675` | I did not rerun the checks locally, and I did not open the verify evidence logs under `/tmp`. The Windows leg had not finished when this retro ran. |

## Fidelity gap

- **ADR-0066 changed, and the intent never named it.** The intent and Decision 1 name ADR-0078 and ADR-0087 as the ADRs that gain a pointer. Review round 1 found ADR-0066 also cited the deleted section, and the fix edited it. The edit is a one-clause marker like the others, so the ADR keeps its reasoning, as Decision 1 intends.
- **ADR-0078's clauses carry an inline "(removed by ADR-0091)" marker as well as the header pointer.** The Decision says "a pointer rather than a rewrite", and the markers sit beside the flag clauses and leave their text intact, so the Decision's reason holds.
- **Two nits shipped unfixed.** CHANGELOG line 34 lists two bar-failure cases as if they were all of them, while the bar also fails on a `clean` with a decision item, an empty `Retro:` line, and a merge commit after the reviewed sha. ADR-0078 line 47 states the old consumer default as current with no marker.

## Action Items

- Fix both nits in one follow-up PR off `main`: say in the CHANGELOG entry that those two cases are examples of a failing bar, and add a "changed by ADR-0091" marker to ADR-0078's Neutral consequence. A source commit now would fail `merge-bar.mjs` on this PR — proposed owner: Clove → a follow-up PR with no new ticket, per `.prism/rules/followup-scope.md` (same files, same thread, one focused PR)
- When a change deletes a doc section, search the tree for the section's heading text as well as the key it described, and make that part of the sweep criterion — observation only. `.prism/lessons.md` already has "A claim about every skill's sections goes false when a thinning cuts the section", and a second incident is the promotion trigger in `lesson-promotion.md`.

## Promotion cautions

none. No Decision was refuted. Round 1's Major is an adjacent miss in the sweep (a citation by section heading), and Decision 1's reason, that a replaced clause keeps its reasoning, is untouched by it.

## Lessons exits

none. The oldest entries are dated 2026-09-07, which is 90 days before today and not older than 90 days, so none expires. No Decision verdict names a file that now holds a lesson's rule, and the entries in the lessons file are not duplicates of each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended. No open class.

## Citations

### Plan evidence

- `.prism/plans/prism-670/intent.md`: Problem, Proposed outcome, Approach, Regression surface, AC-1 to AC-7, Open questions.
- `.prism/plans/prism-670/plan.md`: three Decisions, the `behavior change:` line, `## Verification`, and `## Review` lines for rounds 1 and 2.

### Execution record

- Commits `origin/main..HEAD`: `a682967e` (the removal), `4092611b` (the round 1 fix), plus plan-only commits and one merge of `origin/main`.
- Review: round 1 at `16f26987` (1 Major), round 2 at `2922d30e` (clean). Two nits left unfixed, per the session.
- PR #675: open and draft, head `245e23b0`, no comments, reviews, or threads. CI: ubuntu passed, Windows in progress.
- `size.mjs origin/main`: `small`. `merge-bar.mjs .prism/plans/prism-670/plan.md --head 245e23b0` before the close: exit 1, the empty `Retro:` line only.
