---
title: Review and spec on Opus, and fix the live findings from the blind review test
ticket: https://github.com/HunterMcGrew/PRISM/issues/583
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-28
approved_via: chat
size: standard
---

<!--
size: standard, not small. The change is not code-only: it edits four skill sources, an always-on rule, two architect docs, and three docs, plus the generator, its test, and every regenerated mirror. That spans many areas, and small allows one.
-->

## Problem

A blind Sonnet-vs-Opus review test on 2026-11-28 re-ran round 1 of PRISM-575 (b209e9db) and PRISM-579 (1c7de885). Sonnet recorded `clean` on both, while a fresh Opus review caught a Major on each. Both PRs have merged, so what Opus found is live on main. Each claim below was checked against main at 37acd8b1.

**The dispatched review and spec stages run on Sonnet.** `CLAUDE_AGENT_MODEL_DEFAULTS` in `scripts/ai-skills/generate-skills.ts` maps only `prism-architect` to `opus` and `prism-implement` to `inherit`, and every other role falls back to `DEFAULT_CLAUDE_AGENT_MODEL`, `sonnet`. So the generated `.claude/agents/prism-review.md` and `.claude/agents/prism-spec.md` both carry `model: sonnet` in their frontmatter. `prism-review`'s own `frontmatter.yml` says `model: opus`, but that line only lands in the rendered body, where Claude Code doesn't read it. No script reads `modelTiers`; it appears only in `config.schema.json` and in the review resume row of `workflow.md`. Every consumer gets the same defaults, because the map is built into the generator.

**A local intent-level challenge finding loops with no exit (Major).** The two skills use different tests for the same finding:

- `prism-plan` asks the person only when `prism-architect` finds a finding intent-level *and* blocking the build or changing a later part or PR. Otherwise it records the ruling and runs a confirm round.
- `prism-challenge`'s carry rule exempts only a finding the architect ruled *not* intent-level. So a finding ruled intent-level but local is still major, and a major finding makes the confirm round `blocking`.
- `prism-plan` sends a blocking confirm round back through the major-finding route, which goes to the architect again, which rules the same way. No step ends the loop.

**`prism-challenge` says a stop-path match is non-blocking because "the approval script already sends [it] to a person."** Since PRISM-575, `prism-plan` routes an intent-named stop path to `prism-spec` for an exact Affected systems line, and only a stop path the intent doesn't name goes to the person.

**`prism-implement` gives a flat plan two opposite instructions for an AC-changing default.** Its "Scope the intent didn't name" bullet says a default that would change an acceptance criterion "is built too", recorded as a proposed AC adjustment. The next bullet says an AC that can't be met as written becomes an AC Adjustment, and the agent builds the affected behavior "only after they accept". On a flat plan both apply.

**`workflow.md` has no route for a builder's `blocked` that names an architect question.** `prism-implement` says a dispatched build with no architect default returns `blocked` naming the question, and the session re-dispatches with the verdict. `workflow.md` says the run stops at a `blocked` report, and that `blocked` means "fix the environment and re-dispatch, at most 2 times". It doesn't say this kind of `blocked` goes through Scope changes, or that it doesn't count toward the 2.

**`docs/troubleshooting.md`'s commit-gate row gives the wrong remedy on a small branch, and an incomplete outgrowing step.**

- For a removed test line it says to list the file under a task with `behavior change:`. A small plan has no tasks, and the gate's deny on a small branch gives the size remedy instead (the Commit gate section of `.prism/architect/_toolkit/hook-runtime.md`).
- For the size deny it says to set `size: standard` and get a fresh `approve`. It leaves out deleting the small `plan.md` and committing that deletion as a `plan:` commit, which the Size (Outgrowing) section of `.prism/architect/_toolkit/plan-chain-scripts.md` requires before the spec stage can run.

**`docs/parameterization.md`'s `testGlobs` row says an empty list "turns the check off" and stops there.** `size.mjs` reads the same list. With it empty, no file is a test, so every test file counts as product lines toward a small ticket's limits.

