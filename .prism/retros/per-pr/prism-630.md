# Retro — prism-630

**Target:** .prism/plans/prism-630/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; review: review round 1 at 89d0d2f9 (part 1 of 3): 0 critical, 1 major, 5 minor, 3 nit; review: review round 2 at 0619f8aa (part 1 of 3): 0 critical, 1 major, 0 minor, 2 nit; review: review round 1 at e4e665c7 (part 2 of 3): 0 critical, 7 major, 19 minor, 11 nit; review: review round 2 at 320c2f1b (part 2 of 3): 0 critical, 2 major, 4 minor, 3 nit; review: review round 1 at 57753c65 (part 3 of 3): 0 critical, 2 major, 6 minor, 7 nit; amended: T12; amended: T15
**Generated:** 2026-12-06
**Graded at:** ac9fa505 (the head of part 3, PR #644; it adds only plan-folder records over `2ec8d7be`, the head `## Verification` ran against, and `22c21abb`, the last docs change)

## Charter coverage

The ticket shipped as three PRs: #632 (part 1, adopt side), #639 (part 2, install record, eject, doctor), and #644 (part 3, user docs, still an open draft). `retroEvidence` in `.ai-skills/config.json` configures GitHub Actions CI, `gh`, and `pnpm run prism:test`, and `gh` was reachable this run. Part 3's PR has no issue comment, review object, or inline thread, so review evidence is the plan's `## Review` counts and the PR body, which lists the round 2 Minors. Parts 1 and 2 were read through their plan Decisions, their merged squash subjects, and the architect and user docs they produced.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one gap the plan records and one criterion still waiting on a person. Every outcome line of the intent has a shipped counterpart. The cut moved the install record from part 1 to part 2 (a recorded Decision). AC-5 to AC-10 each have a named test in `eject.test.ts`, `doctor.test.ts`, `adopt.test.ts`, or `cli.test.ts`, which I found by name and did not run. AC-10 holds by its second branch: the spec records the 126 as npm's behavior on npm 12.2.3, and the docs name `npx --package <tgz> prism`. The gap is the intent's outcome "eject on a fresh adopt returns the repo to its pre-adopt state". It holds for the fixture and does not hold for a host file at a shipped skill or agent ID, or for a `.prism/` file adopt backed up (Fidelity gap). AC-11 has human evidence, so it waits on Hunter's walk. I read the "Ejecting PRISM" section of `docs/adopt-prism.md` against the architect doc's eject paragraph, which earlier rounds verified against source, and found no divergence. | `intent.md` AC-1 to AC-11; `plan.md` Decisions, Review; `spec.md` item 6 note; test names in `scripts/ai-skills/*.test.ts`; `docs/adopt-prism.md` lines 228-258 | AC-1 to AC-4 not individually re-graded: grading rests on the merged review rounds and the passing `test` row. I ran no test |
| 2. Were there issues or bottlenecks? | Yes. Challenge ran four rounds: 6 blocking in round 1 (a proof that could not fail, an unscoped dropped-host sweep, a record with no `created` flag), 1 in round 2 (a `T8 -> T10 -> T8` cycle), 2 in round 3 (a task that restated code already on `main`, and a dry-run fix owned by the wrong file), and 2 resolved in round 4. Part 2's review was the heaviest: 7 Majors in round 1 and 2 in round 2. The section-sign citation failure reached an approved intent and needed a chat re-approval. Parts 1 and 2 each took fixes after their last review round (see row 5). | `plan.md` Challenge, Review, Decisions | Per-finding text for parts 1 and 2 is not on any PR surface I could read |
| 3. What improvements could we make? | Two action items below, plus the follow-up issues in the close report. | the rows above | none |
| 4. Did we follow the code standards? | Yes. Task commits use `T15:` and `T15 fix:`, plan-only commits use `plan:`, and each review fix is its own commit. Part 3 changes no file outside `docs/`, `README.md`, and the plan folder (`git diff 881ee09b..HEAD --stat`). Three scope changes are recorded as Decisions and listed in the PR body for Hunter's veto. | `git log 881ee09b..HEAD`; `plan.md` Decisions; PR #644 body | Per-finding standards violations for parts 1 and 2 not readable |
| 5. Did we do anything wrong or could we have done better? | Yes, in three places. First, parts 1 and 2 each merged with a Major fixed after the last review round and never re-reviewed: part 1's `consumer cleanup` fix, and part 2's disowned-`AGENTS.md` deletion with no `.bak` and its stale `replaced` entry. Both were data-loss shapes. Second, part 1 scoped what the consumer prune may remove to `prism-*` IDs, but never scoped what `generatePlatformSkills` may write, so a host file at a shipped skill or agent ID is overwritten with no `.bak` and no record entry, and eject then deletes it. No review round of parts 1 and 2 raised it, and the record shows it first in part 3's docs verification, which reproduced it on six paths. Third, the fixture behind AC-2 and AC-4 had its own skills and no ID collision, so those criteria pass while the unsafe case exists. | `plan.md` Decisions (last three), Review; PR #644 Notes | Whether the smoke repo from #630 held an ID collision is not recorded |
| 6. Are the tests passing? | Yes at `2ec8d7be`, from local verify: typecheck, test, lint, build, and spec pass, and format is not configured. CI is `CI pending on ac9fa505`: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` were both pending when I read them, and the session's watcher owns the result. I did not read CI for parts 1 and 2, which merged. | `plan.md` Verification; `gh pr checks 644` | CI for the part 3 head unanswered. This skill never starts the watcher |

1 of 6 charter questions (the CI half of question 6) is unanswered, and question 1 notes AC-1 to AC-4 were not individually re-graded.

## Fidelity gap

- **Eject's round trip is narrower than the intent's outcome.** The intent promises a pre-adopt state after eject. Three cases break it even with a record: a host file at a shipped skill or agent ID is overwritten and then deleted, a `.prism/` file adopt backed up is removed while its `.bak` goes unnamed, and `.bak` files under `.prism/` are copied into every platform dir, which pushed a host's platform backup to `.bak.bak` and restored the wrong bytes. The part 3 Decision records this and the docs name the cases. The code fixes are not made.
- **One architect doc claim reads broader than the code.** `consumer-sync-flow.md` (The install record) says the record lists "each pre-existing file a write replaced with the `.bak` that holds it". `adopt.ts` and `update.ts` add a `replaced` entry only for platform-copy, hook runtime, and `paths.json` backups, and the user docs say so. I read the source for where `replaced` is written and did not run a case.
- **The cut moved.** The intent's stack put the install record in part 1. It landed in part 2, as a Decision with architect approval, and PRISM-627's adopt doc fixes joined part 3 on Hunter's word.
- **Otherwise none.** Part 3's text claims only what the code does, after round 1's two Majors were corrected.

## Action Items

- Close the three eject code gaps: back up and record a host file before a shipped skill or agent ID overwrites it, name and restore a `.prism/` file adopt backed up, and keep `.bak` files out of the platform-copy walk — proposed owner: implement → ticket proposal via Nora. The done condition is a fixture with a host file at a shipped ID and a `.prism/` backup that adopt-then-eject returns to its pre-adopt bytes, and the docs' two exception sentences removed in the same change.
- Correct the install-record sentence in `consumer-sync-flow.md` to the `replaced` scope above, and add a manifest route from `eject.ts` and `install-record.ts` to that doc — proposed owner: implement → follow-up PR off `main` per `followup-scope.md`, no new ticket.

## Promotion cautions

None. One Decision is narrower than it reads: "AC-2's clean round trip still holds, because an adopt followed by an eject always has a record" (T12 fix) is true of AC-2's fixture, and the part 3 Decision records the exceptions. The verdict promotes the Unattributed behavior it describes and not that sentence.

## Lessons exits

- **Promoted:** none. No lesson's rule now lives in a file a verdict names.
- **Expired:** none. The oldest entries are dated 2026-09-07, exactly 90 days ago and not older.
- **Merged:** none.

Two edits to `.prism/lessons.md`: a third incident added to "Check plan citations after writing plan text, before landing it" (PRISM-630's intent and spec both carried section signs), and one new entry, "When a fix scopes a removal path, scope the matching write path", because the divergence in row 5 fit no heuristic here.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No resolve row was appended, and `.prism/metrics/review-misses.jsonl` does not exist.

## Citations

### Plan evidence

- `.prism/plans/prism-630/intent.md`: Problem items 1-7, Proposed outcome, AC-1 to AC-11.
- `.prism/plans/prism-630/plan.md`: Part lines, T12 and T15 `amended` lines, Challenge rounds 1 to 4, 28 Decisions, Verification at `2ec8d7be`, six Review lines.
- `.prism/plans/prism-630/spec.md`: the item 6 note on npm 12.2.3.

### Execution record

- Part 1, #632 (merged 2026-12-06 16:59 UTC), part 2, #639 (merged 2026-12-06 19:28 UTC), part 3, #644 (open draft).
- Part 3 commits: `cf8e9d8d` (T15), `22c21abb` (T15 fix, both round 1 Majors), `6e78f4eb`, `2ec8d7be`, `ac9fa505` (plan records). Round 1 at `57753c65`, round 2 clean at `6e78f4eb`, verify at `2ec8d7be`.
- `git diff 881ee09b..HEAD --stat`: 10 files changed, 223 insertions, 110 deletions, all under `docs/`, `README.md`, and `.prism/plans/prism-630/`.
- Open issues touching this work: #630 (the ticket), #627 (consumer-facing text overstating adopt and eject; its adopt doc items moved into part 3), #615 and #525 (not read: they may now be resolved by parts 2 and 3).

### Per-ticket fidelity

- AC-1 to AC-4: no divergence read; not re-graded beyond the passing `test` row.
- AC-5 to AC-10: a named test each; AC-10 by its second branch.
- AC-11: waits on Hunter's walk; two gaps the docs name are code gaps and not doc gaps.
