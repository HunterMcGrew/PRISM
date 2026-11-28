# Retro — PRISM-572

**Target:** `.prism/plans/prism-572/plan.md` and `spec.md`, both parts of the stack
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; review: review round 1 at e6babfd1: 0 critical, 2 major, 6 minor, 3 nit; amended: T8; amended: T14
**Generated:** 2026-11-28
**Graded at:** `550e9dc6`, the head of PR #576 (part 2). Part 1 is graded at its merge, `d9e26742` (PR #574, final head `b659bd34`).

## Charter coverage

This run reached every source `.ai-skills/config.json#retroEvidence` declares: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. No source reads `not configured for this team` or `unreachable this run`. All six questions are answered. Part 2's windows check was still running at the end of this run, so the table shows it as `CI pending on 550e9dc6`.

`retro-trigger.mjs` exited 0 with the five reasons on the `**Trigger:**` line. The two `challenge:` reasons are the fix loop (rounds 1 and 2 blocked, round 3 resolved) plus round 4, a re-challenge after the T8 re-plan. The `review:` reason is part 2's round 1. The `amended:` reasons are T8's re-plan and T14's cap raise.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes for AC-6 to AC-17, graded by this run against the tree at `550e9dc6`. `rule-budget.ts` is imported into `build.ts`, and `main()` calls `measureAlwaysOnRules` and `assertRuleBudget` and prints the total. `pnpm prism:check` printed "4702 of the 5000 words they may hold". The five rules declare `load: paths`, `**/*.sh` appears once in each code rule, and `load: skill` is still only `pr-description.md` and `worktree-git.md`. The voice summary covers the six points, one bullet each, ends by pointing at `writing-voice.md`, and appears in `AGENTS.md`. `core-principles.md` carries the API-stop, architecture, and rename lines. `workflow.md` has no commit-subject paragraph and keeps the six bold paragraph leads. The pinned tests show no diff against `origin/main`. Every AC-13 heading count prints as specified, and the seed twins differ from their canonical files only by dropped ADR links and the plan-only-commit section the `main` twin already lacked. `OVER_CAP_ALLOWLIST` is `{}`, `agents-md-block.ts` is unchanged, and `writing-a-rule.md` states the ceiling and the tier choice. Part 1's AC-1 to AC-5 were met at merge (both review rounds `clean`, CI green on both platforms). AC-18 is met for part 1 and half met for part 2: ubuntu passed at `550e9dc6` and windows is pending. | `plan.md` Acceptance Criteria, the evidence greps, `npx tsx --test` on 8 files (219 pass), `pnpm prism:check` (exit 0), `gh pr checks 576`, `gh pr view 574` | Part 2's windows check, pending |
| Were there issues or bottlenecks? | Three. The plan challenge took 4 rounds: rounds 1 and 2 blocked on pinned sections and the Part-line grammar, round 3 resolved, and round 4 confirmed the T8 re-plan. T8's build came back `needs-replan`. The cut lost two safety sentences, which review round 1 caught as its two Majors. | `## Challenge`, T8 and T14 `amended` lines, `git log origin/main..HEAD`, PR #576 body | none |
| What improvements could we make? | Before approval, list each test whose assertion a requirement reverses. When a rule is cut, account for each "only when" and "any other" sentence the cut removes (see Fidelity gap and Action Items). | `plan.md` T8, `spec.md` REQ-9 and REQ-17, `.prism/lessons.md` | none |
| Did we follow the code standards? | Yes, after review. Verify passed at `6b210b0e` against base `d9e26742`: typecheck, test, lint, build, and spec all pass, and format is `n/a: not configured`. Review round 1 at `e6babfd1` found 2 Major, 6 Minor, and 3 nit, and the ten `fix` commits after it address every one. Round 2 at `b1dd81f1` was clean with one Minor, deferred to #575. `merge-bar.mjs --head 550e9dc6` exits 0, since `550e9dc6` touches only the plan folder. `reconcile.mjs --classes` reports no open class. | `## Verification`, `## Review`, #576 body, `merge-bar.mjs`, `reconcile.mjs --classes` | The plan holds one line per round, so the findings were read from the #576 body and not the review's own report. |
| Did we do anything wrong, or could we have done better? | Two things, both in Fidelity gap: the `workflow.md` cut dropped two safety sentences that nothing referenced, and T8's task did not declare that REQ-17 reverses an existing test assertion. | `## Review`, #576 body, T8 `amended` line | none |
| Are the tests passing? | On Linux, yes. Locally, `pnpm prism:check` ran 3,159 tests with 3,158 passing, 0 failing, and 1 skipped. On CI, ubuntu passed at `550e9dc6`, and windows is `CI pending on 550e9dc6`. Part 1 passed on both platforms at merge. | local `pnpm prism:check`, `gh pr checks 576`, `gh pr view 574 --json statusCheckRollup` | The windows result for part 2's head, which the session's watcher owns |

