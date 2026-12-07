---
title: Let the architect's ruling close small calls during a run
ticket: https://github.com/HunterMcGrew/PRISM/issues/683
stage: spec
status: draft
---

## Requirements

1. `auto-approve.mjs` reads `round <n>: proceed by architect` as a fit-review verdict, and a highest line reading it passes the fit-review condition at any round. A fixture with rounds 1 to 3 failing and `round 4: proceed by architect` reports no fit-review failure. (AC-1)
2. `round <n>: proceed by person` still passes at any round, and a bare `proceed` above round 3 still fails. The failure text names both passing forms. (AC-2)
3. `review/lines.mjs` reads one more line shape under `## Review`, the merge ruling (Design, The merge ruling line), through a new export. `readReviewLines` never returns a ruling line. (AC-3, AC-6)
4. `merge-bar.mjs` passes a plan whose last review line is not a bare `clean` when a valid `merge` ruling follows that line and every commit after the ruling's sha is exempt under the existing walk. (AC-3)
5. With no ruling after the last review line, an `escalate` ruling, a malformed ruling, or a ruling that doesn't count (Design, When a ruling counts), the bar fails and prints the same review-line reason it prints today. (AC-4)
6. A commit after the ruling's sha that changes files outside the plan folder fails the bar, and the reason names the commit's short sha. A merge commit after the ruling's sha is judged by the same rule as one after the reviewed sha. (AC-5)
7. `retro-trigger.mjs` behaves as before: a plan with a non-clean review line followed by a `merge` ruling still prints `review: <line>`. A test in its suite shows it. (AC-6)
8. The rule text names `prism-architect` as the one who rules on a fit review from round 3, a `proposed` AC adjustment, and what review leaves open before a merge, and asks the person only on his escalation (Design, Rule and doc text). The AC-7 phrases are gone from the five files it names, `proceed by architect` appears in `workflow.md` and the `prism-architect` skill, and the Who merges section of `git-conventions.md` names the architect. (AC-7)
9. An AC adjustment that changes what a criterion promises at the intent level still goes to the person, and so does any call the architect marks intent-level or unsure. (Proposed outcome)
10. `shipping-flow.md` says the PR body lists every architect ruling with the scope changes, so the person can veto one. (AC-8)
11. `approve.mjs` is unchanged, and `workflow.md` keeps the sentence that `intent.md` always needs the person's approval. (AC-9)
12. The always-on rules stay at or under 5,000 words, and `pnpm prism:check` exits 0 (Design, Word budget). (AC-10)
13. `CHANGELOG.md` gets an Unreleased entry saying a consumer's session now merges on a recorded architect ruling after `prism update`. (Regression surface)

## Options considered

- **The merge ruling as its own line under `## Review`, bound to the review line it follows by position. Chosen.** It sits next to the line it rules on, `RECORD_LINE` in `review/lines.mjs` already skips it because it doesn't open with `review`, and a later review round appended by `record.mjs` voids it with no extra field. No template or heading changes.
- **A separate `## Merge ruling` section. Rejected.** It needs a new heading in `.prism/templates/plan.md`, `plan-small.md`, and every copy of both, and the line would have to name the round and sha it rules on, which position already gives under `## Review`.
- **A ruling written as a review record variant that `RECORD_LINE` matches, such as `- review ruling at <sha>: merge`. Rejected.** `merge-bar.mjs` and `retro-trigger.mjs` read the last record line through `readReviewLines`, so the ruling would become the "last review line" and hide a non-clean round from the retro, which the intent's Regression surface names.
- **A writer script for the ruling, like `review/record.mjs`. Rejected.** The session already writes fit-review lines by hand, and `merge-bar.mjs` validates the ruling when it reads it, so a writer adds a second place for the grammar without catching anything the bar misses.
- **Pinning the ruling to the reviewed sha. Rejected.** It could not cover a source commit after the review, one of the three things the intent says the architect rules on. Pinned to the head he read, it covers those commits, and a commit after it fails the bar (AC-5).
- **A bare `proceed` passing after round 3, or no round cap. Rejected by the intent's Approach:** a bare `proceed` at round 4 means a round ran with no ruling.
- **A flag or exemption that skips `merge-bar.mjs`. Rejected by the intent's Approach:** the bar is the evidence the trust model relies on.
- **Existing code reused.** `FIT_REVIEW_ATTEMPT` in `auto-approve.mjs` is the model for failing loudly on a ruling-shaped line that doesn't parse instead of skipping it. `sectionBody` in `plan/frontmatter.mjs` and the section walk in `readReviewLines` are the reader's base. The commit walk in `checkMergeBar`, as PRISM-681 leaves it, is reused unchanged from a new starting sha. No existing helper reads a line that follows a record line, so the reader is new.

## Design

### Fit review

