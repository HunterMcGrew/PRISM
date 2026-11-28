---
title: Route post-intent questions to the architect; ask the person only for blocking intent changes
ticket: PRISM-575
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-28
approved_via: chat
size: standard
---

## Problem

Once an intent is approved, a run should build without stopping and wait on the person only when it truly can't go on. The person's ruling (2026-11-28): "the goal would be, continuous implementation based off the intent, unless something came up that was too unknown... To limit the amount of time... waiting on a user."

The workflow already sends scope questions and plan-challenge findings to `prism-architect` first. It still stops for the person in places where the build could go on:

- **Plan approval stops on every `auto-approve.mjs` exit 1.** The Approve section of `.ai-skills/skills/prism-plan/shared.md` asks the person on any failed condition. Most conditions are mechanical, and the planner could fix them and rerun: frontmatter, tasks, task count, files, and an unfinished challenge. Of the rest, an Affected systems miss is a scope question for the architect, and only an intent the person never approved, or a stop path the intent never named, needs the person.
- **An intent-level change the architect forwards blocks the run, whatever its reach.** In the person's words, it should not block when "it does change the design a little bit, but it's only a design in this one place and it didn't affect any of the other following PRs."
- **A review pauses for the person on any file outside the plan.** That is a scope change, and the workflow rule already routes scope changes through the architect (the "When a review pauses" section of `REVIEW.md`).
- **The architect's `don't proceed` stop dropped out of the Advancing stop list.** PRISM-572 (#576) dropped it when it trimmed `.prism/rules/workflow.md`, and the person confirmed it should come back.

## Proposed outcome

- Every question raised after the intent is approved goes to `prism-architect` first, through the workflow rule's Scope changes route. The run takes "the recommended or the most easiest, simplest path that matches the intent."
- The person is asked mid-run only when a question changes the intent or can't be derived from it, **and** it either blocks the build or would change later parts or PRs. The architect's verdict says whether later parts or PRs depend on the question.
- An intent-level question with local reach is built on the architect's default and listed as a veto point in the PR body and the closing summary, and it is posted inline through `review/post.mjs`. When that default would change an acceptance criterion, it is recorded as a `proposed` AC adjustment and a decision item, never built silently, because agents propose and people decide on criteria.
- Every architect-settled call is listed at each stop and in the PR body.
- `auto-approve.mjs` exit 1 maps each failed condition, by the name the script already prints, to one action:
  - **Mechanical.** frontmatter, tasks, task count, files, and challenge, including a blocking last round, which means the rounds aren't finished. The planner fixes it and reruns. `files: no git checkout above the plan folder` is the environment, so it is `blocked`.
  - **Affected systems.** It goes through the Scope changes rule. On a `proceed`, `prism-spec` runs again in a fresh context and amends the globs with the verdict as input, then `auto-approve.mjs` reruns.
  - **Stop paths.** `auto-approve.mjs` passes a stop-path file only when the spec's Affected systems fence lists that exact path as a line. `prism-spec` writes such a line only when the approved intent calls for that change, such as a new dependency or a contract edit. A stop-path need the intent doesn't name goes to the person.
  - **Intent not approved.** It stops for the person.
- A review's "file outside the plan" pause becomes a Scope changes item. A dispatched review returns it in its report, and the session routes it. The dependency, shared type or public API, and destructive git pauses stay person pauses.
- The Advancing stop list again carries a `don't proceed` verdict on work a task depends on, folded into the existing scope-change clause rather than added beside it.
- The intent approval stays the person's gate: "it is the anchor everything else is checked against" (issue #575).
- `.prism/rules/workflow.md` stays within its 975-word cap, and the always-on set stays within its 5,000-word ceiling. Per-stage detail lives in the stage skills, within the 120-line skill cap.

## Approach

Chosen: Classify the auto-approve conditions by name in `prism-plan`. Clear the two judgment conditions through routes that aren't the planner judging itself: a fresh-context `prism-spec` amendment for Affected systems, and an exact-path line, sourced from the approved intent, for stop paths. Rewrite the workflow lines with no net word growth.
Rejected: A waiver line the planner writes into `plan.md` to clear a failed condition after an architect `proceed`. It lost because approval would become the planner's self-assessment, which `auto-approve.mjs` exists to prevent. Clearing stop paths on an architect `proceed` alone also lost: it conflicts with the General section of `.prism/rules/code-standards.md` ("Do not introduce new dependencies without approval") and with the review's dependency pause, which stays.
Unknown: Whether the rewritten Advancing and Scope changes lines fit the 3 words left under workflow.md's cap. The figure 972 of 975 comes from the brief and was not recounted here. Also unchecked: whether prism-plan's loaded lines stay under 120 once the condition mapping lands (`scripts/ai-skills/skill-loaded-lines.test.ts`).

