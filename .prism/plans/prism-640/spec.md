---
title: Add a Winston fit review of the spec before the plan stage
ticket: PRISM-640
stage: spec
status: draft
---

## Requirements

1. **REQ-1** `prism-architect` has a spec-review use of its Dispatched mode that answers four questions about a plan folder's `spec.md`: every option the intent or its ticket names is evaluated in the spec; each rejected option carries evidence, not an assumption; no existing helper, pattern, or module already does the job, checked by searching the repo; and each claim about how the product is used is backed by a doc, a search, or code.
2. **REQ-2** The review returns `proceed`, `proceed with changes`, or `don't proceed`. `proceed` passes. `proceed with changes` and `don't proceed` send the spec back to `prism-spec` for a revision and then a fresh round, at most 3 rounds, an intent-level verdict only after the person amends `intent.md`. A review that has not passed after round 3 stops the run for the person.
3. **REQ-3** In a spec review, a verdict is intent-level only when its fix would change `intent.md` itself: its Proposed outcome, an acceptance criterion, its `size`, or its `Chosen:` Approach line. A change to the spec's own approach never counts. An intent-level verdict stops the run for the person, and nothing else from the review does before round 3.
4. **REQ-4** Each round leaves one line, `round <n>: <verdict>`, under a `## Fit review` section in the folder's own `spec.md`. The session writes it from the verdict and commits it. When the person rules that the run goes ahead, after a failing round 3 or over an intent-level verdict, the session records it as the next line, `round <n>: proceed by person`, with a sub-bullet quoting the person's words. When a verdict is intent-level, the session writes an `intent-level` sub-bullet under that round line, so a fresh session can tell the verdict needs the person. `auto-approve.mjs` never parses it, because the line above it already fails.
5. **REQ-5** `auto-approve.mjs`, and `--check`, refuse a plan whose folder's own `spec.md` has no fit-review round line, holds a `round` line it cannot read, or repeats a round number. They also refuse one whose highest-numbered line is neither `proceed by person`, which passes at any round, nor `proceed` numbered 3 or below. A refusal exits 1, writes nothing, and names `fit review` as the failed condition alongside any others. An edit to the spec outside `## Fit review`, such as an Affected systems line, does not void a passing line.
6. **REQ-6** The workflow rule's resume table has a fit-review row between the spec row and the plan row that matches only standard and epic-child folders whose `plan.md` is missing or unapproved and whose highest fit-review line does not pass. The row reads that line and its sub-bullets. A failing line at round 3 or above asks the person instead of running another round. Below round 3, while `spec.md` was last committed as `plan: record fit review`, so no revision has followed that round, an `intent-level` sub-bullet asks the person and any other failing line sends `prism-spec` to revise the spec. With no round line, or once a revision has followed the failing line, the next review round runs.
7. **REQ-7** `prism-spec` searches the repo for existing code before designing and records the options it weighed, each rejected one with its evidence, in an `## Options considered` section that `.prism/templates/spec.md` carries.
8. **REQ-8** Small tickets are unchanged: no fit review is asked for, and small approval works as it does today.
9. **REQ-9** `pnpm prism:check` passes on the branch head with every generated skill, agent, rule, template, and install mirror rebuilt.

## Options considered

