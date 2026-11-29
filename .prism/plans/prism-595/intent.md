---
title: Commit gate skips the plan checks once a plan is closed on the default branch
ticket: PRISM-595
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
size: small
---

## Problem

The commit gate's weakened-tests check can deny a commit on a branch whose plan is already closed. `findPlanFolder` in `scripts/ai-skills/hooks/commit-gate/checks.mjs` takes whatever chain file `resolvePlan` returns under `.prism/plans/<folder>/` as the governing plan, and no module in the hook runtime reads the `> Closed: YYYY-MM-DD` line `prism-retro` writes after the frontmatter. A closed folder stays in `.prism/plans/` for at least 90 days before Zoe archives it. So a follow-up branch named per `.prism/rules/followup-scope.md`, such as `u/prism-9-followup-x`, resolves the closed PRISM-9 plan, and a `PRISM-9 followup: ...` commit that removes a test line is checked against tasks that no longer govern the branch. The same cause reaches the other two plan-reading checks: the stop-path half of the stops check denies a follow-up's dependency or contract change for naming no task, and the size check judges follow-up work against a closed ticket's `size: small` intent.

Root cause: **verified**. A reproduction (scratchpad script `repro-595.sh`, run against `commit-gate.mjs` at d2af0122) built a repo with a PRISM-9 folder plan, cut `u/prism-9-followup-drop-stale-test`, removed one pre-existing test line, and fed the hook `git commit -m 'PRISM-9 followup: Drop a stale assertion' -- src/a.test.mjs`. With `> Closed: 2026-11-20` in `plan.md` the gate denied with "Commit gate (weakened tests): src/a.test.mjs loses 1 line, and the commit's subject names no task the plan holds", the same deny an open plan produced. The stops and size cases follow from the same `planFolder` value and were read from source (`loadContext`, `readSmallIntent`, and the `noTaskNamed` read in `checkStops`), not run.

