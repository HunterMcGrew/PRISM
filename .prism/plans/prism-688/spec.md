---
title: Route found work by scope, and park out-of-scope work as a proposal
ticket: https://github.com/HunterMcGrew/PRISM/issues/688
stage: spec
status: draft
---

## Requirements

1. `.prism/rules/followup-scope.md` states the close-to-scope test: found work is close to scope when it serves the approved outcome and the existing same-scope test holds (file overlap, the same thread of thought, a size one focused PR can carry, the same owning persona, with at most one pointing to a split). Close-to-scope work takes the fold-in or follow-up PR vehicle without asking, and each is listed in the PR body. (AC-1)
2. The same rule states the outcome guard: work that only improves code near the change, without serving the approved outcome, is out of scope however small, and becomes a proposal or a `## Cleanup Items` entry. (Proposed outcome, over-engineering guard)
3. The rule names the proposal vehicle: one new tracker issue labeled `proposal`, its body the draft intent. Filing it needs no per-write yes, touches no other issue, and never stops the run. `prism-intent` removes the label when the person approves the intent. (AC-2)
4. Each filed proposal is recorded as a `**PROPOSAL —**` entry in the plan's `## Decisions` with its issue link, and the PR body lists every one. A new `### Proposal Decision variant` in `.prism/rules/branch-plan.md`, beside the open-question variant, holds the entry's shape. (AC-5)
5. With no tracker the session can reach, or no `proposal` label on it, the `**PROPOSAL —**` entry holds the draft intent in a fenced block and nothing is filed, and the PR body carries the draft intent and says how to add the label. The branch-plan variant holds both entry shapes. (AC-6, Regression surface)
6. A `**PROPOSAL —**` entry never opens with `OPEN`, so it does not block a task or age into Zoe's `open-stale` verdict, and the branch-plan variant says it blocks no task (Design, The OPEN marker).
7. `followup-scope.md` names the tracker through `ticketSystem` and holds no `GitHub` or `gh issue` text. It cites `branch-plan.md` for the entry's shape rather than spelling it. (AC-7)
8. `prism-intent`'s After approval section removes the `proposal` label from the ticket when the person approves its intent, with the GitHub form of the command. (AC-2)
9. `prism-start-ticket`'s Tracker writes section names the one exemption, a new `proposal`-labeled issue filed mid-run, and states it covers no edit, close, assignment, or link. Its Follow-up work paragraph names the proposal vehicle. The Nora row of `skills-ecosystem.md` stops claiming every tracker write passes the gate. (AC-3)
10. `workflow.md`'s Scope changes paragraph names the proposal, and the Advancing paragraph's stop list is unchanged. (AC-4)
11. `shipping-flow.md` step 6 lists every `**PROPOSAL —**` entry with its issue link beside the `OPEN` Decisions and scope changes, and step 4's sync trigger and the matching sentence in `.prism/rules/pr-description.md` count a new `**PROPOSAL —**` entry. (AC-5)
12. `prism-implement`'s "Stay in the local frame" bullet sends found work through `followup-scope.md`'s vehicles. On a plan folder the builder names it in the report paragraph, and the session files the proposal. (Proposed outcome)
13. The "Spec content never rides an unrelated ticket" section moves, word for word, from `followup-scope.md` to `.prism/architect/_toolkit/spec-editing.md`, and the two comments in `scripts/ai-skills/spec-scope-lint.ts` that point at it name the new home. In the same edit, `spec-editing.md`'s `## Scope` list gains `.ai-skills/skills/**` and `scripts/ai-skills/**`, so the doc's own scope covers the paths the moved section governs. (AC-8, Design, Word budget)
14. The always-on rules total at most 5,000 words, with this change's net at zero or fewer, and `pnpm prism:check` exits 0. (AC-8)
15. `CHANGELOG.md` gets an Unreleased entry saying a consumer's session now files `proposal`-labeled issues mid-run after `prism update`, and how to add the label. `docs/workflow.md` tells the person where proposals land. (Regression surface)
16. Every edited skill stays under its loaded-line cap in `scripts/ai-skills/skill-loaded-lines.test.ts`. (Regression surface)
17. The `## Decisions` row in `.prism/architect/_toolkit/plan-authoring.md`'s section ownership table names proposals beside scope changes and open questions, and names the session as their writer. (AC-5)

