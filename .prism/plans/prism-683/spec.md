---
title: Let the architect's ruling close small calls during a run
ticket: https://github.com/HunterMcGrew/PRISM/issues/683
stage: spec
status: draft
---

## Requirements

1. `auto-approve.mjs` reads `round <n>: proceed by architect` as a fit-review verdict, and a highest line reading it passes the fit-review condition at any round. A fixture with rounds 1 to 3 failing and `round 4: proceed by architect` reports no fit-review failure. (AC-1)
2. `round <n>: proceed by person` still passes at any round, and a bare `proceed` above round 3 still fails. The failure text names both passing forms. (AC-2)
3. The architect rules on a fit review once. A failing round 3 without an `intent-level` sub-bullet first sends `prism-spec` to revise against round 3's findings, as rounds 1 and 2 do, and the next dispatch is then his ruling on the revised spec, recorded as round 4. A failing round below 4 with an `intent-level` sub-bullet goes to the person and gets no ruling, as today. A failing line at round 4 or above goes to the person, whether or not it carries a sub-bullet. (Proposed outcome)
4. `review/lines.mjs` reads one more line shape under `## Review`, the merge ruling (Design, The merge ruling line), through a new export. `readReviewLines` never returns a ruling line. (AC-3, AC-6)
5. `merge-bar.mjs` passes a plan whose last review line is not a bare `clean` when a valid `merge` ruling follows that line and every commit after the ruling's sha is exempt under the existing walk. (AC-3)
6. With no ruling after the last review line, an `escalate` ruling, a malformed ruling, or a ruling that doesn't count (Design, When a ruling counts), the bar fails and prints the same review-line reason it prints today. An `escalate` after the last record line also voids any later `merge` in that position, so only a new review round clears it. (AC-4)
7. A commit after the ruling's sha that changes files outside the plan folder fails the bar, and the reason names the commit's short sha. A merge commit after the ruling's sha is judged by the same rule as one after the reviewed sha. (AC-5)
8. `retro-trigger.mjs` behaves as before: a plan with a non-clean review line followed by a `merge` ruling still prints `review: <line>`. A test in its suite shows it. (AC-6)
9. The rule text names `prism-architect` as the one who rules once on a fit review after a failing round 3, a `proposed` AC adjustment, and what review leaves open before a merge, and asks the person only on his escalation (Design, Rule and doc text). The AC-7 phrases are gone from the five files it names, `proceed by architect` appears in `workflow.md` and the `prism-architect` skill, and the Who merges section of `git-conventions.md` names the architect. (AC-7)
10. An AC adjustment that changes what a criterion promises at the intent level still goes to the person, and so does any call the architect marks intent-level or unsure. On a merge ruling he escalates any item that would reverse a ruling the person recorded, or that changes the approved intent's outcome or the foundation it builds on. (Proposed outcome)
11. The plan-section ownership table in `plan-authoring.md` names the session as a writer under `## Review`, for the architect's merge ruling. (Proposed outcome)
12. A new toolkit ADR records that the architect rules what review leaves open and amends ADR-0091, whose bar failure cases it changes, and ADR-0091 gains a `> Amended by` line. (Proposed outcome)
13. `shipping-flow.md` says the PR body lists every architect ruling with the scope changes, so the person can veto one. (AC-8)
14. `approve.mjs` is unchanged, and `workflow.md` keeps the sentence that `intent.md` always needs the person's approval. (AC-9)
15. The always-on rules stay at or under 5,000 words, and `pnpm prism:check` exits 0 (Design, Word budget). (AC-10)
16. `CHANGELOG.md` gets an Unreleased entry saying a consumer's session now merges on a recorded architect ruling after `prism update`. (Regression surface)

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

