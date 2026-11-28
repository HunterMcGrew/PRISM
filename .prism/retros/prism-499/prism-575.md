# Retro — PRISM-575

**Target:** `.prism/plans/prism-575/plan.md` and `spec.md`
**Grain:** per-pr
**Trigger:** challenge: round 3
**Generated:** 2026-11-28
**Graded at:** `5f85ba05`, the head of PR #577, which squash-merged into `main` as `05ca4cfe` at 5:37 PM Central on 2026-11-28. The retro runs after the merge, on the follow-up branch `huntermcgrew/prism-575-followup-retro`, because it was skipped before merge.

## Charter coverage

This run reached every source `.ai-skills/config.json#retroEvidence` declares: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. No source reads `not configured for this team` or `unreachable this run`. All six questions are answered.

`retro-trigger.mjs` exited 0 with one reason, `challenge: round 3`. Both review lines read a bare `clean`, and no task carries an `amended` line.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, AC-1 to AC-9 are met, graded by this run against the tree at `05ca4cfe`. `prism-plan`'s Approve section maps each exit-1 name to one action, with the no-checkout `files` case as `blocked` and the unclearable `challenge` cases on the major-finding route (AC-1). `affected systems` goes through Scope changes and a fresh-context `prism-spec` amendment, with no planner waiver (AC-2). `plan-auto-approve.test.ts` holds the exact-path, glob-only, and case-mismatch cases (AC-3). `prism-spec` lists a stop-path file as its exact path only when the approved intent calls for it (AC-4). `prism-implement` states the three post-intent branches, and `prism-architect`'s Dispatched bullet asks both questions (AC-5). `workflow.md` Advancing names the `don't proceed` stop, and Approval sends `plan.md` to the person only when a failure needs them (AC-6). `REVIEW.md` keeps three person pauses and routes an outside-the-plan file through Scope changes (AC-7). `approve.mjs` and `approve-guard.mjs` have no diff between `396e7465` and `05ca4cfe` (AC-8). `plan-chain-scripts.md` and the `auto-approve.mjs` JSDoc describe the exemption, and `pnpm prism:check` passed in verify and on CI (AC-9). | `intent.md` Acceptance criteria, the merged source, `git diff 396e7465 05ca4cfe`, `## Verification` | none |
| Were there issues or bottlenecks? | One. The plan challenge took 3 rounds. Round 1 blocked 4: T7's three edits measured over the 975-word cap, T3 sent a blocking confirm round to fix-and-rerun, the T3 to T6 proofs passed on `main`, and AC-8 had no proof. Round 2 blocked 1: T6's third branch, an AC-changing default, had no home or build rule on a folder plan, because the intent and spec Requirement 13 said "never built silently" without saying built or held. Round 3 resolved it, aligning one phrase between T6 and T9. | `## Challenge`, `plan.md` `## Decisions` | none |
| What improvements could we make? | Make the merge bar require a filled `Retro:` line, and keep approval words out of task proofs (see Action Items). | `merge-bar.mjs`, `## Verification` task-proofs row | none |
| Did we follow the code standards? | Yes. Verify passed at `4c10fc99` against base `396e7465`: typecheck, lint, test, build, spec, and all 11 task proofs, with format `n/a: not configured`. Review round 1 at `b209e9db` was clean with two Minors in `prism-plan`, both fixed in `185a075f`. Round 2 at `185a075f` was clean with no findings. `merge-bar.mjs --head 5f85ba05` exits 0. | `## Verification`, `## Review`, PR #577 body, `merge-bar.mjs` | The plan holds one line per round, so the Minors were read from the #577 body. |
| Did we do anything wrong, or could we have done better? | Two things. The PR merged with an empty `Retro:` line, so this close step runs after the merge. Two task proofs, T10 and T11, were written with words the approve guard denies in a shell command, so verify ran respelled versions. | `plan.md` at `05ca4cfe`, `## Verification` task-proofs row | none |
| Are the tests passing? | Yes. Verify ran the full suite at `4c10fc99` with 3,162 passing and 0 failing. `prism-check` passed on ubuntu and windows at `5f85ba05`, the merged head. | `## Verification`, `gh pr view 577 --json statusCheckRollup` | none |

## Fidelity gap