## Options considered

- **Extend `followup-scope.md` and point the other files at it. Chosen**, per the intent's Approach. It already owns the vehicle table and the same-scope test, so the close-to-scope test reuses its four signals instead of adding a second test.
- **A `.prism/proposals/` folder or a Notion page. Rejected** by the intent: the person chose the tracker label, and a folder would need a reader, an audit lane, and an archive path nothing else has. For a repo with no tracker, `prism-architect` ruled the fallback is a `**PROPOSAL —**` Decisions entry plus the PR body list, not a folder.
- **Dispatching `prism-start-ticket` to file. Rejected** by the intent: its flow creates a branch and runs the readiness check. `prism-architect` ruled its gate exemption covers one new `proposal`-labeled issue and nothing else.
- **Listing tracker proposals only in the PR body. Rejected.** Proposals are found during implement, before step 6 writes the first PR body, and a resumed or compacted session has no other record of what it filed. A `**PROPOSAL —**` entry is the record the PR body is built from, and `shipping-flow.md` step 4 already syncs the body when Decisions gain an entry.
- **Reusing the `OPEN —` Decision variant for a proposal. Rejected.** `.prism/rules/implementation-task-detail.md:38` says an `OPEN —` Decision blocks a task, and `.ai-skills/skills/prism-audit/shared.md:33` and `:41` flag an `OPEN — TBD` entry `open-stale` after 30 days. A proposal blocks nothing in the current run, so it takes its own marker.
- **Creating the `proposal` label when the tracker lacks it. Rejected.** A label create is a tracker write outside the one-issue exemption `prism-architect` ruled. The fallback to a Decisions entry, with the label command in the PR body, keeps the exemption that narrow and meets the intent's "create it or say how".
- **Spelling the entry's shape in `followup-scope.md`. Rejected:** it spends always-on words on text only a plan-writing session needs, and leaves `plan-authoring.md`'s Decisions row and `branch-plan.md`'s variants without the new kind. `branch-plan.md` already holds the open-question variant and loads on `.prism/plans/**`.
- **Word budget by replacing false sentences alone. Rejected on the measurement** (Design, Word budget): the drafted rule text comes out 58 words over the current total, against 10 words of room.
- **Moving the "Follow-up PR conventions" section out instead. Rejected:** it saves about 28 words, short of the 58 needed.
- **A new `load: paths` rule for the spec-content section. Rejected** in favor of `spec-editing.md`: a new rule adds a file and its host copies, and on Codex a path rule reaches a session only through a skill that cites it, while `spec-editing.md` is already routed on all four path families the section governs.
- **Existing code reused.** `prism-product/shared.md:73` already gives a paste-ready proposal and files nothing when there is no tracker, which is the model for the no-tracker fallback. The `OPEN —` variant format in `.prism/rules/branch-plan.md:169` is the model for the entry's bold-title shape. `scripts/ai-skills/spec-scope-lint.ts` needs no logic change.

## Design

### The rule

`followup-scope.md` keeps its sections in this order: the rule and its Why, Choosing the vehicle, Follow-up PR conventions, a new Proposals section, and Scope-fit gate. The spec-content section leaves (Word budget).

- **Opening and Why.** The opening becomes one sentence: found work close to the ticket's scope goes ahead, and the rest becomes a proposal the person approves. The Why keeps the cost of a ticket per small correction and gives the guard's reason: folding in work the outcome doesn't need widens a run one step at a time.
- **Vehicle table.** Three rows: pre-merge close to scope folds into the active PR, post-merge close to scope is a follow-up PR with no ticket, and out of scope is a proposal. The heading drops its vehicle list.
- **The test.** The paragraph under the table replaces "Same scope or split turns on ... at least two of those point to a split" with the close-to-scope test of Requirement 1, the "without asking" sentence, and the outcome guard of Requirement 2. It uses the exact phrase "approved outcome", which AC-1 greps.
- **Proposals.** About this text, which the build may tighten:

  > A proposal is one new tracker issue (`ticketSystem`) labeled `proposal`, its body the draft intent. Filing it needs no yes, touches no other issue, and never stops the run. Record it as a Decision per `branch-plan.md`, which holds the shape, for the PR body's list. With no reachable tracker or label, nothing is filed, and the PR body says how to add the label. `prism-intent` removes the label on approval.

