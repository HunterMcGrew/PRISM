---
Number: 0092
Title: The Architect Rules What Review Leaves Open
Status: accepted
Date: 2026-12-07
---

> Amends [ADR-0091](./0091-the-main-session-merges-on-the-bar-with-no-flag.md).

## Context

ADR-0091 let the main session merge whenever `merge-bar.mjs` passes at the PR head and CI is green. The bar failed on any last review line other than a bare `clean`, and on a source commit after the reviewed sha, and each failure handed the merge to a person. A `clean, <d> decision(s)` line failed it too, because `REVIEW.md` defined a decision item as a call only the person could make.

Two other calls also stopped a run for the person. A fit review still failing at round 3 went to the person, and `auto-approve.mjs` passed a round above 3 only on `proceed by person`. A `proposed` AC adjustment waited for a person to accept or reject it.

The trust model Hunter set on 2026-12-06 is that the person approves intents and proposals only, with no human code-review tier, and is asked a question only when `prism-architect` can't answer it or is unsure. Each of these stops waited on a call the architect can make. The intent that changes them, `.prism/plans/prism-683/intent.md`, was approved by Hunter on 2026-12-06.

## Decision

**`prism-architect` rules on a fit review that fails round 3, on a `proposed` AC adjustment, and on what review leaves open before a merge. The person is asked only when he escalates.**

- **Fit review.** After a failing round 3 is revised, the architect rules once on the revised spec as round 4, recorded as `round 4: proceed by architect`. `auto-approve.mjs` passes that line, and `proceed by person`, at any round. A bare `proceed` above round 3 still fails, because it means a round ran with no ruling. A failing round with an `intent-level` sub-bullet, and any failing line from round 4, goes to the person.
- **AC adjustments.** The architect accepts or rejects a `proposed` adjustment, and the session records his answer with a sub-bullet quoting him. An adjustment that changes what a criterion promises at the intent level goes to the person.
- **Merge.** The session records the architect's ruling under `## Review`, after the record line it rules on:

  ```markdown
  - architect ruling at <sha>: merge
    - prism-architect: "<his verdict, quoted>"
  ```

  `review/lines.mjs` reads it through `readMergeRuling`, and `readReviewLines` never returns it, so `retro-trigger.mjs` still sees the non-clean round. `merge-bar.mjs` passes a last line that is not a bare `clean` when a `merge` ruling after it counts: the line parses, its quote sub-bullet has text, no `escalate` follows the same record line, the record line is not a non-clean round 1, and the ruling sha descends from the reviewed sha and the head can reach it. The commit walk then starts at the ruling sha, so a source commit after the ruling fails the bar again, while `defaultBranch` is still read at the reviewed sha. He escalates any item that would reverse a ruling the person recorded, or that changes the approved intent's outcome or the foundation it builds on.

ADR-0091 stands otherwise: the bar and green CI at the PR head are still the merge condition, nothing skips the bar, and a reviewer or subagent never merges.

Alternatives considered:

- **A bare `proceed` passing after round 3, or no round cap.** Rejected. A bare `proceed` at round 4 is what a round with no ruling looks like, so the gate could no longer tell the two apart.
- **A flag or exemption that skips `merge-bar.mjs`.** Rejected. The bar is the evidence the trust model relies on in place of a human review.
- **A separate `## Merge ruling` section.** Rejected. It needs a new heading in both plan templates and every copy of them, and the line would have to name the round and sha it rules on, which its position under `## Review` already gives.
- **A ruling written as a review record variant.** Rejected. `merge-bar.mjs` and `retro-trigger.mjs` read the last record line, so the ruling would become that line and hide a non-clean round from the retro.
- **A writer script for the ruling, like `review/record.mjs`.** Rejected. The session already writes fit-review lines by hand, and the bar validates the ruling when it reads it, so a writer would be a second home for the grammar that catches nothing the bar misses.
- **Pinning the ruling to the reviewed sha.** Rejected. It could not cover a source commit made after the review, one of the things the architect rules on.

## Consequences

- **Positive:** a run no longer stalls on a fit review past round 3, a proposed AC adjustment, or an open review finding, when the architect can make the call. The person still approves every intent and hears every call the architect rates intent-level or is unsure of.
- **Negative:** the session writes the line that passes `auto-approve.mjs` and `merge-bar.mjs`. Neither script can tell a real ruling from one the session made up. The bar checks that the quote sub-bullet exists and has text, not that the architect said it. The controls are that quote, the PR body listing every architect ruling with the scope changes so the person can veto one, and the explicit in-session yes each session still needs before it merges. ADR-0091 notes that this check was not re-tested when the flag went, and this change does not re-test it either.
- **Negative:** a Critical or Major finding still open after review round 2 can now merge on one agent's ruling, with no person reading it first. Whether a finding is intent-level, and so the person's call, is the architect's judgment, and no script checks it.
- **Negative:** the parts of this decision with no script behind them are text only. No script reads AC adjustments, so the architect's acceptance is recorded but never checked. `auto-approve.mjs` accepts `proceed by architect` at any round, so the rule that he rules once, at round 4, after a revised round 3, lives only in the workflow rule and the skills.
- **Negative:** a consumer's session starts merging on a recorded architect ruling, and closing a fit review on his ruling, after `prism update`, with no opt-in. The CHANGELOG entry names the change.
- **Neutral:** an `escalate` ruling holds until a new review round, even with a `merge` written after it, because the call is the person's by then. A new review round voids any ruling above it.

## References

- `.prism/plans/prism-683/intent.md` and `.prism/plans/prism-683/spec.md`
- `.prism/rules/git-conventions.md` § Who merges, and `.prism/rules/workflow.md`, the fit-review row and Advancing
- `REVIEW.md`, the decision-item paragraph and the Record bullet, which hold the ruling grammar
- `scripts/ai-skills/hooks/review/lines.mjs`, `scripts/ai-skills/hooks/review/merge-bar.mjs`, and `scripts/ai-skills/hooks/plan/auto-approve.mjs`
- [ADR-0091](./0091-the-main-session-merges-on-the-bar-with-no-flag.md), whose bar failure cases this changes