## Fidelity gap

- **Every requirement shipped, and scope moved only through recorded Decisions.** The always-on set dropped from 20,644 to 4,702 words against a 5,000 ceiling the build now enforces. The scope changes are each a plan or spec Decision, and each needed `prism-architect` verdict is recorded: the voice summary, the `core-principles.md` fold, the lint re-key, the ADR-0035 References line, and the registry path. The cap sum is 4,885, not the spec's 4,790, because `routing-coverage.test.ts` pins three `skill-routing.md` sections the spec's targets left out (challenge round 1).
- **The cut dropped two safety sentences that no heading or test referenced.** `workflow.md` lost the sentence that asks for a fresh `approve` after any other edit to an approved file, and the stop on a scope change `prism-architect` forwards. REQ-13 and REQ-14 covered only pinned strings and cited headings, and both checks stayed green. REQ-9's premise, that text removed from the rule "already lives in the stage skill that acts on it, moves into that skill, or is cut", did not hold for these two sentences: neither had another home. Review round 1 caught both as Majors. They were restored, and T14's cap rose from 950 to 975. The lesson "Cutting a rule drops its 'only when' and 'any other' sentences without anything failing" (`2cdf316c`) records the pattern. The other always-on cuts got no such audit, and the review read them only against the diff.
- **T8's re-plan repeats the PRISM-568 pattern.** REQ-17 makes every canonical rule spec content, which reverses the existing assertion in `isAlwaysOnSpecContent: false when frontmatter declares a non-always load value`. The task declared no `behavior change:`, so the builder returned `needs-replan` before the commit gate could deny it, and the plan went back through challenge round 4. PRISM-568's retro recorded the same cause on two amendments (T8, T11) as observation only, and the PRISM-565 retro proposed the adjacent item for task proofs. This is the third child retro to see the class, so it becomes an action item below.
- **Round 2's one Minor stays open, owned by #575.** `workflow.md:19`'s Advancing stop list only implies the case where `prism-architect` rules a change can't go ahead, a case `main` named outright. #575 rewrites that line, so the fix rides there, per the #576 body.
- **Observation, no action item: the read gate cost extra reads in the nested worktree.** A script path inside `.claude/worktrees/prism-572/` is judged against the worktree's manifest and the main checkout's, per `hook-runtime.md` § Write gate. So a deny clears only when the docs are read under the root that issued it. This run hit the same thing: reading the docs in the main checkout did not clear a deny the worktree root issued, and reading the worktree copies did. The main checkout's copies are also older, since the branch edited some of them. The design is deliberate, because a nested manifest can add gates but never remove one. The cost is reads, not wrong context, because each root's docs are read where that root routes them.
- **Observation, no action item: two outside sessions sent unsolicited run directives, and the orchestrator ignored them.** That is the instruction-source boundary working as intended. Nothing the directives asked for reached the branch.
- **Observation, no action item: one lesson entry is a bare heading.** "A guard-line parser should accept or reject the list-bullet spelling..." landed with part 1 (`d9e26742`) with no `**Why:**` or `**How to apply:**` line, against the format at the top of `.prism/lessons.md`. It records a real rule, and none of the three exits applies to it, so it stays as written.
- **Observation, no action item: items carried to child 16.** The stale preload sentence in `spec-editing.md`, `docs/workflow.md:13`, and the 32 KiB claim in `docs/adopting-into-existing-repos.md` are all in the #576 open items.

