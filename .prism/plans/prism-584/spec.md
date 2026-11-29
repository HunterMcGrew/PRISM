---
title: Catch reversed tests and already-passing proofs at plan time
ticket: PRISM-584
stage: spec
status: draft
---

## Requirements

1. `prism-plan`'s Write the plan list tells the planner to search the tests for the old value of every behavior a requirement reverses or renames, and to list each matching test file in the task that changes it, with `behavior change:`. (AC-1)
2. The same list says a task that rewords a routing or table row has a proof that also checks the row's unchanged cases, and a task whose text states measured output has `depends on` the task that measures it. One line per rule. (AC-2)
3. `prism-challenge`'s Plan round runs each open task's own proof command in place on the pre-change tree, skips tasks a commit already names, never runs a full-suite command, and states the result it saw (exit code and the deciding output line). A proof that already passes there is a finding. (AC-3)
4. The Plan round reports three more findings: a reworded-row proof that cannot fail on the row's unchanged half, measured output with no `depends on` to its measuring task, and a task whose change removes or rewrites an existing line of a test file with no `behavior change:`. Each is listed with its severity. (AC-4)
5. The four `round <n>:` bullets in `prism-challenge` and the parser in `auto-approve.mjs` are unchanged. (AC-5)
6. One seeded fixture plan holds one task per new check plus a clean control task, and an `expected.md` naming each seeded task and the finding it should draw. A script test runs the already-passing proof (exit 0) and the control task's proof (non-zero) on the fixture's own tree. (AC-6)
7. One recorded dispatch of `prism-challenge` as round 1 on a scratch copy of the fixture writes `blocking`, names every seeded task with its expected finding and the run result for the proof-run task, and does not name the control. The round line and sub-bullets go in the PR body. (AC-7)
8. Both skills load 120 lines or fewer under `measureSkillLoad`, and `OVER_CAP_ALLOWLIST` stays `{}`. (AC-8)
9. `pnpm prism:check` exits 0, with the generated Claude, Codex, and Cursor copies rebuilt. (AC-9)

## Design

**Plan stage (`.ai-skills/skills/prism-plan/shared.md`).** Three bullets join the Write the plan list, after the test-first bullet, one per rule in requirements 1 and 2. The skill loads 114 of 120 lines today (body plus `.prism/templates/plan.md`), so three single-line bullets bring it to 117 with no cut. A bullet that wraps into a second line still counts once per source line, so each stays one source line. The skill-authoring rule (`.prism/rules/skill-authoring.md`) rules out moving these lines into a rule or reference to save room, because the cap counts cited files too.

**Challenge, proof run (`.ai-skills/skills/prism-challenge/shared.md`).** A short paragraph after the Plan round's opening paragraph:

- Find the open tasks with `node ${HOOK_RUNTIME_DIR}/plan/tasks.mjs <plan.md>`, the same done reading the build uses (`.prism/architect/_toolkit/plan-chain-scripts.md`, Tasks and subjects). A task a commit already names is skipped, so a re-plan round never runs a built task's proof against changed code.
- Run each open task's proof command from the worktree root, before any task's change exists there. A command with no file or test-name filter, such as `pnpm prism:test`, `pnpm prism:check`, or `pnpm test`, is not run.
- Snapshot `git status --porcelain` before and after each run. When a run changed it, restore exactly the paths that run changed (`git checkout --` for a tracked file, delete a new untracked one). Give each run 120 seconds.
- Each finding the run produces quotes the exit code and the deciding output line, so the plan stage can see what was observed rather than a claim.

**Challenge, severity.** The blocking list gains four bullets. The four existing bullets and everything from "The one edit you make" down stay as written, which keeps the round line grammar `auto-approve.mjs` reads (`clean`, `resolved`, `blocking`, `carried`) byte-for-byte the same.

- A proof that passes on the pre-change tree is blocking, unless the task does not carry `proof fails on main: yes` and a gotcha line says why it passes before the change: a docs or config task, which `.ai-skills/skills/tdd/shared.md` lets pass before and after, or a characterization pin.
- A reworded routing or table row whose proof cannot fail when the row's unchanged half is dropped.
- A task whose text states measured output with no `depends on` to the task that measures it.
- A task whose change removes or rewrites an existing line of a test file, with that file unlisted or listed without `behavior change:`. A test file is one the commit gate's `testGlobs` match (`.prism/architect/_toolkit/hook-runtime.md`, Commit gate), and the line counted is the one its weakened-tests check counts, so the challenge flags at plan time what the gate would deny at commit time. Adding tests to an existing file draws nothing, per `tdd`'s Changing an existing test. The challenger decides from the task and requirement text plus a grep of the tests for the old value.

These are non-blocking: a full-suite proof left unrun (asking the planner to narrow it to the task's own test), a proof that wrote the tree (restored, and reported as one that writes), and a proof that timed out (reported as not run). The Plan round's return names how many proofs ran and how many were skipped. `prism-challenge` loads 60 lines today, so this fits well under the cap.

**Tools.** The proof run uses `Bash`, which `prism-challenge`'s `tools:` line already holds, so `.ai-skills/skills/prism-challenge/frontmatter.yml` and `scripts/ai-skills/stage-tools.test.ts` stay unchanged.

**Fixture (`scripts/ai-skills/__fixtures__/challenge/proof-checks/`).** A flat folder, following the shape of `scripts/ai-skills/__fixtures__/auto-approve/`: `intent.md`, `spec.md`, `plan.md`, and `expected.md` at its top, beside a tiny source, test, and docs tree that the proofs run against with the fixture folder as their working directory. `plan.md` seeds one task per new check (already-passing proof, reworded-row proof, measured output with no `depends on`, test-line rewrite with no `behavior change:`) and one control task that draws no finding. The control can be the measuring task the seeded measured-output task skips. Every proof other than the seeded already-passing one fails on the fixture tree, so the proof run flags only that task. The fixture is a test asset and is not in the package `files` list, so it never ships.

Three layout constraints, each verified against the source:

- No `.prism/plans/` segment inside the fixture. `CHAIN_FILE` in `scripts/ai-skills/hooks/plan/frontmatter.mjs` matches `.prism/plans/<folder>/<stage>.md` at any depth, so a nested copy would read as a live chain file to the approve guard.
- Fixture tests are `.test.mjs`. `scripts/ai-skills/run-tests.ts` runs every `*.test.ts` under `scripts/ai-skills/` recursively, and `tsconfig.json` type-checks every `.ts` outside its excludes. A `.test.ts` in the fixture would join `pnpm prism:test`, where its seeded test passing and its control failing would break the suite.
- Proof commands are plain `node --test <file>` runs, so they need no shell and behave the same on every CI platform.

**Script test (`scripts/ai-skills/challenge-fixture.test.ts`).** It runs the already-passing task's test file and the control task's test file with `spawnSync(process.execPath, ["--test", <file>])`, cwd the fixture folder, and asserts exit 0 and non-zero. It also asserts that each of those tasks' `proof:` lines in the fixture's `plan.md` names the command it runs, so the test and the fixture can't drift apart. The child gets an environment with `NODE_TEST_CONTEXT` removed, because the outer `node --test` sets it and a child runner that inherits it reports to the parent instead of setting its own exit code.

**Recorded dispatch.** Copy the fixture to a scratch directory, `git init` it with one commit whose subject names no task, and dispatch `prism-challenge` with that folder and round 1. A model-in-the-loop CI test was rejected as slow and nondeterministic. The script test proves only that the seeded proofs behave as seeded, and the dispatch is the one behavioral check.

**Generated outputs.** `pnpm prism:build` renders `prism-plan` into the Claude and Cursor skill copies, and `prism-challenge` into those plus the Claude and Codex agent files, the full set of tracked files that embed either body.

### Architect verdicts

`prism-architect` ruled on the intent's five OPEN entries on 2026-11-29, and none is intent-level. The design above follows each default with these refinements:

- **Severity.** The already-passing exemption keys on the existing `proof fails on main` field as well as the gotcha line, so a task that claims a failing proof can't be exempted by prose.
- **Which test edits.** The test-file definition is the commit gate's `testGlobs`, so the challenge and the gate agree on what a test file is.
- **Full suite.** An aggregate command, one that runs every test or chains every check (`pnpm prism:test`, `pnpm prism:check`, `pnpm test`), is not run. A single-purpose check such as `pnpm prism:build --check` or `pnpm prism:spec-scope-lint` is run, because those are fast and the likeliest to already pass.
- **Writes and hangs.** A proof that writes to a path already dirty before its run doesn't change `git status --porcelain`, so the restore misses it. Accepted, because the plan worktree is normally clean apart from `plan.md`.
- **Gate denies.** A proof run, or its restore, that a hook denies sends the challenger to read each doc the deny names and retry once, and a retry denied again is reported non-blocking as "not run (gate)". The challenger never rephrases the command to get around it, because grep-shaped proofs on routed paths hit the write gate.
- **Fixture grading.** Flat layout and `.test.mjs` files, per the constraints above. `challenge-fixture.test.ts` also asserts that the fixture's `plan.md` parses with `parseTasks` and every task reads as open, so a broken fixture fails before a dispatch runs on it.
- **Changelog.** One line in the unpublished 1.0.0 entry of `CHANGELOG.md` says challenge rounds now run proofs, because the change reaches every consumer's plan and challenge stages.

## Affected systems

```text
.ai-skills/skills/prism-plan/shared.md
.ai-skills/skills/prism-challenge/shared.md
.claude/skills/prism-plan/SKILL.md
.cursor/skills/prism-plan/SKILL.md
.claude/skills/prism-challenge/SKILL.md
.cursor/skills/prism-challenge/SKILL.md
.claude/agents/prism-challenge.md
.codex/agents/prism-challenge.toml
scripts/ai-skills/__fixtures__/challenge/**
scripts/ai-skills/challenge-fixture.test.ts
CHANGELOG.md
```