- **Chosen: a dispatched spec review by `prism-architect`, recorded by the session, gated in `auto-approve.mjs`.** The intent's `Chosen:` line. `prism-architect`'s Dispatched mode (`.ai-skills/skills/prism-architect/shared.md` line 21) already returns a verdict plus intent-level and blocks-build answers, and its premise gate and Evaluation list already ask the deletion and existing-utility questions, so the review adds a brief and a narrower intent-level test, not a new persona.
- **Rejected: letting the plan-stage challenge reopen the spec.** The intent's `Rejected:` line: the issue rules out a change to the challenge rounds, and the challenge reads the spec only after a plan is built on it. `.ai-skills/skills/prism-challenge/shared.md` is left unchanged.
- **Rejected: running `prism-challenge` alone against the spec.** The issue and the intent's `Chosen:` line name `prism-architect`, whose premise gate and existing-utility check are the ones to reuse. The challenge judges a plan against a spec, so it has no yardstick for the spec itself.
- **Rejected: reusing `readChallengeRounds` or `review/lines.mjs` to read the fit-review lines.** Searched `scripts/ai-skills/hooks/` for section-line readers. `readChallengeRounds` (`auto-approve.mjs`) and `readReviewLines` (`review/lines.mjs`) both skip a line that doesn't match their grammar. A skipped non-passing line could leave an earlier `proceed` as the highest round, so the fit-review reader fails closed on an unreadable `round` line instead. A generic reader parameterized by heading and pattern would change an export `retro-trigger.mjs` imports, for one new caller.
- **Rejected: the spec template carrying an empty `## Fit review` heading.** `prism-spec` loads 120 lines today, measured with `measureSkillLoad` from `scripts/ai-skills/lib/skill-loaded-lines.ts`, the cap `skill-loaded-lines.test.ts` enforces, so every template line costs a cut elsewhere. The spec stage never writes the section, and the session appends it on the first round, as the retro appends an epic spec's `## Retro`.
- **Rejected: other ways to record the person's go-ahead.** Weighed by `prism-architect` before `proceed by person` was chosen. A bare `proceed` with a sub-bullet naming the person reads, to the gate, the same as an automatic round 4 that ran with no ruling. A parsed `person:` sub-bullet would make the reader parse sub-bullets, which the round-line readers `readChallengeRounds` and `readReviewLines` skip. Recording the ruling in `intent.md` puts a spec-level call in a second file, and the ruling doesn't change the intent.
- **Rejected: pinning a passing line to the spec's commit.** The intent's open question 2. The plan stage sends `prism-spec` back for an exact stop-path line (`.ai-skills/skills/prism-plan/shared.md` line 46), and a pin would send every such plan through another review.

## Design

**Flow.** After `prism-spec` commits a standard or epic-child spec, the session dispatches `prism-architect` on the folder with the round number. Winston reads the folder's intent (the epic's for a child), `spec.md` with any earlier `## Fit review` lines, and the code, answers the four questions, and returns his verdict and findings. The session appends the round line under `## Fit review` at the end of `spec.md`, adding the heading on round 1, with one sub-bullet per finding, and commits `spec.md` alone as `plan: record fit review`. On `proceed` the resume table moves to the plan stage. On anything else below round 3 that is not intent-level, the session dispatches `prism-spec` with the verdict to revise the spec in place, then the row matches again and the next round runs. A failing round 3, or an intent-level verdict, goes to the person. When they rule the run goes ahead, the session appends `round <n+1>: proceed by person` with a sub-bullet quoting their words, and commits it the same way. When they instead amend `intent.md`, approved again per the workflow rule, the session dispatches `prism-spec` to revise the spec, and below round 3 a fresh round runs.

**Line grammar.** `round <n>: proceed`, `round <n>: proceed with changes`, `round <n>: don't proceed`, or `round <n>: proceed by person`, with an ASCII apostrophe and nothing after the verdict. A leading `- ` is allowed, as on challenge lines, because a writer reaches for the list bullet by habit. The gate ignores sub-bullets and prose in the section, so the sub-bullet quoting the person is for a reader. An intent-level verdict gets an `intent-level` sub-bullet under its round line, written by the session. The resume row reads it to send the run to the person, and the gate never parses it, because the line above it already fails. The first three verdict words are Winston's own, so the line is his verdict copied, not a mapping onto the challenge's `clean` and `blocking`. `proceed by person` is the one line Winston never returns, which is what lets the gate tell a person's ruling from a review round.

**`auto-approve.mjs`.** A new condition named `fit review`, checked right after `intent`, reads `sectionBody(spec, "Fit review")` from `frontmatter.mjs`, so HTML comments are removed. Each line is trimmed at the end and loses a leading `- `. A line that then starts with `round ` and doesn't match the grammar fails, quoting it. Otherwise the condition fails when no round line exists (including when `spec.md` is missing), when a round number repeats, and when the highest-numbered line doesn't pass, quoting that line the way the challenge failure does. `proceed by person` passes at any round, and a bare `proceed` passes only when its round is 3 or below. From round 4 on, only a person's ruling can be there, because the review stops at 3, so a bare `proceed` at round 4 means another review round ran with no ruling, and it fails. It reads the same `path.join(folder, "spec.md")` the Affected systems check reads, which for an epic child is the child's own spec, so the epic folder's spec is never consulted. The script stays zero-dependency, keeps exit 0, 1, and 2, and reports every failing condition rather than the first, per `.prism/architect/_toolkit/plan-chain-scripts.md`. The file-header comment's list of conditions gains the new one. The `.d.mts` sidecar changes only if the build exports the line pattern. Nothing changes for small plans, which never reach `auto-approve.mjs`: `approve.mjs` writes and stamps their `plan.md`.

