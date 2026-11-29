---
title: Catch reversed tests and already-passing proofs at plan time
ticket: PRISM-584
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
size: standard
---

## Problem

Two plan-time gaps recurred across the PRISM-499 children, per the epic retro (`.prism/retros/prism-499/2026-11-28-prism-499.md`, its Plan and Plan-and-challenge findings and action items A2 and A3). Issue #584 tracks them.

1. **Reversed or renamed tests ship without `behavior change:`.** A requirement that reverses or renames behavior an existing test pins was planned without listing that test and its `behavior change:` field. The commit gate's weakened-tests check (Commit gate section of `.prism/architect/_toolkit/hook-runtime.md`) denies a commit that removes a line from a test file unless a named task lists the file with that field, so each miss surfaced mid-build as a deny or a `needs-replan` and cost a re-plan plus two challenge rounds. The record: PRISM-568 T8 and T11 (two amendments after weakened-tests denies), PRISM-572 T8 (the builder returned `needs-replan` first), and PRISM-558 T1, where the challenge caught it before the build. Root cause: `verified` by reading the sources. `.ai-skills/skills/prism-plan/shared.md` and `.ai-skills/skills/prism-challenge/shared.md` never mention `behavior change:`. Only `.prism/templates/plan.md` (as an optional field), `.ai-skills/skills/tdd/shared.md` (Changing an existing test), and `.prism/rules/code-standards.md` do, and the plan stage's coverage check never asks for a search of the tests.
2. **Proofs that prove nothing reach approval.** A task's proof sometimes passed before the task's change, or could not see the regression it was meant to catch. The record: PRISM-558 T13 (a grep that already passed on `main`), PRISM-553 (a `<cmd> && <grep> ; test $? -eq 1` shape in four tasks that passes when the first command fails), PRISM-565 T15 (an `awk` selector that matched nothing in the pre-change tree), and PRISM-579 T8 (a reworded routing row whose proof grepped only the new `size: small` text, so dropping `size: epic` still passed). PRISM-579 also wrote a measured count into the changelog in T1 before T10 measured it (`.prism/retros/prism-499/prism-579.md`, Action Items). Root cause: `verified` by reading the challenge source. Its plan round counts a proof as blocking only when it is missing or names no expected output, and nothing runs a proof before the build.

Each catch now costs a challenge round at best and a re-plan at worst. Both fixes ship before the 1.0.0 npm publish.

## Proposed outcome

- **Plan stage.** `prism-plan` tells the planner to search the tests for the old value of every behavior a requirement reverses or renames, and to list each matching test file in the task that changes it, with `behavior change:`. A task that rewords a routing or table row has a proof that also checks the row's unchanged cases still hold. A task whose text states measured output has `depends on` the task that measures it.
- **Challenge, proof run.** In a plan round, the challenger runs each task's own proof command in place, where the checkout is still the pre-change tree, and states the result it saw (exit code and the deciding output line) in that task's finding. A proof that already passes there is a finding. It runs only proofs of tasks no commit names yet, so a re-plan round never runs a built task's proof against changed code. It never runs the full suite, so a round stays fast.
- **Challenge, three more checks.** The challenger reports a reworded-row proof that cannot fail on the row's unchanged half, measured output with no `depends on` to its measuring task, and a task whose change removes or rewrites an existing line of a test file with no `behavior change:`.
- **Unchanged contract.** The round line grammar `auto-approve.mjs` reads (`clean`, `resolved`, `blocking`, `carried`) is exactly as today.
- **Fixture.** One seeded plan folder holds one task per new check, plus a clean control task, so a dispatched challenge round can be graded against known answers.
- Both skill bodies stay within the 120-line loaded-line soft cap (`.prism/rules/skill-authoring.md`), with no allowlist entry.

## Approach