**`.prism/architect/_toolkit/spec-editing.md`'s Codex sentence pins the wrong case to Codex.** It reads as if, on Codex, a spec path the rule's `paths:` list misses (`.prism/architect/manifest.json`) gets only the summary. On Codex every spec path gets only the summary unless a skill cites the full rule, because Codex reads only `AGENTS.md`. The list-miss case applies on the hosts that load path-tier rules. The issue names this sentence without naming the defect; this is the reading the source supports.

**`docs/ai-skills/compatibility.md:46` says the committed `.codex/` mirrors exist "so Codex's auto-load mechanism surfaces them".** PRISM's own docs say Codex reads only `AGENTS.md` (`.prism/architect/guides/writing-a-rule.md`, `spec-editing.md`). From memory, not checked against Codex's documentation here: Codex auto-loads `AGENTS.md`, and nothing auto-loads a `.codex/rules/` folder.

**Four places send a confirmed bug to `## Debugged Issues`, which a folder plan doesn't have.** The section exists only in the flat-plan template (`.prism/rules/branch-plan.md:186`). The four:

- `.prism/architect/_toolkit/ticket-workflows.md:55` (Bug workflow step 2) and `:149` (Bug Report Lifecycle step 4).
- `.ai-skills/skills/prism-implement/shared.md:35`. Line 22 already scopes this bullet out of folder plans, but it sends the root cause to the build report's paragraph, so no durable record holds it.
- `.ai-skills/skills/prism-handoff/shared.md:13`.

A bug ticket's root cause already lives in the intent's Problem. A bug confirmed mid-ticket has no home.

All of this hurts the person running PRISM. A Sonnet review passes Majors through, the plan stage can spin with no exit, and the docs and rules hand agents and readers instructions that contradict the code. It ships before the 1.0.0 npm publish, so consumers don't start on these defaults.

## Proposed outcome

- `CLAUDE_AGENT_MODEL_DEFAULTS` maps `prism-review` and `prism-spec` to `opus`, and its JSDoc says why. `prism-architect` stays `opus`, `prism-implement` stays `inherit`, and `prism-challenge`, `prism-docs`, and `prism-verify` stay on the `sonnet` default.
- The regenerated `.claude/agents/prism-review.md` and `.claude/agents/prism-spec.md` carry `model: opus` in their frontmatter, and a consumer's `prism update` renders the same.
- `scripts/ai-skills/claude-agent-def.test.ts` pins the two new entries and the roles that stay on `sonnet`.
- `prism-plan` and `prism-challenge` apply one test for when a ruled finding still blocks a confirm round, so a finding the architect ruled intent-level but local is carried and the plan goes on.
- `prism-challenge`'s stop-path line matches `prism-plan`'s routing.
- `prism-implement` gives a flat plan one instruction for an AC-changing default.
- `workflow.md` routes a builder's `blocked` that names an architect question through Scope changes, outside the 2 environment re-dispatches.
- `docs/troubleshooting.md`, `docs/parameterization.md`, `spec-editing.md`, and `docs/ai-skills/compatibility.md` each match the source they describe.
- On a folder plan, a bug confirmed mid-ticket becomes a `## Decisions` entry in `ticket-workflows.md`, `prism-implement`, and `prism-handoff`, with no new section. A bug ticket's root cause stays in the intent's Problem, and flat plans keep `## Debugged Issues`.
- Constraints: `pnpm prism:check` passes, the always-on rule set stays under its 5,000-word cap, and each edited skill stays under its loaded-line cap.

## Approach

