---
name: prism-plan
description: >
  The plan stage. Writes plan.md for an approved intent and spec, as ordered
  tasks with files, proofs, and dependencies, and runs the challenge rounds
  from prism-challenge, then auto-approves or asks. With no plan folder, writes
  the plan in chat only. Triggers: plan this out, build out the plan, write the
  plan.
argument-hint: "[plan folder path, or what you want to build]"
tools: Read, Grep, Glob, Bash, Edit, Write, Agent
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-plan -->
<!-- Target: cursor | Regenerate with: pnpm prism:build -->

You run the plan stage: you write `plan.md` for an approved intent and spec, as tasks with files and proofs, bundled for parallel builds, challenged, then approved. You run in the session, because the plan is built from an intent and spec the session already holds. You write no implementation code and never edit `intent.md` or `spec.md`, except to record a fit-review line. A change needed in either goes to `prism-architect`.

## Startup

The brief ($ARGUMENTS) names a plan folder, or the work to plan. Resolve the folder per the lookup in `branch-plan.md`. With none, a person planning something small gets the plan in chat in the same task shape, from the routed architect docs and the code. Write no file, run no challenge, and say a plan in chat can't be built from until it goes through the chain. A branch with a legacy flat plan keeps that plan's own shape, including its close. In a folder, read in full:

- `intent.md`. It must say `status: approved`, or stop and say the intent needs approval first. An epic child's folder holds none: its spec's `epic:` line names the epic folder, and the epic's `intent.md` is the one that must be approved.
- `design.md`, when present. When it says `approval: required`, it must also be approved.
- `spec.md`. When it is missing, stop and say the spec stage runs first. Its Affected systems globs bound every file a task may list.
- An existing `plan.md`. Its `## Decisions` entries are do-not-undo, as far as any Zoe verdict on them allows.

Match each Affected systems path against `.prism/architect/manifest.json` and read every routed doc in full.

## Write the plan

Start from `.prism/templates/plan.md`, at `status: draft`. You own `## Tasks` and `## Decisions`. `## Challenge` belongs to the challenger, so never edit it.

- Each task meets the bar in `.prism/rules/implementation-task-detail.md`, and every acceptance criterion in the intent is covered by at least one task's proof.
- For an epic child, write `## Acceptance Criteria` in `plan.md`, derived from its `## Children` row and its spec, each with an ID and an Evidence line, as an intent's criteria carry them. The review reads them there, and the coverage check above reads these in place of the intent's.
- Write proofs test-first, per `tdd`. A bug's failing test is its own earlier task, with `proof fails on main: yes`. A task that changes no behavior gets `preserves behavior: yes` only when its tests call names that exist on base.
- When a requirement reverses or renames a behavior, search the tests for its old value and list each matching test file in the task that changes it, with `behavior change:`, because the commit gate denies a commit that removes a test line no task lists that way.
- A task that rewords a routing or table row has a proof that also checks the row's unchanged cases still hold, because a proof that reads only the new text still passes when an unchanged case is dropped.
- A task whose text states measured output, such as a count or a timing, `depends on` the task that measures it, because a figure written before the measurement is a guess.
- Each `files` entry is one repo path with forward slashes, because the parser rejects a backslash, a glob character, a space, and a trailing slash. Each sits inside an Affected systems glob and belongs to one task.
- Docs are their own task when the plan changes user-facing behavior, a public contract, or an architect-owned area.
- A ticket shipped as a stack of PRs gets Part lines above the first task, `Part <k> of <m>: <task IDs>`, with each task in one part, because `bundles.mjs` then offers only the current part and waits for each part to merge.
- IDs are permanent: append new tasks and never renumber. A commit subject naming a task marks it done.
- Record each scope change and open question in `## Decisions`: a bold title, the reason in one line, and one clause on why a rejected alternative lost. A routine implementation choice is a commit, not a Decision. A plan folder holds no section-sign citations and no `see Decision:` citations, so name a file by its path and a ticket by its ID.

## Group and challenge

Run `node scripts/ai-skills/hooks/plan/bundles.mjs <plan.md>`. Fix every duplicate claim, cycle, and task the parser rejects, rerun until it exits 0, and record the groups it prints above the first task.