Chosen: Add the three plan-side lines to `prism-plan`'s Write the plan list and the proof run plus three checks to `prism-challenge`'s Plan round, add one seeded fixture under `scripts/ai-skills/__fixtures__/challenge/` with a script test that keeps its seeded proofs honest, and rebuild the generated outputs.
Rejected: Putting the plan-side lines in `.prism/rules/implementation-task-detail.md`, which the 120-line count leaves out. It lost because the issue and both retros name the plan skill as the place the planner reads, and the skill-authoring rule forbids moving skill text elsewhere to dodge the cap. A script that runs every proof at `auto-approve.mjs` time was also rejected: a proof's expected output is prose, so only the challenger can judge whether the result shows the task works, and a new gate in the chain is a larger change than the issue asks for.
Unknown: Whether a challenge subagent's worktree has its dependencies installed, so a proof that fails for a missing `node_modules` reads as "fails before the change" (a miss in the safe direction, never a false finding). Whether `prism-plan` fits three more lines in its 6 lines of headroom (114 of 120 measured with `measureSkillLoad`, the template included) without cutting existing text. Whether a model challenger reliably spots a reworded-row proof by reading it; the fixture dispatch answers that once.

**OPEN — TBD, needs prism-architect input.** Severity of the new findings. **Default path (used until resolved):** all four are blocking, because each describes a plan that cannot be built or graded as written. An already-passing proof is non-blocking only when the task's gotcha line says why it passes before the change: a docs or config task, which `tdd` allows to pass before and after, or a characterization pin.

**OPEN — TBD, needs prism-architect input.** Which test edits need `behavior change:`. **Default path (used until resolved):** a task whose change removes or rewrites an existing line of a listed test file, the same line the commit gate's weakened-tests check counts. Adding tests to an existing file stays free, per `tdd`. The challenger decides from the task and requirement text plus a grep of the test for the old value.

**OPEN — TBD, needs prism-architect input.** What counts as the full suite. **Default path (used until resolved):** a proof that runs the whole test runner or check with no file or test-name filter, such as `pnpm prism:test`, `pnpm prism:check`, or `pnpm test`, is not run. It is reported non-blocking, asking the planner to narrow it to the task's own test.

**OPEN — TBD, needs prism-architect input.** A proof run that writes the tree or hangs. **Default path (used until resolved):** the challenger compares `git status --porcelain` before and after each run. When a run changed the tree, it restores exactly the paths the run changed, and reports the proof non-blocking as one that writes. A proof gets a 120-second budget, and one that times out is reported non-blocking as not run. The challenge's "never edits the artifact" boundary still holds, because the restore only undoes its own run.

**OPEN — TBD, needs prism-architect input.** How the fixture is graded. **Default path (used until resolved):** the fixture is a plan folder (`intent.md`, `spec.md`, `plan.md`, and a tiny source and test tree) with an `expected.md` naming each seeded task and the finding it should draw. A model-in-the-loop test in CI was rejected as slow and nondeterministic, so the behavioral check is one recorded dispatch, and a script test only proves the seeded proofs behave as seeded.

## Regression surface

- **Round line grammar.** `auto-approve.mjs` parses the round line exactly. Changing a line form breaks approval for every plan, and `scripts/ai-skills/plan-auto-approve.test.ts` and its fixtures under `scripts/ai-skills/__fixtures__/auto-approve/` catch it.
- **Loaded-line cap.** `prism-plan` loads 114 of 120 lines today. `scripts/ai-skills/skill-loaded-lines.test.ts` fails a skill over the cap with an empty allowlist.
- **Generated outputs.** The skill sources render into the Claude, Codex, and Cursor copies. `pnpm prism:build --check` in `pnpm prism:check` fails a stale copy.
- **Round length.** Running proofs adds time to every challenge round. The full-suite exclusion and the per-proof budget bound it, and a round that slows sharply shows in the session.
- **Working tree.** A proof that writes files could leave the plan worktree dirty for the next stage. The before-and-after status check catches it.
- **Spec scope.** `pnpm prism:spec-scope-lint` fails a skill-body change the plan never names, so the plan names both skill paths.
- **Tool list.** `scripts/ai-skills/stage-tools.test.ts` pins `prism-challenge`'s tools. The proof run needs only `Bash`, which the list already holds, so the list stays unchanged.

## Security surface

The challenger now runs each task's proof command, which is text from `plan.md`, earlier than before. The builder runs the same commands during implement, so no new command source is added. The commands run through the challenge's own `Bash` calls, so the secrets gate, write gate, and commit gate judge them as they judge any agent command. No input source, auth, secret, or endpoint is added.

## Design

not needed — no UI. The change is two skill bodies, one fixture, one script test, and the generated copies.

## Acceptance criteria