- **Scope-fit gate.** It applies to "a new ticket or proposal", cites "the finding that produced it" in place of "the decision or review comment", and its last sentence asks to narrow a failing one before filing. `prism-retro` and `prism-start-ticket` still cite the gate by name, so the heading stays.

### The PROPOSAL entry

Its format lives in a new `### Proposal Decision variant` in `.prism/rules/branch-plan.md`, after the open-question variant and before `## Sessions`. `branch-plan.md` is a `load: paths` rule on `.prism/plans/**`, so the section adds no always-on words, and it loads in the session that writes the entry. The section holds a one-sentence reason, both entry shapes below in a `markdown` fence as the open-question variant does, the fence around the draft intent, and that the entry blocks no task and never opens with `OPEN`. `followup-scope.md` cites it instead of spelling the shape, and `plan-authoring.md`'s `## Decisions` ownership row widens to "scope changes, open questions, proposals, and bug root causes confirmed mid-ticket", with the session's writer note naming a proposal.

It goes in the folder's `plan.md` under `## Decisions`. On an epic, the child's own `plan.md` holds it, and the epic's `spec.md` holds it only for a proposal found before any child plan exists. A small plan has no Decisions heading, and the session adds one, as it does for a scope change. Before `plan.md` exists, the session holds the proposal in the stage report and records it once `plan.md` is written.

- Filed: `- **PROPOSAL — <title>.** <issue link>. <one line on what was found and why it is out of scope>.`
- Not filed: `- **PROPOSAL — <title>, not filed.** <no reachable tracker, or no proposal label>.` followed by the draft intent inside an indented fenced `markdown` block. The fence matters: a draft intent carries `## Problem` and other `##` headings, and `sectionBody` in `scripts/ai-skills/hooks/plan/frontmatter.mjs` and `stripLedgerSections` in `spec-scope-lint.ts` both skip headings inside a fence, so the draft never reads as plan sections.

The retro's close step gives these entries a verdict like any other Decision, so no retro change is needed.

### Filing

The session files a proposal when it learns of the work, from a builder's report paragraph or its own work, and the run goes on. On GitHub the step is a label read and one create: `gh label list --search proposal --json name`, then `gh issue create --title "<title>" --label proposal --body-file <draft>`. The read comes first because whether `gh issue create` makes the issue before failing on a missing label is unverified, and a read can't leave a stray unlabeled issue. On another tracker the session uses that tracker's tool for the same two steps. The draft intent follows `.prism/templates/intent.md` with `status: draft`.

The skill text that names `gh` is `prism-start-ticket`'s exemption sentence, where Nora's tracker commands already live, and `prism-intent`'s label removal (`gh issue edit <n> --remove-label proposal`). The rule names only the tracker and the label.

### The OPEN marker

No script reads the `OPEN` Decision marker, so a `PROPOSAL` marker has nothing to match. Checked:

- `scripts/ai-skills/hooks/plan/tasks.mjs`: its only `OPEN` text is `PART_OPENING` (lines 91 and 240), the Part-line pattern. No `Decisions` read.
- `scripts/ai-skills/hooks/review/reconcile.mjs`: `OPEN_CLASS_THRESHOLD` (lines 43 and 477), the misses-log class count. No `Decisions` read.
- `scripts/ai-skills/hooks/plan/chat-approval.mjs`: `HARNESS_OPENER` (lines 40 and 123). No `Decisions` read.
- `scripts/ai-skills/hooks/approve-guard.mjs`: `COMPOUND_OPENERS` (lines 289 and 958). No `Decisions` read.
- No other file under `scripts/` or `src/` holds an `OPEN —` string.

