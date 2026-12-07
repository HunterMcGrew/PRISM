---
title: Route found work by scope, and park out-of-scope work as a proposal
ticket: https://github.com/HunterMcGrew/PRISM/issues/688
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
size: standard
---

## Problem

Work found during an implementation has no rule that separates "close enough to do now" from "needs its own approval". `.prism/rules/followup-scope.md` picks a vehicle (fold into the PR, a follow-up PR, or a new ticket), but it does not say whether the session may take the first two without asking, and its third vehicle sends the work to `prism-start-ticket`, whose Tracker writes section waits for a yes on every write. During an unattended run there is no one to say yes, so out-of-scope work is either dropped, folded in where it does not belong, or held until the person returns.

The person's trust model, set on 2026-12-06, is that they approve intents and proposals only. Small work close to the active ticket's scope should go ahead, and work in a different area should become a proposal that waits for approval in one place. The person chose a GitHub issue with a `proposal` label as that place, over a folder or Notion. The label already exists on the repo.

Where found-work behavior is stated today:

- `.prism/rules/followup-scope.md`, the vehicle table, the same-scope test, and the scope-fit gate. `AGENTS.md` carries a generated copy.
- `.prism/rules/workflow.md`, Scope changes paragraph: a change that follows from the approved outcome goes ahead as a `## Decisions` entry, and anything else gets a `prism-architect` fit verdict.
- `.ai-skills/skills/prism-implement/shared.md`, Build section: "Stay in the local frame" sends out-of-frame work to `## Cleanup Items` or a follow-up, and "Scope the intent didn't name" holds the scope-change detail.
- `.ai-skills/skills/prism-start-ticket/shared.md`, the Follow-up work paragraph and the Tracker writes gate.
- `.ai-skills/skills/prism-architect/shared.md`, `prism-debug/shared.md`, and `prism-retro/shared.md` each route found work through `followup-scope.md`.
- `.prism/references/shipping-flow.md` step 6, and `.prism/rules/pr-description.md`, list every `OPEN` Decision and scope change in the PR body so the person can veto one.
- `.ai-skills/skills/prism-product/shared.md` already handles a repo with no tracker by giving a proposal as paste-ready markdown and filing nothing.

## Proposed outcome

- **Close-to-scope work goes ahead without asking.** Found work is close to scope when it passes the same-scope test `followup-scope.md` already uses (file overlap, the same thread of thought, a size one focused PR can carry, the same owning persona) and it serves the approved outcome. It takes the existing vehicles: fold into the open PR before merge, or a follow-up PR with no ticket after. Each one is listed in the PR body so the person can veto it.
- **Over-engineering guard.** Work that only improves code near the change, without serving the approved outcome, is not close to scope however small it is. It becomes a proposal or a `## Cleanup Items` entry. This stops a run from widening itself one small fold-in at a time.
- **Out-of-scope work becomes a proposal.** The session files one tracker issue with the `proposal` label and the draft intent in the issue body, so the person can read it without opening a worktree. Filing a proposal is one `gh issue create --label proposal`, with no edit, close, assignment, or link to another issue. The label comes off when the person approves the intent.
- **The run never stops for a proposal.** Filing one is not on the workflow rule's stop list, and every proposal filed during a run is listed in the PR body with its issue link.
- **Nora's gate stays consistent.** `prism-start-ticket`'s Tracker writes section names the one exemption: a new `proposal`-labeled issue filed mid-run needs no per-write yes, because it touches no existing ticket and nothing is built until the person approves its intent. The session files it directly, without dispatching `prism-start-ticket`, because Nora's flow also creates a branch and checks readiness, which a parked draft should not trigger.
- **A repo with no tracker** gets the proposal as a `PROPOSAL` entry in the active plan's `## Decisions`, holding the draft intent, plus the same PR body list. Nothing is filed. A squash merge keeps the PR body on the default branch, so the proposal outlives the branch.
- **Business-agnostic.** The tracker is whatever `.ai-skills/config.json` names under `ticketSystem`. The rule text names the tracker and the label, not GitHub, and the `gh` command is the GitHub form of the step.
- **Word budget.** The always-on rules stay at or under the 5,000-word ceiling. On `origin/main` at 2026-12-06 they total 4,990 words, so the rule edits must come out close to word-neutral.

## Approach

