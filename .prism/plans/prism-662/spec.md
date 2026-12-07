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
7. When `evidence.md`'s `head:` line differs from the `head:` line under `plan.md`'s `## Verification`, or either is absent, or the file's table can't be read in the format B2b's module header gives, every machine criterion grades unmet and names that reason. (B4 row: "a stale file unmet"; epic requirement 7, "stale")
8. Every `human` Evidence line stays ungraded, including one on a criterion that also has a machine line. Each goes on the list of criteria awaiting a person, with the `capture` artifact its line names. A criterion with both kinds is graded from its machine row and still listed for its human line. (The epic's Human criteria bullet; B2b's `humanEvidence`)
9. `.prism/templates/pr-description.md` gains an `## Evidence` section as the first heading after the `---` divider. Its placeholder says "Delete this section", so `reconcile.mjs` never requires it. A test in `scripts/ai-skills/review-reconcile.test.ts` proves both: `## Evidence` is the first heading after the divider, and a body without it reports no missing heading. (B4 row; epic requirement 8; the epic's PR body bullet)
10. On a folder-plan branch, `.prism/references/shipping-flow.md` writes the `## Evidence` section in the first body and rewrites it on every body sync. The sync also fires when the push carries a change to `evidence.md`. The section holds a lead line naming the evidence head and any staleness, then `evidence.md`'s table copied as it stands, then the list of criteria awaiting a person. With no `evidence.md` and no `human` Evidence line, the section is deleted. (B4 row: "the shipping-flow sync"; epic requirement 8)
11. The body sync rewrites `## Evidence` as an agent-owned section and keeps every section a person added, word for word. `.prism/rules/pr-description.md` names `## Evidence` among the agent-owned sections. (Epic requirement 8; Regression surface "PR bodies")
12. The AC lives in the ticket tracker section of `.prism/rules/pr-description.md` narrows to the criteria's words: the body never copies a criterion's text, and `## Evidence` carries IDs, kinds, artifacts, and results. The rule's Structure list and the template's opening notes match it. (B4 row: "the narrowed AC section")
13. `docs/workflow.md` says the review grades machine criteria from verify's evidence record and that the draft PR opens with that record and the criteria awaiting the person. The review-pause bullet stays for B5. (B4 row: "`docs/workflow.md`"; the epic's Files shared with I1)
14. No `load: always` rule changes, no package is added, and no file outside Affected systems changes. (Epic requirements 15 and 16; the brief's scope)

## Options considered

- **The review reads `evidence.md`'s table directly** — chosen. B2b's fit review settled it: review reads the markdown table, not `parseEvidence`, and B2b's module header states the grading rule for that reader.
- **The review re-runs each criterion's Evidence procedure, as today** — rejected. The intent has verify produce the proof and review consume it. A re-run duplicates verify and leaves room to grade from reading the code.
- **A script that grades or renders the table** — rejected. B2b rejected a CLI for `evidence.mjs` because "review reads the markdown table itself", and `evidence.mjs` is B2b's file. The rule is four result values, and the table is already markdown, so copying it needs no code.
- **A subset of columns in the PR body** — rejected. Copying the table as it stands keeps the body and the file from disagreeing, and the per-row `head` shows a record carried from an earlier run.
- **`## Evidence` as a required heading** — rejected by the epic. A flat-plan branch, or a branch with no plan, has no evidence, and `reconcile.mjs` would report the missing heading on every such PR.
- **The awaiting list under `## Notes`** — rejected. `## Notes` is user-owned and seeded once, per the rule's Section ownership, so a list there could never be resynced.
- **Editing `prism-review`** — rejected. Its step 2 reads the criteria from the source `intent-scope.md` names, and the intent-conformance pass subagent reads `intent-scope.md` itself, so the new grading reaches the run through the pass file.
- **Editing `REVIEW.md`** — rejected. Its "What is left after round 2" line already sends leftovers to the PR body, and grading lives in the pass file.
- **Existing code**, found by search: `missingHeadings` in `scripts/ai-skills/hooks/review/reconcile.mjs` already treats a section optional when its placeholder matches `/Delete this section|Skip this section/i`, so no reconcile change is needed. `review-reconcile.test.ts` reads the live template, so its `clean` fixture, whose body has no `## Evidence`, already fails on a wrong placeholder. No other test names `intent-scope.md` or `pr-description.md`. `one-review.test.ts` checks `shipping-flow.md` for `review/reconcile.mjs` and `review-misses.jsonl`, which stay.

## Design

### Grading (`.prism/review/intent-scope.md`)

The Grading a criterion section gains one paragraph after "Where the criteria come from", keyed on the folder holding `evidence.md`, and cites the format in the header of `scripts/ai-skills/hooks/verify/evidence.mjs` instead of restating it:

- **Find the record.** Read `evidence.md` beside `plan.md`, and the `head:` line under `plan.md`'s `## Verification`. A mismatch, a missing head, or a table that doesn't read is stale, and every machine criterion grades unmet with that reason.
- **Grade each machine criterion from its row**, per requirements 2 to 6. The grade cites the row's criterion, result, artifact, and head, which makes it `executed` evidence under the pass file's evidence types, because verify ran it.
- **Human lines** go on the awaiting list, per requirement 8.

"Where the grades go" changes one clause: criteria awaiting a person are listed in the PR body's `## Evidence` section. The Met, Unmet, and Ungradeable bullets, the owner rule, and the disputed-unmet paragraph stay, because a folder without `evidence.md` still uses them.

### The PR body

```text
## Evidence

Proof from `evidence.md` at `<head>`, written by verify.

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/foo.test.ts | <head> | pass |  |

Awaiting a person:
- AC-4: `.prism/plans/prism-123/ac-4.png`
```

- **Placeholder.** "[On a folder-plan branch, the PR stage writes this section from the plan folder's `evidence.md`. Delete this section on a branch with no plan folder.]" It matches `reconcile.mjs`'s optional pattern.
- **Stale.** When the heads differ, the lead line adds "Stale: verification last ran at `<verification head>`."
- **No rows.** A header-only table, which B2b writes for a folder with no machine criterion, becomes the line "No machine-checkable criteria."
- **The awaiting list** comes from the criteria file the pass names, one line per `human` Evidence line, and is left out when there are none.
- **Placement.** It is the first section after the divider, ahead of `## Summary`. The person's touch is reading the PR, and the proof is what they judge first. The rule's "Why this order" paragraph says so in one sentence.

### The shipping flow (`.prism/references/shipping-flow.md`)

- **Step 4** adds "or the push carries a change to `evidence.md`" to its trigger. Step 1 re-verifies before the push and commits `evidence.md`, so a new head's proof always reaches the body.
- **Steps 4 and 6** say the `## Evidence` section is built from `evidence.md` and the criteria per the template, on the first body and every sync. A flat-plan branch, which never runs this flow, is unaffected.

### The rule (`.prism/rules/pr-description.md`)

- **Structure** lists `## Evidence` first, optional, written by the PR stage.
- **The AC section** narrows: the criteria's words live in the tracker and the plan, and the body's `## Evidence` carries IDs, kinds, artifacts, and results. The "What goes in the PR body" paragraph and the template's opening notes say the same.
- **Section ownership** adds `## Evidence` to the agent-owned list, rewritten on every sync.

### Docs (`docs/workflow.md`)

Stage 9 says the review grades machine criteria from verify's evidence record and lists the ones awaiting a person. Stage 10 and "Your two touches" item 2 say the draft PR opens with that record. `last_updated` moves to the edit date. The review-pause bullet is B5's.

### Budgets

- `.prism/review/*.md` sits outside the loaded-line count, per `.prism/rules/skill-authoring.md`. No skill cites `pr-description.md` or `shipping-flow.md`, so no skill's loaded lines change.
- `pr-description.md` is `load: skill`, so the always-on word count doesn't move.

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
- **Grading changes only in the pass file.** `prism-review` and `REVIEW.md` stay unchanged, because the pass subagent reads `intent-scope.md`. The epic's Merge order says B5 waits on B4 for `REVIEW.md`. B4 leaves it alone, so B5 still waits on B4 only for `docs/workflow.md`.
- **The PR body copies `evidence.md`'s table as it stands.** A rewritten subset could disagree with the file. The cost is a wide table with full shas.
- **A machine criterion with no row, or an unreadable `evidence.md`, grades unmet.** A record that can't show proof shows none. Grading it ungradeable would route a verify-side gap to the criterion's owner. Treating it as a harness failure would let the review fall back to reading code.
- **`docs/workflow.md` is shared with I1's A3 and I2's B5.** The child that starts second waits for the other's merge, per the epic's Files shared with I1. A3 is in I1's group 3, so B4 is expected to go first.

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