Found while auditing hook false denies for PRISM-585 and split out because the fix sits in the commit gate. Ships before the 1.0.0 npm publish (Hunter's call, 2026-11-29).

## Proposed outcome

- A commit on a branch whose plan is closed on `origin/<defaultBranch>` is not judged against that plan: the weakened-tests check, the size check, and the stop-path half of the stops check all skip it, the way they already skip an archived plan. The config check, the flag denies, and the no-paths deny keep running.
- A commit on the ticket's own branch after its `retro:` commit, before the merge, is still judged against the plan, because the plan's Closed line is not on the default branch yet.
- An open plan is checked exactly as before.
- Closed means the dated `> Closed: YYYY-MM-DD` line before the plan's first `##` heading, the rule `scripts/ai-skills/plan-retro-line.ts` already applies.
- `.prism/architect/_toolkit/hook-runtime.md` (Commit gate) and the comments in `checks.mjs` and `test-guard.mjs` name a closed plan among the plans that skip the plan checks.

## Approach

Chosen: `findPlanFolder` returns null when the file `resolvePlan` found holds a dated Closed line in its copy on `origin/<defaultBranch>`, read with one `git show` through the existing `runGit`, falling back to HEAD when that ref is missing.
Rejected: reading the Closed line from disk, as the issue first framed it, because it would also silence all three plan checks on every CI fix pushed to the ticket branch after the retro, which `.prism/rules/workflow.md` produces routinely (up to three fix-and-push rounds after the retro push); prism-architect's verdict, 2026-11-29.
Unknown: none — the deny was reproduced on main, `CLOSED_LINE` in `plan-retro-line.ts` was read, and the size check already depends on the `origin/<defaultBranch>` ref this reads.

## Regression surface

- Open plans: the three plan checks must still run on a branch whose plan has no Closed line, or whose Closed line exists only on the branch. AC-2 and AC-3 guard both.
- Gate latency: one more git call per commit on a folder-plan branch, under the gate's 5-second per-call limit and its 21-second hook timeout. A failed or timed-out read counts as not closed, so the gate keeps checking, which is today's behavior.
- A Closed line quoted later in a plan, such as in a Decision, must not close it. AC-6 guards that.
- `resolvePlan` and its other caller, `compact-handoff.mjs`, are untouched, so a session compacting on a follow-up branch still finds the old plan to re-read.
- The existing suites for the gate (`commit-gate*.test.ts`) and `plan-retro-line.test.ts` must stay green.

## Security surface

The commit gate is a control, and this narrows when its plan checks fire. Turning them off for a ticket needs a dated Closed line on the default branch, which only lands through a reviewed merge, so an agent can't switch them off by editing its own branch's plan. The flag denies (`--no-verify`, `-a`, hook-path overrides, kill-switch assignments) and the config check are unaffected. No new input, secret, endpoint, or dependency.

## Design

not needed — no UI. The change is a hook-runtime script, its tests, and the prose that documents it.

## Acceptance criteria

- [ ] **AC-1** Given a folder plan whose `plan.md` carries `> Closed: <date>` on `origin/main`, When a follow-up branch commits a change that removes a test line present on main, under a subject that names no task, Then the weakened-tests check passes the commit. (REQ-1)
  - Evidence (machine): a new case in `scripts/ai-skills/commit-gate-test-guard.test.ts` (or `commit-gate.test.ts` through the hook entry point) builds that repo and runs the check → no deny · UNMET looks like: the deny "loses 1 line, and the commit's subject names no task the plan holds". The case fails on main, which `repro-595.sh` shows.
- [ ] **AC-2** Given the same repo with no Closed line anywhere, When the same commit runs, Then the weakened-tests check denies it with the "names no task the plan holds" reason. (REQ-1)
  - Evidence (machine): a paired case in the same file → deny matching that reason · UNMET looks like: the commit passes, which would mean the fix turned the check off for open plans.
- [ ] **AC-3** Given a ticket branch whose `plan.md` gained `> Closed: <date>` in a `retro:` commit on the branch while `origin/main` holds the plan without it, When a later commit on that branch removes a pre-existing test line under a subject naming no task, Then the weakened-tests check still denies it. (REQ-2)
  - Evidence (machine): a case in the same file → deny · UNMET looks like: the commit passes, the disk-read behavior the Approach rejected.
- [ ] **AC-4** Given a closed plan on `origin/main` whose `intent.md` says `size: small`, When a follow-up branch commits a diff past the small limits, Then the size check passes it. (REQ-2)
  - Evidence (machine): a case in `scripts/ai-skills/commit-gate-size.test.ts` → no size deny, beside an open-plan control that denies the same diff · UNMET looks like: a size deny quoting the limits on the closed case.
- [ ] **AC-5** Given a closed plan on `origin/main` with tasks, When a follow-up branch commits a change to a configured contract path under a subject naming no task, Then the stop-path half of the stops check passes it, while the same commit naming no paths is still denied. (REQ-2)
  - Evidence (machine): cases in `scripts/ai-skills/commit-gate-checks.test.ts` → no stop-path deny on the closed case, a deny on the open-plan control, and the no-paths deny unchanged · UNMET looks like: a stop-path deny on the closed case, or the no-paths deny gone.
- [ ] **AC-6** Given a plan on `origin/main` whose only Closed line is undated (`> Closed:` with no date) or sits after the first `##` heading, When a follow-up branch commits a pre-existing test-line removal under a subject naming no task, Then the plan counts as open and the weakened-tests check denies. (REQ-2)
  - Evidence (machine): two cases in the test-guard suite → deny on both · UNMET looks like: either commit passes.
- [ ] **AC-7** The hook's Closed-line pattern and `CLOSED_LINE` in `scripts/ai-skills/plan-retro-line.ts` are held equal by a test, because the hook runtime can't import the TypeScript lint. (REQ-2)
  - Evidence (machine): a test that compares the two patterns' `source` and `flags` passes, and changing either pattern by one character makes it fail · UNMET looks like: no such test, or one that still passes after the edit.
- [ ] **AC-8** Given a repo with no `origin/<defaultBranch>` ref and a dated Closed line in the HEAD copy of the plan, When a commit removes a pre-existing test line under a subject naming no task, Then the weakened-tests check passes it. (REQ-2)
  - Evidence (machine): a case in the test-guard suite with the remote ref deleted → no deny · UNMET looks like: a deny, or a hook error.
- [ ] **AC-9** `hook-runtime.md` (Commit gate), the header and JSDoc of `commit-gate/checks.mjs` (`loadContext`, `findPlanFolder`), and the known-misses list in `commit-gate/test-guard.mjs` say that a plan closed on the default branch skips the plan checks, and nothing in them still says only flat, archived, and missing plans skip. (REQ-1, REQ-2)
  - Evidence (human): source-verified read of each passage against the merged code, per `.prism/rules/architect-doc-verification.md` → every claim verified · UNMET looks like: a diverged or missing claim.
- [ ] **AC-10** `pnpm prism:check` passes on the branch head. (REQ-1, REQ-2)
  - Evidence (machine): the command exits 0 and its spec-scope lint reports no violation for `hook-runtime.md` · UNMET looks like: a non-zero exit or a spec-scope finding.

## Open questions

none — each judgment call below runs on its default, and prism-architect has already ruled on the two that shape the build.

## Decisions

- **OPEN — TBD, needs Hunter input only to veto.** Where the fix lives. **Default path (used until resolved):** in `findPlanFolder`, so a closed plan turns off all three plan checks. `resolvePlan` stays unchanged because `compact-handoff.mjs` should still find a closed plan after a compaction on a follow-up branch, and fixing `test-guard.mjs` alone would leave the same false deny in the stops and size checks. prism-architect agreed, 2026-11-29.
- **OPEN — TBD, needs Hunter input only to veto.** Which copy of the plan decides closure. **Default path (used until resolved):** the copy on `origin/<defaultBranch>`. Disk, HEAD, and the would-be tree all hold the same line on the ticket branch and on a follow-up, so none of them tells the two apart, and follow-ups branch from `origin/main` per `.prism/rules/git-conventions.md`. A file missing on that ref, or a read that fails, reads as open. prism-architect's recommendation, 2026-11-29.
- **OPEN — TBD, needs Hunter input only to veto.** No `origin/<defaultBranch>` ref. **Default path (used until resolved):** read the HEAD copy instead, because a repo with no remote has no merge for the post-retro case to matter in. Not reading closure at all was the alternative, and it would keep the false deny in every remote-less repo.
- **OPEN — TBD, needs Hunter input only to veto.** What counts as closed. **Default path (used until resolved):** a line matching `plan-retro-line.ts`'s `CLOSED_LINE` before the first `##` heading of the file `resolvePlan` returned (`plan.md`, or `spec.md` for an epic folder), with the hook keeping its own copy of the pattern and a test holding the copies equal. Matching any `> Closed:` line would let a quoted example in a Decision close a plan.
- **OPEN — TBD, needs Hunter input only to veto.** Size. **Default path (used until resolved):** `small`. The code change is a few dozen added lines in `scripts/ai-skills/hooks/commit-gate/`, one area, no new product file, and no stop path. Tests and the `hook-runtime.md` edit don't count toward the small limits. If `size.mjs` reads `standard` mid-build, the ticket goes on as standard per `.prism/architect/_toolkit/plan-chain-scripts.md` (Outgrowing).

<!--
REQ-1 is issue #595's stated outcome: no weakened-tests deny on the strength of a closed plan, with a test showing the deny on main and an open plan still checked.
REQ-2 is prism-architect's fit verdict of 2026-11-29: closure turns off all three plan checks, is read from origin/<defaultBranch> so the ticket branch keeps its checks after the retro, and uses the dated-line rule of plan-retro-line.ts.
-->
