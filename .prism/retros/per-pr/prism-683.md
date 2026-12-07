# Retro — prism-683

**Target:** .prism/plans/prism-683/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; amended: T8; amended: T10
**Generated:** 2026-12-07
**Graded at:** 5237cd91

## Charter coverage

Verify first ran at `f98a6e9a` and recorded `blocked` on the catching check, because `testFileCommand` was unset. The fix (`8bda2ac8`, plan Decision 5) let verify pass at `86433764` and again at `cff2f5ab`. Review round 1 at `86433764` read `clean` with 3 Minor and 1 nit, fixed in seven commits. Round 2 at `c43d04f0` read `clean` with three Minors left open and listed in the PR body. The only commit after `cff2f5ab` is `5237cd91`, which touches only `plan.md`. PR #695 has no issue comments, reviews, or inline threads. On `5237cd91`, `prism-check (ubuntu-latest)` passed, and `prism-check (windows-latest)` is CI pending on 5237cd91.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with four scope changes the PR body lists. AC-1 to AC-6 rest on named cases in the auto-approve, review-lines, merge-bar, and retro-trigger suites, which the verify `test` and `catching` rows passed at `cff2f5ab`. AC-7: the old-phrase grep over its five files prints nothing, `proceed by architect` appears in `workflow.md` and the `prism-architect` skill, and Who merges names the architect. AC-8: `shipping-flow.md` step 6 lists architect rulings with the scope changes. AC-9: `approve.mjs` has no diff, and the intent-approval sentence matches once. AC-10: the verify `build` and `spec` rows passed, and the PR body's word table shows the two rules at 1787 words before and after. | intent.md AC-1 to AC-10, `git diff origin/main...HEAD`, the AC greps run at `5237cd91`, plan `## Verification`, PR body | I did not rerun the test suites or `pnpm prism:check` locally, or open the verify logs. |
| 2. Were there issues or bottlenecks? | Three. The spec's fit review ran 6 rounds, the last one the person's go-ahead after a bare `proceed` at round 5, under the very rule this ticket changes. The challenge ran 3 rounds, and rounds 1 and 3 each found a `proof fails on main: yes` proof that could not fail (T3; T8 and T10), which cost re-plan `343641fb`. Verify was blocked once on an unset `testFileCommand`. | spec.md `## Fit review`, plan `## Challenge`, `343641fb`, `61ac8e65`, `8bda2ac8` | none |
| 3. What improvements could we make? | Two items below. | the challenge rounds, round 2's open Minors | none |
| 4. Did we follow the code standards? | Yes. The spec-content edits to rules, skills, and `REVIEW.md` are all named in the plan's tasks, generated copies passed `build.ts --check` in each task proof, and the one file outside Affected systems (`seed-curation.json`) has its own Decision. The single-PR cut has the architect's verdict recorded as a Decision and listed for veto. | plan Decisions 2 and 3, verify `spec` and `build` rows | none |
| 5. Did we do anything wrong or could we have done better? | One promise in the spec did not hold. The spec's word-budget Decision says meaning is never trimmed to fit the budget, yet review fix `6e0d7a5c` dropped "posted inline through `review/post.mjs`" from Who merges, and the PR body names the cut as made to stay word-neutral. Separately, `ESCALATE_WORD` (`/\bescalate\b/i`, `lines.mjs:23`) misses `escalated` and `escalation`, so an escalation written that way can be overtaken by a later `merge`, against the spec Decision that an escalation holds until a new round. Both are open round-2 Minors. | spec.md word-budget and escalate-holds Decisions, `6e0d7a5c`, `post.mjs` in `git-conventions.md` (1 hit on `origin/main`, 0 at head), PR body § Notes | none |
| 6. Are the tests passing? | Verify at `cff2f5ab` recorded typecheck, lint, test, build, patterns, spec, and catching as pass, with format not configured. CI on `5237cd91`: Ubuntu passed, Windows pending. | plan `## Verification`, `gh pr view 695` | CI pending on 5237cd91 (windows-latest). |

## Fidelity gap