The readers are prose, and each one keys on `OPEN`, so a distinct marker stays out of their way: `.prism/rules/implementation-task-detail.md:38` (an `OPEN —` Decision blocks a task), `.ai-skills/skills/prism-audit/shared.md:33` and `:41` and `.prism/architect/_toolkit/audit-workflow.md:33` and `:83` (the `open-stale` verdict, found by the literal `OPEN — TBD`), and `.prism/references/shipping-flow.md:28` (the PR body list, which this change extends). A `**PROPOSAL —**` entry gets Zoe's ordinary `live`, `archive-candidate`, or `overdue-archive` verdict.

One script reads Decisions text indirectly. `isUnrelatedToTicket` in `scripts/ai-skills/spec-scope-lint.ts` (line 364) searches every plan section but the bookkeeping ones, so a not-filed entry whose draft intent names a rule or skill path clears that path for the lint on this branch. The lint's comment at line 359 already accepts a mention made for an unrelated reason as a false negative, so this changes nothing in the lint. The review still reads the diff against the plan.

### Other files

- **`workflow.md`, Scope changes.** The first sentence gains a clause: found work the outcome doesn't need becomes a proposal per `followup-scope.md`, which never stops the run. The rest of the paragraph stays. Advancing is not edited.
- **`prism-implement`.** "Stay in the local frame" sends out-of-frame work through `followup-scope.md`: close-to-scope work proceeds, and the rest becomes a proposal or a `## Cleanup Items` entry. On a plan folder the builder names it in the report paragraph with its call, and the session files. "Scope the intent didn't name" is unchanged, because it covers work the outcome needs.
- **`prism-start-ticket`.** The Tracker writes paragraph gains the exemption of Requirement 9 with its reason: it touches no existing ticket, and nothing is built until the person approves its intent. The Follow-up work paragraph's third vehicle reads "file a proposal".
- **`prism-intent`.** One bullet under After approval: when the ticket carries the `proposal` label, remove it. The person's `approve` is the yes this tracker write needs.
- **`shipping-flow.md`.** Step 4's trigger reads "a scope change or `**PROPOSAL —**` entry recorded in the Decisions". Step 6's last sentence lists every `OPEN` Decision, every scope change, and every `**PROPOSAL —**` entry with its issue link, or its draft intent when it was not filed.
- **`pr-description.md`.** The PR stage bullet under "Keeping the PR in sync with scope" names the `**PROPOSAL —**` entry beside the scope change, matching step 4.
- **`skills-ecosystem.md`.** The Nora row's "All ticket-tracker writes pass a shared-state confirmation gate" names the proposal exemption.
- **`spec-editing.md`.** Gains the spec-content section word for word, under a `## Spec content never rides an unrelated ticket` heading after "Rules that apply here". This doc is on the manifest's `umbrellas` list, so the first edit meets the speed bump once. It belongs here because the doc's routes cover `.prism/rules/**`, `.ai-skills/skills/**`, `REVIEW.md`, and `.prism/review/**`, the four families the section governs, and the write gate makes a session read the doc before it edits any of them. In the same edit, its `## Scope` list gains `.ai-skills/skills/**` and `scripts/ai-skills/**`, which the manifest already routes to it, so the doc's stated scope matches the section it now holds.
- **`branch-plan.md`.** Gains the `### Proposal Decision variant` (The PROPOSAL entry).
- **`plan-authoring.md`.** The `## Decisions` row of the section ownership table names proposals (The PROPOSAL entry).
- **`spec-scope-lint.ts`.** The header comment (line 12) and the `LEDGER_SECTION_HEADINGS` comment (line 265) name `.prism/architect/_toolkit/spec-editing.md` in place of `followup-scope.md`.
- **`docs/workflow.md`.** After "Anything else a stage can't settle lands on the draft PR", a sentence says work a run finds outside the ticket's scope becomes a tracker issue labeled `proposal` holding a draft intent, listed on the PR, and nothing is built from it until the person approves that intent.
- **`CHANGELOG.md`.** Under Unreleased: after `prism update`, a session files out-of-scope work it finds as a `proposal`-labeled issue without asking, and a repo without the label gets the proposal in the plan and the PR body until the label is added.

