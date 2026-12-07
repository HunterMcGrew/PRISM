---
title: Let the architect's ruling close small calls during a run
ticket: https://github.com/HunterMcGrew/PRISM/issues/683
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
size: standard
---

## Problem

During a run, three kinds of call stop and wait for the person even when `prism-architect` has already ruled or could rule: a fit review that reaches round 3 or later, a `proposed` AC adjustment, and a review finding left open after round 2 or a commit made after the last review. Each stop stalls the run on a call the architect can make. The person's trust model, set on 2026-12-06, is that they approve intents and proposals only, with no human code-review tier, and that they are asked a question only when the architect cannot answer it or is unsure.

Where the person is asked today:

- **Fit review.** `workflow.md`'s resume table asks the person from round 3, and `auto-approve.mjs` passes a round above 3 only on `round <n>: proceed by person`. `prism-architect` and `prism-plan` repeat the rule.
- **AC adjustments.** `acceptance-criteria.md`, `plan-authoring.md`, `writing-a-plan.md`, `skills-ecosystem.md` rule 4, and `prism-implement` say agents propose and humans accept or reject. `REVIEW.md` grades a proposed adjustment as a decision item that waits on the person.
- **Merge.** `merge-bar.mjs` fails on any last review line other than a bare `clean`, and on a source commit after the reviewed sha, so `git-conventions.md`, Who merges section, hands the merge to a person. `record.mjs` writes `clean, <d> decisions` so that a decision item blocks the merge too.

## Proposed outcome

- A fit review at round 3 or later closes on the architect's ruling, recorded as `round <n>: proceed by architect`, which `auto-approve.mjs` accepts. It goes to the person only when the architect marks the question intent-level or says he is unsure, and the person's go-ahead is still recorded as `proceed by person`.
- The architect accepts or rejects a `proposed` AC adjustment. An adjustment that changes what a criterion promises at the intent level still goes to the person.
- The architect rules on what review leaves open: Critical or Major findings still open after round 2, decision items, and commits after the last reviewed sha. When he rules them safe to merge, the session records that ruling in the plan, and `merge-bar.mjs` passes on it. Without a recorded ruling the bar fails as it does today. A ruling covers only commits up to its own sha, so a source commit after it still fails the bar. The person is asked only when the architect escalates.
- The bar passes on a recorded ruling. Nothing bypasses it. The main session's auto-mode safety check may still ask the person for an explicit go before a merge, which is outside PRISM's control.
- Unchanged: the person approves every intent, and every call the architect rates intent-level.
- Every ruling the architect makes this way is listed in the PR body with the scope changes, so the person can veto it later.
- The always-on rules stay at or under the 5,000-word ceiling. On `origin/main` at 2026-12-06 they total 4,990 words, so the rule edits must come out close to word-neutral.

## Approach

Chosen: extend the existing line grammars. Add an architect verdict to the fit-review grammar in `auto-approve.mjs`, and add an architect merge-ruling line that `merge-bar.mjs` reads beside the last review line. Then reword each rule location above so the architect rules and the person hears only an escalation.
Rejected: letting a bare `proceed` pass after round 3, or dropping the fit-review round cap. The cap exists so a ruling reads differently from a review round, and a bare `proceed` at round 4 today means a round ran with no ruling. Also rejected: a flag or exemption that skips `merge-bar.mjs`, because the bar is the evidence the trust model relies on in place of a human review.
Unknown: the exact shape of the merge-ruling line, where it lives (under `## Review` or its own section), and the sha it pins to. If it sits under `## Review`, `review/lines.mjs` must not read it as a review round, because `retro-trigger.mjs` reads those lines and a hidden non-clean round would skip the retro. The spec settles this.

## Regression surface

- `auto-approve.mjs`: `proceed by person` must still pass, and a bare `proceed` above round 3 must still fail. Its tests show a break.
- `merge-bar.mjs`: a plan with a non-clean last review line and no ruling must still fail, and so must a source commit or merge commit after the ruling. Its tests show a break.
- `retro-trigger.mjs` reads review lines through `lines.mjs`. A ruling line must not hide a non-clean round, or the retro report stops running on plans that need it. Its tests show a break.
- The always-on rules sit 10 words under the ceiling. `pnpm prism:build` fails the build when they go over.
- The rules ship to consumers through `prism update`, so a consumer's session starts merging on an architect ruling after the update. The release needs a CHANGELOG entry saying so.