## Action Items

- **Restore the "don't proceed" case to `workflow.md`'s Advancing stop list.** Done when the line names a scope change `prism-architect` forwards, or rejects while a task depends on it, as `main` did. Traces to round 2's Minor and the #576 open items. — proposed owner: `prism-implement` on #575, which rewrites that line → no ticket, per `.prism/rules/followup-scope.md`
- **Have the plan stage list each test a requirement reverses.** When a requirement reverses or renames a behavior, the plan stage searches the tests for the old value and lists each file in the task, with `behavior change:`, before approval. Done when `prism-plan` carries that step, or the epic retro rejects it with a reason. Traces to T8's `amended` line here, to T8 and T11 in PRISM-568, and to the PRISM-565 task-proof item. — proposed owner: the epic prism-499 retro, which weighs the three children together → ticket proposal via Nora, under `.prism/rules/followup-scope.md`'s scope-fit gate (one fix, traceable to these three amendments, with the done condition above, implementation work on a skill body)

## Lessons exits

The 90-day window opens 2026-08-30.

**Promoted (0).** No lesson's rule now lives in a file this run's verdicts name. The verdicts name `writing-a-rule.md`, `followup-scope.md`, `plan-chain-scripts.md`, and `REVIEW.md`, and no lesson states their new text. "Cutting a rule drops its 'only when' and 'any other' sentences" names a practice for whoever cuts a rule. No rule or guide holds it yet, so it stays.

**Expired (0).** Three entries are dated before 2026-08-30, and each is still cited. "Epic plans are preserved, not deleted" is cited by ADR-0047. "AC evidence commands are code" is cited by `.prism/plans/opus5-port.md` and `.prism/plans/reviewer-scope-bookkeeping.md`. "A control arm that receives an always-on instruction" is cited by `.prism/rules/writing-voice.md`, whose cut kept the citation, and by `.prism/plans/writing-voice-port.md`. The first heading in the file, "Don't reach for X when Y is available", is the format example inside a code fence and not an entry.

**Merged (0).** No two entries record the same rule. The two entries this ticket added ("The approve guard and the write gate read a Bash command's whole text" and "Cutting a rule drops its 'only when' and 'any other' sentences") cover different ground from every earlier entry.

**Appended (0).** A per-PR retro proposes no lesson candidates. One fits the file and is left for the epic retro to weigh: in a nested worktree, read the docs a deny names from the session's `cwd`, because that copy is the one the denying root credits.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." So there is no open class, no proposal, and no resolve row to append. Neither PR has a human comment or review.

## Citations

### Plan evidence

- `plan.md` `## Decisions`: 11 entries, each given a verdict this run (1 `promoted`, 10 `no promotion needed`). `spec.md` `## Decisions`: 12 entries (6 `promoted`, 6 `no promotion needed`). No Decision was refuted, so there are no promotion cautions. The review Majors contradict REQ-9's premise about removed text, not any Decision's rationale.
- `plan.md` `## Tasks`: T8 and T14 carry `amended` lines. `## Challenge`: rounds 3 and 4. `## Review`: four lines, and part 2's round 1 is the only one not `clean`.
- `spec.md` REQ-9, REQ-13, REQ-14, and REQ-17, and the Design sections "workflow.md", "Cuts", and "spec-scope-lint".

### Execution record

- PR #574: merged as `d9e26742`, head `b659bd34`, `prism-check` green on ubuntu and windows, with no comments or reviews.
- PR #576: draft at `550e9dc6`, `prism-check` ubuntu passed and windows pending, with no comments, reviews, or inline threads.
- `git log origin/main..HEAD`: `T7` to `T21`, ten `fix` commits after review round 1 (on T1, T8, T9, T10, T11, T13, T14, T18, T20, and T21), the T8 re-plan (`c8451143`), the two lesson commits (`c3234316`, `2cdf316c`), and the `plan:` commits for verify, review, the measured total, and the cap raise.
- Local runs at `550e9dc6`: `pnpm prism:check` exit 0 with the always-on line, 8 targeted test files with 219 passing, and `merge-bar.mjs --head 550e9dc6` exit 0.
