# Retro — prism-595

**Target:** .prism/plans/prism-595/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 70919406: 0 critical, 1 major, 1 minor, 0 nit; review: review round 2 at cd26b152: 0 critical, 1 major, 0 minor, 0 nit
**Generated:** 2026-11-29
**Graded at:** 66ba1d4a

## Charter coverage

Verify ran at `afc491e2` and passed. Review round 2 at `cd26b152` is the last recorded round and read one Major. Commit `afc491e2` (a doc correction) landed after it, so no review round grades the current head, and `merge-bar.mjs --head 66ba1d4a` exits 1 on that. The `66ba1d4a` commit touches only the plan folder. The PR has no human comments, reviews, or inline threads.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one narrowing of an intent Decision. All ten acceptance criteria have a matching test or doc passage: AC-1 to AC-6 and AC-8 in `commit-gate-test-guard.test.ts`, `commit-gate-size.test.ts`, and `commit-gate-checks.test.ts`; AC-7 in the pattern-equality test; AC-9 in the `hook-runtime.md` Commit gate paragraph and the `checks.mjs` and `test-guard.mjs` comments, which I read against `checks.mjs` and found verified; AC-10 through the green ubuntu `PRISM Check` job. | intent.md AC-1 to AC-10, `git diff origin/main...HEAD`, the three test files, `size.mjs origin/main` (`small`), `gh pr view 596` | I did not re-run AC-1's case on `main` and took its failure there from the intent's recorded repro. I did not run `pnpm prism:check` locally and rely on the CI job and the verify row for it. |
| 2. Were there issues or bottlenecks? | Yes, two. Review round 1 read a Major and round 2 read another. The build answered round 1 in `bb609de5` (read a plan as open when the remote-ref probe fails) and round 2 in `afc491e2` (what a git older than 2.43 loses). | plan `## Review`, commit log `origin/main..HEAD`, PR body | The plan keeps one line per round, so I read the findings' content only from the fix commit subjects and the PR body. |
| 3. What improvements could we make? | Two action items below. | PR body follow-up R1, `.prism/lessons.md` | none |
| 4. Did we follow the code standards? | Yes. The ticket stayed `small` (`size.mjs` reads `small` at the head), each behavior has a paired open-plan control, and the pattern copy has a test holding it equal to the lint's. One cosmetic lapse: the `checks.mjs` header comment has an unwrapped line where the sentence was edited. No formatter is configured. | `size.mjs`, test names, verify `format: n/a`, `checks.mjs` lines 14 to 26 | none |
| 5. Did we do anything wrong or could we have done better? | One thing. The intent's third Decision gives "a repo with no remote" as the reason to read HEAD, but the code tests for a missing `refs/remotes/origin/<defaultBranch>`, which a repo with a remote can also lack. A local `git update-ref -d` of that ref plus a Closed line in the branch's own plan switches the plan checks off, which the intent's Security surface says an agent can't do. I read this from `readDefaultBranchCopy` and `lacksRef` and did not run it. | intent.md Decisions and Security surface, `checks.mjs` `readDefaultBranchCopy`, `lacksRef`, PR body follow-up R1 | I did not reproduce it in a scratch repo. |
| 6. Are the tests passing? | Locally yes: the three commit-gate test files at `66ba1d4a` ran 113 tests, 113 pass, 0 fail. CI: `prism-check (ubuntu-latest)` passed. `CI pending on 66ba1d4a` for `prism-check (windows-latest)`, which matters because these tests build repos and compare paths. | plan `## Verification`, `npx tsx --test` on the three files, `gh pr view 596` | The Windows leg had not finished when this retro ran. |

## Fidelity gap

- **Decision 3 shipped narrower than the intent wrote it.** The intent said to read HEAD's copy when `origin/<defaultBranch>` is missing. The code reads HEAD only when `git show-ref --exists` exits 2, and treats an unreadable ref, a failed probe, and a ref that predates the plan folder as open. The change is safer than the intent and is covered by tests (`an origin/<defaultBranch> that predates the plan folder` and `an origin/<defaultBranch> ref that can't be read`). The intent was approved before the narrowing and has no Decision recording it. The plan's `## Decisions` now does, and `hook-runtime.md` states the shipped rule.
- **Mirror and install-template edits go beyond AC-9's named files.** AC-9 names `hook-runtime.md`, `checks.mjs`, and `test-guard.mjs`. The diff also carries the `.claude`, `.codex`, and `.cursor` mirrors and the install template, which the PR body discloses. The install template was hand-edited and omits the sentences that name `plan-retro-line.ts` and `checks.mjs`, which a consumer repo lacks.
- **`plan-retro-line.ts` gained an `export`.** The intent names the file for AC-7's comparison, so this follows from the outcome.