`FIT_REVIEW_LINE` in `scripts/ai-skills/hooks/plan/auto-approve.mjs` gains `proceed by architect` as a fourth passing form beside `proceed by person`. `checkFitReview` returns no failure when the highest line is `proceed by architect` or `proceed by person`, at any round. A bare `proceed` keeps its round-3 cap, and its failure text becomes `after round 3 only "proceed by architect" or "proceed by person" passes`. Passing at any round keeps the code to one branch, and a `proceed by architect` below round 4 means the same as a `proceed` the architect returned, so allowing it opens nothing.

The architect returns `round <n>: proceed by architect` only as a ruling after round 3 has failed, with one sub-bullet giving his reason. When he finds the question intent-level or is unsure, he returns a failing verdict with an `intent-level` or `unsure` sub-bullet, the resume table sends it to the person, and their go-ahead is recorded as `proceed by person` as today. The gate never reads sub-bullets (`plan-chain-scripts.md`, Auto-approval section), so `unsure` needs no code.

### AC adjustments

A `proposed` AC adjustment goes to `prism-architect`, who accepts or rejects it. The session records his ruling in the adjustment's Status, or in the open-question Decision on a plan folder, with a sub-bullet quoting him. One that changes what the criterion promises at the intent level goes to the person, as today. No script reads adjustments, so this is text only. With the ruling recorded before review, `REVIEW.md` no longer needs to grade a pending adjustment as a decision item that waits on the person: an accepted one is graded against its Proposed text, and only an escalated one stays a decision item.

### The merge ruling line

The line goes under `## Review`, after the record line it rules on, and the session writes it:

```markdown
- architect ruling at <sha>: merge
  - prism-architect: "<his verdict, quoted>"
```

- **Grammar.** `- architect ruling at <sha>: <verdict>`, where `<sha>` matches `[0-9a-f]{7,40}` and `<verdict>` is `merge` or `escalate`. The line may open with leading whitespace, like a record line.
- **The quote.** The next line is an indented sub-bullet `- prism-architect: "<text>"` with non-empty text. It is the security control the intent names, so the bar checks it is there. It opens with `prism-architect:`, so `RECORD_LINE` can never read it as a record line.
- **The sha.** The head the architect read when he ruled, which is the head the failing `merge-bar.mjs` run was given, cut to 8 characters as `record.mjs` cuts its sha. The session commits the line as `plan: record architect ruling`, a plan-folder commit the walk already exempts.
- **A stack part.** The ruling takes the part of the record line it follows, so it needs no marker of its own.

`review/lines.mjs` exports `readMergeRuling(text)`, with its type in `lines.d.mts`. It reads `## Review` through `sectionBody`, as `readReviewLines` does, and looks only at lines after the last record line. A line there whose trimmed text, after a leading `- `, opens with `architect ruling` in any case is a ruling attempt. It returns `null` when there is none, and otherwise the last attempt as `{ sha, verdict, line, problem }`. `problem` is `null` for a valid ruling, and otherwise a sentence naming what failed: the grammar, or the missing quote. `sha` and `verdict` are `null` when the grammar failed. A ruling above the last record line is never returned, because a later round replaced the review it ruled on.

### When a ruling counts

`checkMergeBar` reads the last record line as today, then `readMergeRuling`. A `merge` ruling counts when all of these hold:

1. `problem` is `null`.
2. The last record line is not a `round 1` line whose verdict is neither `clean` nor `clean, <d> decision(s)`, because `REVIEW.md` owes a round 2 there and a ruling must not skip it.
3. Its sha resolves to a commit, the reviewed sha is that commit or an ancestor of it, and that commit is the head or an ancestor of the head.

When it counts, the bar drops the "not a bare clean" reason and walks `<ruling sha>..<head>` in place of `<reviewed sha>..<head>`, with every exemption PRISM-681 leaves in place. A reason from that walk names the commit and says to ask `prism-architect` for a new ruling or run another review round. The `Retro:` test and the earlier-part skip don't change.

When it doesn't count, the bar runs today's tests from the reviewed sha and adds one reason for the ruling: its `problem`, `the ruling at <sha> escalates to the person`, `a ruling needs the final review round`, or the sha failure. So AC-4's escalate case prints the review-line reason and this one.

The reviewed-sha tests still run first. A reviewed sha that names no commit, or one the head can't reach, stops the check as today, ruling or not.

### Rule and doc text

Each change keeps the person's approval of the intent and every intent-level call (Requirement 11).