Rounds 1 to 3 are review rounds, as today, and each failing one is handled the same way: an `intent-level` sub-bullet sends it to the person with no ruling, and any other failing line sends `prism-spec` to revise against its findings. The ruling happens once, on the spec revised after a failing round 3: the next `prism-architect` dispatch is his ruling, recorded as round 4. It waits for that revision because a ruling can't ask for changes, so a ruling on the unrevised spec would drop round 3's findings. He returns `round 4: proceed by architect` with one sub-bullet giving his reason, or, when he finds the question intent-level or is unsure, a failing round 4 line with an `intent-level` or `unsure` sub-bullet. Any failing line at round 4 or above goes to the person, `proceed with changes` and `don't proceed` alike, with or without a sub-bullet, so the architect never rules a second time on a question he already answered. The person's go-ahead is recorded as `proceed by person` at the next round, as today. The gate never reads sub-bullets (`plan-chain-scripts.md`, Auto-approval section), so `unsure` and the `intent-level` exit need no code, and the once-only rule is resume-table and skill text, not code.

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

`review/lines.mjs` exports `readMergeRuling(text)`, with its type in `lines.d.mts`. It reads `## Review` through `sectionBody`, as `readReviewLines` does, and looks only at lines after the last record line. A line there whose trimmed text, after a leading `- `, opens with `architect ruling` in any case is a ruling attempt. It returns `null` when there is none. Otherwise it returns the first attempt whose verdict parses as `escalate`, quote or no quote, when one exists, and the last attempt when none does, as `{ sha, verdict, line, problem }`. An escalation sends the open items to the person, so a `merge` written after it in the same position never counts, and only a new review round, which moves the last record line, clears it. `problem` is `null` for a valid ruling, and otherwise a sentence naming what failed: the grammar, or the missing quote. `sha` and `verdict` are `null` when the grammar failed. A ruling above the last record line is never returned, because a later round replaced the review it ruled on.

### When a ruling counts

`checkMergeBar` reads the last record line as today, then `readMergeRuling`. A `merge` ruling counts when all of these hold:

1. `problem` is `null`, and no attempt after the last record line reads `escalate`, which `readMergeRuling` guarantees by returning that attempt instead.
2. The last record line is not a `round 1` line whose verdict is neither `clean` nor `clean, <d> decision(s)`, because `REVIEW.md` owes a round 2 there and a ruling must not skip it.
3. Its sha resolves to a commit, the reviewed sha is that commit or an ancestor of it, and that commit is the head or an ancestor of the head.

When it counts, the bar drops the "not a bare clean" reason and walks `<ruling sha>..<head>` in place of `<reviewed sha>..<head>`, with every exemption PRISM-681 leaves in place. `defaultBranch` is still read from `.ai-skills/config.json` at the reviewed sha, not the ruling sha: `readDefaultBranch` takes the walk's start sha today, so moving the start must not move the config read, or a commit between the review and the ruling could name its own branch and have the commits after it skipped. A reason from that walk names the commit and says to ask `prism-architect` for a new ruling or run another review round. The `Retro:` test and the earlier-part skip don't change.

When it doesn't count, the bar runs today's tests from the reviewed sha and adds one reason for the ruling: its `problem`, `the ruling at <sha> escalates to the person`, `a ruling needs the final review round`, or the sha failure. So AC-4's escalate case prints the review-line reason and this one.

The reviewed-sha tests still run first. A reviewed sha that names no commit, or one the head can't reach, stops the check as today, ruling or not.

### Rule and doc text

Each change keeps the person's approval of the intent and every intent-level call (Requirement 14).