**Workflow rule.** `.prism/rules/workflow.md` gains three things: `fit review` between `spec` and `plan` in the Standard stage list; the resume row, placed after the `no spec.md` row, matching a standard or epic-child folder whose `plan.md` is missing or unapproved and whose highest `## Fit review` line, if any, does not pass, with the next stage reading that line and its sub-bullets per REQ-6: a failing line at round 3 or above asks the person, whose go-ahead is recorded as `proceed by person`; below round 3, while `spec.md`'s last commit (`git log -1 --format=%s -- <spec.md>`) is `plan: record fit review`, an `intent-level` sub-bullet asks the person and any other failing line dispatches `prism-spec` to revise; and no line, or a failing line a revision has followed, runs the next round; and, under Advancing, a fit review still not passing after round 3 as a stop. The always-on rules hold 4,931 of the 5,000 words `scripts/ai-skills/rule-budget.ts` allows, measured with `measureAlwaysOnRules`, so the additions fit in about 69 words or the same edit trims workflow.md wording, per `.prism/architect/guides/writing-a-rule.md`. The row's "missing or unapproved" clause keeps an already approved in-flight plan from being sent back.

**`prism-architect`.** The Dispatched bullet gains the spec-review case: the four questions, the three verdicts, the narrower intent-level definition from REQ-3, an intent-level verdict counting as blocking the build so the existing Advancing stop applies, and the 3-round revise loop. Startup step 3 routes architect docs by the spec's Affected systems paths in a spec review, because at that point the branch diff holds only plan files and the diff-keyed routing would load nothing. Winston still writes no file. The frontmatter description's "a scope idea or a challenge finding" gains the spec review. The skill loads 86 lines today, so it has room.

**`prism-spec` and the spec template.** Section 2 gains the search before designing, and section 3 an `## Options considered` bullet: each option the intent's Approach names, plus the existing code the search found, marked chosen or rejected with its evidence. The revision line in section 1 says a revision leaves `## Fit review` as it is, so a revision can never drop a failing line. The template gains `## Options considered` between Requirements and Design, and `scripts/ai-skills/plan-templates.test.ts` adds the heading to its pinned list. The skill is at the 120-line cap, so the additions come with cuts in the same files, and only failing that, an `OVER_CAP_ALLOWLIST` entry whose `thinnedBy` starts `reasoned overage:`, per `.prism/rules/skill-authoring.md`. Checking the ticket for options it names is Winston's job in question 1, not the spec stage's, so `prism-spec` gains no tracker read.

**`prism-plan`.** The Approve mapping gains `fit review`: run the fit review from the resume table, then rerun, and after round 3 without a pass it goes to the person, whose go-ahead is recorded as `proceed by person`. This reaches only a plan written before its spec was reviewed, such as an in-flight folder. When `plan.md` already exists and `## Fit review` holds any round before the passing one, the spec changed under the plan, so the plan stage re-plans through its existing Re-plan section: append tasks, mark each changed task `amended:`, rerun `bundles.mjs`, run one challenge round and its confirm round, then `auto-approve.mjs --check`. A first-round pass changed nothing, so the plan stands. `prism-architect` returned `proceed` on this addition. The skill loads 117 lines, so the two lines fit under the cap.

**Tests.** `scripts/ai-skills/plan-auto-approve.test.ts` gains tests for AC-1 to AC-4 and AC-9: no line, a passing line as the positive control, a passing round 1 under a non-passing round 2, an epic child read from its own spec, a spec edited only in Affected systems, plus a repeated round and an unreadable `round` line. It also covers the person's ruling: a bare `proceed` at round 4 is refused, `proceed by person` at round 4 passes, and `proceed by person` passes at a round below 3, as it does over an intent-level verdict. Every fixture spec under `scripts/ai-skills/__fixtures__/auto-approve/` gains a passing line so the existing tests keep isolating their own condition. Several existing tests write `spec.md` inline or assert an exact failure message (the missing-spec, empty-fence, every-condition, and stop-path cases), so their lines change, and the task that edits the file carries `behavior change:`, because `scripts/ai-skills/*.test.ts` is in `testGlobs` and the commit gate counts a rewritten line as removed. AC-5 holds on the existing small-plan tests passing unchanged.