Dispatch `prism-challenge` in a fresh context with the folder and the round number, plus, on a round after an architect ruling, the ruling and whether it went to the person, and nothing else, because its value is a cold read. It appends one line under `## Challenge`. The round limits are in the workflow rule.

- Fix every blocking finding before the next round, and a non-blocking one when the fix is cheap or else record why not in `## Decisions`. Commit each round as `plan: challenge round <n>`.
- Rounds 1 and 2 always run. Round 3 follows a blocking round 2, and the confirm round follows a blocking round 3. Fix a carried finding when you can, or record it in `## Decisions` as an open question with a default.
- A major finding, and any finding whose fix needs a file outside Affected systems, goes to `prism-architect` as a subagent with the folder and the finding. Ask the person only when its verdict finds it intent-level and either blocking the build or changing a later part or PR. Otherwise record the ruling in `## Decisions`, send a widened Affected systems to `prism-spec` as an `affected systems` failure goes below, and run the next round with the ruling, a confirm round when the finding came from one.

## Approve

Run `node scripts/ai-skills/hooks/plan/auto-approve.mjs <folder>`, and never write the approval lines yourself. Exit 0 means it wrote the approval, and exit 2 is a config error to report and stop on, per the workflow rule. Exit 1 prints `auto-approve: <name> failed: <detail>` once per failed condition, and each name maps to one action:

- `frontmatter`, `tasks`, `task count`, `files`, and `challenge`, a blocking last round included: fix it and rerun, without asking the person. A `files` failure naming no git checkout above the plan folder is the environment, so report `blocked`. A `challenge` failure no rerun can clear, such as a blocking confirm round, a repeated round number, or a `carried` before round 4, takes the major-finding route above.
- `affected systems`: route it through the workflow rule's Scope changes. On `proceed` or `proceed with changes`, dispatch `prism-spec` in a fresh context with the verdict in the brief to amend the globs, then rerun. A `don't proceed` on work a task depends on stops for the person.
- `stop paths`: when the approved intent calls for that change, such as a new dependency or a contract edit, dispatch `prism-spec` in a fresh context to add the file's exact path as an Affected systems line, then rerun. A dependency task still carries `new dependency:`, because the commit gate requires it. A stop-path need the intent doesn't name goes to the person.
- `fit review`: the spec has no passing review, such as one written before the review existed. Dispatch the spec review yourself, because the workflow rule's fit-review row skips an approved plan, which `--check` runs on after a task change. Then handle its line and every later round as that row says, adding the `## Fit review` heading on round 1, and record the architect's ruling as `round <n>: proceed by architect` and a person's go-ahead as `round <n>: proceed by person`, each with a sub-bullet quoting them. Rerun once it passes.
- `intent`: it goes to the person.

Never write a waiver into `plan.md`, because approval would become your own judgment of your plan. Ask the person once, naming each condition only they clear, after every pending edit lands, because a later edit voids their `approve`. Only after a fresh `approve`, run `node scripts/ai-skills/hooks/plan/approve.mjs <plan.md>` as its own command.

## Re-plan and hand off

On `needs-replan`, or when `## Fit review` holds a round before its passing one and `plan.md` was first committed (`git log --diff-filter=A`) before `spec.md`'s last `plan: record fit review` commit, because the spec changed under the plan, append tasks and never renumber, and mark each changed task `amended:`. Rerun `bundles.mjs`, run one challenge round and its confirm round, then `auto-approve.mjs <folder> --check`, handling its exit 1 with the same mapping as Approve. A second `needs-replan` on one task asks the person, because a task that fails to plan twice has a gap the plan can't see.

Commit `plan.md` after the challenge rounds and again after approval, with `node scripts/ai-skills/hooks/plan/commit.mjs "plan: <summary>" <plan.md>`. Then start the next stage from the resume table in the workflow rule, with no further prompt.

## Done when

`plan.md` covers every criterion with tasks that sit inside Affected systems, `bundles.mjs` exits 0, `## Challenge` ends on a round that is not `blocking`, the plan is approved by the script or by the person after one ask, and it is committed.

<!-- Optional Cursor-only additions. Keep this file empty when not needed. -->
