---
title: Review and spec on Opus, and fix the live findings from the blind review test
ticket: https://github.com/HunterMcGrew/PRISM/issues/583
stage: spec
status: draft
---

## Requirements

1. `CLAUDE_AGENT_MODEL_DEFAULTS` in `scripts/ai-skills/generate-skills.ts` maps `prism-review`, `prism-spec`, and `prism-intent` to `opus`, keeps `prism-architect` at `opus` and `prism-implement` at `inherit`, and its JSDoc gives the reason for each entry. (AC-1)
2. After `pnpm prism:build`, the first `^model:` line of `.claude/agents/prism-{review,spec,intent,architect,implement,challenge,docs,verify}.md` reads `opus`, `opus`, `opus`, `opus`, `inherit`, `sonnet`, `sonnet`, `sonnet`. No other agent file's model changes. (AC-1, extended to `prism-intent` by a scope change under Design)
3. `scripts/ai-skills/claude-agent-def.test.ts` asserts the `prism-review`, `prism-spec`, and `prism-intent` map entries and that `prism-challenge`, `prism-docs`, and `prism-verify` render `sonnet`. Removing the `prism-review` entry makes the suite fail. (AC-2, extended to `prism-intent` by a scope change under Design)
4. `prism-challenge`'s confirm-round carry rule uses `prism-plan`'s test: a finding `prism-architect` ruled on, whose ruling did not go to the person, is not major. A finding ruled intent-level and blocking the build or changing a later part or PR still goes to the person through `prism-plan`. (AC-3)
5. `prism-challenge`'s non-blocking line no longer says a stop-path match always reaches a person. It says an intent-named stop path goes to `prism-spec` for an exact Affected systems line and an unnamed one goes to the person, matching `prism-plan`'s `stop paths` bullet. (AC-4)
6. On a flat plan, `prism-implement` gives one outcome for a default that would change an acceptance criterion: the AC Adjustment route, built only after the person accepts. On a plan folder it is still built on the default and named in the build report with its Original and Proposed. (AC-5)
7. `.prism/rules/workflow.md` routes a builder's `blocked` that names an architect question through Scope changes, re-dispatching with the verdict, and that re-dispatch does not count toward the 2 environment re-dispatches. An environment `blocked` still counts and still stops the run after 2. (AC-6)
8. `docs/troubleshooting.md`'s Commit gate row gives the small-branch remedy for a removed test line (go on as a standard ticket), and its outgrowing step includes deleting the small `plan.md` and committing that deletion as a `plan:` commit. (AC-7)
9. `docs/parameterization.md`'s `testGlobs` row says an empty list turns off the weakened-test check and makes every test file count toward a small ticket's product lines. (AC-8)
10. `.prism/architect/_toolkit/spec-editing.md`'s Codex sentence states Codex's case (only the summary, unless a skill cites the full rule) apart from the list-miss case, which applies on hosts that load path-tier rules. (AC-9)
11. `docs/ai-skills/compatibility.md`'s `.codex/` section no longer claims Codex auto-loads the committed mirrors, and agrees that Codex reads `AGENTS.md`. (AC-10)
12. On a folder plan, a bug confirmed mid-ticket goes to a `## Decisions` entry in `ticket-workflows.md` (Bug workflow step 2 and Bug Report Lifecycle step 4), `prism-implement`, and `prism-handoff`. On a flat plan each still sends it to `## Debugged Issues`. No new plan section is added. (AC-12)
13. `.prism/architect/_toolkit/plan-authoring.md`'s Plan Section Ownership `## Decisions` cell reads "on a folder plan, scope changes, open questions, and bug root causes confirmed mid-ticket only; a routine implementation choice is a commit", so it agrees with requirement 12. (AC-12)
14. `CHANGELOG.md`'s unpublished 1.0.0 entry has a line saying `prism-review`, `prism-spec`, and `prism-intent` now run on Opus, next to its existing line that `prism-implement` runs on the session's model. (scope change under Design)
15. `pnpm prism:check` and `pnpm run prism:test` exit 0 on the final head: mirrors in sync, the always-on rules under 5,000 words, the `workflow.md` lead rule inside the AGENTS.md byte window, and each edited skill under its 120-line loaded cap. (AC-11)

## Design

**Scope changes beyond the intent.** Both follow from the intent's outcome (review and spec on Opus before the 1.0.0 publish), so each goes ahead as a `## Decisions` entry in `plan.md` rather than a new intent, and both are listed in the PR body so Hunter can veto either.