Chosen: extend `followup-scope.md` with the close-to-scope test, the outcome guard, and the proposal vehicle, replacing the sentences they make false rather than adding beside them. Then point `workflow.md` Scope changes, `prism-implement`, `prism-start-ticket`, `prism-intent` (removing the label on approval), and shipping-flow step 6 at it.
Rejected: a `.prism/proposals/` folder or a Notion page as the holding place. The person chose the tracker label, and a folder would need its own reader, audit lane, and archive path that nothing else in the repo has. Also rejected: dispatching `prism-start-ticket` to file the proposal, because its flow creates a branch and runs the readiness check.
Unknown: whether any script or audit lane reads the `OPEN` Decision marker in a way a new `PROPOSAL` marker would need to match, such as `tasks.mjs`, `review/reconcile.mjs`, or Zoe's `open-stale` verdict. Unchecked; the spec settles it. Also unknown: which existing sentences in `followup-scope.md` and `workflow.md` the new text can replace to stay word-neutral, which the spec works out with `countRuleWords`.

## Regression surface

- The always-on rules sit 10 words under the ceiling, and PRISM-683 needs its own edits to be word-neutral against the same total. `pnpm prism:build` fails when the total goes over.
- PRISM-683 edits `workflow.md` (the resume table and Advancing), `shipping-flow.md` step 6, and the PR description template. This change edits `workflow.md` Scope changes and the same step 6 sentence, so it builds after 683 merges and merges `origin/main` first.
- `pnpm prism:spec-scope-lint` fails a skill or rule change the plan does not name, so the plan names every skill and rule path.
- Consumers get the rule through `prism update`, so a consumer's session starts filing `proposal`-labeled issues mid-run. The release needs a CHANGELOG entry saying so, and a consumer repo without the label needs the step to create it or say how.
- The skill line caps in `scripts/ai-skills/skill-loaded-lines.test.ts` fail a skill that grows past its allowance.

## Security surface

This lets the session write to the tracker without a per-write yes, which it cannot do today. The write is limited to creating a new issue with the `proposal` label; it edits, closes, labels, or assigns no existing issue. The issue body holds a draft intent, which could quote code or plan text, so it inherits whatever visibility the tracker has. No new secret, endpoint, or third-party script.

## Design

not needed — no UI change.

## Acceptance criteria

- [ ] **AC-1** `followup-scope.md` states the close-to-scope test with the outcome guard, and the session acts on it without asking
  - Evidence (machine): `grep -n -i "approved outcome" .prism/rules/followup-scope.md` → a match in the vehicle section; `grep -n -i "without asking" .prism/rules/followup-scope.md` → a match; positive control: both greps on `origin/main` return no match · UNMET looks like: either grep has no match on the branch
- [ ] **AC-2** `followup-scope.md` names the proposal vehicle: a tracker issue with the `proposal` label, the draft intent in its body, and the label removed on the person's approval
  - Evidence (machine): `grep -n "proposal" .prism/rules/followup-scope.md` → a line naming the label and the draft intent in the body; `grep -n -i "proposal" .ai-skills/skills/prism-intent/shared.md` → a line removing the label on approval · UNMET looks like: no match in either file
- [ ] **AC-3** Nora's tracker gate names the proposal exemption and nothing wider
  - Evidence (machine): `grep -n "proposal" .ai-skills/skills/prism-start-ticket/shared.md` → a match in the Tracker writes section saying a new `proposal`-labeled issue needs no per-write yes · UNMET looks like: no match, or a match that exempts edits, closes, or assignments
- [ ] **AC-4** Filing a proposal does not stop the run
  - Evidence (machine): `git diff origin/main -- .prism/rules/workflow.md` adds no stop condition to the Advancing paragraph's "The run stops only at" sentence, and `grep -n -i "proposal" .prism/rules/workflow.md` → a match in the Scope changes paragraph · UNMET looks like: a proposal named in the stop list, or no match in Scope changes
- [ ] **AC-5** The PR body lists every proposal filed and every fold-in taken during the run
  - Evidence (machine): `grep -n -i "proposal" .prism/references/shipping-flow.md` → a match in step 6 naming proposals with their issue links · UNMET looks like: no match in step 6
- [ ] **AC-6** A repo with no tracker records the proposal in the plan instead of filing it
  - Evidence (machine): `grep -n "PROPOSAL" .prism/rules/followup-scope.md` → a line naming the `## Decisions` entry and the no-tracker case · UNMET looks like: no match
- [ ] **AC-7** The rule text stays tracker-agnostic
  - Evidence (machine): `grep -n -i "github\|gh issue" .prism/rules/followup-scope.md` → no match; positive control: `grep -n "ticketSystem\|tracker" .prism/rules/followup-scope.md` → a match · UNMET looks like: a GitHub-specific name in the rule, or no tracker reference
- [ ] **AC-8** The always-on rules stay within the word ceiling and every check passes
  - Evidence (machine): `pnpm prism:check` → exit 0, including the rule-budget step and `prism:spec-scope-lint` · UNMET looks like: a non-zero exit, or the error "The always-on rules total ... over the 5000-word ceiling"

## Open questions

none
