---
title: Kitchen Line child 16 — release refresh
ticket: https://github.com/HunterMcGrew/PRISM/issues/579
stage: spec
status: draft
epic: prism-499
child: 16
---

## Requirements

The `1.0.0` entry in `CHANGELOG.md` merged with PRISM-550 at `37cdbd28` and was never published. Since then children 10 to 15 (PRISM-553, 557, 558, 565, 568, 572) and PRISM-575 merged, along with the chores and follow-ups that rode between them (#555, #561, #564, #569). Each requirement below traces to the epic spec's row 16: the changelog and migration note, the docs sweep, or the proof.

Changelog and migration note:

1. The skill rename table maps each 0.10.0 name to the skill that ships now. `prism-code-review-pr` (Eric) and `prism-code-review-self` (Briar) both map to `prism-review`. No row or bullet names `prism-pr-review` or `prism-self-review` as a current skill.
2. The entry says `prism-pr-review` is retired: its source sits in `.ai-skills/deprecated/`, which the build does not read, and "Eric", "review pr", and a PR URL route to `prism-review`. One line covers a repo that ran `update` from the unpublished `1.0.0` tree: `prism update` removes `prism-self-review`, `prism-pr-review`, their agent files, the reconcile gate, and its `SubagentStop` registration, and keeps the repo's own `SubagentStop` entries.
3. The reconcile gate is gone from the hooks section, and the review labels (`effort:*`, `confidence:*`, `review:has-minors`) and the verdict marker are named as removed.
4. The workflow section lists the stages as they run now: intent, design when needed, spec, plan, two challenge rounds, implement, verify, review, draft PR, retro. It names the three sizes, with small skipping spec, plan, and challenge. Its "add a touch" list matches `docs/workflow.md` after PRISM-575: three review pauses (dependency, shared type or public API, destructive git), not four, and questions after the intent go to `prism-architect` first.
5. The review section states one review, run as a fresh subagent before the PR opens, two rounds, and the exit at zero Critical and zero Major. It also covers `reviewIgnore`, `review/record.mjs` writing the round line, and `review/post.mjs` posting what is left. The retro line says the close step always runs and the report runs only when `retro-trigger.mjs` finds a trigger.
6. The entry covers the lean plan: no `## History` or `## Sessions` in a new folder plan, a task as its fields plus at most two gotcha lines, Decisions limited to scope changes and open questions, and the intent's three Approach lines, which `approve.mjs` refuses to stamp without. It also covers stacked plans: `Part <k> of <m>` lines, with `bundles.mjs` building one part at a time.
7. The entry covers the stage tool lists (verify and review get no Edit or Write, and `verify/record.mjs` writes `## Verification`), `prism-implement` running on the session's model, and the always-on rules cut to at most 5,000 words, with five rules moved to path loading and a smaller `AGENTS.md`.
8. The config section lists `reviewIgnore` among the new keys. It says `features.mainSessionMayMerge` now needs `merge-bar.mjs` to pass at the PR head and green CI, and that `modelTiers.overrides` reads only `briar`, so a 0.10.0 `eric` entry is renamed `briar` to keep the setting. `prism update` does not migrate that key, which was checked in `scripts/`.
9. The manifest bullet tells an existing install to drop the `.claude/skills/prism-pr-review/**` route, whose target `_toolkit/eric-review-modes.md` is no longer shipped.
10. The entry names the removed `<project>.pauseBeforeCommit` git config preference (#555).
11. Every link in the entry is an absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` URL.

Docs sweep (pages the merged children made wrong, each confirmed against the tree at `c8b843dd`):

12. `docs/workflow.md`: stages 8 and 10 are replaced by one review stage (Briar, `prism-review`, a fresh subagent, two rounds) placed before the draft PR, and the PR-review stage is gone. This resolves PRISM-575's open Decision. Stage 1 names the regression and security surfaces and the Approach lines. Stage 11 says the close step always runs and the report runs on a trigger. Line 13 says `workflow.md` holds the sizes, limits, approvals, stops, and resume table, and that each stage's skill holds that stage's steps.
13. `docs/personas.md`: the Briar section names `prism-review` and its skill path, and the Eric section is removed or folded into it, saying the name routes to `prism-review`. `README.md` (lines 11 and 187), `docs/overview.md` (line 31), and `docs/ai-skills/compatibility.md` (line 41 on `.claude/worktrees/`, and the reconcile gate paragraph near line 93) stop naming Eric as a separate PR reviewer and stop naming the reconcile gate.
14. `docs/parameterization.md`: the `github.owner` row stops naming Eric. The `modelTiers` row and its Model overrides section name `overrides.briar` and the `prism-review` dispatch. The `mainSessionMayMerge` text names the merge bar from requirement 8, with no `review:has-minors`. The `testGlobs` row adds `size.mjs`, and a new `reviewIgnore` row describes the key per the `review/ignore.mjs` section of `review-runtime.md`.
15. `.ai-skills/config.schema.json`: the `testGlobs` description says `size.mjs` reads it too.
16. `docs/troubleshooting.md`: the Reconcile gate row is removed. The Commit gate row adds the size deny on a small branch and its remedy, a fresh `approve` of the intent with `size: standard`. The Windows notes say a dispatched stage needs Git Bash, because its tool list names `Bash` only.
17. `docs/what-prism-writes.md`: the `reconcile.mjs` row describes the session running it after each push, with no labels. The brief-gate row drops `reconcile-gate.mjs`. Rows cover `review/record.mjs`, `review/post.mjs`, `review/ignore.mjs`, `review/lines.mjs`, `review/merge-bar.mjs`, `verify/record.mjs`, `plan/size.mjs`, and `plan/retro-trigger.mjs`, and the plan-scripts row names the size and retro-trigger scripts. The `review-misses.jsonl` row says the session logs misses, not the PR review.
18. `docs/adopting-into-existing-repos.md` line 45 no longer says the generated block is far larger than 32 KiB. The new sentence comes from the size of a fresh adopt's `AGENTS.md`, measured during the proof in requirement 22.
19. `.prism/architect/_toolkit/spec-editing.md` and its install twin: the sentence saying writing-voice reaches an agent only through CLAUDE.md and AGENTS.md preload now says `writing-voice.md` loads by path on the spec and doc trees, with `writing-voice-summary.md` always on.
20. `.prism/architect/_toolkit/closing-messages.md` and its install twin: Mira's row routes a `size: small` intent to implement in the session and a standard one to the spec stage. `prism-implement`'s architect-doc bullet in `shared.md` covers a small ticket, which has no tasks, by loading the routes for the paths it changes.
21. `.prism/templates/plan.md`, `.prism/templates/plan-small.md`, and their install twins: the PR Readiness comment says the `Retro:` line holds the report's path, or `none — no trigger` when no report ran. The two templates stay identical in that section.

Proof:

22. Three scratch consumer repos pass `prism doctor`: a fresh `prism adopt` from this branch's pack, an upgrade from a `1.0.0` pack built at `37cdbd28`, and an upgrade from the published `0.10.0`. `pnpm prism:check`, which runs the pack-parity check, passes.
23. `package.json` still reads `"version": "1.0.0"`.

## Design

**One pass over the changelog entry, then the docs.** The entry is rewritten in place under `## [1.0.0]`, keeping its headings: Who this is for, hooks, git hooks, skill renames, the new workflow, review and verify, config keys, Codex, and Also since 0.10.0. Add a heading only where no existing one fits; the lean plan and stage tools fit under the workflow heading. The entry's reader is a 0.10.0 user, so it describes 0.10.0 against the tree that ships, and it never narrates the pre-release `1.0.0` state. The only exception is requirement 2's one line for a repo that already ran the pre-release tree. `CHANGELOG.md` ships in the npm `files` list and `docs/` does not, so its links are absolute (`npm-packaging.md`).

**Source of truth for every claim.** Each changed sentence is checked against the file that owns the behavior, not against a PR body: `REVIEW.md` and `review-runtime.md` for the review and scripts, `plan-chain-scripts.md` for `size.mjs`, `retro-trigger.mjs`, and Part lines, `workflow.md` for stages, sizes, and stops, `hook-runtime.md` for the commit gate's size check and the stage-tools limit on Windows, `.ai-skills/config.schema.json` for keys, and `templates/install/.prism/architect/manifest.stub.json` for routes. Docs cite the `.prism/` file rather than restate it (the "What goes where" section of `documentation.md`). Edits to architect docs follow `architect-doc-verification.md`.

**Docs are found by search, not only by the issue's list.** The issue's list is a starting set, not all of it. The builder runs `git grep -n -E "prism-pr-review|prism-self-review|has-minors|reconcile-gate|Reconcile gate|SubagentStop|pauseBeforeCommit|overrides\.eric|\bEric\b"` over `docs/`, `README.md`, and `CHANGELOG.md`'s `1.0.0` entry. Every hit that describes current behavior is fixed. Hits outside `docs/`, `README.md`, the entry, and the files named above are reported, not fixed. Older changelog entries, ADRs, plans, retros, and `.ai-skills/deprecated/` are history and stay as written. `scripts/ai-skills/one-review.test.ts` already keeps the retired IDs out of `.prism/`, `.ai-skills/`, `templates/install/`, and the scripts, so those trees need no sweep.

**Generated copies.** `pnpm prism:build` regenerates the `.claude/`, `.codex/`, and `.cursor/` copies of the changed templates, architect docs, and skill. Those copies are committed with their sources.

**Release proof.** The proof follows the pattern in PRISM-550's and PRISM-553's `## Release proof` sections. Make a scratch dir, add a `git worktree` at `37cdbd28`, run `pnpm pack` there and on this branch, and run `npm pack @huntermcgrew/prism@0.10.0`. For each consumer repo, run `git init`, then `prism init` and `prism adopt` from the old pack (skipped for the fresh repo), then `prism update` and `prism doctor` from the new pack. Record each command and its exit under `## Release proof` in `plan.md`. For the fresh adopt, also record the `AGENTS.md` byte size, which requirement 18 uses. Remove the worktree and scratch dir after. A doctor warning about the consumer's own manifest still routing `prism-pr-review` is recorded, not failed, because the live manifest is the consumer's.

**Size.** By `size.mjs` this change is `small`: every changed file is a `.md`, a `.json`, or under `.prism/`, so it adds zero product lines. It still runs as a standard epic child. An epic child has no `intent.md` to carry `size: small`, `approve.mjs` is the only writer of `plan-small.md` and runs on an intent, and the workflow rule defines small as code-only work. It ships as one PR: every file serves one concern, making the release notes and docs match the tree that ships, and neither half is publishable alone. The source files cross the 10-file line from the stack guidance, mostly in prose. If the plan stage disagrees, `prism-architect` rules on the cut.

No shared type, public API, or dependency changes. The config schema edit changes only a description string.

## Affected systems

```text
CHANGELOG.md
README.md
docs/**
.ai-skills/config.schema.json
.ai-skills/skills/prism-implement/**
.prism/architect/_toolkit/spec-editing.md
.prism/architect/_toolkit/closing-messages.md
.prism/templates/plan.md
.prism/templates/plan-small.md
templates/install/.prism/architect/_toolkit/spec-editing.md
templates/install/.prism/architect/_toolkit/closing-messages.md
templates/install/.prism/templates/plan.md
templates/install/.prism/templates/plan-small.md
.claude/**
.codex/**
.cursor/**
.prism/plans/prism-579/**
```