- **Every requirement shipped, and scope moved only through recorded Decisions.** Each of the spec's eight Decisions and the plan's two carries a `prism-architect` verdict where one was needed, and the PR body lists all of them as scope changes.
- **The retro ran after the merge, not before.** The goal in `workflow.md` Advancing is a PR "reviewed and retro'd" before the run ends, and `branch-plan.md` puts the close on the final PR branch so promotions ride that PR. PR #577 merged with `Retro:` empty. Nothing caught it: `merge-bar.mjs` checks only the review line and the commits after it, and `pnpm prism:retro-line` fires only on a plan that already carries `> Closed:`. The cost here is one follow-up PR for close bookkeeping, the case `branch-plan.md` § Before Closing exists to avoid.
- **Challenge round 2's blocker traced back to the intent.** The intent said an AC-changing default is "never built silently" without saying whether it is built or held, and spec Requirement 13 carried the same wording. The plan stage settled it with an architect verdict (plan Decision "An AC-changing default is built in the open and held at the merge bar"). The Decision held up: no review finding or CI result contradicts it.
- **T10's and T11's proofs could not run as written.** T10 greps for a phrase holding the approval word, and T11 names the two approval scripts by path. The approve guard denies both, as `.prism/lessons.md` § The approve guard and the write gate read a Bash command's whole text predicts. Verify ran T10 as a narrower pattern and T11 with `appr*` globs. This run confirmed AC-8's diff is empty, so the respelling lost no coverage.
- **Observation, no action item: PRISM-572's carried Minor is closed.** `workflow.md` Advancing again names the `don't proceed` stop, as the PRISM-572 retro's first action item asked.
- **Observation, no action item: T1 declared its fixture change up front.** T1's `behavior change:` line names the `dependency-file` fixture move before any build ran, so no `needs-replan` followed. That is the practice the PRISM-572 retro's second action item proposes for the plan stage.

## Action Items

- **Make the merge bar refuse a folder plan whose `Retro:` line is empty.** `merge-bar.mjs` reads `## PR Readiness` and prints a reason when its last `Retro:` line is empty or absent. `git-conventions.md` § Who merges names the line as part of the bar. Done when a test shows the script exits 1 on an empty `Retro:` line and 0 once it holds a path or `none — no trigger`. Traces to PR #577 merging with `Retro:` empty, and to this follow-up branch. — proposed owner: implementation, via a ticket proposal through Nora, under `.prism/rules/followup-scope.md`'s scope-fit gate (one fix to one script and its rule line, traceable to this merge, with the done condition above)
- **Keep approval words out of task proofs.** The plan stage writes a proof that names an approval script by glob, and greps for a phrase without the approval word, so the proof runs as written. Done when `prism-plan` says so in its task guidance, or the epic retro rejects it with a reason. Traces to T10's and T11's respelled proofs in `## Verification`. — proposed owner: the epic prism-499 retro, which weighs it beside the PRISM-565 and PRISM-572 proof items → ticket proposal via Nora

## Lessons exits

The 90-day window opens 2026-08-30.

**Promoted (1).** "A guard-line parser should accept or reject the list-bullet spelling, as readChallengeRounds does; a silent skip turns the guard off." was deleted. Its rule already lives in `.prism/architect/_toolkit/plan-chain-scripts.md`, which this run's verdicts name: the Auto-approval section says a round line may open with a leading `- ` and why, and the Tasks and subjects section says `parseParts` accepts it and throws on other decoration, "because a skipped Part line would quietly turn the stack off." The entry was also a bare heading with no `**Why:**` or `**How to apply:**`. The PRISM-572 retro kept it, reading "a file a verdict names" as the verdict's new text. This run reads the exit as written: the rule lives in a named file.

**Expired (0).** Three entries are dated before 2026-08-30, and each is still cited. "Epic plans are preserved, not deleted" is cited by ADR-0047. "AC evidence commands are code" is cited by `.prism/plans/opus5-port.md` and `.prism/plans/reviewer-scope-bookkeeping.md`. "A control arm that receives an always-on instruction" is cited by `.prism/rules/writing-voice.md` and `.prism/plans/writing-voice-port.md`.

**Merged (0).** No two entries record the same rule. The two executable-mode entries cross-reference each other and cover the authoring side and the delivery side.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." So there is no open class, no proposal, and no resolve row to append. PR #577 has no human comment, review, or inline thread.

## Citations

### Plan evidence

- `plan.md` `## Decisions`: 2 entries, verdicts this run (1 `promoted`, 1 `no promotion needed`). `spec.md` `## Decisions`: 8 entries (5 `promoted`, 3 `no promotion needed`). No Decision was refuted, so there are no promotion cautions. The watch item ("revisit only if a stop path slips through") stays open: no stop path slipped through in this ticket.
- `plan.md` `## Challenge`: round 1 `blocking 4`, round 2 `blocking 1`, round 3 `resolved 1`. `## Review`: two `clean` lines. `## Verification`: verdict `done` at `4c10fc99`.
- `intent.md` Proposed outcome and AC-1 to AC-9. `spec.md` Requirements 10, 12, 13, and 15.

### Execution record

- PR #577: merged 2026-11-28 as `05ca4cfe`, head `5f85ba05`, `prism-check` green on ubuntu and windows, with no comments, reviews, or inline threads. The body lists the review Minors, the scope changes, and the child-16 open items.
- `git log` of the PR: `plan:` commits for intent, spec, plan, three challenge rounds, and the auto-approval; `T1` to `T11`; one `T3 fix` (`185a075f`) after review round 1; and `plan:` commits for verify and both review records.
- Local runs: `retro-trigger.mjs` exit 0, `merge-bar.mjs --head 5f85ba05` exit 0, `reconcile.mjs --classes` with no open class, and the AC-8 diff with no output. `merge-bar.mjs` holds no `Retro` reference, and `.ai-skills/config.json` sets `features.mainSessionMayMerge: true`.