## Regression surface

- **Plan approval.** `scripts/ai-skills/plan-auto-approve.test.ts` covers today's conditions. The stop-path exemption must not pass a file that only a glob matches, or one whose case differs. Either would reopen the directory-hiding hole the stop-path globs close.
- **Commit gate.** Its Stops check reads the same stop-path lists (`.prism/architect/_toolkit/hook-runtime.md`, Commit gate) and keeps requiring a task carrying `new dependency:` for a dependency change. The exemption lives only in `auto-approve.mjs`, so the gate must not change.
- **Approval guard.** `scripts/ai-skills/approve-guard.test.ts` and `scripts/ai-skills/hooks/approve-guard.mjs` reference auto-approve. The intent approval path through `approve.mjs` must not change.
- **Docs that restate the condition list.** `.prism/architect/_toolkit/plan-chain-scripts.md` (its Auto-approval and Stop paths sections) says no listed file may be on a stop path, without qualification. The `auto-approve.mjs` JSDoc header says the same. Both go stale when the script changes, and a diverged architect-doc claim is Major. `docs/workflow.md`, `AGENTS.md`, `.prism/rules/implementation-task-detail.md`, and `.ai-skills/skills/prism-challenge/shared.md` also mention auto-approve and need a sweep.
- **Generated mirrors.** `.codex/`, `.cursor/`, and `templates/install/` copies of the changed rule, skills, and architect doc are regenerated by `pnpm prism:build`, and its drift check catches a stale one.
- **Always-on budget.** The word-cap check from PRISM-572 fails the build when workflow.md or the always-on set goes over.

## Security surface

none — the change edits workflow prose and one condition in a local plan-approval script. No input from outside the repo, no auth, no secrets, and no new endpoint. The approval guard and `approve.mjs` are unchanged, and the stop-path exemption only narrows which files the script stops on, using a spec line that comes from the approved intent.

## Design

not needed — no UI. The change is workflow rules, stage skills, and one script.

## Acceptance criteria

- [ ] **AC-1** Given a plan whose `auto-approve.mjs` run fails only on a mechanical condition (frontmatter, tasks, task count, files, or challenge, a blocking last round included), When the plan stage handles exit 1, Then the planner fixes and reruns without asking the person, and `files: no git checkout above the plan folder` is reported as `blocked`.
  - Evidence (human): read the Approve section of `.ai-skills/skills/prism-plan/shared.md` → each named condition maps to fix-and-rerun, with the no-checkout case mapped to `blocked`, and no person ask on these · UNMET looks like: exit 1 still asks the person for any of them, or a condition is unmapped.
- [ ] **AC-2** Given an `affected systems` failure, When the plan stage handles it, Then it goes through the workflow rule's Scope changes route, and on `proceed` `prism-spec` runs again in a fresh context to amend the globs before `auto-approve.mjs` reruns.
  - Evidence (human): read the prism-plan Approve section and `.prism/rules/workflow.md` Scope changes → the route names the Scope changes rule and the `prism-spec` re-run, with no planner-written waiver · UNMET looks like: the planner edits `spec.md`, writes a waiver into `plan.md`, or asks the person on a `proceed`.
- [ ] **AC-3** Given a task file on a stop path, When `spec.md`'s Affected systems fence lists that exact path as a line, Then `auto-approve.mjs` passes it; a match by glob only, or by a path whose case differs, still fails as a stop path.
  - Evidence (machine): `pnpm prism:test` with new `plan-auto-approve.test.ts` cases → an exact-path case exits 0, and both the glob-only control and the case-mismatch control exit 1 with `stop paths failed` · UNMET looks like: an exact path still fails, or either control passes.
- [ ] **AC-4** Given the spec stage writes Affected systems, When a task needs a stop-path file, Then `prism-spec` lists that exact path only when the approved intent calls for that change, and a stop-path need the intent doesn't name goes to the person.
  - Evidence (human): read `.ai-skills/skills/prism-spec/shared.md` → it states the intent-sourced exact-path rule and the person route · UNMET looks like: the spec stage may list a stop path on an architect verdict alone, or the rule is absent.
