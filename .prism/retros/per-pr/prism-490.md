# Retro — prism-490

**Target:** .prism/plans/prism-490/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 1 at df0a43f3 (part 2 of 2): 0 critical, 3 major, 5 minor, 2 nit; review: review round 2 at 781816ca (part 2 of 2): 0 critical, 1 major, 3 minor, 3 nit; amended: T15; amended: T16; amended: T17
**Generated:** 2026-12-01
**Graded at:** 1baa565b (the local head of part 2; it adds only plan-folder records over `07f62de7`, the head `## Verification` ran against)

## Charter coverage

The ticket ships as two PRs. Part 1 is #622 (merged, squash `6b94e702`, reviewed clean in two rounds). Part 2 is the branch `huntermcgrew/prism-490-atlas-commands-and-consumer-onboarding-part-2`, 30 commits past `6b94e702` and not yet pushed, so it has no PR, no check run, and no issue comment, review object, or inline thread to read. `retroEvidence` in `.ai-skills/config.json` configures GitHub Actions CI, `gh`, and `pnpm run prism:test`, and `gh` was reachable this run. Review evidence is the plan's `## Review` counts only, because the plan holds no finding text. Three facts below come from the session that ran the work and are not in the plan record: the first builder running out of context mid-T12, the two reproduced bugs, and the gate friction.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one criterion waiting on a person and one divergence the plan did not record. AC-1 to AC-8 shipped in part 1. AC-10 holds by reading the skill body: it names no TypeScript function as a step, asks for commands (step 7 of "Survey, then ask"), and writes the config before generating rules ("Confirm, write, generate" steps 2 and 3). AC-12's first clause holds: the old "Neither `writeOnboardingConfig` nor `prism init` writes `commands`" sentence is gone from `rule-generation.md`. AC-11's Given no longer matches its test, which is the plan's OPEN Decision. AC-13 holds at `07f62de7` per the Verification record. The divergence: the skill's step list (`project-name` to `build-verify`) and `ONBOARDING_STEPS` still order `rule-generation` and `anchor-substitution` before `config-write`, while the flow writes the config first. A Mode-section clause covers the one resume case. | `plan.md` (Decisions, Verification, Review); `intent.md` AC-1 to AC-13; `git diff 6b94e702..1baa565b`; `.ai-skills/skills/prism-onboard/shared.md`; `scripts/ai-skills/lib/onboarding-state.ts`; `.prism/architect/_toolkit/rule-generation.md` | AC-9 and AC-11 tests read by file size and commit subject only, not re-run; AC-12's `_toolkit/onboarding.md`, `install-layout.md`, and `docs/adopt-prism.md` clauses not re-grepped; AC-11 not gradeable as written |
| 2. Were there issues or bottlenecks? | Yes. Challenge ran three rounds: 5 blocking items in round 1 and 2 in round 2, nearly all proofs that exit 0 on the pre-change tree or cannot fail when half the claim is dropped. The first builder ran out of context mid-T12 and a fresh one finished it. Part 2 review read 3 Majors in round 1 and 1 Major in round 2. Round 1 found two bugs the session reproduced: an answers file whose `commands` was null wiped the block, and an unknown language crashed `generate-rules`. `9311d722` fixed both. Round-2 fixes (`2bc88343` to `71e56e81`, seven commits) landed after the two-round cap and were not re-reviewed, though verify passed on them at `07f62de7`. Four out-of-scope defects became issues #619, #620, #621, and #623. | `plan.md` Challenge rounds 1 to 3, T15 to T17 `amended` lines, Review lines; `git log 6b94e702..HEAD`; session account | The first builder's context loss has no commit or plan entry to cite. Round 1 and round 2 finding text is not in the plan |
| 3. What improvements could we make? | Two action items below and one lesson appended. | the divergence in row 1; the OPEN Decision | none |
| 4. Did we follow the code standards? | Mostly. Task and fix commits use `T<n>:` and `T<n> fix:`, review fixes are separate commits, and the plan records two scope additions as Decisions (`docs/getting-started.md` and `docs/personas.md`, both unlisted user docs fixed in review-fix commits). The gap is that review round 2's fixes shipped uncapped and unreviewed, so the merge bar cannot pass on this head. | `git log 6b94e702..HEAD`; `plan.md` Decisions and Review | Per-finding standards violations not readable without the review report |
| 5. Did we do anything wrong or could we have done better? | Yes, in two places. The step-order divergence in row 1 was fixed by a skill clause instead of the list, so two sources now disagree about the order. And the same class that challenge flagged as blocking in seven plan proofs (T2, T3, T4, T5, T7, T10, T11) reached T15: its old guard (`grep -q 'commands\.'`) passed on `main` because part 1 had already added that text, and only a later amendment fixed it. | `scripts/ai-skills/lib/onboarding-state.ts` (`ONBOARDING_STEPS` changed only in a comment this branch); the skill's Mode item 1; T15 `amended` line | Whether a test pins the `ONBOARDING_STEPS` order was not checked |
| 6. Are the tests passing? | Yes at `07f62de7`, from local verify only. `## Verification` records pass for typecheck, test, lint, build, and spec, and format is not configured. No CI run exists for part 2, because the branch is not pushed. Part 1's PR passed before merge. | `plan.md` Verification; `gh pr list --search PRISM-490` | CI for part 2 unanswered: no PR, so no check rollup. This skill never starts the watcher |