## Security surface

This widens what an agent can approve. The session writes the ruling line that passes `auto-approve.mjs` and `merge-bar.mjs`, as it already writes fit-review lines. A session could write a ruling the architect never gave. The controls are the ruling's sub-bullet quoting the architect's verdict, the PR body listing every such ruling for the person's veto, and the main session's own merge safety check. No new input, secret, endpoint, or third-party script.

## Design

not needed — no UI change.

## Acceptance criteria

- [ ] **AC-1** Given a spec whose fit review reaches round 4, When the highest round line reads `round 4: proceed by architect`, Then auto-approval passes the fit-review condition
  - Evidence (machine): a test in the `auto-approve.mjs` suite runs the check on a fixture spec with rounds 1 to 3 failing and `round 4: proceed by architect` → no fit-review failure reported · UNMET looks like: the failure "after round 3 only ... passes" is reported for that fixture
- [ ] **AC-2** Given the same fixture, When the highest line instead reads `round 4: proceed by person`, Then auto-approval still passes, and When it reads a bare `round 4: proceed`, Then auto-approval still fails
  - Evidence (machine): two test cases in the `auto-approve.mjs` suite → the person line passes and the bare line reports the fit-review failure · UNMET looks like: either case flips
- [ ] **AC-3** Given a plan whose last review line is not a bare `clean`, When the plan records an architect ruling that the open items are safe to merge at the head, Then the merge bar passes
  - Evidence (machine): a test in the `merge-bar.mjs` suite builds a temp repo with a `1 critical, 0 major, 0 minor, 0 nit` line and a ruling at the head → exit 0 · UNMET looks like: exit 1 naming the review line
- [ ] **AC-4** Given the plan from AC-3 without the ruling, or with a ruling that escalates to the person, When the merge bar runs, Then it fails
  - Evidence (machine): two test cases in the `merge-bar.mjs` suite → exit 1 with the review-line reason in both · UNMET looks like: exit 0 in either case
- [ ] **AC-5** Given a recorded ruling at one sha, When a commit that changes source lands after that sha, Then the merge bar fails and names that commit
  - Evidence (machine): a test in the `merge-bar.mjs` suite adds a source commit after the ruling → exit 1 naming the commit's short sha · UNMET looks like: exit 0
- [ ] **AC-6** Given a plan whose last review round is not a bare `clean` and which records an architect ruling, When the retro trigger runs, Then it still reports that review line as a trigger
  - Evidence (machine): a test in the `retro-trigger.mjs` suite → output includes `review: <line>` · UNMET looks like: exit 1 with no review reason
- [ ] **AC-7** The rule text names the architect as the one who rules, with the person asked only on escalation
  - Evidence (machine): `grep -n -i "humans accept or reject\|humans decide\|people accept them\|human says yes" .prism/templates/acceptance-criteria.md .prism/architect/_toolkit/plan-authoring.md .prism/architect/_toolkit/skills-ecosystem.md .prism/architect/guides/writing-a-plan.md .ai-skills/skills/prism-implement/shared.md` → no match; positive control: the same grep on `origin/main` matches at least once in each file. `grep -n "proceed by architect" .prism/rules/workflow.md .ai-skills/skills/prism-architect/shared.md` → a match in each. `grep -n -i "architect" .prism/rules/git-conventions.md` → a match inside the Who merges section · UNMET looks like: an old phrase still matches, or a new one is missing
- [ ] **AC-8** The PR body lists every architect ruling made under this change
  - Evidence (machine): `grep -n -i "ruling" .prism/templates/pr-description.md .prism/references/shipping-flow.md` → a line saying architect rulings are listed with the scope changes · UNMET looks like: no match in either file
- [ ] **AC-9** Intent approval stays the person's
  - Evidence (machine): `git diff origin/main -- scripts/ai-skills/hooks/plan/approve.mjs` → empty, and `grep -n "intent.md\` always needs the person's approval" .prism/rules/workflow.md` → one match · UNMET looks like: a diff in `approve.mjs` or no match
- [ ] **AC-10** The always-on rules stay within the word ceiling and every check passes
  - Evidence (machine): `pnpm prism:check` → exit 0, including the rule-budget step · UNMET looks like: a non-zero exit, or the error "The always-on rules total ... over the 5000-word ceiling"

## Open questions

none