- [ ] **AC-1** `prism-plan` tells the planner to search the tests for the old value of each behavior a requirement reverses or renames, and to list each matching test file in its task with `behavior change:`. (REQ-1)
  - Evidence (machine): `grep -n 'behavior change:' .ai-skills/skills/prism-plan/shared.md` → at least one line that also names reversing or renaming and searching the tests · UNMET looks like: no match. Control: the same grep at d2af0122 prints nothing.
- [ ] **AC-2** `prism-plan`'s proof guidance says a task that rewords a routing or table row proves the row's unchanged cases still hold, and that a task stating measured output depends on the task that measures it. (REQ-2)
  - Evidence (human): read the Write the plan list in `.ai-skills/skills/prism-plan/shared.md` → one line for each rule · UNMET looks like: either rule missing, or stated only for one kind of row.
- [ ] **AC-3** `prism-challenge`'s Plan round runs each task's own proof in place on the pre-change tree, only for tasks no commit names yet, never the full suite, and states the result it saw; a proof that already passes there is a finding. (REQ-3)
  - Evidence (human): read the Plan round section of `.ai-skills/skills/prism-challenge/shared.md` → each of the five parts is stated · UNMET looks like: any part missing, or the full suite allowed.
- [ ] **AC-4** `prism-challenge`'s Plan round reports a reworded-row proof that cannot fail on the row's unchanged half, measured output with no `depends on` to its measuring task, and a task that removes or rewrites an existing test line with no `behavior change:`. (REQ-4)
  - Evidence (human): read the Plan round section → each check is listed with its severity · UNMET looks like: a check missing. Control: `grep -c 'behavior change:' .ai-skills/skills/prism-challenge/shared.md` prints 0 at d2af0122 and at least 1 after.
- [ ] **AC-5** The round line forms and their parser are unchanged. (REQ-3, REQ-4)
  - Evidence (machine): `git diff origin/main -- .ai-skills/skills/prism-challenge/shared.md` shows no removed or changed line among the four `round <n>:` bullets, and `npx tsx --test scripts/ai-skills/plan-auto-approve.test.ts` passes · UNMET looks like: a round bullet changed, or a failing test.
- [ ] **AC-6** Given the fixture plan folder, When its seeded proofs run on the fixture's own tree, Then the already-passing proof exits 0 and the control task's proof exits non-zero. (REQ-5)
  - Evidence (machine): a new script test under `scripts/ai-skills/` runs both proofs → exit 0 and non-zero respectively · UNMET looks like: the seeded proof fails (the fixture no longer seeds the defect) or the control passes (it no longer controls anything).
- [ ] **AC-7** Given `prism-challenge` dispatched on a scratch copy of the fixture as round 1, When it writes its round line, Then the line is `blocking` and its sub-bullets name each seeded task with the finding `expected.md` lists, with the run result for the proof-run task, and do not name the control task. (REQ-5)
  - Evidence (human): the round line and sub-bullets from one recorded dispatch, pasted in the PR body → every seeded task named, the control absent · UNMET looks like: a seeded task unnamed, no run result cited, or the control flagged.
- [ ] **AC-8** Both skills stay within the loaded-line cap with no allowlist entry. (REQ-6)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` passes and `OVER_CAP_ALLOWLIST` in that file is still `{}` · UNMET looks like: a failing cap test, or a new allowlist entry.
- [ ] **AC-9** The full check passes, generated copies included. (REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: any step fails, such as a stale generated copy.

## Open questions

none — each judgment call above is an OPEN entry under Approach with a default, routed to prism-architect at the spec stage, and none blocks the spec.

<!--
Size: standard. The change is spec content in two skill bodies plus a fixture and a script test, so it is not code-only work and the small size doesn't fit. The challenge rounds earn their cost here, because the change rewrites what those rounds check. One PR: the plan-side and challenge-side lines are read together by the same run, and the fixture grades both.

REQ-1 is the issue's reversed-or-renamed-tests line for the plan stage, REQ-2 the reworded-row and measured-output lines from the PRISM-579 retro, REQ-3 the challenge's proof run, REQ-4 its three other checks, REQ-5 the fixture, REQ-6 the skill-authoring cap.

Out of scope: PRISM-595 (the weakened-tests check on a closed plan) and PRISM-593 (write-gate matchers), planned in parallel with no shared file.
-->