1 of 6 charter questions (the CI half of question 6) is unanswered, and questions 4 and 5 are answered without per-finding text.

## Fidelity gap

- **The persisted step order contradicts the flow.** The intent's Write order verdict puts the config write before rule generation, and the skill does that. `ONBOARDING_STEPS` and the step list the skill prints still put `rule-generation` before `config-write`, and a review fix (`ea544163`) added a Mode clause telling a resume to run the write first. The shipped behavior is correct for that case, and the two orders still disagree, so the next change to either one has to know about the other.
- **AC-11's Given does not match its test.** Recorded as the OPEN Decision, with a default path. The criterion waits on Hunter.
- **Two scope additions the plan did not start with**, both recorded as Decisions and listed for Hunter's veto: the new onboarding order in `docs/getting-started.md` and in `docs/personas.md`.
- **Otherwise none.** Every outcome line of the intent has a shipped counterpart, and part 1's text claims only what part 1 shipped.

## Action Items

- Reorder `ONBOARDING_STEPS` so `config-write` precedes `rule-generation`, update the skill's printed step list to match, and drop the Mode clause that works around the old order — proposed owner: implement → ticket proposal via Nora. Check first whether a test pins the order, and whether a state file written before the change resumes correctly after it.
- Accept or reject the AC-11 adjustment ("Given a fresh consumer repo whose package.json depends on next, with commands.test confirmed at the commands question") — proposed owner: Hunter. The entry stays OPEN until then.

Observation only: the write gate checked routed docs against both the session's worktree (`prism-606`) and the target (`prism-490`), so agents read the same docs in each. `hook-runtime.md` describes this ("A path is judged against its own repo root as well as the session's"), and the `prism-606` copy of that doc predates the worktree union, so a session in an older worktree is sent to a stale copy. No change proposed.

## Promotion cautions

None. No Decision's stated rationale is contradicted by a Debugged Issue, review finding, CI pattern, or unmet criterion.

## Lessons exits

- **Promoted:** none. No lesson's rule now lives in a file a verdict names.
- **Expired:** none. Two entries are older than 90 days. "AC evidence commands are code" (2026-07-22) is cited by `.prism/plans/prism-565/plan.md`. For "A control arm that receives an always-on instruction doing the same job is not a control" (2026-08-02), I found mentions only in `.prism/plans/context-delivery-mechanism.md`, the plan it came from, and `.prism/audits/2026-08-02-always-on-rule-audit.md`. The PRISM-599 retro of the same day says `.prism/rules/writing-voice.md` cites it, and a grep for its key phrases found no such mention. I left the entry in place because moving it is not reversible, and the two findings disagree. It is the one candidate for expiry.
- **Merged:** none.

One lesson was appended to `.prism/lessons.md` ("When a flow's step order changes in a skill, the persisted resume step list changes with it"), because the divergence fit no heuristic in this skill.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended.

## Citations

### Plan evidence

- `.prism/plans/prism-490/intent.md`: Proposed outcome, Approach and the architect's Write order verdict, AC-1 to AC-13.
- `.prism/plans/prism-490/plan.md`: Part lines, T15 to T17 `amended` lines, Challenge rounds 1 to 3, seventeen Decisions, Verification at `07f62de7`, four Review lines.
- Adjacent, not refuting: issue #621 (the proposal misses `--apply` and indirect `lint:fix` writers) sits beside the Decision "A `lint` or `format` script that writes files is never proposed". The Decision's rationale, that the push gate must never rewrite files, still holds, and #621 widens its skip list.

### Execution record

- Part 1, #622: squash `6b94e702`, review rounds 1 and 2 clean.
- Part 2: T9 to T17 at `86aa6286`, `dca38a22`, `36fba36f`, `59e2409c`, `23151cbe`, `a34ef8a0`, `cd9e52a3`, `7d8eef2a`; round 1 at `df0a43f3`, fixes `9311d722`, `23f7277a`, `dcecf379`, `61bc1e02`, `a255f8f9`, `49829e98`; round 2 at `781816ca`, fixes `2bc88343`, `141beddc`, `ea544163`, `a3532450`, `4b0d996a`, `d90b1077`, `71e56e81`; verify at `07f62de7`.
- `git diff 6b94e702..HEAD --stat`: 64 files changed, 1363 insertions, 245 deletions, which counts the generated platform copies.
- Filed from this ticket's work: #619, #620, #621, #623. Follow-ups named by the Decisions: #607 (non-JavaScript stacks), #608 (backfill older configs).