- **`workflow.md`.** In the resume table's fit-review row, the person is asked from round 4 instead of round 3, recorded as `proceed by person`. The row's existing branch below that round then covers round 3 too: an `intent-level` sub-bullet asks the person, any other failing line sends `prism-spec` to revise, and the `prism-architect` round after a revised round 3 is his one ruling, round 4 (`proceed by architect`). The edit changes the round number and names round 4 as the ruling, so the row stays close to word-neutral. Under Advancing, the stop list names a ruling the architect escalates instead of a fit review failing past round 3, and the merge clause leaves what review left open to his ruling instead of to a person.
- **`git-conventions.md`, Who merges.** The sentence that ends "the bar fails, so a person merges" says the bar fails until `prism-architect` rules it safe and the session records his ruling under `## Review`, and that a person merges only when he escalates. It also states the order: record the ruling, commit it, push, which syncs the PR body, then run the bar with `--head` set to the new PR head, because a bar run against a local-only ruling would pass while the PR head GitHub squash-merges has no ruling line. If the word budget can't hold the order here, it goes in `REVIEW.md`'s Record bullet beside the ruling grammar. Written over PRISM-681's version of the paragraph.
- **`REVIEW.md`.** A decision item is a finding that needs a ruling rather than a fix, settled by `prism-architect` before the merge and by the person only on his escalation. The paragraph keeps "a change to one of their rulings" as a decision item and says the architect escalates it, along with any item that changes the approved intent's outcome or the foundation it builds on, because those are the person's calls under the trust model. It also names the ruling's brief (below). The Record bullet replaces "so a call only the person can make never lets the session merge" with the ruling line's grammar and the rule that the bar passes on it. The grammar lives here because `REVIEW.md` owns the `## Review` lines.
- **`prism-architect` skill.** Three modes it returns a line for: the fit-review ruling `round <n>: proceed by architect`, an AC adjustment's `accepted` or `rejected`, and the merge ruling's `merge` or `escalate`. Each comes with an `intent-level` or `unsure` sub-bullet when he escalates. The paragraph that says a review failing after round 3 goes to the person, with a line he never returns, is replaced: after a failing round 3 without an `intent-level` sub-bullet, `prism-spec` revises against its findings, and he then rules once on the revised spec as round 4, because a ruling can't ask for changes. A failing round 3 with an `intent-level` sub-bullet goes to the person with no ruling, and a failing line from round 4 goes to the person. A merge ruling's brief is the failing `merge-bar.mjs` output, the last review line, the open Critical and Major findings and decision items with their recommendations, and the diff of just the commits the failing bar names. He escalates any item that would reverse a ruling the person recorded, or that changes the approved intent's outcome or the foundation it builds on.
- **`prism-plan` skill.** The `fit review` failure bullet records the architect's ruling as `proceed by architect`, or a person's go-ahead as `proceed by person`.
- **`prism-implement` skill.** The two AC bullets send a proposed adjustment to `prism-architect` and name the intent-level case that goes to the person. The Scope bullet's clause "because agents propose and people decide on criteria" is rewritten too, since the AC-7 grep doesn't match it. On a plan folder the build still never waits: the builder reports the adjustment and the session gets the ruling.
- **AC wording.** `acceptance-criteria.md`'s AC Adjustments rules, `plan-authoring.md`'s AC Adjustments line, `writing-a-plan.md`'s paragraph, and `skills-ecosystem.md` rule 4 say agents propose and `prism-architect` accepts or rejects, with the person deciding an intent-level change. In `.prism/templates/acceptance-criteria.md` that includes the Status bullet "agent must ask the human before proceeding", which the AC-7 grep doesn't match.
- **`shipping-flow.md` step 6.** The body lists every `OPEN` Decision, every scope change, and every architect ruling since the intent. Where it covers merging, it states the order a merge ruling takes: record the ruling, commit it, push, which syncs the PR body, then run `merge-bar.mjs` with `--head` set to the new PR head, so the bar never passes on a ruling the PR head doesn't hold. No code change.
- **`plan-authoring.md`, Plan Section Ownership.** The `## Review` row adds the session as a writer, for the architect's merge ruling, beside `prism-review`'s record lines.
- **ADR.** A new toolkit ADR, `the-architect-rules-what-review-leaves-open`, numbered from the highest in `.prism/spec/adrs/_toolkit/` on `origin/main` at build time (0092 on 2026-12-06), amends ADR-0091: the bar's failure cases still stand, but a recorded architect ruling, and not only a person, settles what review left open, and the fit review's post-round-3 ruling and AC adjustments move to him too. Its Consequences name the honest negative from the intent's Security surface: the session writes the line that passes the bar. ADR-0091 gets `> Amended by` under its frontmatter, and the ADR index in `README.md` gets the new row and an "Amended by" note on 0091's row. The new ADR gets an `excluded` entry in `.ai-skills/definitions/seed-curation.json`, as every numbered toolkit ADR does, so it never ships to consumers.
- **Architect docs.** `review-runtime.md` gets the ruling reader in its lines.mjs section, the ruling tests in its merge-bar section, and a record.mjs verdict paragraph that no longer says decision items wait on a person. `plan-chain-scripts.md`'s Auto-approval section lists `proceed by architect` and rewrites the paragraph that says any line after round 3 is the person's ruling.
- **Code comments.** The `record.mjs` comment on `clean, <d> decision(s)` and the `merge-bar.mjs` and `lines.mjs` headers state the new rule.
- **`docs/`.** `docs/workflow.md`'s Read the PR item and its fit-review bullet, and the `merge-bar.mjs` and `lines.mjs` rows in `docs/what-prism-writes.md`.
- **`CHANGELOG.md`.** Under Unreleased: after `prism update`, a consumer's session merges when `prism-architect` rules what review left open safe to merge, and a fit review past round 3 closes on his ruling.