Chosen: one ticket. Add the two map entries, rebuild, and extend the pin test. Make each prose fix the smallest edit that brings the text in line with the source it describes. For the loop, change `prism-challenge`'s carry rule to `prism-plan`'s test: a finding the architect ruled on, and whose ruling did not go to the person, is not major on a confirm round. For the flat-plan conflict, the AC Adjustment bullet governs a flat plan, where a person is present to accept, and build-on-default stays for a folder plan. For the bug home, each of the four places gains a folder-plan branch naming `## Decisions`, and the flat-plan text stays as it is.
Rejected: reading `modelTiers` from config in the generator, so each consumer picks its tiers. It adds a config path and a test matrix for a choice nobody has asked to vary, while the generator default reaches every consumer today.
Unknown: whether `workflow.md`'s new clause fits the always-on budget. A rough count put the always-on rules near 4,700 words, so about 300 remain, and the build's own count may differ. Also unchecked: whether `prism-challenge` and `prism-implement` have room under the 120-line loaded cap, and whether any seed twin under `templates/install/` is curated rather than mirrored, which would need a hand edit.

## Regression surface

- **Agent model frontmatter.** A map typo or a wrong skill ID changes the model of a role nobody meant to touch. The pin test and a diff of every `.claude/agents/*.md` frontmatter catch it.
- **Plan stage challenge loop.** Loosening the carry rule too far would let a finding through that should reach the person, such as one that blocks the build or changes a later part. The rule keeps that case going to the person, and the walk-through in AC-3 checks both branches.
- **Run stopping.** The `workflow.md` change narrows when a `blocked` report stops the run. An environment `blocked` must still count toward the 2 re-dispatches and still stop after them.
- **Flat-plan bug recording.** The folder-plan branch must leave a flat plan's `## Debugged Issues` instruction unchanged, since retros and audits read that section on flat plans.
- **Generated mirrors and seed.** Every skill and rule edit regenerates `.claude/`, `.codex/`, `.cursor/`, `.agents/`, and the install seed. `pnpm prism:check` catches drift.

## Security surface

none — the change sets a model name in generated agent frontmatter and edits skill, rule, and doc prose. It adds no input handling, no secrets, no endpoints, and no third-party code, and it changes no hook or gate behavior.

## Design

not needed — no UI. The change is generator config, skill and rule prose, and docs.

## Acceptance criteria

- [ ] **AC-1** Given the build has run, When the Claude agent files are read, Then the review and spec agents run on Opus, the architect stays on Opus, the implement agent inherits the session's model, and the challenge, docs, and verify agents stay on Sonnet.
  - Evidence (machine): `pnpm prism:build`, then the first `^model:` line of each of `.claude/agents/prism-{review,spec,architect,implement,challenge,docs,verify}.md` → `opus`, `opus`, `opus`, `inherit`, `sonnet`, `sonnet`, `sonnet` · UNMET looks like: review or spec still reads `sonnet`, or any other role changed.
- [ ] **AC-2** Given the generator's model defaults, When the agent-definition test suite runs, Then it pins the review and spec entries to Opus and fails if either is removed.
  - Evidence (machine): run `scripts/ai-skills/claude-agent-def.test.ts` → passes; delete the `prism-review` entry from `CLAUDE_AGENT_MODEL_DEFAULTS` and rerun → fails on that entry (positive control) · UNMET looks like: the suite passes with the entry removed.
- [ ] **AC-3** Given a confirm-round finding that `prism-architect` ruled intent-level but local (not blocking the build, not changing a later part or PR), When the plan stage and the challenge round apply their rules, Then the round carries the finding and the plan goes on, and a finding ruled intent-level and blocking still goes to the person.
  - Evidence (human): read the challenge-round rules in `.ai-skills/skills/prism-plan/shared.md` and `.ai-skills/skills/prism-challenge/shared.md` and walk both cases → case one ends at `carried` with no further architect dispatch, case two ends at a question to the person · UNMET looks like: the challenge rule still counts the local finding as major, or the two files state different tests.
- [ ] **AC-4** Given `prism-challenge`'s non-blocking list, When it describes a stop-path match, Then it no longer says the match always reaches a person, and agrees with `prism-plan`'s stop-path route.
  - Evidence (machine): `grep -n "sends to a person" .ai-skills/skills/prism-challenge/shared.md` → no match; the same grep on main → one match (positive control); reading the new line → an intent-named stop path routes to `prism-spec` · UNMET looks like: the old clause remains, or the new line contradicts `prism-plan`.
