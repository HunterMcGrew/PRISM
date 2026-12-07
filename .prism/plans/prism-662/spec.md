---
title: Review grades criteria from evidence.md, and the PR body opens with it
ticket: https://github.com/HunterMcGrew/PRISM/issues/662
stage: spec
status: draft
epic: epic-prism-650
child: B4
---

## Requirements

1. The Grading a criterion section of `.prism/review/intent-scope.md` grades from `evidence.md` only when the plan folder holds that file. A folder without it was verified before B3 and is graded exactly as today. (B4 row: "a folder without the file graded the old way"; epic requirement 13)
2. With `evidence.md` present, a machine criterion is met only when its row reads `pass` and its artifact is not `none`. A `fail`, `weak`, or `missing` row grades unmet, and the grade quotes the row's result and note. The review never re-runs the criterion's procedure or reads the code to change a grade the row sets. (B4 row: "met only on `pass`"; epic requirement 7; B2b's grading rule)
3. A machine criterion with no row in `evidence.md` grades unmet as missing evidence. A row whose criterion ID matches no current criterion is ignored. (Epic requirement 7, "missing")
4. A legacy row with kind `none` is graded on its `pass` or `fail` like any other row. (The epic's Legacy lines bullet; epic requirement 13)
5. A row with kind `invalid` grades the criterion ungradeable as a criterion defect, routed to the criterion's owner under the rule the pass file already states. (B2b's grading rule)
6. The review never decides `weak` itself. It reads the result verify recorded, so a `test` file a `preserves behavior: yes` task lists, recorded `pass`, is met. (Hunter's risk-path ruling and the `preserves behavior: yes` exemption from `weak`, epic Decisions)
7. The evidence record is stale when any of these holds: `evidence.md`'s `head:` line differs from the `head:` line under `plan.md`'s `## Verification`, or either is absent; the table can't be read in the format B2b's module header gives; the evidence head names no commit; or `git diff --name-only <evidence head> <reviewed head>` lists a path outside the plan folder. A stale record grades every machine criterion unmet. The reason names the test that failed and says to re-run verify at the reviewed head, because stale proof is fixed by running verify, never by a code change. The Grading a criterion section of `intent-scope.md` is the one place that states this test. The re-verify triggers of requirements 15 and 16 point at it and never restate it, so the three can't drift apart. (B4 row: "a stale file unmet"; epic requirement 7, "stale"; fit review rounds 1 and 2)
8. Every `human` Evidence line stays ungraded, including one on a criterion that also has a machine line. Each goes on the list of criteria awaiting a person as its criterion ID and the Evidence text `humanEvidence` returns for it, which reads both B2a's `(human, capture)` line and a legacy `(human)` line that names no capture artifact. A criterion with both kinds is graded from its machine row and still listed for its human line. (The epic's Human criteria bullet; B2b's `humanEvidence`; fit review round 1)
9. `.prism/templates/pr-description.md` gains an `## Evidence` section as the first heading after the `---` divider. Its placeholder says "Delete this section", so `reconcile.mjs` never requires it. A test in `scripts/ai-skills/review-reconcile.test.ts` proves both: `## Evidence` is the first heading after the divider, and a body without it reports no missing heading. (B4 row; epic requirement 8; the epic's PR body bullet)
10. On a folder-plan branch, `.prism/references/shipping-flow.md` writes the `## Evidence` section in the first body and rewrites it on every body sync. The sync also fires when the push carries a change to `evidence.md`. With `evidence.md`, the section holds a lead line naming the evidence head and, when requirement 7's test fails against the pushed head, the staleness, then `evidence.md`'s table copied as it stands, then the list of criteria awaiting a person. A folder with no `evidence.md` but with `human` Evidence lines, which is any folder verified before B3, gets the awaiting list alone, with no lead line and no table. With neither, the section is deleted. (B4 row: "the shipping-flow sync"; epic requirement 8; fit review round 1)
11. The body sync rewrites `## Evidence` as an agent-owned section and keeps every section a person added, word for word. `.prism/rules/pr-description.md` names `## Evidence` among the agent-owned sections. (Epic requirement 8; Regression surface "PR bodies")
12. The AC lives in the ticket tracker section of `.prism/rules/pr-description.md` narrows to the criteria's words: the body never copies a criterion's text, and `## Evidence` carries IDs, kinds, artifacts, and results. The rule's Structure list and the template's opening notes match it. (B4 row: "the narrowed AC section")
13. `docs/workflow.md` says verify records each machine criterion's proof in `evidence.md`, the review grades machine criteria from that record, and the draft PR opens with that record and the criteria awaiting the person. The review-pause bullet stays for B5. (B4 row: "`docs/workflow.md`"; the epic's Files shared with I1)
14. No `load: always` rule changes, no package is added, and no file outside Affected systems changes. (Epic requirements 15 and 16; the brief's scope)
15. When the plan folder holds `evidence.md`, step 1 of `.prism/references/shipping-flow.md` also re-dispatches `prism-verify` whenever requirement 7's stale test fails at HEAD, citing the Grading a criterion section of `intent-scope.md` for the test, so a pushed body never shows proof from an older tree. The step's current trigger stays in every folder, and a folder without `evidence.md` has only that trigger. (Epic requirement 7; fit review rounds 1 and 2)
16. When the plan folder holds `evidence.md`, step 1 of the After a fix section of `REVIEW.md` also re-runs verify whenever requirement 7's stale test fails at HEAD, before the re-review as well as before the next push, citing the same section for the test. The step's current trigger and its before-the-push timing stay. `templates/install/REVIEW.md` gets the identical edit, because `review-md-delivery.test.ts` holds the seed copy equal to the root file. (Epic requirement 7; fit review round 2)

## Options considered

- **The review reads `evidence.md`'s table directly** — chosen. B2b's fit review settled it: review reads the markdown table, not `parseEvidence`, and B2b's module header states the grading rule for that reader.
- **The review re-runs each criterion's Evidence procedure, as today** — rejected. The intent has verify produce the proof and review consume it. A re-run duplicates verify and leaves room to grade from reading the code.
- **The two `head:` lines alone as the stale test** — rejected. B3 writes both from one report, so they never differ, and review round 2 after unverified fix commits would grade from the older proof. The compare stays beside the tree test, for a hand-edited file.
- **A commit walk since the evidence head as the stale test** — rejected. A change made and then reverted leaves the proof true, and a tree diff sees that where a walk doesn't.
- **A script that grades or renders the table** — rejected. B2b rejected a CLI for `evidence.mjs` because "review reads the markdown table itself", and `evidence.mjs` is B2b's file. The rule is four result values, and the table is already markdown, so copying it needs no code.
- **A subset of columns in the PR body** — rejected. Copying the table as it stands keeps the body and the file from disagreeing, and the per-row `head` shows a record carried from an earlier run.
- **`## Evidence` as a required heading** — rejected by the epic. A flat-plan branch, or a branch with no plan, has no evidence, and `reconcile.mjs` would report the missing heading on every such PR.
- **The awaiting list under `## Notes`** — rejected. `## Notes` is user-owned and seeded once, per the rule's Section ownership, so a list there could never be resynced.
- **Editing `prism-review`** — rejected. Its step 2 reads the criteria from the source `intent-scope.md` names, and the intent-conformance pass subagent reads `intent-scope.md` itself, so the new grading reaches the run through the pass file.
- **Editing `REVIEW.md`** — chosen, for the After a fix step 1 trigger only. That step re-verifies before the next push, and only for a file a check covers, while review rounds 1 and 2 run before the PR opens, so no push falls between them. Under evidence grading, round 2 would grade from proof written before the fix commits. Round 2 is the last round, so the stale unmet fails the bare-`clean` bar in `merge-bar.mjs` and hands a person a PR whose proof was sound. Grading itself stays in the pass file, and the "What is left after round 2" line already sends leftovers to the PR body.
- **Existing code**, found by search: `missingHeadings` in `scripts/ai-skills/hooks/review/reconcile.mjs` already treats a section optional when its placeholder matches `/Delete this section|Skip this section/i`, so no reconcile change is needed. `review-reconcile.test.ts` reads the live template, so its `clean` fixture, whose body has no `## Evidence`, already fails on a wrong placeholder. No other test names `intent-scope.md` or `pr-description.md`. `one-review.test.ts` checks `shipping-flow.md` for `review/reconcile.mjs` and `review-misses.jsonl`, which stay.

## Design

### Grading (`.prism/review/intent-scope.md`)

The Grading a criterion section gains one paragraph after "Where the criteria come from", keyed on the folder holding `evidence.md`, and cites the format in the header of `scripts/ai-skills/hooks/verify/evidence.mjs` instead of restating it:

- **Find the record.** Read `evidence.md` beside `plan.md`, and the `head:` line under `plan.md`'s `## Verification`. Then apply requirement 7's four tests, in this order: the two `head:` lines match and are both present, the table reads, the evidence head names a commit (`git cat-file -e <head>^{commit}`), and `git diff --name-only <evidence head> HEAD`, run at the reviewed head, lists only paths under the plan folder. The plan folder is its path from the repo root with a trailing `/`, as `merge-bar.mjs` computes it, so a sibling folder sharing the name as a prefix doesn't count. The exemption matches only `merge-bar.mjs`'s plan-folder exemption, so `plan:` commits, verify's own record commit, and review records never make the proof stale. It has no counterpart to merge-bar's `retro:` exemption, because a tree diff can't see a commit subject, so a retro commit outside the plan folder makes the record stale and the push that carries it re-runs verify once.
- **One statement, three callers.** This bullet is the only place the stale test is written. It names the head it checks: the reviewed head when grading, and HEAD when `REVIEW.md`'s After a fix step 1 or shipping-flow step 1 asks whether to re-run verify. Both of those cite this section by name and restate none of the four tests.
- **A stale record** grades every machine criterion unmet with one reason, naming the test that failed and saying "re-run verify at the reviewed head". The fix is a verify run, never a code change, so the reason never points at the code.
- **Grade each machine criterion from its row**, per requirements 2 to 6. The grade cites the row's criterion, result, artifact, and head, which makes it `executed` evidence under the pass file's evidence types, because verify ran it.
- **Human lines** go on the awaiting list, per requirement 8.

"Where the grades go" changes for plan folders only: on a plan folder, criteria awaiting a person are listed in the PR body's `## Evidence` section. On a flat plan the sentence stays as it reads today, because a flat-plan branch never runs the shipping flow and the template's placeholder deletes `## Evidence` there. The Met, Unmet, and Ungradeable bullets, the owner rule, and the disputed-unmet paragraph stay, because a folder without `evidence.md` and a flat plan still use them.

### The PR body

```text
## Evidence

Proof from `evidence.md` at `<head>`, written by verify.

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/foo.test.ts | <head> | pass |  |

Awaiting a person:
- AC-4: <the Evidence text humanEvidence returns for AC-4>
```

- **Placeholder.** "[On a folder-plan branch, the PR stage writes this section from the plan folder's `evidence.md`. Delete this section on a branch with no plan folder.]" It matches `reconcile.mjs`'s optional pattern.
- **Stale.** When requirement 7's test fails against the pushed head, the lead line adds "Stale: this proof is from `<evidence head>`. Re-run verify at `<pushed head>`."
- **No rows.** A header-only table, which B2b writes for a folder with no machine criterion, becomes the line "No machine-checkable criteria."
- **The awaiting list** comes from the criteria file the pass names, read through `humanEvidence`: one line per `human` Evidence line, giving the criterion ID and the Evidence text. A legacy `(human)` line names no capture artifact, so the line prints its text rather than an artifact path. The list is left out when there are no human lines.
- **No `evidence.md`.** A folder verified before B3 has no record, so the section holds the awaiting list alone, with no lead line and no table. With no human lines either, the section is deleted.
- **Placement.** It is the first section after the divider, ahead of `## Summary`. The person's touch is reading the PR, and the proof is what they judge first. The rule's "Why this order" paragraph says so in one sentence.

### The shipping flow (`.prism/references/shipping-flow.md`)

- **Step 1** gains the evidence trigger of requirement 15: when the folder holds `evidence.md`, re-dispatch `prism-verify` whenever the stale test in the Grading a criterion section of `intent-scope.md` fails at HEAD. The step's current trigger, a commit touching a file the checks cover, stays, but alone it misses a fix to a file no check covers, and the body would then show proof from the older tree.
- **Step 4** adds "or the push carries a change to `evidence.md`" to its trigger. Step 1 re-verifies before the push and commits `evidence.md`, so a new head's proof always reaches the body.
- **Steps 4 and 6** say the `## Evidence` section is built from `evidence.md` and the criteria per the template, on the first body and every sync. A flat-plan branch, which never runs this flow, is unaffected.

### Re-verify between review rounds (`REVIEW.md`)

- **After a fix, step 1** keeps its current trigger and its "before the next push" timing, and adds requirement 16's: when the plan folder holds `evidence.md`, verify also re-runs whenever the stale test in the Grading a criterion section of `.prism/review/intent-scope.md` fails at HEAD, before the re-review as well as before the push. The step's bold title, "Re-verify before the next push", widens to cover the re-review.
- **`templates/install/REVIEW.md`** gets the same edit, byte for byte. No other line of either file changes. B5's sweep later edits the When a review pauses section, a different section.

### The rule (`.prism/rules/pr-description.md`)

- **Structure** lists `## Evidence` first, optional, written by the PR stage.
- **The AC section** narrows: the criteria's words live in the tracker and the plan, and the body's `## Evidence` carries IDs, kinds, artifacts, and results. The "What goes in the PR body" paragraph and the template's opening notes say the same.
- **Section ownership** adds `## Evidence` to the agent-owned list, rewritten on every sync.

### Docs (`docs/workflow.md`)

Each edit adds to the line it names and keeps the rest of the line, because the page's other claims still hold:

- **Stage 8** today says verify "records the results in `plan.md`". It adds that verify also records each machine-checkable criterion's proof, with its result, in `evidence.md`. Without it, stage 9's "evidence record" has no source on the page.
- **Stage 9** today says the review "grades the acceptance criteria". It says instead that the review grades each machine-checkable criterion from `evidence.md`: met only when the proof passed, and unmet when the record is missing or older than the reviewed code. A criterion only a person can check is listed for you, never graded. "It never edits source" and the round-2 sentences stay.
- **Stage 10** today reads "Draft PR opens from the branch." It adds that the body opens with an Evidence section: the evidence table and the criteria awaiting you.
- **"Your two touches" item 2** gains one sentence: the PR body opens with the proof for each criterion and lists what only you can check, such as a screenshot to look at. The sentence goes after "The run ends with a reviewed draft PR." and doesn't depend on the item's heading or merge text, because PRISM-670 rewrites both (see Decisions).
- **`last_updated`** moves to the edit date. The review-pause bullet under "A few things add a touch" is B5's.

### Budgets

- `.prism/review/*.md` sits outside the loaded-line count, per `.prism/rules/skill-authoring.md`. No skill cites `pr-description.md` or `shipping-flow.md`, so no skill's loaded lines change.
- `pr-description.md` is `load: skill`, so the always-on word count doesn't move.
- `REVIEW.md` is the root review rulebook, read by the review stages, not an always-on rule, so it moves no always-on count.

## Affected systems

```text
.prism/review/intent-scope.md
.claude/review/intent-scope.md
.codex/review/intent-scope.md
.cursor/review/intent-scope.md
templates/install/.prism/review/intent-scope.md
.prism/templates/pr-description.md
.claude/templates/pr-description.md
.codex/templates/pr-description.md
.cursor/templates/pr-description.md
templates/install/.prism/templates/pr-description.md
.prism/rules/pr-description.md
templates/install/.prism/rules/pr-description.md
.prism/references/shipping-flow.md
.claude/references/shipping-flow.md
.codex/references/shipping-flow.md
.cursor/references/shipping-flow.md
templates/install/.prism/references/shipping-flow.md
REVIEW.md
templates/install/REVIEW.md
docs/workflow.md
scripts/ai-skills/review-reconcile.test.ts
```

## Decisions

- **B4 builds against B2b's spec, because #660 hasn't merged.** The format, the grading rule, and `humanEvidence` come from `.prism/plans/prism-660/spec.md`. Once #660 merges, the plan stage, or the build if the plan is already written, re-checks each item below against `scripts/ai-skills/hooks/verify/evidence.mjs` and fixes any drift in this spec first:
  - the `head:` line and the column names `criterion`, `kind`, `artifact`, `head`, `result`, `note`, in that order
  - the result values `pass`, `fail`, `weak`, `missing`, and the kind values, `none` and `invalid` included
  - the header comment's grading rule: met only on `pass` with an artifact other than `none`, and `invalid` ungradeable
  - the owner the header names for an `invalid` row. B2b names `prism-intent`, but an epic child's criteria live in `plan.md`, which `prism-plan` owns, so this spec routes by the owner rule `intent-scope.md` already holds
  - that a well-formed human criterion gets no row, and that `humanEvidence` includes human lines on machine criteria
  - the header-only table for a folder with no machine criterion
  - that `evidence.md`'s `head:` and `## Verification`'s `head:` are both the full trimmed value, so an exact string compare is the stale test
- **Grading changes in the pass file, and `REVIEW.md` gains the re-verify trigger.** `prism-review` stays unchanged, because the pass subagent reads `intent-scope.md`. `REVIEW.md`'s After a fix step 1 re-verifies on the stale test before the re-review, because rounds 1 and 2 run before the PR opens, so no push and no shipping-flow step 1 falls between them. B4 holds `REVIEW.md`, so the epic's Merge order reason for B5's wait, "B4, which holds `REVIEW.md` and `docs/workflow.md`", holds as written, and B5's wait doesn't change. (Fit review round 2)
- **The PR body copies `evidence.md`'s table as it stands.** A rewritten subset could disagree with the file. The cost is a wide table with full shas.
- **Stale means the proof's tree differs from the reviewed tree outside the plan folder.** The test is `git diff --name-only <evidence head> <reviewed head>`, beside the two-`head:` compare, the unreadable table, and an evidence head that names no commit. B3 writes both `head:` lines from one report, so the compare alone never fires. A tree diff and not a commit walk, because a change made and then reverted leaves the proof true. The plan-folder exemption is `merge-bar.mjs`'s plan-folder exemption only. A stale grade is fixed by running verify, and `REVIEW.md`'s After a fix step 1 and shipping-flow step 1 re-verify on the same test, which `intent-scope.md` states once, so neither the re-review nor the PR stage works from proof known to be old. (Fit review rounds 1 and 2)
- **A push that carries a `retro:` commit outside the plan folder re-runs verify once.** The stale test has no counterpart to `merge-bar.mjs`'s `retro:` exemption. Exempting `retro:` commits would take a commit walk, rejected above, and would split step 1's test from the one the review and the PR body's Stale line use, so the body would read stale after every retro push. The loop ends, because verify commits only inside the plan folder, and that commit is exempt both here and in `merge-bar.mjs`. The accepted cost is one verify run per such push. (Fit review round 2)
- **A stack's earlier part grades later parts' criteria unmet, and that gap is its own ticket.** Part lines map tasks to parts, and nothing maps criteria to parts, so on a non-last part B4 can't tell a criterion a later part proves from a broken one, and verify records it `fail` or `missing`. Each non-last part's open unmet then keeps `merge-bar.mjs` failing, so a person merges that part. Re-running a later part's procedure fails today too, so B4 makes the gap deterministic rather than new. The follow-up's scope: on a non-last part, review grades only the criteria that part's tasks prove and lists the rest as later-part. Its design question is where the criterion-to-part mapping lives, on the Part lines or as a task field. (Fit review round 1, open question 2)
- **A machine criterion with no row, or an unreadable `evidence.md`, grades unmet.** A record that can't show proof shows none. Grading it ungradeable would route a verify-side gap to the criterion's owner. Treating it as a harness failure would let the review fall back to reading code.
- **`docs/workflow.md` is shared with I1's A3 and I2's B5.** The child that starts second waits for the other's merge, per the epic's Files shared with I1. A3 is in I1's group 3, so B4 is expected to go first. PRISM-670, on its own branch, rewrites "Your two touches" item 2 on line 18 of `docs/workflow.md`, renames the item "Read the PR.", and keeps "The run ends with a reviewed draft PR." B4's item-2 edit is one sentence after that anchor, leaving the heading and merge text alone. Both branches change line 18, so whichever merges second hits a conflict there, resolved as PRISM-670's line with B4's sentence after the anchor. PRISM-670 touches no other path in B4's Affected systems, `REVIEW.md` included. (Fit review round 2)
- **B4 can merge before B3, and when both are ready at once, B3 merges first.** Every B4 behavior keys on the folder holding `evidence.md`, so before B3 lands the review grades the old way, the PR body holds only the awaiting list, and both re-verify steps keep their current trigger. Only `docs/workflow.md` would describe a record nothing writes yet, and merging B3 first when both are ready avoids that at no cost in wait. (Fit review round 2)

## Fit review

round 1: proceed with changes
  - Open question 1 (the stale test), Requirement 7 and Design, Grading section (Find the record bullet): accept the recommendation, as a tree diff rather than a commit walk. The record is stale when `git diff --name-only <evidence head> <reviewed head>` lists any path outside the plan folder, or when the evidence head names no commit. Keep the two-`head:` compare and the unreadable-table case beside it. B3 writes both `head:` lines from one report, so the compare alone never fires, and review round 2 after unverified fix commits would grade from the older proof. A diff and not a commit walk, because a change made and then reverted leaves the proof true. The plan-folder exemption matches the one `merge-bar.mjs` applies, which covers `plan:` commits, verify re-runs, and review records. Not intent-level: the epic's requirement 7 already grades stale evidence unmet, and this only says what stale means
  - Open question 1, its remedy, Design, The shipping flow section and the Stale bullet under The PR body section: a stale grade is fixed by running verify, never by a code change, so the stale reason names "re-run verify at the reviewed head". Widen shipping-flow step 1's trigger to match the stale test: when the folder holds `evidence.md`, re-dispatch verify whenever a commit since its head changes a file outside the plan folder. Without it, a fix that touches a file no other check covers ships a body showing proof from an older tree. The After a fix section of `REVIEW.md` stays as is, because its step 1 already re-verifies before the re-review. Point the PR body's Stale lead line at the same test against the pushed head, since the two-head compare it names today never fires
  - Open question 2 (a stack's earlier part grades later parts' criteria missing): agree, its own ticket. Part lines map tasks to parts and nothing maps criteria to parts, so B4 can't tell a later part's criterion from a broken one. The cost is that each non-last part's open unmet keeps `merge-bar.mjs` failing, so a person merges it. Re-running a later part's procedure fails today too, so B4 makes the gap deterministic rather than new. Add a Decision naming the gap and the follow-up, whose scope is: on a non-last part, review grades only the criteria that part's tasks prove and lists the rest as later-part, and the design question is where the criterion-to-part mapping lives (Part lines or a task field). Not intent-level, and it doesn't block the build
  - Open question 3 (B5's wait on B4), Decisions, second entry: agree. B4 edits no `REVIEW.md` line, so the epic's Merge order reason "B4 holds `REVIEW.md`" is stale, but B5 still waits on B4 for `docs/workflow.md`, so the order holds and the epic spec needs no edit
  - Requirement 10 and Design, The PR body section: cover a folder with no `evidence.md` but with `human` Evidence lines, which is any folder verified before B3. The section then holds the awaiting list alone, with no lead line and no table. As written, only the case with neither is covered
  - Requirement 8 and the awaiting-list bullet: a legacy `(human)` line has kind `none` and names no capture artifact, so each list line prints the Evidence text `humanEvidence` returns, which reads both shapes, rather than promising a `capture` artifact
  - Design, Grading section (the "Where the grades go" clause): scope the change to plan folders. A flat-plan branch never runs the shipping flow, and the new placeholder deletes `## Evidence` there, so a flat plan's awaiting list stays where the body lists it today
  - Spec review questions, whole spec: every option the epic's B4 row and its Review and the PR body section name is weighed. The rejected `prism-review` edit holds, because its step 2 reads the criteria from the source `intent-scope.md` names and its body carries no grading procedure. The reconcile claim matches the PR body headings paragraph of `review-runtime.md`, where a "Delete this section" placeholder makes a heading optional. No helper renders the table, and B2b's `humanEvidence` is the reader to cite. Not checked here: the stage 9, stage 10, and "Your two touches" wording in `docs/workflow.md`
round 2: proceed with changes
  - Round 1 bullets, whole spec: all seven landed. The stale test is in Requirement 7 and the Grading section's Find the record bullet, its remedy in Requirement 15 and The shipping flow section, the stack gap and B5's wait in Decisions, the folder with human lines and no `evidence.md` in Requirement 10, the legacy `(human)` line in Requirement 8, and the plan-folder scope in the Grading section's "Where the grades go" paragraph. The `docs/workflow.md` text the Docs section quotes matches the file: stage 8's "records the results in `plan.md`", stage 9's "grades the acceptance criteria", stage 10's "opens from the branch", and item 2's "The run ends with a reviewed draft PR."
  - Question 3 (a fix between review rounds to a file no check covers), Requirement 15, The shipping flow section, Options considered (the `REVIEW.md` bullet), Decisions (second entry), and Affected systems: widen `REVIEW.md`. Round 1 said its After a fix step 1 already re-verifies before the re-review, and that was wrong twice. The step keys on files a check covers, and it times the run "before the next push", while rounds 1 and 2 run before the PR opens, so no push and no shipping-flow step 1 falls between them. When the review re-ran each procedure itself the timing didn't matter. Under evidence grading round 2 reads whatever verify last wrote, round 2 is the last round, and an unmet criterion is a finding, so a stale grade fails the bare-`clean` bar in `merge-bar.mjs` and hands a PR the main session could merge to a person, over proof that was sound. Change step 1 so that, when the plan folder holds `evidence.md`, verify also re-runs whenever the stale test fails, before the re-review as well as before the push. State the stale test once, in the Grading a criterion section of `intent-scope.md`, and have `REVIEW.md`'s step 1 and shipping-flow step 1 point at it, so the three triggers can't drift apart. Add `REVIEW.md` and `templates/install/REVIEW.md` to Affected systems, mark the "Editing `REVIEW.md`" option chosen, and rewrite the second Decision: B4 holds `REVIEW.md` again, so the epic's Merge order reason for B5's wait holds as written. B5 already waits on B4 for `docs/workflow.md`, so its wait doesn't change. Not intent-level, and it doesn't block the build
  - Question 2 (the retro's commits outside the plan folder fire shipping-flow step 1 again): accept the default. Exempting `retro:` commits would take a commit walk, which round 1 rejected because a change made and reverted leaves the proof true, and it would split step 1's test from the one the review and the PR body's Stale line use, so the body would read stale after every retro push. The loop ends, because verify commits only inside the plan folder. The cost is one verify run per push that carries a `retro:` commit. One wording fix: the Find the record bullet says the exemption "matches the one `merge-bar.mjs` applies". It matches only merge-bar's plan-folder exemption, not its `retro:` exemption, and that gap is where this extra run comes from, so say so in a clause. Not intent-level
  - Question 1 (PRISM-670 also rewrites "Your two touches" item 2), Docs section and Decisions (last entry): accept the default. PRISM-670's branch rewrites that line, renames the item "Read the PR.", and keeps "The run ends with a reviewed draft PR.", so B4's anchor and its heading-free sentence both survive. Both branches change the same line, so git reports a conflict on it, and the resolution is PRISM-670's line with B4's sentence after the anchor. No other file overlaps: PRISM-670 touches none of B4's Affected systems and not `REVIEW.md`. Not intent-level
  - Question 4 (B4 merging before B3): accept the default. Every B4 behavior keys on the folder holding `evidence.md`, so before B3 the review grades the old way, the PR body holds only the awaiting list, and shipping-flow step 1 keeps its current trigger. Only `docs/workflow.md` would describe a record nothing writes yet. When both are ready at once, the coordinator merges B3 first, which adds no wait. No spec change. Not intent-level
round 3: proceed
  - Round 2 bullets, whole spec: all five landed. The stale test is written once, in Design, Grading section (Find the record and One statement, three callers bullets), and Requirements 15 and 16 cite it without restating it. Requirement 16 covers `REVIEW.md` and `templates/install/REVIEW.md`, Affected systems lists both, and Options considered marks the `REVIEW.md` edit chosen. The Find the record bullet now says the exemption matches only `merge-bar.mjs`'s plan-folder exemption and names the retro re-run it costs. Decisions hold the retro re-run, PRISM-670's line-18 conflict, and B3 first when both are ready. Checked against source: `REVIEW.md`, After a fix section step 1 reads as the spec quotes it, keyed on files a check covers and timed "before the next push", and `templates/install/REVIEW.md` is byte-identical to it today. Shipping-flow step 1 already defers to that step
  - The epic's B4 Children row, which doesn't name `REVIEW.md`: treat it as in scope, with no epic edit. The row summarizes the child, while the epic's Affected systems list both `REVIEW.md` paths and its Merge order says B4 holds `REVIEW.md` before B5's sweep. The edit serves epic requirement 7, which is B4's. Editing the approved epic for a summary line buys nothing. Make sure the plan's task that edits `REVIEW.md` names both paths in its file list, because `REVIEW.md` is a path `spec-scope-lint` checks against the live plan. Not intent-level
  - Design, The shipping flow section (Step 1 bullet), for the plan stage to carry as a Decision: shipping-flow step 1 already runs "per the After a fix part of `REVIEW.md`", and B4 adds the evidence trigger to that step. Phrase the shipping-flow addition as a pointer to `REVIEW.md`'s step 1, or keep the spec's own sentence citing the Grading a criterion section, but don't write the trigger condition out in full in both files, so the two re-verify triggers can't drift apart the way the stale test could have. Either wording meets Requirement 15. Not intent-level, and it doesn't block the build