Generated copies under `.claude/`, `.codex/`, `.cursor/`, `templates/install/`, and `AGENTS.md` come from `pnpm prism:build`, never by hand.

### Word budget

The always-on rules total 4,990 words on `origin/main` (`scripts/ai-skills/rule-budget.ts`), and PRISM-681 leaves `workflow.md` at 1,105 and `git-conventions.md` at 681, so the starting point is the same. The two rules this change edits must come out with a net change of zero or fewer words, counted the way `countRuleWords` counts them, against the `origin/main` that holds PRISM-681.

How: the added text replaces sentences it makes false, never sits beside them. In `workflow.md`, "or a fit review failing past round 3" and "leaving a Critical or Major open after round 2 to a person" shrink to the shorter escalation and ruling clauses, which pays for the longer fit-review row. In `git-conventions.md`, the new clause replaces "so a person merges". If Who merges still can't come out word-neutral, the ruling detail moves to `REVIEW.md`'s Record bullet, which is not an always-on rule, and Who merges keeps a short pointer to it. Meaning is never trimmed to fit the budget. The task that edits the rules proves it with each rule's word count before and after, and `pnpm prism:build` fails if the total passes 5,000.

### Tests

- `plan-auto-approve.test.ts`: `round 4: proceed by architect` over failing rounds 1 to 3 passes, `proceed by person` still passes, bare `round 4: proceed` fails with the new text, and the existing message assertion at the round-4 case changes with it.
- `review-lines.test.ts`: `readReviewLines` skips a ruling line and its quote, and `readMergeRuling` returns the valid, escalate, missing-quote, malformed, and above-the-last-record-line cases, and returns the `escalate` attempt when a `merge` follows it.
- `review-merge-bar.test.ts`, in its temp repos: AC-3's `1 critical, 0 major, 0 minor, 0 nit` line with a ruling at the head passes; AC-4's no-ruling and escalate cases fail with the review-line reason; AC-5's source commit after the ruling fails naming it; a ruling after a non-clean round 1 fails; a ruling whose sha the head can't reach fails; a `clean, 1 decision` line with a ruling passes; an `escalate` ruling followed by a `merge` ruling after the same record line fails.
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
.prism/spec/adrs/_toolkit/*-the-architect-rules-what-review-leaves-open.md
.claude/spec/adrs/_toolkit/*-the-architect-rules-what-review-leaves-open.md
.codex/spec/adrs/_toolkit/*-the-architect-rules-what-review-leaves-open.md
.cursor/spec/adrs/_toolkit/*-the-architect-rules-what-review-leaves-open.md
.prism/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md
.claude/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md
.codex/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md
.cursor/spec/adrs/_toolkit/0091-the-main-session-merges-on-the-bar-with-no-flag.md
.prism/spec/adrs/_toolkit/README.md
.claude/spec/adrs/_toolkit/README.md
.codex/spec/adrs/_toolkit/README.md
.cursor/spec/adrs/_toolkit/README.md
.ai-skills/definitions/seed-curation.json
```

## Decisions

- **The build starts after PRISM-681 merges, and its merge-bar change sits on 681's walk.** 681 rewrites the commit walk in `merge-bar.mjs`, the merge-bar section of `review-runtime.md`, the Who merges paragraph in `git-conventions.md`, and the merge-bar row in `docs/what-prism-writes.md`. This change moves where that walk starts and rewrites the same paragraph's last clause, so building on main before 681 lands means redoing both by hand. The branch merges `origin/main` once 681 is in, and the word count's starting point is 681's text.
- **For every other overlap, whichever branch merges second reconciles it.** PR #674 (I2's B2a, PRISM-659) edits `acceptance-criteria.md` and `plan-authoring.md`, I2's B4 (PRISM-662) edits `REVIEW.md`, `shipping-flow.md` step 6, and the Read the PR item in the workflow guide under `docs/`, and I2's B5 (PRISM-663) edits the `prism-architect` skill, all near paragraphs this change edits. None of them changes code this change builds on, so the build doesn't wait: the branch that merges second runs `git merge origin/main`, reconciles the shared paragraphs, and re-runs the AC-7 greps and `countRuleWords` on the edited rules. Waiting would have held the build behind I2's third group for conflicts a merge resolves.
  - This reverses the coordinator's directed waits on B2a (#674), B4, and B5, on `prism-architect`'s fit-review round 1 ruling. The coordinator can veto it and restore the waits.
- **The always-on rules come out word-neutral against PRISM-681's text.** They total 4,990 of 5,000 words. The rule edits replace the sentences they make false instead of adding beside them, and the rules task's proof is each edited rule's `countRuleWords` count before and after, with a net change of zero or fewer. If Who merges can't come out word-neutral, its ruling detail moves to `REVIEW.md`'s Record bullet behind a pointer, because trimming meaning to fit the budget would drop a rule.
- **A merge ruling after a non-clean round 1 does not count.** `REVIEW.md` owes a round 2 there, and a ruling must not skip the round that might fix the finding. `prism-architect` ruled this in fit review round 1.
- **`proceed by architect` passes at any round, and he returns it only as the ruling after a failing round 3.** One branch in `checkFitReview` is simpler than a round floor, and below round 4 the line means the same as a plain `proceed` from him, so allowing it opens nothing. `prism-architect` ruled this in fit review round 1.
- **The architect rules on a fit review once, as round 4, and a failing line from round 4 goes to the person.** A second ruling on a question he already answered would only repeat his answer, so the person is the next step. `prism-architect` ruled this in fit review round 1.
- **An `escalate` ruling holds until a new review round.** A `merge` written after an `escalate` in the same position doesn't count, because the escalation handed the call to the person and a later line in the session's hand must not take it back.

## Fit review

- round 1: proceed with changes
- round 2: proceed with changes
- round 3: proceed with changes
- round 4: proceed with changes
  - Design, When a ruling counts: say `defaultBranch` is still read from `.ai-skills/config.json` at the reviewed sha when the walk starts from the ruling sha
  - Design, Rule and doc text: name the prism-implement skill's clause "because agents propose and people decide on criteria" and acceptance-criteria.md's "agent must ask the human before proceeding" as text to rewrite, since the AC-7 grep matches neither
- round 5: proceed
- round 6: proceed by person
  - Hunter, asked after the architect's round 5 returned a bare proceed: "Proceed (Recommended)"