## Action Items

- Make the HEAD fallback key on the remote and not on the ref: read HEAD only when `git remote get-url origin` fails, so a repo that has a remote never reads closure from the branch (PR body follow-up R1) — proposed owner: Clove → a follow-up PR off `main` with no new ticket, per `.prism/rules/followup-scope.md` (same file, same thread, one focused PR)
- Align `.claude/rules/workflow.md`'s "A stage runs at most 3 rounds" with review's two-round cap in `REVIEW.md` and `record.mjs`, and say what a Major left after round 2 does to the merge bar. The same gap cost the merge bar on PRISM-585, and I found no open issue for it among the 15 most recent — proposed owner: Clove → ticket proposal via Nora (a rule edit can't ride this PR, per `.prism/rules/followup-scope.md`)

## Promotion cautions

- **Decision 3's reason is wider than its test.** See charter question 5. The promoted text in `hook-runtime.md` says "when `git show-ref --exists` reports that ref missing" and never claims there is no remote, so the doc is accurate. The Decision's own reason sentence (a repo with no remote) is what the record refutes. Verdict is `promoted to .prism/architect/_toolkit/hook-runtime.md`, with this caution and action item 1 recording the gap.

## Lesson candidates

Proposed, not appended.

- Revise "Review allows two recorded rounds, so a fix after round 2 forfeits the merge bar" in `.prism/lessons.md`. Its second incident came a day later: round 2 read a Major, the build fixed it, and the merge bar failed. The entry covers Minors after a clean round 2 only. Add that a Major left after round 2 is a choice between an unfixed Major listed in the PR body and a fix that hands the merge to the person, and that this ticket chose the fix and said so in the PR body. A second incident is the promotion trigger in `lesson-promotion.md`, so the rule edit in action item 2 is the durable home.
- When an intent Decision gives a reason for a fallback, check that the code's trigger condition matches the reason's. Here the reason was "no remote" and the trigger was "no remote-tracking ref".

## Lessons exits

none. Two entries are older than 90 days (2026-07-22 and 2026-08-02), and neither exits, the same call the PRISM-585 retro made a day earlier. "AC evidence commands are code" is cited by `.prism/plans/prism-565/plan.md`, which I confirmed by search. I took the other entry's reference from that retro and did not re-check it: "A control arm that receives an always-on instruction doing the same job is not a control" was cited by `.prism/rules/writing-voice.md` until the 2026-11-28 cut, inside the window. No verdict names a file that now holds a lesson's rule, and there are no duplicates to merge.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended. No open class.

## Citations

### Plan evidence

- `.prism/plans/prism-595/intent.md`: Problem, Proposed outcome, Approach, Security surface, AC-1 to AC-10, the five OPEN Decisions.
- `.prism/plans/prism-595/plan.md`: `## Verification`, `## Review` lines for rounds 1 and 2, `## Decisions` written at close.

### Execution record

- Commits `origin/main..HEAD`: `9cbf2099` (the fix), `0e5bd632` (mirrors), `bb609de5` (remote-ref probe), `afc491e2` (older-git doc), and plan-only commits.
- Review: round 1 at `70919406` (1 Major, 1 Minor), round 2 at `cd26b152` (1 Major). No round at `afc491e2` or later.
- PR #596: open and draft, head `66ba1d4a`, no issue comments, reviews, or inline threads. CI: ubuntu passed, Windows in progress.
- `merge-bar.mjs .prism/plans/prism-595/plan.md --head 66ba1d4a` before the close: last review line not a bare `clean`, `Retro:` empty, and `afc491e2` changed files after the reviewed sha.
- Local re-run at `66ba1d4a`: `npx tsx --test` over `commit-gate-checks.test.ts`, `commit-gate-size.test.ts`, and `commit-gate-test-guard.test.ts`, 113 of 113 pass.