- **Meaning was trimmed to stay word-neutral.** The spec planned for an overflow by moving ruling detail to `REVIEW.md` behind a pointer. Instead, `6e0d7a5c` dropped the instruction to post an open Critical or Major inline through `review/post.mjs`, which `origin/main` carries in Who merges and the head does not. The PR body lists it as scope change (c) and open Minor 3.
- **The escalation reading is narrower than its Decision.** The spec's escalate-holds Decision covers any escalation, but the reader matches only the exact word `escalate`. Open Minor 1.
- **Who merges over-claims.** Its "Anything else" sentence says an architect ruling clears every other bar failure, while the code never lets a ruling clear an empty `Retro:` line, a non-clean round 1, or an unreachable reviewed sha. Open Minor 2.
- **Four scope changes since the intent,** all recorded: the `seed-curation.json` entry (Decision 3), the `testFileCommand` config value (Decision 5), the two clauses cut for the word budget, and T11's extra corrections to the workflow guide.

## Action Items

- Fix the three round-2 Minors in one PR: widen `ESCALATE_WORD` to `/\bescalat/i` with tests and the `review-runtime.md` wording, make Who merges name the three failures a ruling never clears, and restore the `review/post.mjs` instruction word-neutrally or move the ruling detail to `REVIEW.md`'s Record bullet as the spec planned. A source commit now would follow the clean review and fail the merge bar on this PR — proposed owner: Clove → a follow-up PR off `main` with no new ticket, per `.prism/rules/followup-scope.md` (same files, same thread, one small PR)
- Have the plan stage run each `proof fails on main: yes` proof against `origin/main` before the first challenge round, so a proof that cannot fail is fixed before the challenge rather than found by it. Here the challenge caught three such proofs across two rounds (T3, T8, T10), and the third cost a re-plan. It changes the `prism-plan` skill, spec content that never rides an unrelated ticket — proposed owner: `prism-plan` → ticket proposal via Nora

## Promotion cautions

- **spec.md, "The always-on rules come out word-neutral against PRISM-681's text."** The count held (1787 before and after), but the Decision's reason, that trimming meaning would drop a rule, is contradicted by `6e0d7a5c`, which dropped the `review/post.mjs` instruction from Who merges to stay word-neutral. The Decision is ticket-scoped and nothing promotes it, so it carries forward nowhere unchanged. The first action item restores the instruction.

## Lessons exits

- **Expired: "A `spawnSync` child killed on timeout can hold its cwd open on Windows past the call's return."** Dated 2026-09-07, 91 days before this run, and no plan, rule, ADR, or architect doc added or changed a reference to it since 2026-09-08 (`git log -S EBUSY` and `-S maxRetries` over those trees print nothing). Moved to `.prism/archived/lessons-archive.md`.
- **Kept: "Under `shell: true`, a missing command is never `ENOENT`."** Also dated 2026-09-07, but the PRISM-516 plan cited its `cmd.exe` message on 2026-11-18 (`7ded6ecb`).
- No promoted exits, because every Decision verdict is `no promotion needed` and names no file. No two entries duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class, and no resolve row was appended.

## Citations

### Plan evidence

- intent.md: Proposed outcome, Regression surface, AC-1 to AC-10
- spec.md: `## Fit review` rounds 1 to 6; the Decisions on the word budget and on an escalation holding
- plan.md: `## Challenge` rounds 1 to 3; `## Decisions` 1 to 5; `## Verification` at `cff2f5ab`; `## Review` rounds 1 and 2

### Execution record

- `343641fb` re-plan: T10 gains the `seed-curation.json` entry, and T8's proof checks the two doc bullets line by line
- `61ac8e65` verify `blocked`: "testFileCommand is not set in .ai-skills/config.json"
- `8bda2ac8` sets `testFileCommand`, with `prism-architect`'s fit verdict quoted in Decision 5
- `6e0d7a5c` T4 fix: the Who merges edit that dropped `review/post.mjs`
- Review round 1 fixes: `71532b66`, `8ca03613`, `33a8ef92`, `428047af`, `cff2f5ab`, `6e0d7a5c`, `02016211`
- PR #695: body § Notes (the three open Minors) and § Scope changes (a) to (d); no comments, reviews, or threads; checks on `5237cd91`