Skill edits stay inside their existing paragraphs, adding no lines, so the loaded-line caps hold. Generated copies under `.claude/`, `.codex/`, `.cursor/`, `templates/install/`, and `AGENTS.md` come from `pnpm prism:build`, never by hand.

### Word budget

Measured with `countRuleWords` from `scripts/ai-skills/rule-budget.ts` on 2026-12-06, at `origin/main` `dc10c518`:

| Rule | Now | Replacing only | With the move |
| --- | --- | --- | --- |
| `followup-scope.md` | 331 | 373 (+42) | 312 (−19) |
| `workflow.md` | 1,105 | 1,121 (+16) | 1,121 (+16) |
| Always-on total | 4,990 | 5,048, over | 4,987 |

The "Replacing only" column is the drafted rule text above, which replaces the opening, the Why, the table, the same-scope paragraph, and the scope-fit gate wording rather than adding beside them, and still needs a net 42 words for the Proposals section. Citing `branch-plan.md` for the entry's shape made the Proposals passage 70 words, 2 fewer than the version that spelled the `**PROPOSAL —**` marker, measured on the passage with the same whitespace split `countRuleWords` uses. The spec-content section is 61 words, and moving it makes the change net −3. The `branch-plan.md` variant and the `spec-editing.md` additions load on paths, so they count toward no always-on total. The budget for the build is `followup-scope.md` at most 314 words and `workflow.md` at most 16 words over its starting count, so the net stays at zero or fewer. PRISM-683 holds its own edits to zero or fewer, so this net holds against the total 683 leaves. The rules task proves it with each rule's count before and after, and `pnpm prism:build` fails over 5,000.

### Settled rulings

- **Moving the spec-content section follows from the approved outcome.** `prism-architect` approved moving "Spec content never rides an unrelated ticket" to `spec-editing.md` as following from the approved outcome, so it is no scope change. The move is what keeps the always-on net at zero or fewer (Word budget).
- **`skill-routing.md` stays unchanged.** Proposals add no persona, skill, or signal phrase, so the routing table has nothing to route.

### Tests

No script logic changes, so no new test. AC-8's `pnpm prism:check` runs the rule budget, `prism:spec-scope-lint`, the skill line caps, the crossref lint, and the build drift check over the generated copies.

### Order with PRISM-683

This change builds after PRISM-683 merges, and the branch runs `git merge origin/main` before its first task. Both tickets edit these files:

- `.prism/rules/workflow.md`, with its copies in `.claude/rules/`, `.codex/rules/`, `.cursor/rules/workflow.mdc`, `templates/install/.prism/rules/`, and `AGENTS.md`. 683 edits the resume table and Advancing, and this change edits Scope changes.
- `.prism/references/shipping-flow.md` and its copies. Both edit the last sentence of step 6, which 683 extends with architect rulings.
- `.ai-skills/skills/prism-implement/shared.md` and its generated skill and agent files. 683 edits the AC bullets, and this change edits "Stay in the local frame".
- `.prism/architect/_toolkit/skills-ecosystem.md` and its copies. 683 edits rule 4, and this change edits the Nora row.
- `docs/workflow.md`. 683 edits the Read the PR item and the fit-review bullet, and this change adds a sentence after the touch list.
- `CHANGELOG.md`, the Unreleased section.

The word counts above are re-measured after the merge, because 683 changes `workflow.md`'s starting count.

## Affected systems