- **`prism-intent` on Opus.** Hunter's model-tier call on 2026-11-28, the same call that put spec on Opus, says intent runs on Opus at minimum, and the generated `.claude/agents/prism-intent.md` reads `model: sonnet`. The map gains a `prism-intent` entry, whose JSDoc reason is that the intent sets the scope every later stage builds against. `.codex/agents/prism-intent.toml` has no model line, so the build leaves it unchanged. `prism-plan` is a utility with no agent file, so it needs no change.
- **Changelog line.** 1.0.0 is unpublished, and consumers read its entry to learn what changed, so it gets one line for the three roles that move to Opus.

**Model map.** Add two entries to `CLAUDE_AGENT_MODEL_DEFAULTS`. `buildClaudeAgentMarkdown` already reads the map and falls back to `DEFAULT_CLAUDE_AGENT_MODEL`, so no resolver change is needed. Rewrite the JSDoc above the map so each entry carries its reason: the review is the last gate before the PR and the blind test showed Sonnet passing Majors, and the spec sets the Affected systems globs that bound every later stage. A consumer's `prism update` renders agent files through the same `buildClaudeAgentMarkdown`, so consumers get the change with no config. `prism-review`'s `frontmatter.yml` `model: opus` line stays; it only reaches the rendered body. `scripts/ai-skills/stage-tools.test.ts` builds `prism-test` and keeps expecting `sonnet`, so it needs no edit.

**Test.** In `claude-agent-def.test.ts`, extend the map test with the two `opus` entries, add a render test asserting `sonnet` for `prism-challenge`, `prism-docs`, and `prism-verify`, and update the file header comment that lists the defaults. The map assertion is the positive control: deleting the `prism-review` entry fails it.

**Challenge loop.** Replace the last sentence of the `carried` bullet in `.ai-skills/skills/prism-challenge/shared.md` with `prism-plan`'s test, roughly: "A finding `prism-architect` ruled on, whose ruling did not go to the person, is not major." `prism-plan` asks the person only for an intent-level finding that blocks the build or changes a later part or PR, so a person's ruling settles the rest, and an unescalated ruling stops re-entering the major-finding route. `prism-plan`'s Group and challenge bullets say the next round runs "with the ruling", while its dispatch line says the brief holds "the folder and the round number and nothing else". When the challenge needs to know whether the ruling went to the person, align that dispatch line so the brief carries the ruling and whether it reached the person. `.ai-skills/skills/prism-plan/shared.md` is in scope for that edit only. It loads 114 of 120 lines, so the edit should replace text, not add a line.

**Stop-path line.** In the same file, change "and so is a stop-path match, which the approval script already sends to a person" so it cites `prism-plan`'s route: an intent-named stop path goes to `prism-spec` for an exact Affected systems line, and one the intent doesn't name goes to the person.

**Flat-plan AC default.** In `prism-implement`'s "Scope the intent didn't name" bullet, scope "A default that would change an acceptance criterion is built too ..." to a plan folder, and point a flat plan to the AC Adjustment bullet, where a person is present to accept. The Startup bullet for folder plans already excludes the AC Adjustment bullet, so the two cases no longer overlap.

**Architect-question `blocked`.** In `workflow.md`, the Build report `blocked` bullet gains one sentence: a `blocked` that names an architect question goes through Scope changes, and the session re-dispatches with the verdict without counting it toward the 2. The Advancing stop list narrows "a `blocked` report" to an environment `blocked` that outlasts its re-dispatches, which matches `docs/workflow.md`'s existing line ("A stage that stays `blocked` after its re-dispatches"). The always-on rules measure 4,702 words, so about 298 remain. `workflow.md` is the first AGENTS.md lead rule and ends at byte 9,084 of the 32,768 Codex reads, so a sentence fits easily. Rules follow `.prism/architect/guides/writing-a-rule.md`: the rule first, then its reason.

**Troubleshooting row.** Match the Commit gate section of `.prism/architect/_toolkit/hook-runtime.md` (on a small branch the weakened-test deny gives the size remedy, because a small plan has no task) and the Size, Outgrowing section of `.prism/architect/_toolkit/plan-chain-scripts.md` (set `size: standard`, get a fresh `approve`, commit the intent, then `rm` the small `plan.md` and commit the deletion through `commit.mjs` as a `plan:` commit).

**testGlobs row.** Add the second effect to the empty-list sentence: no file counts as a test, so every test file counts as product lines toward a small ticket's limits, per the Size section of `plan-chain-scripts.md`.

