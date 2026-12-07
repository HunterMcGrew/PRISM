# Retro — PRISM-682

**Target:** .prism/plans/prism-682/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at ec834993: 0 critical, 4 major, 1 minor, 1 nit; review: review round 2 at 2beac941: 0 critical, 1 major, 2 minor, 1 nit
**Generated:** 2026-12-06
**Graded at:** 592f49ec

## Charter coverage

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | AC-1, AC-2, AC-3 met; AC-4 met on the clauses checked; AC-5 met at 76eb95e2 by verify. The Proposed outcome is not fully met: the round 2 Major (directory values resolve against the leading `cd` target, not a later placed `cd`) is a route back to the session checkout that still passes. It also passes on #679's head, so this PR does not introduce it. | `hook-gate.test.ts` holds both AC case names and `~nobody/x`; the four test files pass 254/0 at 592f49ec; the test diff against e38cbb2f removes 0 lines; doc diff of `hook-runtime.md`; `resolveDir` in `lib/segments.mjs`; plan `## Verification`; PR body Notes | AC-1's "fails on #679's head" half was not re-run in this retro; it rests on T1's `proof fails on main: yes` and challenge round 1's count on 373f96e8. AC-4 was spot-checked (the `~`, `~user`, every-word, and both-readings clauses), not walked claim by claim |
| Were there issues or bottlenecks? | Fit review ran 3 rounds, challenge 2, review 2. Review round 1 found 4 Majors, three of them routes outside the intent's listed shapes, and widened scope by Decision. An approved `intent.md` was edited after approval with no re-approval (02833ca8). | `spec.md` fit review lines; `## Challenge`; `## Review`; Decision "Review round 1 widened the checks"; `git log -- .prism/plans/prism-682/intent.md` | none |
| What improvements could we make? | See Action Items. | this report | none |
| Did we follow the code standards? | Mostly. Open after round 2: a stale `readArgumentsAfterCd` comment (Minor), a slash-only split piece read as root (Minor, over-deny only), and a quadratic `readDirectoryValues` on a very long dash word (nit). | PR body Notes; inline comment on `hook.mjs:2120` | none |
| Did we do anything wrong, or could we have done better? | The intent enumerated bypass shapes rather than stating the class, so review found three more members of the class. T1's proof still says `expect pass 253`, and the head passes 254 after the round 1 fix. The intent edit in 02833ca8 changed an approved file outside the approval flow. | intent Problem list; Decision 5; T1 proof; test run at 592f49ec; 02833ca8 diff | none |
| Are the tests passing? | Locally yes: the four gate test files pass 254/0 at 592f49ec, and verify recorded typecheck, lint, test, build, and spec as pass at 76eb95e2. CI pending on 592f49ec (`prism-check` on ubuntu-latest and windows-latest in progress). | local run; `## Verification`; `gh pr view 691` check rollup | CI result at 592f49ec |

## Fidelity gap

- **Round 2 Major left open.** `cd B && cd src && git -C ../../A checkout -- src/index.ts` and, with B nested in A, `cd B && cd .. && git -C ../.. checkout -- <file>` pass the gate with A's docs unread. The Proposed outcome says a later step that can run in the session checkout by any route other than a placed shell `cd` keeps the cwd reading; here the route is a directory flag read against the wrong base. The PR body lists it and says it needs a follow-up or a reviewed fix commit before merge.
- **Approved intent edited without re-approval.** 02833ca8 (`plan: Write the intent's section citations in plain words`) rewrote two `§` citations in `intent.md` after 5d7702d2 approved it. The change is wording only and moves no requirement, but `workflow.md` (Approval) says any other edit to an approved file is approved again, and nothing recorded that. The commit was not made by this run's stage agents.
- **`~-` and `~+` are covered by code, not by a test or the doc.** Challenge round 2 raised them. `resolveDir` returns null for any value starting `~` other than `~` and `~/`, so `git -C ~-` keeps the cwd reading, but no test command pins it and the doc names only `~user`.

## Action Items

- Fix the placed-`cd` base: track `here` from the leading `cd` target through each placed `cd`, pass it to `checkStepCanReachCwd`, add the two commands to the return-to-A case, and say "the directory the step runs in" in the five doc copies. Fold in before merge as a reviewed fix commit, or a follow-up PR off `main` per `followup-scope.md` — proposed owner: prism-implement → PRISM-682, T1 fix
- Make an edit to an approved chain file visible: a check (commit gate or `prism:check`) that flags a commit changing an approved `intent.md`, `design.md`, or `plan.md` body after its approving commit without a fresh approval, with the plain-ruling exemption `workflow.md` names — proposed owner: prism-architect → ticket proposal via Nora

## Lessons exits

none — no lesson is older than 90 days (the oldest dated entries are 2026-09-07, exactly 90 days), no lesson's rule moved into a file this run's verdicts name, and no two entries duplicate each other.

## Review-miss classes

`reconcile.mjs --classes`: "No open class has 3 or more rows." No open class.

## Citations

### Plan evidence

- `plan.md` Goal, T1 (proof `expect pass 253`), `## Challenge` rounds 1 and 2, `## Decisions` 1 to 5, `## Verification` (head 76eb95e2), `## Review` rounds 1 and 2
- `intent.md` AC-1 to AC-5, Proposed outcome, Problem list
- `spec.md` fit review rounds 1 to 3

### Execution record

- Commits e38cbb2f..592f49ec: a8f22ba8 (T1), ffe46eeb (T1 fix after round 1), 02833ca8 (intent wording edit after approval)
- PR #691: draft, base `huntermcgrew/prism-671-write-gate-resolves-docs-in-target-worktree`, head 592f49ec; body Notes list the open Major, two Minors, and a nit; one inline agent comment on `scripts/ai-skills/hooks/hook.mjs:2120`; one COMMENTED review; no issue comments
- CI: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` in progress on 592f49ec