**Docs.** `.prism/architect/_toolkit/plan-chain-scripts.md` adds the condition to its Auto-approval list and `## Fit review` to the spec headings its Templates paragraph says the scripts read, checked claim by claim against the code per `.prism/rules/architect-doc-verification.md`. `docs/workflow.md` adds the stage to its numbered list, and `docs/personas.md` adds the spec review to Winston's entry. `.prism/architect/_toolkit/ticket-workflows.md` stays, because its sequences are the flat-plan ones and it defers to the workflow rule on a plan folder. Every generated copy comes from `pnpm prism:build`.

**Open questions, resolved.**

- **Who writes the line:** the session, from Winston's verdict, committed as `plan: record fit review`. Winston keeps his promise to write no plan file, and Dispatched mode already hands its verdict to the stage to record.
- **Pin to the spec's commit:** no. A passing line holds through later spec edits, which AC-9 tests. A revision the review asked for is followed by a fresh round, whose line becomes the highest.
- **Review the epic folder's own spec:** no. Only standard and epic-child specs are reviewed, the resume row names only those, and the epic row of the table is unchanged. An epic spec holds no plan for `auto-approve.mjs` to gate.
- **Recording the person's go-ahead:** the session appends `round <n>: proceed by person` with a sub-bullet quoting the person's words, per Line grammar. `spec.md` is never approved, because `approve.mjs` never stamps it, so appending the line needs no approval exception. Quoting the person's own words is a convention, so a reader can check what they ruled.

## Affected systems

```text
scripts/ai-skills/hooks/plan/auto-approve.mjs
scripts/ai-skills/hooks/plan/auto-approve.d.mts
scripts/ai-skills/plan-auto-approve.test.ts
scripts/ai-skills/__fixtures__/auto-approve/**
scripts/ai-skills/plan-templates.test.ts
scripts/ai-skills/skill-loaded-lines.test.ts
.ai-skills/skills/prism-architect/shared.md
.ai-skills/skills/prism-architect/frontmatter.yml
.ai-skills/skills/prism-spec/shared.md
.ai-skills/skills/prism-plan/shared.md
.claude/skills/prism-architect/SKILL.md
.cursor/skills/prism-architect/SKILL.md
.claude/agents/prism-architect.md
.codex/agents/prism-architect.toml
.claude/skills/prism-spec/SKILL.md
.cursor/skills/prism-spec/SKILL.md
.claude/agents/prism-spec.md
.codex/agents/prism-spec.toml
.claude/skills/prism-plan/SKILL.md
.cursor/skills/prism-plan/SKILL.md
.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
templates/install/.prism/rules/workflow.md
AGENTS.md
.prism/templates/spec.md
.claude/templates/spec.md
.codex/templates/spec.md
.cursor/templates/spec.md
templates/install/.prism/templates/spec.md
.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
docs/workflow.md
docs/personas.md
```

## Fit review

round 1: proceed with changes
  - Q3: `## Options considered` leaves out running `prism-challenge` alone against the spec; add a Rejected bullet, because the issue and the intent's `Chosen:` line name `prism-architect`, whose premise gate and existing-utility check are the ones to reuse, while the challenge judges a plan against a spec
  - Resume: REQ-6 sends a fresh session straight to the next round after a `proceed with changes`, which reviews the unrevised spec again and contradicts REQ-2; the row reads the highest line and its sub-bullets: an `intent-level` sub-bullet asks the person, a failing line whose spec's last commit is `plan: record fit review` sends `prism-spec` to revise, and anything else runs the next round
  - The `intent-level` sub-bullet convention lives only in `plan.md`'s Decisions, so `prism-spec` has no source for it on a revision; carry it in the spec
round 2: proceed with changes
  - Resume: an `intent-level` sub-bullet sends every fresh session to the person even after the person amended `intent.md` and `prism-spec` revised the spec, and the only way past is `proceed by person`, which passes a spec nobody reviewed; apply the revision-has-followed test to intent-level lines too in REQ-6 and the Workflow rule paragraph, and add a Flow clause for the person's other ruling: they amend the intent, the spec is revised, and a fresh round runs
round 3: proceed