```text
.prism/rules/followup-scope.md
.claude/rules/followup-scope.md
.codex/rules/followup-scope.md
.cursor/rules/followup-scope.mdc
templates/install/.prism/rules/followup-scope.md
.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
templates/install/.prism/rules/workflow.md
AGENTS.md
.prism/rules/pr-description.md
templates/install/.prism/rules/pr-description.md
.prism/rules/branch-plan.md
.claude/rules/branch-plan.md
.codex/rules/branch-plan.md
.cursor/rules/branch-plan.mdc
templates/install/.prism/rules/branch-plan.md
.prism/architect/_toolkit/plan-authoring.md
.claude/architect/_toolkit/plan-authoring.md
.codex/architect/_toolkit/plan-authoring.md
.cursor/architect/_toolkit/plan-authoring.md
templates/install/.prism/architect/_toolkit/plan-authoring.md
.prism/references/shipping-flow.md
.claude/references/shipping-flow.md
.codex/references/shipping-flow.md
.cursor/references/shipping-flow.md
templates/install/.prism/references/shipping-flow.md
.prism/architect/_toolkit/spec-editing.md
.claude/architect/_toolkit/spec-editing.md
.codex/architect/_toolkit/spec-editing.md
.cursor/architect/_toolkit/spec-editing.md
templates/install/.prism/architect/_toolkit/spec-editing.md
.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.ai-skills/skills/prism-implement/shared.md
.claude/skills/prism-implement/SKILL.md
.cursor/skills/prism-implement/SKILL.md
.claude/agents/prism-implement.md
.codex/agents/prism-implement.toml
.ai-skills/skills/prism-start-ticket/shared.md
.claude/skills/prism-start-ticket/SKILL.md
.cursor/skills/prism-start-ticket/SKILL.md
.claude/agents/prism-start-ticket.md
.codex/agents/prism-start-ticket.toml
.ai-skills/skills/prism-intent/shared.md
.claude/skills/prism-intent/SKILL.md
.cursor/skills/prism-intent/SKILL.md
.claude/agents/prism-intent.md
.codex/agents/prism-intent.toml
scripts/ai-skills/spec-scope-lint.ts
docs/workflow.md
CHANGELOG.md
```

## Fit review

round 1: proceed with changes
  - Design, The PROPOSAL entry, and Affected systems: the spec invents a Decision variant but names no home for its format, so `.prism/architect/_toolkit/plan-authoring.md`'s Decisions row ("on a folder plan, scope changes, open questions, and bug root causes confirmed mid-ticket only") turns false the day the first proposal lands; add a `### Proposal Decision variant` beside the open-question variant in `.prism/rules/branch-plan.md` (a `load: paths` rule, so no always-on words) holding both entry shapes, the fenced draft, and that it blocks no task; widen that plan-authoring.md row to name it; have `followup-scope.md` cite `branch-plan.md` for the shape instead of spelling it; add both paths and their copies to Affected systems
  - Design, The PROPOSAL entry: "or the epic's `spec.md` for an epic" reads as covering an epic child, which has its own `plan.md`; say the child's `plan.md` holds it, and the epic's `spec.md` only for a proposal found before any child plan exists
  - Design, Other files, `spec-editing.md`: its `## Scope` list omits `.ai-skills/skills/**` and `scripts/ai-skills/**`, which the manifest routes to it and the moved section names; add both in the same edit so the section and the doc's own scope agree

round 2: proceed
  - Round-1 findings resolved: the `### Proposal Decision variant` in `branch-plan.md` and the widened `plan-authoring.md` Decisions row are in Requirements 4 and 17, the Design, and Affected systems; the epic child's own `plan.md` holds its entry; `spec-editing.md`'s Scope gains both paths. `.prism/architect/manifest.json` routes `.ai-skills/skills/**` and `scripts/ai-skills/**` to `_toolkit/spec-editing.md`, beside `.prism/rules/**`, the review rulebook, and `.prism/review/**`. `countRuleWords` at the branch head and at `origin/main` `322561c3` gives 4,990 total, `followup-scope.md` 331, `workflow.md` 1,105, and a 61-word moved section, so the 314 and +16 caps keep the net at zero or fewer
  - Build note: `FENCE_LINE` in `scripts/ai-skills/hooks/plan/frontmatter.mjs` matches only a fence at column 0, so `sectionBody` never sees the indented fence under a list item; the draft stays out of the plan's sections only because its `##` lines are indented too. The variant in `branch-plan.md` should say to indent every line of the draft intent, headings included
  - Build note: the violation message at `scripts/ai-skills/spec-scope-lint.ts:579` sends unrelated spec content to "a follow-up PR per .prism/rules/followup-scope.md", which the new rule makes a proposal; the rules task rewords it to cite `followup-scope.md`'s vehicles without naming one, a string change with no logic change