**spec-editing.md.** Split the Codex sentence in the Why this file exists section of `spec-editing.md` into two: on Codex, which reads only `AGENTS.md`, every spec path gets only the summary unless a skill cites the full rule; on hosts that load path-tier rules, a spec path the rule's `paths:` list misses, such as `.prism/architect/manifest.json`, gets only the summary. Per `.prism/rules/architect-doc-verification.md`, check the `paths:` list in `.prism/rules/writing-voice.md` while editing.

**compatibility.md.** Replace "so Codex's auto-load mechanism surfaces them without an install step" with a reason the source supports: the mirrors give Codex sessions the same `.prism/` content at a stable path that `AGENTS.md` and the skills cite. Don't claim a Codex loading behavior the repo doesn't document. `.ai-skills/docs/compatibility.md` doesn't carry the claim and stays unchanged.

**Bug home.** Each of the four places gains a folder-plan branch naming `## Decisions`, and the flat-plan text stays. In `prism-implement`, Startup's folder-plan bullet sends a confirmed root cause to the build report's paragraph for the session to record as a `## Decisions` entry, because the builder never edits `plan.md`. The bug-ticket bullet keeps `## Debugged Issues` for a flat plan. In `prism-handoff`, the flush bullet names `## Decisions` on a folder plan. In `ticket-workflows.md`, Bug step 2 and Lifecycle step 4 each say a folder plan records it as a `## Decisions` entry. A bug ticket's root cause stays in the intent's Problem. `.prism/architect/_toolkit/plan-authoring.md` scopes `## Decisions` on a folder plan to scope changes and open questions, and a bug's root cause confirmed mid-ticket is neither, so its Plan Section Ownership `## Decisions` cell is false once the four places above change. Edit that cell to read "on a folder plan, scope changes, open questions, and bug root causes confirmed mid-ticket only; a routine implementation choice is a commit". The edit stays inside the cell, and the architect doc's other text is unchanged.

**Mirrors.** `pnpm prism:build` regenerates every copy: the skill bodies under `.claude/skills/` and `.cursor/skills/`, the agent files for `prism-challenge` and `prism-implement` under `.claude/agents/` and `.codex/agents/` (`prism-plan` and `prism-handoff` are utilities and have no agent file), the rule and architect copies under `.claude/`, `.codex/`, `.cursor/`, and `templates/install/.prism/`, and the workflow block in `AGENTS.md`. `templates/install/.prism/architect/_toolkit/ticket-workflows.md` differs from its source only where the build strips ADR references, so it is a generated mirror too and gets no hand edit. `.agents/` is gitignored and not tracked.

## Affected systems

```text
scripts/ai-skills/generate-skills.ts
scripts/ai-skills/claude-agent-def.test.ts
.claude/agents/prism-review.md
.claude/agents/prism-spec.md
.claude/agents/prism-intent.md
.claude/agents/prism-challenge.md
.claude/agents/prism-implement.md
.codex/agents/prism-challenge.toml
.codex/agents/prism-implement.toml
.ai-skills/skills/prism-challenge/shared.md
.ai-skills/skills/prism-plan/shared.md
.ai-skills/skills/prism-implement/shared.md
.ai-skills/skills/prism-handoff/shared.md
.claude/skills/prism-challenge/**
.claude/skills/prism-plan/**
.claude/skills/prism-implement/**
.claude/skills/prism-handoff/**
.cursor/skills/prism-challenge/**
.cursor/skills/prism-plan/**
.cursor/skills/prism-implement/**
.cursor/skills/prism-handoff/**
.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
templates/install/.prism/rules/workflow.md
AGENTS.md
.prism/architect/_toolkit/spec-editing.md
.claude/architect/_toolkit/spec-editing.md
.codex/architect/_toolkit/spec-editing.md
.cursor/architect/_toolkit/spec-editing.md
templates/install/.prism/architect/_toolkit/spec-editing.md
.prism/architect/_toolkit/ticket-workflows.md
.claude/architect/_toolkit/ticket-workflows.md
.codex/architect/_toolkit/ticket-workflows.md
.cursor/architect/_toolkit/ticket-workflows.md
templates/install/.prism/architect/_toolkit/ticket-workflows.md
.prism/architect/_toolkit/plan-authoring.md
.claude/architect/_toolkit/plan-authoring.md
.codex/architect/_toolkit/plan-authoring.md
.cursor/architect/_toolkit/plan-authoring.md
templates/install/.prism/architect/_toolkit/plan-authoring.md
docs/troubleshooting.md
docs/parameterization.md
docs/ai-skills/compatibility.md
CHANGELOG.md
```
