---
title: Catch reversed tests and already-passing proofs at plan time
ticket: PRISM-584
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T2, T3
Group 3: T4
T5 waits on T2 and T3, and T6 on T1 and T5, so they print as those finish.

### T1: Seed the proof-checks fixture and the script test that keeps it honest

- files: scripts/ai-skills/challenge-fixture.test.ts, scripts/ai-skills/__fixtures__/challenge/proof-checks/intent.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/spec.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/plan.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/expected.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/src/slug.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/src/greet.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/docs/routing.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/slug.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/greet.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/greet-short.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/routing.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/notes.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/measure.test.mjs
- proof: npx tsx --test scripts/ai-skills/challenge-fixture.test.ts → passes: T1's `node --test test/slug.test.mjs` exits 0, T5's `node --test test/measure.test.mjs` exits non-zero, every fixture task parses open with `parseTasks`, and each of those two tasks' `proof:` line names the command the test runs
- proof fails on main: yes
- depends on: none

Fixture `plan.md` seeds T1 already-passing (`slug.test.mjs` passes because `src/slug.mjs` already exports it, and T1 claims `proof fails on main: yes`), T2 a reworded `docs/routing.md` row whose `routing.test.mjs` checks only the new small-row text, T3 measured output in `docs/notes.md` with no `depends on` T5, T4 a rename of `greet()` output that rewrites `greet.test.mjs`'s assertion without listing it, T5 the clean control that measures; `docs/notes.md` and `docs/measure.md` stay absent so their tests fail, and every proof but T1's fails on the fixture tree.
The test strips `NODE_TEST_CONTEXT` from the child's environment and runs with cwd the fixture folder; `expected.md` names T1 to T4 with their finding and says T5 draws none.

### T2: Add the three plan-side lines to prism-plan

- files: .ai-skills/skills/prism-plan/shared.md
- proof: grep -n 'behavior change:' .ai-skills/skills/prism-plan/shared.md | grep -i 'renam' && grep -n 'unchanged' .ai-skills/skills/prism-plan/shared.md && grep -n 'measur' .ai-skills/skills/prism-plan/shared.md && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts → each grep prints one line, the cap test passes, and `OVER_CAP_ALLOWLIST` is still `{}`
- proof fails on main: yes
- depends on: none

Three single-source-line bullets after the test-first bullet in Write the plan: search the tests for the old value of a reversed or renamed behavior and list each match with `behavior change:`; a reworded routing or table row proves its unchanged cases still hold; stated measured output `depends on` the measuring task.

### T3: Add the proof run and four checks to prism-challenge's Plan round

- files: .ai-skills/skills/prism-challenge/shared.md
- proof: grep -n 'behavior change:' .ai-skills/skills/prism-challenge/shared.md && grep -n 'tasks.mjs' .ai-skills/skills/prism-challenge/shared.md && grep -n '120' .ai-skills/skills/prism-challenge/shared.md && grep -n 'proof fails on main' .ai-skills/skills/prism-challenge/shared.md && ! git diff -U0 origin/main -- .ai-skills/skills/prism-challenge/shared.md | grep -q '^-.*round <n>:' && npx tsx --test scripts/ai-skills/plan-auto-approve.test.ts scripts/ai-skills/skill-loaded-lines.test.ts → each grep prints a line, no removed `round <n>:` line, both tests pass
- proof fails on main: yes
- depends on: none

Follow spec.md Design and its Architect verdicts as written: the aggregate-command exclusion names `pnpm prism:test`, `pnpm prism:check`, and `pnpm test` while single-purpose checks still run, a gate deny reads "not run (gate)" with one retry on the deny's own remedy, and the exemption needs both no `proof fails on main: yes` and a gotcha line.
Leave the four existing blocking bullets and everything from "The one edit you make" down byte-for-byte unchanged.

### T4: Note the proof run in the 1.0.0 changelog entry

- files: CHANGELOG.md
- proof: grep -n -i 'challenge.*proof' CHANGELOG.md → one line inside the `[1.0.0]` entry
- proof fails on main: yes
- depends on: none

One line in the plan-folder section of the unpublished 1.0.0 entry: challenge rounds now run each open task's proof on the pre-change tree and flag reversed tests with no `behavior change:`.

### T5: Regenerate the prism-plan and prism-challenge copies

- files: .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md, .claude/skills/prism-challenge/SKILL.md, .cursor/skills/prism-challenge/SKILL.md, .claude/agents/prism-challenge.md, .codex/agents/prism-challenge.toml
- proof: pnpm prism:build && npx tsx scripts/ai-skills/build.ts --check && pnpm prism:check → all exit 0
- depends on: T2, T3

Commit only the listed paths `git status -s` shows changed, because `plan/commit.mjs` rejects an unchanged path, and report any other changed path as `unlisted:`.

### T6: Record one challenge dispatch on a scratch copy of the fixture

- files: scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md
- proof: grep -n '^round 1: blocking' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md && for t in T1 T2 T3 T4; do grep -q "^  - $t (" scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md || exit 1; done && grep -n '^  - T1 (.*exit 0' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md && ! grep -q '^  - T5 (' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md → a blocking round line, a sub-bullet for each of T1 to T4 with T1's citing exit 0, and none for T5
- depends on: T1, T5

The session runs the dispatch, because the build agent has no Agent tool: copy the fixture to a scratch directory without `expected.md` or this file, `git init` it with one commit whose subject names no task, and dispatch `prism-challenge` (model sonnet) with that folder as round 1, using the rebuilt body.
The builder pastes the round line and sub-bullets verbatim, then the PR stage copies them into the PR body; a seeded task the round misses is a fixture or skill fix, never an edit to the record.

## Challenge

## Decisions

- **The recorded dispatch is kept in a fixture file as well as the PR body.** AC-7 wants the round pasted in the PR body, but a task needs a file and a falsifiable proof, and `plan.md` sits outside the spec's Affected systems; `recorded-round.md` under the fixture folder is inside them and outlives the PR. Widening Affected systems to the plan folder lost because it needs a spec amendment for a record the fixture folder already holds.
- **The scratch copy leaves out `expected.md` and the record.** The challenger reads its folder cold, and an answer key beside the plan would grade the reading, not the checks. Moving `expected.md` out of the fixture lost because spec.md places it at the fixture's top beside the plan it grades.
- **No `docs/` page changes.** `docs/personas.md` describes `prism-challenge` at the level of its four passes and typed verdict, which this ticket leaves as is, so the consumer-visible change rides the CHANGELOG line in T4. A personas.md edit lost because it would restate the skill's check list in a page that names none of the existing checks.

## Verification

## Review

## PR Readiness

Retro:
