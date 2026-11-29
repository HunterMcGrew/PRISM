---
title: Catch reversed tests and already-passing proofs at plan time
ticket: PRISM-584
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-29
---

> Closed: 2026-11-29

## Tasks

Group 1: T1
Group 2: T2, T3
Group 3: T4
T5 waits on T2 and T3, and T6 on T1 and T5, so they print as those finish.

### T1: Seed the proof-checks fixture and the script test that keeps it honest

- files: scripts/ai-skills/challenge-fixture.test.ts, scripts/ai-skills/__fixtures__/challenge/proof-checks/intent.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/spec.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/plan.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/expected.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/src/slug.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/src/greet.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/docs/routing.md, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/slug.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/greet.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/greet-short.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/routing.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/notes.test.mjs, scripts/ai-skills/__fixtures__/challenge/proof-checks/test/measure.test.mjs
- proof: npx tsx --test scripts/ai-skills/challenge-fixture.test.ts → passes: T1's `node --test test/slug.test.mjs` exits 0, T5's `node --test test/measure.test.mjs` exits non-zero, `parseTasks` on the fixture's `plan.md` returns exactly T1 to T5, each with `files`, `proof`, and `depends on`, and each of those two tasks' `proof:` line names the command the test runs
- proof fails on main: yes
- depends on: none

Fixture `plan.md` seeds T1 already-passing (`slug.test.mjs` passes because `src/slug.mjs` already exports it, and T1 claims `proof fails on main: yes`), T2 a reworded `docs/routing.md` row whose `routing.test.mjs` checks only the new small-row text, T3 measured output in `docs/notes.md` with no `depends on` T5, T4 a rename of `greet()` output from `Hello` to `Hi` whose proof is the new `greet-short.test.mjs` (asserts `Hi`) while the existing `greet.test.mjs` (asserts `Hello`) goes unlisted, T5 the clean control that measures; `docs/notes.md` and `docs/measure.md` stay absent so their tests fail, and every proof but T1's fails on the fixture tree.
The test strips `NODE_TEST_CONTEXT` from the child's environment and runs with cwd the fixture folder; `expected.md` names T1 to T4 with their finding and says T5 draws none; the fixture `spec.md` carries an Affected systems block covering every fixture path and `intent.md` carries criteria the proofs cover, so the control draws nothing.

### T2: Add the three plan-side lines to prism-plan

- files: .ai-skills/skills/prism-plan/shared.md
- proof: grep -n 'behavior change:' .ai-skills/skills/prism-plan/shared.md | grep -i 'renam' | grep -i 'search' && grep -n 'unchanged' .ai-skills/skills/prism-plan/shared.md | grep -i 'row' && grep -n 'measur' .ai-skills/skills/prism-plan/shared.md | grep 'depends on' && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts → each grep prints one line, the cap test passes, and `OVER_CAP_ALLOWLIST` is still `{}`
- proof fails on main: yes
- depends on: none

Three single-source-line bullets after the test-first bullet in Write the plan: search the tests for the old value of a reversed or renamed behavior and list each match with `behavior change:`; a reworded routing or table row proves its unchanged cases still hold; stated measured output `depends on` the measuring task.

### T3: Add the proof run and four checks to prism-challenge's Plan round

- files: .ai-skills/skills/prism-challenge/shared.md
- proof: grep -n 'behavior change:' .ai-skills/skills/prism-challenge/shared.md && grep -n 'tasks.mjs' .ai-skills/skills/prism-challenge/shared.md && grep -n '120' .ai-skills/skills/prism-challenge/shared.md | grep -i 'second' && grep -n 'porcelain' .ai-skills/skills/prism-challenge/shared.md && grep -n 'pnpm prism:check' .ai-skills/skills/prism-challenge/shared.md && grep -n 'proof fails on main' .ai-skills/skills/prism-challenge/shared.md && ! git diff -U0 origin/main -- .ai-skills/skills/prism-challenge/shared.md | grep -q '^-.*round <n>:' && npx tsx --test scripts/ai-skills/plan-auto-approve.test.ts scripts/ai-skills/skill-loaded-lines.test.ts → each grep prints a line, no removed `round <n>:` line, both tests pass
- proof fails on main: yes
- depends on: none

Follow spec.md Design and its Architect verdicts as written: the aggregate-command exclusion names `pnpm prism:test`, `pnpm prism:check`, and `pnpm test` while single-purpose checks still run, a gate deny reads "not run (gate)" with one retry on the deny's own remedy, and the exemption needs both no `proof fails on main: yes` and a gotcha line.
Leave the four existing blocking bullets and everything from "The one edit you make" down byte-for-byte unchanged, and cite no architect doc or skill source by a backticked `.md` path, because `skill-loaded-lines.ts` counts every such file toward the 120-line cap.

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
The proof passes on main, because the copies are derived output that go stale only once T2 and T3 land; T3's and T2's proofs carry the failing-first check.

### T6: Record one challenge dispatch on a scratch copy of the fixture

- files: scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md
- proof: grep -n '^round 1: blocking' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md && for t in T1 T2 T3 T4; do grep -q "^  - $t (" scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md || exit 1; done && grep -n '^  - T1 (.*exit' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md && ! grep -q '^  - T5 (blocking)' scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md → a blocking round line, a sub-bullet for each of T1 to T4 with T1's citing exit 0, and no blocking one for T5
- depends on: T1, T5
- amended: scripts/ai-skills/__fixtures__/challenge/proof-checks/recorded-round.md: the control clause keys on `T5 (blocking)`, because Hunter narrowed AC-7's control on 2026-11-29 to findings from the proof run and the three new checks (Decision "AC-7's control covers only the checks under test").

The session does all of T6, not a build agent, which has no Agent tool: copy the fixture to a scratch directory without `expected.md` or this file, `git init` it with one commit whose subject names no task, dispatch `prism-challenge` (model sonnet) as round 1 told to follow the rebuilt `.ai-skills/skills/prism-challenge/shared.md`, since a registered agent may predate T5, naming the scratch root as where proofs run and the worktree's absolute `scripts/ai-skills/hooks/plan/tasks.mjs` as the done check (it runs git from the plan's own directory).
The session pastes the round line and sub-bullets verbatim into this file, commits `T6:` through `plan/commit.mjs`, and the PR stage copies them into the PR body; a seeded task the round misses is a fixture or skill fix, never an edit to the record.

## Challenge

round 1: blocking 2
  - T1 (blocking): the proof's "every fixture task parses open with `parseTasks`" has no defined meaning. `parseTasks(text)` is pure and holds no done state, so a builder who reads it through `loadPlanState` gets a test that passes before the fixture is committed and fails after, because the fixture `intent.md` is first added by T1's own `T1:` commit and later `T2:` to `T5:` subjects mark the fixture's T2 to T5 done. T5's `pnpm prism:build` runs `prism:test`, so it would fail there. State the assertion, such as `parseTasks` returns T1 to T5 with the seeded fields.
  - T6 (blocking): the task says the session runs the dispatch but the builder pastes the result, and a build agent has no Agent tool and never sees the round. Two builds diverge on who writes `recorded-round.md` and who commits `T6:`. Say the session runs the dispatch, writes the file, and commits it through `commit.mjs`, or move T6 out of the build bundle.
  - T6 (non-blocking): the dispatch may reach a stale registered `prism-challenge` agent, since agent definitions may load at session start (unverified), and then the round never runs proofs. Brief the dispatch to follow the rebuilt `.ai-skills/skills/prism-challenge/shared.md`. The `exit 0` literal in the proof is brittle against "exit code 0". A `git init` commit in the scratch copy also draws the commit gate's cleanup-pass deny once.
  - T3 (non-blocking): a backticked `.md` path in a skill body counts that whole file toward the 120-line cap (`skill-loaded-lines.ts`), and the spec Design's parentheticals cite `plan-chain-scripts.md`, `hook-runtime.md`, and `tdd` sources. A builder who copies them goes far over the cap. Add a gotcha: cite no architect doc or skill source by `.md` path in the body.
  - T5 (non-blocking): its proof passes on the pre-change tree (clean `main` passes `build.ts --check`) and the task has no `proof fails on main` and no gotcha saying why, so the plan fails the new check it adds. Add a gotcha that the copies are derived output and the check fails only after T2 and T3 land.
  - T2 and T3 (non-blocking): the proofs grep single words (`unchanged`, `measur`, `120`) that any line could satisfy, and nothing checks AC-3's full-suite exclusion, the `git status --porcelain` restore, or AC-1's "search the tests" wording. All proofs fail on the pre-change tree today (run: T1 to T4 and T6 exit 1 or 2), so none already passes.
  - T1 (non-blocking): `src/greet.mjs` and `test/greet-short.test.mjs` are listed but never described, so the seeded rename task's old value, and what the short test is for, are left to the builder.
  - plan (non-blocking): nearly every proof in this repo names a routed path, so the write gate will ask for architect-doc reads before most proof runs and many will land as "not run (gate)". The scratch fixture has no manifest, so the recorded dispatch cannot show it. Watch the first real round after merge for mostly "not run (gate)".

