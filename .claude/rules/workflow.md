---
load: always
---

# Workflow

A plan folder, `.prism/plans/<ticket>/`, runs one of three sizes: small, standard (the default), or epic. The agent proposes the size in `intent.md`, which the person approves.

- **Small:** code-only work within `size.mjs`'s limits: intent → implement in the session → verify → review → PR → retro. Its `plan.md` holds no tasks, and a `standard` report from `size.mjs` makes it standard.
- **Standard:** intent → design when needed → spec → fit review → plan → challenge twice → implement → verify → review → PR → retro. It may ship as one PR or a stack of dependent PRs.
- **Epic:** several parts under one tracker parent. `epic-<ticket>/` holds `intent.md` and `spec.md`. A child's folder holds `spec.md` and `plan.md`, its spec's `epic:` line names the epic folder, and from its spec on it runs the standard stages.

Logic a plan's `## Decisions` explains is read before it is removed, and stays unless its constraint changed.

**Limits.** At most 20 subagents run at once, and at most 3 of them write, each on files no other writer touches. Review runs at most 2 rounds, per `REVIEW.md`, and every other stage at most 3, apart from the challenge's confirm rounds. A brief to a gated subagent names what it reads, the worktree path, and the report shape, in 15 lines or fewer.

**Approval.** `intent.md` always needs the person's approval, and an epic's covers its children. `design.md` needs it when the intent says so, and `plan.md` when an `auto-approve.mjs` failure needs the person. An approved `plan.md` keeps its approval through edits outside `## Tasks`, and a task change goes back through `auto-approve.mjs --check`. Any other edit to an approved file is approved again, unless it only records the person's own ruling in their words. The person says `approve` in chat, the approve-guard hook records it, and the agent runs exactly `node scripts/ai-skills/hooks/plan/approve.mjs <artifact>` as its own command and never writes the approval fields. A chain script that exits 2 is a usage or config error: report it and stop, never asking for approval.

**Advancing.** An approved intent sets the goal: every stage done, the draft PR reviewed and retro'd, and CI green. Each finished stage starts the next from the resume table without asking. After every push, run `node scripts/ai-skills/hooks/plan/watch-ci.mjs <pr>` in the background; on exit 1, fix and push again at most 3 times, then list it on the PR, as with exit 8 (timeout) and exit 3 (unreadable PR). The run stops only at an approval, an environment `blocked` that outlasts its re-dispatches, a second `needs-replan` on one task, a question `prism-architect` finds intent-level that blocks the build or changes a later part or PR, its `don't proceed` on work a task depends on, or its escalated ruling, asked alone, never inside an approval. Review findings never stop it: what review can't fix goes in the PR body, and merging follows `Who merges` in `git-conventions.md`.

**Scope changes.** A change that follows from the approved outcome goes ahead as a `## Decisions` entry, and out-of-scope found work becomes a proposal per `followup-scope.md`, which never stops the run. Anything else gets a `prism-architect` fit verdict first, and `prism-implement` holds the detail. Every scope change since the intent is listed at each stop and in the PR body, so the person can still veto one.

**Build report.** A standard ticket's implement and docs stages end with this report.

```
verdict: done | needs-replan | blocked
tasks: <task ids>
commit: <sha, or none>
files: <each changed path, or unlisted: <path>>
checks: <each check run and its result>
<one paragraph>
```

- `done`: rerun `node scripts/ai-skills/hooks/plan/bundles.mjs <plan.md> --base <base>` and dispatch the next bundles. `<base>` is the commit that first added `plan.md` (`git log --diff-filter=A --format=%H -- <plan.md>`, last line), never the default branch.
- `blocked`: fix the environment and re-dispatch, at most 2 times. A chain script's exit 2, or a `commit.mjs` failure other than an unchanged path, is `blocked`. A `blocked` that names an architect question goes through Scope changes instead, and the session re-dispatches with the verdict outside the 2, because each verdict answers a new question.
- `needs-replan`: the plan stage's re-plan, where a second on one task asks the person. An unlisted file, or an acceptance criterion the tasks cannot meet, is `needs-replan`.

**Resume.** A fresh session runs the first row its folder state matches.

On a plan with Part lines, the rows read the current part, which `bundles.mjs` names first: a review line marked with another part neither satisfies the review row nor counts toward its two rounds, the retro row applies only when the current part is the last, and part `<k+1>` opens with a plan-only commit that empties `## Verification`.

| Folder state | Next stage |
| --- | --- |
| intent draft | grill or approve |
| Design line `needed` or `supplement`, and `design.md` missing or draft with approval required | design |
| standard or epic, no `spec.md` | spec |
| standard or epic child, `plan.md` missing or unapproved, highest `## Fit review` line absent or failing | fit review: from round 4, ask the person, recording a go-ahead as `round <n>: proceed by person`. Below it, while `spec.md`'s last commit is `plan: record fit review`, an `intent-level` sub-bullet asks the person and any other line sends `prism-spec` to revise. Otherwise `prism-architect` runs the next round, ruling at round 4 (`proceed by architect`), its line committed to `spec.md` alone as `plan: record fit review` |
| standard, no `plan.md` | plan |
| standard, `## Challenge` missing round 1 or 2 | plan (finish the challenge rounds) |
| standard, `plan.md` not approved, challenge rounds 1 and 2 done | plan approval (`auto-approve.mjs`; exit 2 stops) |
| standard, a task with no commit naming it | implement |
| small, no ticket-subject commit since the approving commit | implement, in the session |
| small or standard, `## Verification` empty | verify: dispatch `prism-verify` |
| small or standard, no final review line under `## Review` | review: dispatch `prism-review` as a fresh subagent with a path brief, on `modelTiers.overrides.briar` when set |
| small or standard, no PR | PR: follow `.prism/references/shipping-flow.md` |
| small or standard, `Retro:` line empty under `## PR Readiness` | retro: `prism-retro` writes the line and commits `retro: <summary>`, reporting only when `retro-trigger.mjs` exits 0; then push |
| epic, a child in `## Children` not merged | the next unmerged child per `## Merge order`, starting with `prism-spec` |
| epic, every child in `## Children` merged, no `## Retro` in `spec.md` | retro: `prism-retro` appends `## Retro` to `spec.md` |