- [ ] **AC-5** Given a question raised after the intent is approved, When the architect rules on it, Then the person is asked mid-run only when the question is intent-level and either blocks the build or would change later parts or PRs; a local intent-level question is built on the architect's default and listed in the PR body and closing summary and posted inline; a default that would change an acceptance criterion becomes a `proposed` AC adjustment and a decision item.
  - Evidence (human): read workflow.md (Advancing, Scope changes) and `.ai-skills/skills/prism-implement/shared.md` → all three branches are stated, and the architect's verdict is asked to say whether later parts or PRs depend on the question · UNMET looks like: any intent-level change still stops the run, or an AC-changing default is built without a proposed adjustment.
- [ ] **AC-6** Given workflow.md's Advancing paragraph, When it lists where the run stops, Then the list includes a `prism-architect` `don't proceed` verdict on work a task depends on, and the Approval paragraph sends `plan.md` to the person only when exit 1 names a condition only the person clears.
  - Evidence (human): read `.prism/rules/workflow.md` → the `don't proceed` stop and the narrowed Approval clause are both present · UNMET looks like: either is missing, or Approval still sends every exit 1 to the person.
- [ ] **AC-7** Given the "When a review pauses" section of `REVIEW.md`, When a diff or fix touches a file outside the plan, Then that item goes through the workflow rule's Scope changes route instead of pausing for the person, while the dependency, shared type or public API, and destructive git pauses are unchanged.
  - Evidence (human): read the "When a review pauses" section of `REVIEW.md` → three person pauses remain word-for-word in meaning, and the outside-the-plan trigger names Scope changes · UNMET looks like: the outside-the-plan trigger still pauses for the person, or another pause changed.
- [ ] **AC-8** The intent approval stays the person's gate: `intent.md` still needs the person's chat approval, and `approve.mjs` and `approve-guard.mjs` are unchanged.
  - Evidence (machine): `git diff main -- scripts/ai-skills/hooks/plan/approve.mjs scripts/ai-skills/hooks/approve-guard.mjs` prints nothing, and workflow.md's Approval still opens with `intent.md` always needing the person's approval · UNMET looks like: either file changed, or the intent gate is weakened.
- [ ] **AC-9** Every restatement of the stop-path condition agrees with the script, and the budgets hold: `.prism/architect/_toolkit/plan-chain-scripts.md` (its Auto-approval and Stop paths sections) and the `auto-approve.mjs` JSDoc describe the exact-path exemption, workflow.md is at or under 975 words, the always-on set is at or under 5,000, and prism-plan's loaded lines pass the skill cap.
  - Evidence (machine): `pnpm prism:check` exits 0, including the always-on word-cap check and `skill-loaded-lines.test.ts`; `git grep -n "stop path" .prism/architect/_toolkit/plan-chain-scripts.md` shows the exemption · UNMET looks like: a cap check fails, or either restatement still says no listed file may be on a stop path without qualification.

## Open questions

none

<!--
Architect fit verdicts (prism-architect, 2026-11-28), recorded so the spec stage starts from them:
- Q1 placement under the word cap: proceed. Rewrite the existing scope-change clause in Advancing to carry the don't-proceed stop; narrow the Approval clause; the condition mapping lives in prism-plan.
- Q2 exit-1 classes: proceed with changes. A blocking last round is mechanical, not judgment; Affected systems goes through the Scope changes rule, not straight to the architect; the no-checkout files case is blocked.
- Q3 clearing a judgment failure: proceed with changes. A fresh-context prism-spec amendment clears Affected systems; a stop path clears only by an exact Affected systems line the approved intent calls for, so code-standards and the review's dependency pause stay consistent.
- Q4 the mid-run ask: proceed with changes. Add the AC-adjustment guard; the verdict says whether later parts or PRs depend on the question.
- Q5 REVIEW.md pauses: proceed with changes. Only the outside-the-plan trigger changes, worded as Scope changes.
- Q6 size: proceed. Standard, one PR, no stack, because the parts have no value apart.
- None of the six changes the approved direction. Architect's still-open note: contract stop paths stay on the intent rule too, not on an architect proceed; revisit only if a real run stalls on it.
-->
