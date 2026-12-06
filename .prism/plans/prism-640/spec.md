---
title: Add a Winston fit review of the spec before the plan stage
ticket: PRISM-640
stage: spec
status: draft
---

## Requirements

1. **REQ-1** `prism-architect` has a spec-review use of its Dispatched mode that answers four questions about a plan folder's `spec.md`: every option the intent or its ticket names is evaluated in the spec; each rejected option carries evidence, not an assumption; no existing helper, pattern, or module already does the job, checked by searching the repo; and each claim about how the product is used is backed by a doc, a search, or code.
2. **REQ-2** The review returns `proceed`, `proceed with changes`, or `don't proceed`. `proceed` passes. `proceed with changes`, and a `don't proceed` that is not intent-level, send the spec back to `prism-spec` for a revision and then a fresh round, at most 3 rounds. A review that has not passed after round 3 stops the run for the person.
3. **REQ-3** In a spec review, a verdict is intent-level only when its fix would change `intent.md` itself: its Proposed outcome, an acceptance criterion, its `size`, or its `Chosen:` Approach line. A change to the spec's own approach never counts. An intent-level verdict stops the run for the person, and nothing else from the review does before round 3.
4. **REQ-4** Each round leaves one line, `round <n>: <verdict>`, under a `## Fit review` section in the folder's own `spec.md`. The session writes it from the verdict and commits it.
5. **REQ-5** `auto-approve.mjs`, and `--check`, refuse a plan whose folder's own `spec.md` has no fit-review round line, holds a `round` line it cannot read, repeats a round number, or whose highest-numbered line is not `proceed`. A refusal exits 1, writes nothing, and names `fit review` as the failed condition alongside any others. An edit to the spec outside `## Fit review`, such as an Affected systems line, does not void a passing line.
6. **REQ-6** The workflow rule's resume table has a fit-review row between the spec row and the plan row that matches only standard and epic-child folders, so a fresh session dispatches the review when no passing line exists and `plan.md` is missing or unapproved.
7. **REQ-7** `prism-spec` searches the repo for existing code before designing and records the options it weighed, each rejected one with its evidence, in an `## Options considered` section that `.prism/templates/spec.md` carries.
8. **REQ-8** Small tickets are unchanged: no fit review is asked for, and small approval works as it does today.
9. **REQ-9** `pnpm prism:check` passes on the branch head with every generated skill, agent, rule, template, and install mirror rebuilt.

## Options considered

- **Chosen: a dispatched spec review by `prism-architect`, recorded by the session, gated in `auto-approve.mjs`.** The intent's `Chosen:` line. `prism-architect`'s Dispatched mode (`.ai-skills/skills/prism-architect/shared.md` line 21) already returns a verdict plus intent-level and blocks-build answers, and its premise gate and Evaluation list already ask the deletion and existing-utility questions, so the review adds a brief and a narrower intent-level test, not a new persona.
- **Rejected: letting the plan-stage challenge reopen the spec.** The intent's `Rejected:` line: the issue rules out a change to the challenge rounds, and the challenge reads the spec only after a plan is built on it. `.ai-skills/skills/prism-challenge/shared.md` is left unchanged.
- **Rejected: reusing `readChallengeRounds` or `review/lines.mjs` to read the fit-review lines.** Searched `scripts/ai-skills/hooks/` for section-line readers. `readChallengeRounds` (`auto-approve.mjs`) and `readReviewLines` (`review/lines.mjs`) both skip a line that doesn't match their grammar. A skipped non-passing line could leave an earlier `proceed` as the highest round, so the fit-review reader fails closed on an unreadable `round` line instead. A generic reader parameterized by heading and pattern would change an export `retro-trigger.mjs` imports, for one new caller.
- **Rejected: the spec template carrying an empty `## Fit review` heading.** `prism-spec` loads 120 lines today, measured with `measureSkillLoad` from `scripts/ai-skills/lib/skill-loaded-lines.ts`, the cap `skill-loaded-lines.test.ts` enforces, so every template line costs a cut elsewhere. The spec stage never writes the section, and the session appends it on the first round, as the retro appends an epic spec's `## Retro`.
- **Rejected: pinning a passing line to the spec's commit.** The intent's open question 2. The plan stage sends `prism-spec` back for an exact stop-path line (`.ai-skills/skills/prism-plan/shared.md` line 46), and a pin would send every such plan through another review.

## Design

**Flow.** After `prism-spec` commits a standard or epic-child spec, the session dispatches `prism-architect` on the folder with the round number. Winston reads the folder's intent (the epic's for a child), `spec.md` with any earlier `## Fit review` lines, and the code, answers the four questions, and returns his verdict and findings. The session appends the round line under `## Fit review` at the end of `spec.md`, adding the heading on round 1, with one sub-bullet per finding, and commits `spec.md` alone as `plan: record fit review`. On `proceed` the resume table moves to the plan stage. On anything else the session dispatches `prism-spec` with the verdict to revise the spec in place, then the row matches again and the next round runs.

**Line grammar.** `round <n>: proceed`, `round <n>: proceed with changes`, or `round <n>: don't proceed`, with an ASCII apostrophe and nothing after the verdict. A leading `- ` is allowed, as on challenge lines, because a writer reaches for the list bullet by habit. Sub-bullets and prose in the section are ignored. The verdict words are Winston's own, so the line is his verdict copied, not a mapping onto the challenge's `clean` and `blocking`.