- [ ] **AC-5** Given a flat plan, When `prism-implement` meets a default that would change an acceptance criterion, Then its instructions give one outcome, and the folder-plan instruction is unchanged in substance.
  - Evidence (human): read the Build section of `.ai-skills/skills/prism-implement/shared.md` for the flat-plan case → exactly one of "build now" or "build after acceptance" applies, and the folder-plan case still builds on the default and names it in the report · UNMET looks like: both instructions still apply to a flat plan.
- [ ] **AC-6** Given a dispatched build returns `blocked` naming an architect question, When the session follows `workflow.md`, Then it routes the question through Scope changes and re-dispatches with the verdict, without counting toward the 2 environment re-dispatches, and an environment `blocked` still counts and still stops after 2.
  - Evidence (human): read `.prism/rules/workflow.md`'s Advancing, Scope changes, and Build report sections → both paths are stated and neither contradicts `prism-implement` · UNMET looks like: `blocked` still reads as environment-only, or the run still stops on an architect-question `blocked`.
- [ ] **AC-7** Given the commit-gate row in `docs/troubleshooting.md`, When a reader on a small branch looks up a removed-test-line deny or a size deny, Then the remedy is to go on as a standard ticket, and the outgrowing step includes deleting the small `plan.md` and committing that as a `plan:` commit.
  - Evidence (human): compare the row with the Commit gate section of `hook-runtime.md` and the Size section of `plan-chain-scripts.md` → every step matches · UNMET looks like: the small-branch remedy still says to add a task, or the plan deletion is missing.
- [ ] **AC-8** Given the `testGlobs` row in `docs/parameterization.md`, When it describes an empty list, Then it says the weakened-test check turns off and every test file counts toward a small ticket's product lines.
  - Evidence (human): read the row against the Size section of `plan-chain-scripts.md` → both effects named · UNMET looks like: only the check is mentioned.
- [ ] **AC-9** Given `spec-editing.md`'s Codex sentence, When a reader reads it, Then Codex's case (only the summary, unless a skill cites the full rule) is stated apart from the list-miss case on hosts that load path-tier rules.
  - Evidence (human): read the Why this file exists section of `spec-editing.md` → `.prism/architect/manifest.json` is no longer given as a Codex-specific case · UNMET looks like: the list-miss example still sits under "on Codex".
- [ ] **AC-10** Given `docs/ai-skills/compatibility.md`'s `.codex/` section, When it explains why the mirrors are committed, Then it no longer claims Codex auto-loads them, and agrees that Codex reads `AGENTS.md`.
  - Evidence (machine): `grep -n "auto-load mechanism surfaces" docs/ai-skills/compatibility.md` → no match on the `.codex/` section; the same grep on main → a hit at line 46 (positive control) · UNMET looks like: the claim remains or moves to another line of that section.
- [ ] **AC-12** Given a folder plan, When a bug's root cause is confirmed mid-ticket, Then the workflow doc, `prism-implement`, and `prism-handoff` send it to a `## Decisions` entry, and on a flat plan they still send it to `## Debugged Issues`.
  - Evidence (machine): `grep -n "Debugged Issues" .prism/architect/_toolkit/ticket-workflows.md .ai-skills/skills/prism-implement/shared.md .ai-skills/skills/prism-handoff/shared.md` on main → hits at ticket-workflows.md:55 and :149, prism-implement:35, and prism-handoff:13 with no folder-plan branch (positive control). On the branch, every remaining hit sits in a sentence scoped to a flat plan, and each file names `## Decisions` for a folder plan · UNMET looks like: any of the four still sends a folder plan's bug to `## Debugged Issues`, or a flat plan loses its `## Debugged Issues` instruction.
- [ ] **AC-11** The repo's checks pass on the final head.
  - Evidence (machine): `pnpm prism:check` and the repo's test command from `.prism/rules/verification-commands.md` → exit 0 · UNMET looks like: mirror drift, a rule-budget failure, a skill line-cap failure, or a failing test.

## Open questions

none