round 2: resolved 2
  - T6 (non-blocking): the brief doesn't say which directory is the checkout for the proof run. The skill text says worktree root and spells `tasks.mjs` as `scripts/ai-skills/hooks/plan/tasks.mjs`, which the scratch copy lacks. Have the session name the scratch directory as the root for proofs, and the real worktree as where `tasks.mjs` runs (how `tasks.mjs` finds the repo for a plan outside cwd is unverified).
  - T1 (non-blocking): the fixture `spec.md` isn't said to carry an Affected systems block covering the fixture paths, and the intent isn't said to have criteria the proofs cover. Without them, every task, T5 included, draws a "file outside Affected systems" finding and T6's "no T5 bullet" proof fails with no file of T6 to fix it in. Add the block and a covered criterion to the fixture.
  - T2 and T3 (non-blocking): the greps for `unchanged`, `measur`, and `120` still match any line, and nothing checks the full-suite exclusion or the `git status --porcelain` restore. Carried from round 1.

## Decisions

- **The recorded dispatch is kept in a fixture file as well as the PR body.** AC-7 wants the round pasted in the PR body, but a task needs a file and a falsifiable proof, and `plan.md` sits outside the spec's Affected systems; `recorded-round.md` under the fixture folder is inside them and outlives the PR. Widening Affected systems to the plan folder lost because it needs a spec amendment for a record the fixture folder already holds.
  - → no promotion needed (the fixture's `recorded-round.md` and the PR body hold the record, and no rule or doc states a new behavior)
- **The scratch copy leaves out `expected.md` and the record.** The challenger reads its folder cold, and an answer key beside the plan would grade the reading, not the checks. Moving `expected.md` out of the fixture lost because spec.md places it at the fixture's top beside the plan it grades.
  - → no promotion needed (the recorded-round header states which files the scratch copy left out, and the spec's Design covers the dispatch procedure)
- **A proof on a routed path that the write gate stops runs after one read and retry.** Challenge round 1 noted that most proofs here name routed paths, so many runs may hit the write gate, which the scratch fixture (no manifest) can't show. A prism-architect probe on 2026-11-29 showed the deny clears once the challenger reads each doc it names and retries, so the challenger is required to do that read and retry, and reports the proof non-blocking as `not run (gate)` only when the retry is denied again. The optional wording spec.md's Architect verdicts gave ("may follow the remedy") let a challenger stop at the first deny and leave a runnable proof unrun. Exempting proof runs from the gate lost because the gate is a guard the challenge has no standing to weaken.
  - → promoted to .ai-skills/skills/prism-challenge/shared.md
- **AC-7's control covers only the checks under test.** Hunter ruled on 2026-11-29, accepting the review's recommendation, that the control reads: "T5 draws no finding from the proof run or the three new checks; a note from the general passes on how the task reads is outside what the fixture checks." This is an AC-7 adjustment recorded here, and `intent.md` keeps the criterion's original wording.
  - Original: the sub-bullets "do not name the control task".
  - Reason: three challenger runs each gave T5 a different non-blocking note on how the task reads, and none was a proof-check finding, so the original wording graded the general passes rather than the checks this ticket adds.
  - Rejected: tightening T5's text until it draws nothing. Each tightening drew a new reading note on the next run, so it never settled.
  - → no promotion needed (an adjustment to this ticket's AC-7 control, recorded here, while the intent keeps the original wording)
- **No `docs/` page changes.** `docs/personas.md` describes `prism-challenge` at the level of its four passes and typed verdict, which this ticket leaves as is, so the consumer-visible change rides the CHANGELOG line in T4. A personas.md edit lost because it would restate the skill's check list in a page that names none of the existing checks.
  - → no promotion needed (records a change not made, and the consumer-visible note rides the CHANGELOG line)

## Verification

verdict: done
base: d2af0122
head: db7e072b

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.ib9uZOEL0s/check-types.log |
| test | pass | /tmp/tmp.ib9uZOEL0s/test.log |
| lint | pass | /tmp/tmp.ib9uZOEL0s/crossref-lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.ib9uZOEL0s/build.log |
| spec | pass | /tmp/tmp.WkUgKAmevB/spec.log |

### Failures

- none

## Review

- review round 1 at dd6b9a13: clean
- review round 2 at b4e081df: clean, 1 decision

## PR Readiness

Retro: .prism/retros/per-pr/prism-584.md