**`auto-approve.mjs`.** A new condition named `fit review`, checked right after `intent`, reads `sectionBody(spec, "Fit review")` from `frontmatter.mjs`, so HTML comments are removed. Each line is trimmed at the end and loses a leading `- `. A line that then starts with `round ` and doesn't match the grammar fails, quoting it. Otherwise the condition fails when no round line exists (including when `spec.md` is missing), when a round number repeats, and when the highest-numbered line is not `proceed`, quoting that line the way the challenge failure does. It reads the same `path.join(folder, "spec.md")` the Affected systems check reads, which for an epic child is the child's own spec, so the epic folder's spec is never consulted. The script stays zero-dependency, keeps exit 0, 1, and 2, and reports every failing condition rather than the first, per `.prism/architect/_toolkit/plan-chain-scripts.md`. The file-header comment's list of conditions gains the new one. The `.d.mts` sidecar changes only if the build exports the line pattern. Nothing changes for small plans, which never reach `auto-approve.mjs`: `approve.mjs` writes and stamps their `plan.md`.

**Workflow rule.** `.prism/rules/workflow.md` gains three things: `fit review` between `spec` and `plan` in the Standard stage list; the resume row, placed after the `no spec.md` row, matching a standard or epic-child folder whose `plan.md` is missing or unapproved and whose `spec.md` has no `## Fit review` line or a last line other than `proceed`, with the next stage reading as the session's dispatch, append, and revise loop; and, under Advancing, a fit review still not passing after round 3 as a stop. The always-on rules hold 4,931 of the 5,000 words `scripts/ai-skills/rule-budget.ts` allows, measured with `measureAlwaysOnRules`, so the additions fit in about 69 words or the same edit trims workflow.md wording, per `.prism/architect/guides/writing-a-rule.md`. The row's "missing or unapproved" clause keeps an already approved in-flight plan from being sent back.

**`prism-architect`.** The Dispatched bullet gains the spec-review case: the four questions, the three verdicts, the narrower intent-level definition from REQ-3, an intent-level verdict counting as blocking the build so the existing Advancing stop applies, and the 3-round revise loop. Startup step 3 routes architect docs by the spec's Affected systems paths in a spec review, because at that point the branch diff holds only plan files and the diff-keyed routing would load nothing. Winston still writes no file. The frontmatter description's "a scope idea or a challenge finding" gains the spec review. The skill loads 86 lines today, so it has room.

**`prism-spec` and the spec template.** Section 2 gains the search before designing, and section 3 an `## Options considered` bullet: each option the intent's Approach names, plus the existing code the search found, marked chosen or rejected with its evidence. The revision line in section 1 says a revision leaves `## Fit review` as it is, so a revision can never drop a failing line. The template gains `## Options considered` between Requirements and Design, and `scripts/ai-skills/plan-templates.test.ts` adds the heading to its pinned list. The skill is at the 120-line cap, so the additions come with cuts in the same files, and only failing that, an `OVER_CAP_ALLOWLIST` entry whose `thinnedBy` starts `reasoned overage:`, per `.prism/rules/skill-authoring.md`. Checking the ticket for options it names is Winston's job in question 1, not the spec stage's, so `prism-spec` gains no tracker read.

**`prism-plan`.** The Approve mapping gains `fit review`: run the fit review from the resume table, then rerun, and after round 3 without a pass it goes to the person. This reaches only a plan written before its spec was reviewed, such as an in-flight folder. The skill loads 117 lines, so one line fits.

**Tests.** `scripts/ai-skills/plan-auto-approve.test.ts` gains tests for AC-1 to AC-4 and AC-9: no line, a passing line as the positive control, a passing round 1 under a non-passing round 2, an epic child read from its own spec, a spec edited only in Affected systems, plus a repeated round and an unreadable `round` line. Every fixture spec under `scripts/ai-skills/__fixtures__/auto-approve/` gains a passing line so the existing tests keep isolating their own condition. Several existing tests write `spec.md` inline or assert an exact failure message (the missing-spec, empty-fence, every-condition, and stop-path cases), so their lines change, and the task that edits the file carries `behavior change:`, because `scripts/ai-skills/*.test.ts` is in `testGlobs` and the commit gate counts a rewritten line as removed. AC-5 holds on the existing small-plan tests passing unchanged.

**Docs.** `.prism/architect/_toolkit/plan-chain-scripts.md` adds the condition to its Auto-approval list and `## Fit review` to the spec headings its Templates paragraph says the scripts read, checked claim by claim against the code per `.prism/rules/architect-doc-verification.md`. `docs/workflow.md` adds the stage to its numbered list, and `docs/personas.md` adds the spec review to Winston's entry. `.prism/architect/_toolkit/ticket-workflows.md` stays, because its sequences are the flat-plan ones and it defers to the workflow rule on a plan folder. Every generated copy comes from `pnpm prism:build`.

**Open questions from the intent, resolved.**

- **Who writes the line:** the session, from Winston's verdict, committed as `plan: record fit review`. Winston keeps his promise to write no plan file, and Dispatched mode already hands its verdict to the stage to record.
- **Pin to the spec's commit:** no. A passing line holds through later spec edits, which AC-9 tests. A revision the review asked for is followed by a fresh round, whose line becomes the highest.
- **Review the epic folder's own spec:** no. Only standard and epic-child specs are reviewed, the resume row names only those, and the epic row of the table is unchanged. An epic spec holds no plan for `auto-approve.mjs` to gate.

**Pending the session's call.** The intent says a review that fails round 3 goes to the person, and doesn't say how a go-ahead is recorded. This design assumes the session appends the next round line as `proceed` with a sub-bullet quoting the person's ruling, which the workflow rule's approval paragraph already allows for an edit that only records the person's own words. The default is raised in the stage report.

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