- **`workflow.md`.** In the resume table's fit-review row, from round 3 `prism-architect` rules `round <n>: proceed by architect`, and an `intent-level` or `unsure` sub-bullet asks the person, recorded as `proceed by person`. Under Advancing, the stop list names a ruling the architect escalates instead of a fit review failing past round 3, and the merge clause leaves what review left open to his ruling instead of to a person.
- **`git-conventions.md`, Who merges.** The sentence that ends "the bar fails, so a person merges" says the bar fails until `prism-architect` rules it safe and the session records his ruling under `## Review`, and that a person merges only when he escalates. Written over PRISM-681's version of the paragraph.
- **`REVIEW.md`.** A decision item is a finding that needs a ruling rather than a fix, settled by `prism-architect` before the merge and by the person only on his escalation. The Record bullet replaces "so a call only the person can make never lets the session merge" with the ruling line's grammar and the rule that the bar passes on it. The grammar lives here because `REVIEW.md` owns the `## Review` lines.
- **`prism-architect` skill.** Three modes it returns a line for: the fit-review ruling `round <n>: proceed by architect`, an AC adjustment's `accepted` or `rejected`, and the merge ruling's `merge` or `escalate`. Each comes with an `intent-level` or `unsure` sub-bullet when he escalates. The paragraph that says a review failing after round 3 goes to the person, with a line he never returns, is replaced.
- **`prism-plan` skill.** The `fit review` failure bullet records the architect's ruling as `proceed by architect`, or a person's go-ahead as `proceed by person`.
- **`prism-implement` skill.** The two AC bullets send a proposed adjustment to `prism-architect` and name the intent-level case that goes to the person. On a plan folder the build still never waits: the builder reports the adjustment and the session gets the ruling.
- **AC wording.** `acceptance-criteria.md`'s AC Adjustments rules, `plan-authoring.md`'s AC Adjustments line, `writing-a-plan.md`'s paragraph, and `skills-ecosystem.md` rule 4 say agents propose and `prism-architect` accepts or rejects, with the person deciding an intent-level change.
- **`shipping-flow.md` step 6.** The body lists every `OPEN` Decision, every scope change, and every architect ruling since the intent.
- **Architect docs.** `review-runtime.md` gets the ruling reader in its lines.mjs section, the ruling tests in its merge-bar section, and a record.mjs verdict paragraph that no longer says decision items wait on a person. `plan-chain-scripts.md`'s Auto-approval section lists `proceed by architect` and rewrites the paragraph that says any line after round 3 is the person's ruling.
- **Code comments.** The `record.mjs` comment on `clean, <d> decision(s)` and the `merge-bar.mjs` and `lines.mjs` headers state the new rule.
- **`docs/`.** `docs/workflow.md`'s Read the PR item and its fit-review bullet, and the `merge-bar.mjs` and `lines.mjs` rows in `docs/what-prism-writes.md`.
- **`CHANGELOG.md`.** Under Unreleased: after `prism update`, a consumer's session merges when `prism-architect` rules what review left open safe to merge, and a fit review past round 3 closes on his ruling.

Generated copies under `.claude/`, `.codex/`, `.cursor/`, `templates/install/`, and `AGENTS.md` come from `pnpm prism:build`, never by hand.

### Word budget

The always-on rules total 4,990 words on `origin/main` (`scripts/ai-skills/rule-budget.ts`), and PRISM-681 leaves `workflow.md` at 1,105 and `git-conventions.md` at 681, so the starting point is the same. The two rules this change edits must come out with a net change of zero or fewer words, counted the way `countRuleWords` counts them, against the `origin/main` that holds PRISM-681.

How: the added text replaces sentences it makes false, never sits beside them. In `workflow.md`, "or a fit review failing past round 3" and "leaving a Critical or Major open after round 2 to a person" shrink to the shorter escalation and ruling clauses, which pays for the longer fit-review row. In `git-conventions.md`, the new clause replaces "so a person merges", and any overrun is cut from the same paragraph. The task that edits the rules proves it with each rule's word count before and after, and `pnpm prism:build` fails if the total passes 5,000.

### Tests

- `plan-auto-approve.test.ts`: `round 4: proceed by architect` over failing rounds 1 to 3 passes, `proceed by person` still passes, bare `round 4: proceed` fails with the new text, and the existing message assertion at the round-4 case changes with it.
- `review-lines.test.ts`: `readReviewLines` skips a ruling line and its quote, and `readMergeRuling` returns the valid, escalate, missing-quote, malformed, and above-the-last-record-line cases.
- `review-merge-bar.test.ts`, in its temp repos: AC-3's `1 critical, 0 major, 0 minor, 0 nit` line with a ruling at the head passes; AC-4's no-ruling and escalate cases fail with the review-line reason; AC-5's source commit after the ruling fails naming it; a ruling after a non-clean round 1 fails; a ruling whose sha the head can't reach fails; a `clean, 1 decision` line with a ruling passes.
- `plan-retro-trigger.test.ts`: AC-6.

## Affected systems

