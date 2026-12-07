---
title: Review grades criteria from evidence.md, and the PR body opens with it
ticket: https://github.com/HunterMcGrew/PRISM/issues/662
stage: plan
status: draft
---

## Acceptance Criteria

Child B4 of the I2 epic (#650), from its `## Children` B4 row and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. Every grading change is prose a review subagent follows, so most Evidence lines inspect the changed text and pair each new phrase with a positive control on text that stays.

- [ ] **AC-1** Given a plan folder with no `evidence.md`, When the review grades its criteria, Then it grades them exactly as before this change: the Met, Unmet, and Ungradeable bullets, the owner rule, and the disputed-unmet paragraph of the Grading a criterion section stand unchanged, and every new grading step applies only when the folder holds `evidence.md`. (REQ-1)
  - Evidence (machine): `git diff origin/main...HEAD -- .prism/review/intent-scope.md` removes no line from the Met, Unmet, and Ungradeable bullets, their three sub-bullets, the owner-rule paragraph, or the disputed-unmet paragraph, and the added paragraph's first sentence conditions it on the plan folder holding `evidence.md` · UNMET looks like: a removed or reworded line in those bullets, or a new grading step not conditioned on `evidence.md`.
- [ ] **AC-2** Given a plan folder holding `evidence.md`, When the review grades a machine criterion, Then it is met only when its row reads `pass` with an artifact other than `none`; a `fail`, `weak`, or `missing` row grades unmet and the grade quotes the row's result and note; a machine criterion with no row grades unmet as missing evidence; a row naming no current criterion is ignored; a legacy kind-`none` row is graded on its `pass` or `fail`; a kind-`invalid` row grades ungradeable as a criterion defect under the owner rule the section already states; and the review never re-runs the procedure or reads code to change a grade the row sets, nor decides `weak` itself. (REQ-2, REQ-3, REQ-4, REQ-5, REQ-6)
  - Evidence (machine): the Grading a criterion section of `.prism/review/intent-scope.md` names each outcome above, cites `scripts/ai-skills/hooks/verify/evidence.mjs` for the format, and holds no copy of the table's column list (`grep -c 'criterion | kind | artifact' .prism/review/intent-scope.md` prints 0, while the same grep on `evidence.mjs` prints 1) · UNMET looks like: an outcome missing, an `invalid` row routed to `prism-intent` on an epic child, or the format restated.
- [ ] **AC-3** Given a plan folder holding `evidence.md`, When the record is stale, Then every machine criterion grades unmet with one reason that names the failed test and says to re-run verify at the reviewed head, where stale means any of: the two `head:` lines differ or one is absent, the table can't be read, the evidence head names no commit, or `git diff --name-only <evidence head> <reviewed head>` lists a path outside the plan folder (repo-relative with a trailing `/`). (REQ-7)
  - Evidence (machine): `grep -c 'git diff --name-only' .prism/review/intent-scope.md` prints 1, and the same section names `git cat-file -e`, both `head:` lines, the trailing `/`, "can't be read" for the unreadable-table condition, and `re-run verify at the reviewed head` · UNMET looks like: a stale test missing one of the four conditions, or a reason pointing at the code.
- [ ] **AC-4** Given the three places that ask whether proof is stale, When each is read, Then the stale test is written only in the Grading a criterion section of `intent-scope.md`; `REVIEW.md`'s After a fix step 1 cites that section, and shipping-flow step 1 runs verify whenever that `REVIEW.md` step would, its `evidence.md` trigger included, so neither restates the four conditions and neither skips verify where the other runs it. (REQ-7, REQ-15, REQ-16)
  - Evidence (machine): `grep -c 'git diff --name-only' REVIEW.md templates/install/REVIEW.md .prism/references/shipping-flow.md` prints 0 for each file, with `.prism/review/intent-scope.md` as the positive control printing 1 (AC-3); `REVIEW.md`'s After a fix step 1 names `Grading a criterion`; shipping-flow step 1 (the line opening `1. **Verify.**`) names both `evidence.md` and the After a fix part of `REVIEW.md`, and the file no longer holds "With no such commit, run nothing beyond the verify row", both of which fail on `main` · UNMET looks like: any of the four conditions written out in a second file, or a shipping-flow step 1 that skips verify where `REVIEW.md`'s step 1 runs it.
- [ ] **AC-5** Given a criterion with one or more `human` Evidence lines, When the review grades, Then each human line stays ungraded and goes on the list awaiting a person as its criterion ID and the Evidence text `humanEvidence` returns, including a human line on a criterion graded from its machine row, and on a plan folder that list lives in the PR body's `## Evidence` section while a flat plan's stays where it is today. (REQ-8)
  - Evidence (machine): the Grading a criterion section names `humanEvidence`, says a criterion with both kinds is graded from its machine row and still listed, and the "Where the grades go" paragraph names `## Evidence` for plan folders and keeps today's sentence for flat plans · UNMET looks like: the list read from the top-level kind and evidence fields, or a flat plan pointed at `## Evidence`.
- [ ] **AC-6** Given the PR description template, When `reconcile.mjs` reads it, Then `## Evidence` is the first heading after the `---` divider, its placeholder says "Delete this section", and a body without `## Evidence` reports no missing heading. (REQ-9)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/review-reconcile.test.ts` passes with a case asserting both; on `main` the first-heading assertion fails, because the first heading after the divider is `## Summary` · UNMET looks like: `## Evidence` reported missing on the `clean` fixture, or a heading other than `## Evidence` first.
- [ ] **AC-7** Given a folder-plan branch, When the PR stage writes the first body or syncs it, Then it writes `## Evidence`: with `evidence.md`, a lead line naming the evidence head plus a Stale line when the stale test fails against the pushed head, then `evidence.md`'s table as it stands (or "No machine-checkable criteria." for a header-only table), then the awaiting list; with no `evidence.md` but human lines, the awaiting list alone; with neither, the section is deleted. The sync also fires on a push that carries a change to `evidence.md`. (REQ-10)
  - Evidence (machine): `.prism/references/shipping-flow.md` step 4's trigger names `evidence.md`, and steps 4 and 6 name each case above; `npx tsx --test scripts/ai-skills/one-review.test.ts` still passes, so `review/reconcile.mjs` and `review-misses.jsonl` are still named · UNMET looks like: a case missing, or a sync trigger that ignores an `evidence.md`-only push.
- [ ] **AC-8** Given `.prism/rules/pr-description.md`, When read, Then its Structure list opens with `## Evidence` as optional and written by the PR stage, ahead of the eight existing headings in their current order; the "Why this order" paragraph says why it leads; Section ownership lists `## Evidence` as agent-owned while user-owned sections stay preserved word for word; and the AC section and the "What goes in the PR body" paragraph say the body never copies a criterion's text, with `## Evidence` carrying IDs, kinds, artifacts, and results. The template's opening notes say the same. (REQ-11, REQ-12)
  - Evidence (machine): `grep -n '^- `## ' .prism/rules/pr-description.md` prints `## Evidence` first, then Summary, What did you do?, Why did you do it?, How did you achieve it?, Screenshots, Notes, Ticket, and Type of Change in that order; the Section ownership agent-owned bullet names `## Evidence` and the user-owned bullet is unchanged in the diff; the AC section and the "What goes in the PR body" paragraph each hold "never copies a criterion", the `**Why this order:**` paragraph names `## Evidence`, and the template's text above its `---` divider holds "never copies a criterion" · UNMET looks like: a reordered or dropped existing heading, `## Evidence` listed as user-owned, or the narrowed AC wording missing from the rule or the template notes.
- [ ] **AC-9** Given `REVIEW.md`'s After a fix step 1, When a plan folder holds `evidence.md` and the stale test fails at HEAD, Then verify re-runs before the re-review as well as before the push, while the step's current trigger (a commit changing a file a verify check covers) and its before-the-push timing stay; `templates/install/REVIEW.md` carries the identical edit and no other line of either file changes. (REQ-16)
  - Evidence (machine): `cmp REVIEW.md templates/install/REVIEW.md` exits 0; `npx tsx --test scripts/ai-skills/review-md-delivery.test.ts` passes; `git diff origin/main...HEAD -- REVIEW.md` touches only the After a fix step 1 lines, and step 1 still holds "changes a file a verify check covers" · UNMET looks like: the copies differ, the old trigger dropped, or a line outside step 1 changed.
- [ ] **AC-10** Given `docs/workflow.md`, When read, Then stage 8 says verify also records each machine-checkable criterion's proof in `evidence.md`; stage 9 says the review grades machine criteria from `evidence.md`, met only when the proof passed and unmet when the record is missing or older than the reviewed code, lists human criteria for the person, and keeps "never edits source" and the round-2 sentences; stage 10 says the body opens with an Evidence section; "Your two touches" item 2 gains one sentence after "The run ends with a reviewed draft PR."; and `last_updated` moves to the edit date. The review-pause bullet is unchanged. (REQ-13)
  - Evidence (machine): `git diff origin/main...HEAD -- docs/workflow.md` adds `evidence.md` to the stage 8 and stage 9 lines and an Evidence sentence to stage 10 and item 2, removes no sentence from those lines, and leaves the review-pause bullet's "change a shared type or public API" in place · UNMET looks like: a removed claim on those lines, or an edit to the review-pause bullet.
- [ ] **AC-11** Given the branch diff, When compared with `origin/main`, Then every changed file outside `.prism/plans/prism-662/` sits inside the spec's Affected systems, no `load: always` rule changes, no package is added, and the generated copies match their sources. (REQ-14)
  - Evidence (machine): `git diff --name-only origin/main...HEAD -- . ':!.prism/plans/prism-662'` prints only Affected systems paths; `pnpm prism:build` leaves `git status --porcelain` empty; `pnpm prism:check` exits 0, which includes the always-on word ceiling · UNMET looks like: a path outside the list, a `package.json` change, or a mirror diff after the build.

## Tasks

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-662/plan.md`):

Group 1: T1
Group 2: T2
Group 3: T3, T4
Group 4: T6

T5 depends on T3 and T4, so it is offered once both are done.

### T1: Add the Evidence section to the PR template, with its reconcile test

- files: scripts/ai-skills/review-reconcile.test.ts, .prism/templates/pr-description.md, .claude/templates/pr-description.md, .codex/templates/pr-description.md, .cursor/templates/pr-description.md, templates/install/.prism/templates/pr-description.md
- proof: test "$(grep -l '^## Evidence' .prism/templates/pr-description.md .claude/templates/pr-description.md .codex/templates/pr-description.md .cursor/templates/pr-description.md templates/install/.prism/templates/pr-description.md | wc -l)" -eq 5 && sed -n '1,/^---$/p' .prism/templates/pr-description.md | grep -q "never copies a criterion" && npx tsx --test scripts/ai-skills/review-reconcile.test.ts
- proof fails on main: yes
- depends on: none

The placeholder is the spec's sentence verbatim, so it matches reconcile's `Delete this section` pattern; the opening notes above the divider narrow to the criteria's words (REQ-12), with "never copies a criterion" as the phrase T2's rule shares.

### T2: Make Evidence an agent-owned section and narrow the AC section in the pr-description rule

- files: .prism/rules/pr-description.md, templates/install/.prism/rules/pr-description.md
- proof: test "$(grep '^- .## ' .prism/rules/pr-description.md | sed 's/^- .## \([A-Za-z ?]*\).*/\1/' | tr '\n' ,)" = "Evidence,Summary,What did you do?,Why did you do it?,How did you achieve it?,Screenshots,Notes,Ticket,Type of Change," && grep -q '^- \*\*Agent-owned\*\*.*Evidence' .prism/rules/pr-description.md && grep -q '^- \*\*User-owned\*\* — .## Screenshots., .## Notes., and any section the agent' .prism/rules/pr-description.md && grep -q '^\*\*Why this order:\*\*.*Evidence' .prism/rules/pr-description.md && test "$(grep -c "never copies a criterion" .prism/rules/pr-description.md)" -ge 2 && cmp .prism/rules/pr-description.md templates/install/.prism/rules/pr-description.md
- proof fails on main: yes
- depends on: none

The Structure list keeps the eight existing headings in their order after `## Evidence`, and the user-owned bullet stays word for word.
"never copies a criterion" goes in both the AC section and the "What goes in the PR body" paragraph, matching T1's template notes.

### T3: Grade from evidence.md in the Grading a criterion section

- files: .prism/review/intent-scope.md, .claude/review/intent-scope.md, .codex/review/intent-scope.md, .cursor/review/intent-scope.md, templates/install/.prism/review/intent-scope.md
- proof: grep -q 'scripts/ai-skills/hooks/verify/evidence.mjs' .prism/review/intent-scope.md && test "$(grep -c 'git diff --name-only' .prism/review/intent-scope.md)" -eq 1 && grep -q 'git cat-file -e' .prism/review/intent-scope.md && test "$(grep -o 'head:' .prism/review/intent-scope.md | wc -l)" -ge 2 && grep -q "can't be read" .prism/review/intent-scope.md && grep -q 're-run verify at the reviewed head' .prism/review/intent-scope.md && grep -q 'humanEvidence' .prism/review/intent-scope.md && grep -q '## Evidence' .prism/review/intent-scope.md && ! grep -q 'criterion | kind | artifact' .prism/review/intent-scope.md && grep -q '^- \*\*Met\.\*\*' .prism/review/intent-scope.md && grep -q '^\*\*A disputed unmet\.\*\*' .prism/review/intent-scope.md && grep -q 'Criteria awaiting a person are listed in the PR body' .prism/review/intent-scope.md && cmp .prism/review/intent-scope.md .claude/review/intent-scope.md && cmp .prism/review/intent-scope.md .codex/review/intent-scope.md && cmp .prism/review/intent-scope.md .cursor/review/intent-scope.md && cmp .prism/review/intent-scope.md templates/install/.prism/review/intent-scope.md
- proof fails on main: yes
- depends on: none

Cite the header of `scripts/ai-skills/hooks/verify/evidence.mjs` and B2b's spec for the format and grading rule, and write the stale test here only, once, naming which head it checks for each caller.
An `invalid` row goes to the owner this section's owner rule names, `prism-intent` on a plan folder and `prism-plan` on an epic child's folder or a flat plan, whatever owner the module header names.

### T4: Re-verify on stale evidence before the re-review in REVIEW.md

- files: REVIEW.md, templates/install/REVIEW.md
- proof: grep -q 'Grading a criterion' REVIEW.md && grep -q 'evidence.md' REVIEW.md && grep -q 'changes a file a verify check covers' REVIEW.md && ! grep -q 'git diff --name-only' REVIEW.md && cmp REVIEW.md templates/install/REVIEW.md && npx tsx --test scripts/ai-skills/review-md-delivery.test.ts
- proof fails on main: yes
- depends on: none

Only After a fix step 1 and its bold title change; the evidence trigger cites the Grading a criterion section of `.prism/review/intent-scope.md` and restates none of its four conditions.

### T5: Write and sync the Evidence section in the shipping flow

- files: .prism/references/shipping-flow.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md
- proof: grep '^1\. \*\*Verify\.\*\*' .prism/references/shipping-flow.md | grep -q 'evidence.md' && grep '^1\. \*\*Verify\.\*\*' .prism/references/shipping-flow.md | grep -q 'After a fix part of .REVIEW.md.' && ! grep -q 'With no such commit, run nothing beyond the verify row' .prism/references/shipping-flow.md && grep '^4\. \*\*Sync the body\.\*\*' .prism/references/shipping-flow.md | grep -q 'evidence.md' && grep '^6\. \*\*Open the PR' .prism/references/shipping-flow.md | grep -q '## Evidence' && grep -q 'No machine-checkable criteria' .prism/references/shipping-flow.md && ! grep -q 'git diff --name-only' .prism/references/shipping-flow.md && test "$(grep -l '## Evidence' .claude/references/shipping-flow.md .codex/references/shipping-flow.md .cursor/references/shipping-flow.md | wc -l)" -eq 3 && cmp .prism/references/shipping-flow.md templates/install/.prism/references/shipping-flow.md && npx tsx --test scripts/ai-skills/one-review.test.ts
- proof fails on main: yes
- depends on: T3, T4

Step 1 runs verify whenever `REVIEW.md`'s After a fix step 1 would, naming its `evidence.md` trigger by pointer only, and its "With no such commit" sentence becomes "when neither trigger fires", so the PR stage never skips a run the review's step 1 makes.
The section's build cases (lead line, Stale line, header-only table, awaiting list, no `evidence.md`, delete) live in steps 4 and 6, and read `evidence.md`'s table per B2b's format without copying its column list.

### T6: Describe evidence grading and the Evidence section in docs/workflow.md

- files: docs/workflow.md
- proof: grep '^8\. ' docs/workflow.md | grep -q 'evidence.md' && grep '^9\. ' docs/workflow.md | grep -q 'evidence.md' && grep '^9\. ' docs/workflow.md | grep -q 'never edits source' && grep '^9\. ' docs/workflow.md | grep -q 'for at most two rounds' && grep '^10\. ' docs/workflow.md | grep -q 'Evidence' && grep 'The run ends with a reviewed draft PR\.' docs/workflow.md | grep -q 'proof for each criterion' && grep -q 'change a shared type or public API' docs/workflow.md && pnpm prism:crossref-lint
- proof fails on main: yes
- depends on: none

Each edit adds to the line it names; item 2's sentence goes right after "The run ends with a reviewed draft PR." and leaves its heading and merge text alone, because PRISM-670 rewrites them.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 4
  - T3 (blocking): the proof can't fail. Run on this tree, both greps print 0 and exit 1. After a correct change the second grep still exits 1, because it wants a count of 0, so the `&&` chain is dead and the `;` hands the exit code to `pnpm prism:build`, which passes before and after. No `proof fails on main: yes`, and no gotcha line says why it passes before the change. Split the checks so each exit code means something, for example `grep -q` for the presence checks and `! grep -q` for the absence check, and drop the aggregate build from the proof.
  - T5 (blocking): same defect. The leading `grep -c` is ignored because of the `;`, and `npx tsx --test scripts/ai-skills/one-review.test.ts` already passes on main (pass 7, fail 0), so the proof passes with no step 1, 4, or 6 edit made. Add presence greps for `evidence.md` in step 4's trigger and for the Evidence section in steps 4 and 6, chained with `&&`.
  - T5, AC-4 (blocking): requirement 15 has no failing evidence and the gotcha contradicts it. The gotcha says step 1 "gains no trigger text of its own", so step 1 in .prism/references/shipping-flow.md keeps "With no such commit, run nothing beyond the verify row". That sentence tells the PR stage to skip verify in exactly the case the widened REVIEW.md step 1 re-runs it (a fix to a path no check covers, and a push carrying a `retro:` commit). AC-4's shipping-flow arm (0 hits for `git diff --name-only`, and the file "still names the After a fix part") also holds on main, so it can't fail. Have T5 reword that sentence to defer to the widened trigger, and give AC-4 a grep that fails on main, such as the new step 1 text naming REVIEW.md's evidence trigger.
  - T2, T4, T6 (blocking): the proofs pass on the pre-change tree and no gotcha line says why. Observed on this tree: T2's grep exits 0, T4's `cmp REVIEW.md templates/install/REVIEW.md` exits 0 with review-md-delivery.test.ts at pass 9, fail 0, and T6's `pnpm prism:crossref-lint` exits 0. T4's proof can't see the REVIEW.md edit at all, since two files edited identically or left untouched compare equal. Add a presence grep per task (T4: `grep -c 'Grading a criterion' REVIEW.md` in step 1), or add the gotcha line the docs-task exemption needs.
  - T1, T2, T3, T5 (non-blocking): each proof ends in `pnpm prism:build`, which chains into the whole test suite, so it was not run. It also rewrites every host mirror, so four builders sharing one worktree can regenerate each other's half-edited sources. Narrow each proof to the task's own checks and leave the build to the verify stage.
  - T5 (non-blocking): T5's gotcha points step 1 at the evidence trigger T4 writes, and its Stale line follows the stale test T3 writes, but all six tasks say `depends on: none`, so they can build side by side. Add `depends on: T3, T4` to T5.
  - T3 (non-blocking): the second gotcha line over-corrects the owner. It says an `invalid` row routes by the owner rule, "not the `prism-intent` the module header names", but on a non-epic plan folder that rule does name `prism-intent`. Only an epic child or a flat plan goes to `prism-plan`. Reword so a builder doesn't send every `invalid` row to `prism-plan`.
  - T3, T5, AC-2 (non-blocking): the plan waits on #660 only in a Decision. scripts/ai-skills/hooks/verify/evidence.mjs doesn't exist in this worktree, so AC-2's positive control grep errors if the build runs first, and T3 and T5 are at the two-gotcha-line cap with no room for the wait. The epic's Merge order already holds B4 behind B2b, so mark T3 and T5 `[HITL]` or let the session hold the build.
  - AC-3, AC-8 (non-blocking): the Evidence lines cover less than the criteria claim. AC-3 greps four phrases but never checks the "table can't be read" condition. AC-8 checks only the heading order, so the narrowed AC section, the "Why this order" sentence, and the template's opening notes are unchecked.
  - plan (non-blocking, out of scope): .ai-skills/skills/prism-retro/shared.md tells the retro to "grade every criterion yourself against the diff", which will disagree with evidence grading. It isn't in Affected systems, so list it as a follow-up in the PR body.

## Decisions

- **Implementation waits for #660 to merge, and the first build step re-checks B2b's format against `scripts/ai-skills/hooks/verify/evidence.mjs` on `main`.** Every task that reads the `evidence.md` format cites B2b's spec and the module header, which exist only on the #660 branch today. Checked against that branch's header at b903826c, all of the spec's list holds: the `head:` line and the six columns in order, the four results and the five kinds plus `invalid`, met only on `pass` with an artifact other than `none`, no row for a well-formed human criterion, `humanEvidence` holding human lines on machine criteria, the header-only table, and full trimmed shas. The one difference the spec already handles: the header names `prism-intent` as owner of an `invalid` row, and B4 routes by the owner rule in `intent-scope.md`. Once #660 merges, re-check each of those items on `main`, plus anything the header gained since b903826c, and fix drift in `spec.md` through `prism-spec` before T3, T5, or the AC text changes; building against the unmerged branch lost because its review could still change the header. The session holds the build until that merge, and no task carries `[HITL]`, because the input is a merge on `main` the session can watch for, not a person's call. Until then AC-2's positive control, the grep on `evidence.mjs`, errors on a missing file.
- **Shipping-flow step 1 runs verify whenever `REVIEW.md`'s After a fix step 1 would, by pointing at that step rather than citing the Grading a criterion section itself.** Fit review round 3 asked that the re-verify trigger not be written out in both files; step 1 already runs "per the After a fix part of `REVIEW.md`", so a pointer keeps the trigger in `REVIEW.md` and the stale test in `intent-scope.md`, one home each. Challenge round 1 found the first wording kept step 1's "With no such commit, run nothing beyond the verify row", which skips verify in the cases `REVIEW.md`'s evidence trigger runs it, so step 1 now names that trigger by pointer and its closing sentence covers both triggers. Restating the evidence condition in shipping-flow lost because it is the drift the spec's one-statement rule exists to prevent.
- **This plan's criteria use the bare `Evidence (machine):` tag.** B2a (#659), which adds the kinds, hasn't merged, so the template defines none yet; B2b reads a bare tag as a legacy kind-`none` line, which review grades on its pass or fail. Writing kinds now lost because the tag would read as malformed against the template this branch carries.
- **B4 ships as one PR.** Most of its files are generated mirrors of six source edits that serve one feature, and the grading change without the PR body section, or the reverse, leaves the person reading proof from one place and grades from another. A stack lost because no part has value on its own.
- **`.ai-skills/skills/prism-retro/shared.md` goes in the PR body as an out-of-scope follow-up.** It tells the retro to "grade every criterion yourself against the diff", which will disagree with grading from `evidence.md` once B4 lands. It sits outside the spec's Affected systems, and the retro is a different stage with its own owner, so widening B4 for it lost to a follow-up PR or ticket under `.prism/rules/followup-scope.md`.
- **Task proofs check their own files and leave `pnpm prism:build` to the verify stage.** The build chains into the whole test suite and rewrites every host mirror, so a builder's proof could pass or fail on another task's half-edited source. Each proof instead greps the generated mirrors it lists, or compares them byte for byte where the copy is identical.

## Verification

<!-- What was run to prove the work, and what it showed. -->

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