```text
scripts/ai-skills/hooks/plan/auto-approve.mjs
scripts/ai-skills/plan-auto-approve.test.ts
scripts/ai-skills/hooks/review/lines.mjs
scripts/ai-skills/hooks/review/lines.d.mts
scripts/ai-skills/review-lines.test.ts
scripts/ai-skills/hooks/review/merge-bar.mjs
scripts/ai-skills/review-merge-bar.test.ts
scripts/ai-skills/plan-retro-trigger.test.ts
scripts/ai-skills/hooks/review/record.mjs
.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
templates/install/.prism/rules/workflow.md
.prism/rules/git-conventions.md
.claude/rules/git-conventions.md
.codex/rules/git-conventions.md
.cursor/rules/git-conventions.mdc
templates/install/.prism/rules/git-conventions.md
AGENTS.md
REVIEW.md
templates/install/REVIEW.md
.prism/templates/acceptance-criteria.md
.claude/templates/acceptance-criteria.md
.codex/templates/acceptance-criteria.md
.cursor/templates/acceptance-criteria.md
templates/install/.prism/templates/acceptance-criteria.md
.prism/architect/_toolkit/plan-authoring.md
.claude/architect/_toolkit/plan-authoring.md
.codex/architect/_toolkit/plan-authoring.md
.cursor/architect/_toolkit/plan-authoring.md
templates/install/.prism/architect/_toolkit/plan-authoring.md
.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.prism/architect/_toolkit/review-runtime.md
.claude/architect/_toolkit/review-runtime.md
.codex/architect/_toolkit/review-runtime.md
.cursor/architect/_toolkit/review-runtime.md
templates/install/.prism/architect/_toolkit/review-runtime.md
.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
.prism/architect/guides/writing-a-plan.md
.claude/architect/guides/writing-a-plan.md
.codex/architect/guides/writing-a-plan.md
.cursor/architect/guides/writing-a-plan.md
templates/install/.prism/architect/guides/writing-a-plan.md
.prism/references/shipping-flow.md
.claude/references/shipping-flow.md
.codex/references/shipping-flow.md
.cursor/references/shipping-flow.md
templates/install/.prism/references/shipping-flow.md
.ai-skills/skills/prism-architect/shared.md
.claude/skills/prism-architect/SKILL.md
.cursor/skills/prism-architect/SKILL.md
.claude/agents/prism-architect.md
.codex/agents/prism-architect.toml
.ai-skills/skills/prism-implement/shared.md
.claude/skills/prism-implement/SKILL.md
.cursor/skills/prism-implement/SKILL.md
.claude/agents/prism-implement.md
.codex/agents/prism-implement.toml
.ai-skills/skills/prism-plan/shared.md
.claude/skills/prism-plan/SKILL.md
.cursor/skills/prism-plan/SKILL.md
docs/workflow.md
docs/what-prism-writes.md
CHANGELOG.md
```

## Decisions

- **The build starts after PRISM-681 merges, and its merge-bar change sits on 681's walk.** 681 rewrites the commit walk in `merge-bar.mjs`, the merge-bar section of `review-runtime.md`, the Who merges paragraph in `git-conventions.md`, and the merge-bar row in `docs/what-prism-writes.md`. This change moves where that walk starts and rewrites the same paragraph's last clause, so building on main before 681 lands means redoing both by hand. The branch merges `origin/main` once 681 is in, and the word count's starting point is 681's text.
- **The build starts after PR #674 (I2's B2a, PRISM-659) merges.** It rewrites the Gradeability Bar in `.prism/templates/acceptance-criteria.md` and the Evidence paragraph in `plan-authoring.md`, two files this change edits a few paragraphs away. Waiting keeps both diffs reviewable on their own and leaves no conflict for a session to resolve.
- **The build starts after I2's B4 (PRISM-662) merges.** That branch edits `REVIEW.md`, `.prism/references/shipping-flow.md` step 6, `.prism/templates/pr-description.md`, `.prism/rules/pr-description.md`, and `docs/workflow.md`'s Read the PR item, and this change edits `REVIEW.md`, step 6, and the same `docs/workflow.md` item. Requirement 10 adds rulings to the sentence B4 leaves at the end of step 6.
- **The build starts after I2's B5 (PRISM-663) merges, as the coordinator directed.** B5's sweep edits the `prism-architect` skill, and this change adds three ruling modes to it. B5 is in I2's third group, behind B1, B3, B4, and I1's A2, so this wait can hold the build longest. The report raises whether B5 should merge over this change instead.
- **The always-on rules come out word-neutral against PRISM-681's text.** They total 4,990 of 5,000 words. The rule edits replace the sentences they make false instead of adding beside them, and the rules task's proof is each edited rule's `countRuleWords` count before and after, with a net change of zero or fewer.
</content>
</invoke>

## Fit review

- round 1: proceed with changes
