---
title: "What PRISM writes"
description: "The complete inventory of every path prism adopt, update, and eject can create or modify in your repo — grouped by who owns it."
category: "getting-started"
audience: "developer-user"
last_updated: "2026-12-07"
---

# What PRISM writes

This page is the complete inventory of every path `prism adopt`, `prism update`, and `prism eject` can touch in your repository. If you're deciding whether to adopt PRISM into a repo you care about, read this first — it names every file PRISM can create or modify, and which of those you're free to hand-edit without a future `prism update` overwriting your changes.

The source of truth for the ownership split is `scripts/ai-skills/ownership.ts` in the PRISM repo — a glob-based classifier, not a judgment call made per-file at write time. This doc mirrors that classification.

## The three categories

Every path PRISM manages falls into one of three buckets:

- **PRISM-owned** — content PRISM generates and keeps in sync. `prism update` overwrites these on every run (backing up your edits first if you've diverged — see below). Don't hand-edit these expecting your changes to survive; if you need a permanent customization, put it in a consumer-owned path instead.
- **Consumer-owned** — content that's yours from the moment it's created. PRISM's sync never touches these paths again after the initial seed, no matter how many times you run `update`.
- **Seed-once** — written exactly once, only when the path doesn't already exist. After that first write, the file behaves like consumer-owned content — PRISM never comes back to it.

A few files sit outside the buckets because they hold your content and PRISM's together, such as `.gitignore` and `.claude/settings.json`. PRISM edits only its own part of each, as [Shared files PRISM edits](#shared-files-prism-edits) lists.

## PRISM-owned paths (synced on every update)

These are kept current by `prism update`. Most live under `.prism/`. `REVIEW.md` sits at the repo root, and the rows from `.claude/hooks/` on are the hook runtime, the git hooks, and the state files the hooks write. If you edit one of the `.prism/` rows directly, your edit is preserved in a `.bak` file the next time PRISM syncs — it's never silently discarded (see [Diverged files and `.bak` backups](#diverged-files-and-bak-backups) below). The `REVIEW.md` and hook rows follow their own rule, stated in each row: a copy that still carries PRISM's marker line is replaced in place with no backup, so an edit you make there and leave the marker on is lost on the next update.

| Path | What's there |
|---|---|
| `.prism/rules/**` | Cross-cutting rules loaded into every AI agent session — code standards, git conventions, the branch-plan protocol, and so on |
| `.prism/architect/_toolkit/**` | PRISM's own architect-context files (the `_toolkit` subdirectory, and `guides/` below — flat files directly under `architect/` are yours, see below) |
| `.prism/architect/guides/**` | The writing guides for plans, rules, skills, ADRs, and architect docs, which agents read before editing those files |
| `.prism/spec/adrs/_toolkit/**` | PRISM's own architectural decision records (again, only the `_toolkit` subdirectory — flat ADR files are yours) |
| `.prism/spec/**` | The tier hierarchy and spec-ownership model, excluding the consumer carve-outs listed below |
| `.prism/templates/**` | PR description, acceptance-criteria, and bug-report templates |
| `.prism/references/**` | Operational reference docs shared across skills (startup sequences, doc-writing guides, and similar) |
| `.prism/review/*.md` | The pass files the review stages run, one per pass in `REVIEW.md`. Your own stack checks live in `.prism/review/stack/`, listed below |
| `REVIEW.md` (repo root) | The review rulebook: severity, the finding shape, the exit rule, and the table of passes. Its first line is a marker comment beginning `<!-- prism:review`. `prism adopt` and `prism update` write it when absent, and replace a copy that carries the marker and differs from PRISM's in place, with no backup. A copy without the marker is yours, so the update never touches it and prints a warning. `prism doctor` warns when it is missing or a marked copy is out of date and reports an unmarked one as info. `prism eject` removes a marked copy and keeps an unmarked one. To keep your own rulebook, delete the marker line first |
| `.prism/SPEC.md` | The top-level spec file describing how the tier system works |
| `.claude/hooks/git-hooks/*.mjs` | The pre-commit hook, the pre-push hook, and the installer, delivered with the agent hook runtime to every install, whatever `hosts` holds. A copy carrying PRISM's marker line is replaced in place with no backup; one without it is backed up to `.bak` first |
| `.claude/hooks/plan/*.mjs` | The plan-chain scripts: the frontmatter reader, the task parser, plan lookup, bundle check, auto-approval, stop-path matcher, size check, retro trigger, and commit script, plus the two approval scripts below. They arrive with the hook runtime on every install, so a Cursor-only install gets them too. A copy carrying PRISM's marker line is replaced in place with no backup; one without it is backed up to `.bak` first |
| `.claude/hooks/plan/watch-ci.mjs` | The script that waits for a PR's CI to settle on its newest commit, which the PR stage runs after each push. Same replace rule as the row above |
| `.claude/hooks/plan/size.mjs` | The script that says whether a branch's diff still fits the small size. The commit gate uses the same reader to deny a commit that takes a `size: small` branch past the limits. Same replace rule as the row above |
| `.claude/hooks/plan/retro-trigger.mjs` | The script that says whether a folder plan's retro writes a full report: a third challenge round, a review line that isn't a bare `clean`, or an amended task. Same replace rule as the row above |
| `.claude/hooks/review/reconcile.mjs` | The script the session runs after each push: it replies to and resolves the agent's own threads that a later commit fixed, and reports what is still unclean, such as a human comment missing from the review-misses log. It needs a signed-in `gh`. Same replace rule as the row above |
| `.claude/hooks/review/record.mjs` | The script the review runs to write each round's one line under the plan's `## Review`. It refuses a finding on a path `reviewIgnore` names. It reads local files only. Same replace rule as the row above |
| `.claude/hooks/review/post.mjs` | The script the session posts a decision item or a leftover Critical or Major through, as one marked inline comment on the PR. It needs a signed-in `gh`. Same replace rule as the row above |
| `.claude/hooks/review/ignore.mjs` | The never-reviewed path lists and the reader of `reviewIgnore`, imported by `review/record.mjs` and `review/post.mjs` and never run on its own. Same replace rule as the row above |
| `.claude/hooks/review/lines.mjs` | The one reader of the review lines under `## Review`, imported by `review/merge-bar.mjs` and `plan/retro-trigger.mjs` and never run on its own. It also reads the architect's merge ruling written after the last review line, which is never counted as a review round. Same replace rule as the row above |
| `.claude/hooks/review/merge-bar.mjs` | The script that checks a plan's last review line is a bare `clean` that still holds at the PR head and that its `Retro:` line is filled, which the main session runs before it merges. Any other last review line, apart from a non-clean round 1, passes only on a `prism-architect` ruling to merge written after it with his quote, and the check then runs from the ruling's commit. A clean merge of `origin/<defaultBranch>` after the review passes when `git show --remerge-diff` shows no hand edits. It reads the plan, `.ai-skills/config.json`, and local git. Same replace rule as the row above |
| `.claude/hooks/verify/check-report.mjs` | The script that checks the `## Verification` section the verify stage wrote into `plan.md`. It reads local files only. Same replace rule as the row above |
| `.claude/hooks/verify/record.mjs` | The script the verify stage writes `## Verification` and the plan folder's `evidence.md` through, checking both before it writes either. It reads local files, and local git to decide which earlier evidence still holds. Same replace rule as the row above |
| `.claude/hooks/verify/evidence.mjs` | The reader and writer of `evidence.md`, imported by `verify/record.mjs` and never run on its own. Its header comment defines the file's format. Same replace rule as the row above |
| `.claude/hooks/verify/catching.mjs` | The script the verify stage runs to check that each new or changed test file fails on the base commit and passes at head, through `testFileCommand` (see [Parameterization](./parameterization.md)). It runs local git and that command. Same replace rule as the row above |
| `.prism-catching/run-*/` at the repo root | One directory per `verify/catching.mjs` run, holding a git worktree at the base commit, created inside the checkout so the base tests resolve the same `node_modules`. The run removes its own directory when it finishes, and leaves `.prism-catching/` itself in place. A run killed from outside leaves its directory and worktree behind: clear each with `git worktree remove --force <run dir>/tree`, then delete the directory, then run `git worktree prune` only if the remove failed. Kept out of `git status` by the `.git/info/exclude` line below, not by `.gitignore` |
| `.claude/hooks/lib/tokenize.mjs`, `.claude/hooks/lib/segments.mjs` | The shell parser every gate reads commands with. They arrive with the hook runtime on every install. Same replace rule as the row above |
| `.claude/hooks/plan/approve.mjs` | The script a person runs to approve a plan-chain file, with a keypress in their own terminal or, in an agent session, on a chat approval token. It arrives on every install, so a Cursor user can approve from a terminal. Same replace rule as the row above |
| `.claude/hooks/plan/chat-approval.mjs` | The chat approval token's file name, prompt parser, and helpers, which `approve.mjs` and the approval guard share. Same replace rule as the row above |
| `.claude/hooks/approve-guard.mjs` | The approval guard, a hook entry point that denies an agent running `approve.mjs` without your chat approval or editing a chain file's approval lines. It arrives on every install and fires only where `.claude/settings.json` or `.codex/hooks.json` registers it, and on Codex only once you trust the project's `.codex/` layer and review each hook definition. Same replace rule as the row above |
| `.claude/hooks/lib/worktree-union.mjs` | The helper every gate entry point uses to also run a worktree's own copy of itself when a session works in a git worktree, so a branch's stricter gate denies live while only the main checkout's copy can allow, grant read credit, or run your push commands. It sets `PRISM_HOOK_UNION_PARENT` on the copy it runs. Same replace rule as the row above |
| `.claude/hooks/secrets-gate.mjs`, `.claude/hooks/env-keys.mjs` | The secrets gate, which denies an agent reading, searching, or shell access to `.env` files, `secrets/` folders, and `.pem` and `.key` files, and `env-keys.mjs`, which prints a dotenv file's key names and never a value. They arrive on every install, and the gate fires where `.claude/settings.json` or `.codex/hooks.json` registers it, and on Codex only once you trust the project's `.codex/` layer and review each hook definition. Same replace rule as the row above |
| `.claude/hooks/commit-gate.mjs`, `.claude/hooks/commit-gate/*.mjs` | The commit gate, which denies an agent's commit that names no paths or sweeps the whole tree (`-a`, `-i`), skips the git hooks (`--no-verify`, `core.hooksPath`), names a path the shell would expand or a `:` pathspec, or holds more than one commit, and any command that sets a kill switch or `PRISM_HOOK_UNION_PARENT`, the flag the worktree union sets only on the copies it runs. A push is denied only for the two hook bypasses. Its pattern ratchet check denies a commit that raises a count `.prism/patterns.json` holds, once your team writes that registry ([Pattern ratchet](./pattern-ratchet.md#reading-a-commit-gate-deny)). A `.ai-skills/config.json` the gate can't read denies too, and on a plan-folder branch so does a removed test line or a stop-path change that no task named in the subject allows. The subject itself is never judged, but a subject that names no task gets no allowance, except on a small branch, where a `behavior change:` line in `plan.md` allows a removed test line. Same replace rule as the row above |
| `.claude/hooks/patterns/ratchet.mjs` | The pattern ratchet's script, which `commands.patterns` runs as the full scan and which counts the patterns your registry names. It arrives with the hook runtime on every install, whatever `hosts` holds, and with no registry it exits 0. See [Pattern ratchet](./pattern-ratchet.md). Same replace rule as the row above |
| `.claude/hooks/brief-gate.mjs`, `.claude/hooks/lib/hook-log.mjs` | The brief gate, which denies a dispatch to a workflow agent whose brief runs over 15 non-blank lines or carries an override phrase, and `hook-log.mjs`, the helper it uses to append to `prism-hooks.jsonl` in the git directory, which stays out of your working tree. They arrive on every install, and the gate fires where `.claude/settings.json` or `.codex/hooks.json` registers it, and on Codex only once you trust the project's `.codex/` layer and review each hook definition. Codex cannot block at subagent start, so there the brief gate logs a would-deny row and denies nothing. Same replace rule as the row above |
| `.githooks/pre-commit`, `.githooks/pre-push` | The two shims git runs. A shim carrying PRISM's marker line is replaced in place with no backup, so a step of your own belongs in a hook without the marker line: a `.githooks` file without it is yours and is never touched, `.bak` included. Delivered only when `hosts` includes `claude` or `codex`, unlike the runtime files above |
| `architect-route-state.<scope>.json`, with its `.json.tmp` file and `.json.lock` directory, in the git common dir (`git rev-parse --git-common-dir`), or in `.prism/` when there is no git, git fails or times out, or the common dir is not writable | The write gate's read tracking, written by the hook at run time, one file per session scope, and a Claude subagent gets its own. Every worktree of one repo shares the common dir's files. The `.tmp` file exists during each write, and the `.lock` directory is created beside the state file while a hook process holds the state lock, then removed when the lock is released, or by a later hook when it is older than ten seconds. State files from past sessions are removed after a day, and compaction deletes the session's own. In the common dir nothing needs ignoring. In the `.prism/` fallback, the `.gitignore` lines below keep the state and `.tmp` files out of commits, and the `.lock` directory has no line, because it is always empty and git never tracks an empty directory |
| `.prism/git-gates-state.<scope>.json`, with its `.json.tmp` file | The git gates' record of which HEAD each session has already held for the cleanup pass, written by the hook at run time when the commit hold is on. The `.tmp` file exists during each write, and files older than a day are removed. Never committed, through the `.gitignore` lines below |

`prism adopt` and `prism update` also set `core.hooksPath` to `.githooks` in this clone's local git config, but only when it is unset or already points at a `.githooks` in this repo. A value pointing anywhere else, at any git config scope, is left alone and reported, so husky, lefthook, and a team-wide hooks path keep working. So are hooks already in `.git/hooks`, which git would stop running once the value is set. `prism hooks install` runs the same step by hand, and it also gives a PRISM shim the executable bit when a checkout lost it, because git skips a hook without it. If you later drop both `claude` and `codex` from `hosts`, `prism update` removes the shims and, once `.githooks/` is gone, unsets a `core.hooksPath` of `.githooks`. That setting is per clone, so a teammate who pulled the deletion gets it unset on their own next `prism update`. It is also shared by every worktree of the clone, so `prism update` leaves it set while another worktree still has PRISM's shims in its `.githooks/`. The hooks run the formatter and linter you name under `gitHooks` in `.ai-skills/config.json` and skip when that block is absent. See [Parameterization](./parameterization.md).

The chat approval token, `prism-chat-approval.json`, lives inside the repo's git directory and never appears in your working tree. The approval guard writes it when you type `approve` in chat.

## Shared files PRISM edits

These files can hold your own content too, so PRISM changes only its own part of each and leaves the rest. The install record keeps each edit `prism adopt` makes, with what the file held before, so `prism eject` can take PRISM's part back out and nothing else (see [The install record](#the-install-record)).

| Path | What PRISM changes |
|---|---|
| `.ai-skills/definitions/paths.json` | `prism adopt` copies PRISM's file in when yours is absent, before the rest of adopt runs, because `update` reads it. An existing file gains only the keys PRISM needs and keeps every other key and value. A key you set to another path keeps your value, and adopt prints a line naming it. A file that doesn't parse as a JSON object, or a key whose value PRISM can't read, is copied to `.bak` first and then replaced whole or at that key |
| `.claude/settings.json` | PRISM's hook registrations, merged in on every `adopt` and `update` while `hosts` includes `claude`: the architect-context hook's `PreToolUse`, `PostToolUse`, `PostCompact`, `PreCompact`, and `SessionStart` registrations, plus the git gates' `PreToolUse` registration, the commit gate's, the secrets gate's, the approval guard's `PreToolUse` and `UserPromptSubmit` registrations, and the brief gate's `PreToolUse` registration. The first `PreToolUse` registration is the write gate — a write, a delete, or any other call touching a routed path is held until the route's doc is read. `PRISM_HOOK_DENY_DISABLE=1` turns that deny off, along with every other deny except the secrets gate's and the approval guard's, and `PRISM_HOOK_DISABLE=1` stops every hook but those two from running. The brief and commit gates read both. An absent file is written holding only PRISM's registrations. In an existing one, your permissions, env vars, and own hook entries stay. A hook counts as PRISM's only when its whole command is PRISM's call to one of its entry points under `.claude/hooks/`, so a wrapper of yours that runs the same script stays yours. Dropping `claude` from `hosts` takes PRISM's entries back out |
| `.codex/hooks.json` | The same merge for Codex, while `hosts` includes `codex`. Codex runs them only once you trust the project's `.codex/` layer and review each hook definition |
| `.gitignore` | Four appended lines that keep the two state files out of commits. The route-state lines stay although the common dir needs none, because the `.prism/` fallback still writes those files in the working tree, and the lines also cover files an earlier runtime left there. The lines are `.prism/architect-route-state.*.json`, `.prism/architect-route-state.*.json.tmp`, `.prism/git-gates-state.*.json`, and `.prism/git-gates-state.*.json.tmp`. A line already present is skipped and nothing else in the file is touched. Added only when `hosts` includes `claude` or `codex`, and an update that drops a host leaves them |
| `.gitattributes` | One appended line, `.prism/metrics/review-misses.jsonl merge=union`, so two branches that each add a review-miss row merge without a conflict. It is added when absent, never rewritten, and follows no `hosts` setting |
| `.codex/config.toml` | The `project_doc_max_bytes` key, set while `hosts` includes `codex` and `AGENTS.md` is over the limit in force, or when the file already exists. Every other key is left alone, a larger value is never lowered, and a limit line PRISM can't read, or can't find at the top level, is left unchanged with a warning |
| `.git/info/exclude` | One line naming the `.bak` of a replaced `.codex/codex-config.toml`, added when git ignores the original but not the backup, so the backup stays out of `git status`. `verify/catching.mjs` adds a `/.prism-catching/` line before its first run, creating the file when absent and skipping a line already present, so its run directories stay out of `git status`. This file is local to your clone and never committed |
| `AGENTS.md` | The block between PRISM's begin and end marker lines, refilled on every `adopt` and `update` while the markers are there. Nothing outside them is touched, and PRISM adds the markers only to an `AGENTS.md` it seeds |

## PRISM-owned platform mirrors (synced on every update)

`prism update` and `prism adopt` also mirror a subset of `.prism/` into every AI platform directory your config enables — `.claude/`, `.codex/`, and `.cursor/` by default (the exact target roots live in `.ai-skills/definitions/paths.json` under `generated.platformContentCopies` — see [Shared files PRISM edits](#shared-files-prism-edits) above for how that file itself gets there). This is a second PRISM-owned write surface, separate from the `.prism/` paths above: every path it touches lives inside your own repo, outside `.prism/`.

The mirrored areas are `rules`, `architect`, `spec`, `templates`, `references`, and `review`, plus the loose `SPEC.md` file — the `COPIED_CONTENT_AREAS` list in `scripts/ai-skills/build.ts`. Notably absent: `plans/` and `lessons.md` never leave `.prism/`, since those are agent-written working memory, not synced content.

| When | What happens |
|---|---|
| Every `prism update` | `runUpdate` calls `refreshPlatformDirs`, which calls `syncAllPlatformContentCopies` — each enabled platform directory gets a fresh copy of the areas above, with token substitution and per-platform dialect transforms applied |
| Every `prism adopt` | The same sync pass runs as part of the initial file pass, so the mirrors exist from the first adopt |

Each synced area directory carries a marker file (`Managed by scripts/ai-skills/build.ts`) that PRISM uses two ways: to tell a genuinely unbuilt platform apart from drift during `prism doctor` / check mode, and to gate orphan cleanup — if a file that previously existed in the source area is removed from `.prism/`, its mirrored copy is deleted from the platform directory on the next sync, but only inside marker-carrying areas. A marked area in your repo can also hold your own files, such as an existing `.claude/rules/`, so cleanup there removes a copy only when the previous sync manifest or the install record says PRISM wrote it. A copy of one of your own `.prism/` files, on an install with no record, is copied to `.bak` first. A platform directory with no marker (never built) is left alone rather than reported as drift.

These mirrors are generated output, not a second copy for you to maintain — don't hand-edit files under `.claude/rules/`, `.claude/architect/`, `.claude/spec/`, `.claude/templates/`, `.claude/references/`, `.claude/review/` (or the `.codex`/`.cursor` equivalents). An edit to a copy PRISM already wrote is overwritten on the next sync with no `.bak` protection. The one backup here protects a file of yours that was in place before PRISM first wrote that name, such as an existing `.claude/rules/` file on your first adopt: it is copied to `.bak` before PRISM's copy replaces it. The divergence-and-backup mechanism described below covers canonical `.prism/` paths. If you need a permanent customization, it belongs in `.prism/custom/` (mirrored via the same mechanism into each platform's `custom/` subdirectory) or another consumer-owned path.

## Generated skills and agents (regenerated on every update)

`prism adopt` and `prism update` render PRISM's persona roster into each host's skill and agent directories, with your config's values substituted in. Each host's rows are written only while `hosts` names it, and for every host when the key is absent.

| Path | What's there |
|---|---|
| `.claude/skills/<id>/` | Claude Code skills |
| `.agents/skills/<id>/` | Codex skills |
| `.cursor/skills/<id>/` | Cursor skills |
| `.claude/agents/<id>.md` | Claude Code agent files, one per skill except a utility skill |
| `.codex/agents/<id>.toml` | Codex agent files, one per skill except a utility skill |
| `.codex/codex-config.toml` | Codex's generated config. An existing file whose bytes differ is copied to `.bak` before it is replaced, unless the install record holds those bytes as PRISM's |

PRISM writes the skills and agents it ships, and removes one under a name it owns, `prism-*` or `tdd`, only when it carries PRISM's marker: the `.ai-skill-generated` file in a skill directory, or the generated header line in an agent file. A skill or agent under any other name is never read, written, or deleted, and an unmarked `prism-*` one PRISM doesn't ship is left alone too. A skill or agent of yours at the path of one PRISM ships, such as `.claude/skills/prism-review/`, is left alone, and PRISM's of that name is not installed for that host until you rename yours. On an install with no record, as one adopted with 1.0.0 or earlier, a skill directory that carries `.ai-skill-generated` or an agent file with PRISM's header line still counts as PRISM's and is rewritten. With an install record, eject removes a skill or agent only when the record lists it as one adopt or update created. When a host leaves `hosts`, the next update removes that host's PRISM skills and agents. Its `codex-config.toml` goes too when the install record lists it as created, and otherwise stays with a printed line, because another generator can write the same header.

## Consumer-owned paths (never touched after creation)

PRISM's sync passes never write to these paths once they exist — not on `adopt`, not on any later `update`. This is where your own customizations, decisions, and working history belong.

| Path | What's there |
|---|---|
| `.prism/architect/*.md` (flat files, not inside `_toolkit/`) | Your own architect-context docs — PRISM only manages the `_toolkit/` and `guides/` subdirectories inside `architect/` |
| `.prism/spec/adrs/*.md` (flat files, not inside `_toolkit/`) | Your own ADRs |
| `.prism/architect/manifest.json` | Your own architect-doc manifest |
| `.prism/custom/**` | Anything you put here — PRISM's sync never looks inside this directory |
| `.prism/plans/**` | Branch plans — the working memory personas read and write as they implement tickets. A plan folder's `evidence.md`, which the verify stage writes beside `plan.md`, records which proof backs each acceptance criterion, and the review grades the criteria from it |
| `.prism/lessons.md` | The running log of corrections and patterns your team has taught the AI agents |
| `.prism/review/stack/**` | Your own review checks, at most one file per pass: `architecture.md` and `security.md` when the repo has a matching rule, and `correctness.md` when a language was detected and `commands.typecheck` or `commands.test` is set. Onboarding writes them, keeps a file that already exists, and an update never writes or removes anything here |
| `.prism/patterns.json`, `.prism/patterns-baseline.json` | The [pattern ratchet](./pattern-ratchet.md)'s registry and baseline. No install or update creates either: your team writes the registry's first entry, or a follow-up you approve from a retro proposal does, and `ratchet.mjs --update` writes the baseline. `prism update` and `prism eject` never touch them |
| `.prism/metrics/review-misses.jsonl` | The log of human review comments the agent review missed, one JSON line each. The session appends a row for each human comment `reconcile.mjs` reports unlogged after a push, and the first row creates the file, so it is never shipped empty |

> [!NOTE]
> `.prism/spec/**` overlaps on purpose: the broad PRISM-owned glob claims the whole tree, and the narrower consumer-owned glob for flat ADR files carves your own ADRs back out of it. Under `architect/`, PRISM owns only `_toolkit/` and `guides/`. A file directly under `architect/` (like `architect/my-feature.md`) is yours.

## Paths the personas write

The CLI never writes these. A persona creates each one with its first report or record, so none exists until that persona has run, and no install ships an empty copy. They match neither glob set in `ownership.ts`, so `prism update` and `prism eject` leave them alone, the same as your own files. Keep `.prism/retros/` and `.prism/archived/` tracked, because the retro's close step commits its report and `lessons-archive.md` through `commit.mjs`, which fails on a path git ignores. Whether to commit the rest is your call.

| Path | Written by |
|---|---|
| `.prism/audits/` | Zoe (`prism-audit`): one dated audit report per run |
| `.prism/audit-state.json` | Zoe: what earlier audits classified, deferred, and archived |
| `.prism/archived/` | Zoe, when you confirm a move: old lessons in `lessons-archive.md` and closed plans under `plans/`. Iris (`prism-retro`) also moves stale lessons into `lessons-archive.md` at plan close |
| `.prism/retros/` | Iris: one report per epic under `<epic-slug>/`, and per ticket in its epic's folder, or under `per-pr/` with no parent epic |
| `.prism/refactor/` | Ren (`prism-refactor-scout`): one candidate file per repeated concept under `candidates/`, the `index.json` cache, and one report per run under `reports/` |
| `.prism/prds/` | Parker (`prism-prd`): PRDs and their decision logs. `prism-mvp-cut` writes `<slug>-mvp.md` beside the PRD |
| `.prism/roadmap.md` | Nora (`prism-product`): the roadmap, built from `.prism/templates/roadmap.md` |
| `.prism/business/strategy.md` | Vera (`prism-strategy`) and the business personas, one section each |
| `.prism/design/mocks/` | Pixel (`prism-design`): saved mock specs |
| `.prism/handoffs/` | `prism-handoff`, only when the OS temp directory can't be written |

## Seed-once paths (written once, then left alone)

| Path | Written when | What happens after |
|---|---|---|
| `.ai-skills/config.json` | `prism init` writes it, or Atlas through `prism onboard write-config`. `prism adopt` refuses to run without it | The file is yours, but this isn't a strict one-time seed, because `prism adopt` and every `prism update` add any of these keys it lacks: `hooks.commitCleanupPass` and `hooks.pushVerification` as `true`, `gitHooks.preCommit` and `gitHooks.prePush` when your repo declares a formatter or linter PRISM detects, and `commands.patterns` as `node .claude/hooks/patterns/ratchet.mjs`, the [pattern ratchet](./pattern-ratchet.md)'s full scan. Each run prints one line per key it added. A key that is there keeps its value, `false`, an empty `command`, and a `commands.patterns` of `""` included, so that is how you turn a gate, a hook, or the scan off for good. A config with nothing to add is never written. Adding a key rewrites the file with its own indentation and final newline, so inline arrays and objects become one entry per line on that run. `--dry-run` prints the keys and writes nothing. |
| `AGENTS.md` (root) | Only if you pass `--seed-agents-md` to `prism adopt`, and only if `AGENTS.md` doesn't already exist | Written with a heading, a provenance comment (`<!-- prism:seeded-agents-md ... -->`), and a begin/end marker pair. Adopt writes the file before its own sync, so the same run fills the pair with PRISM's Tier-1 rule content. Every later `prism update` keeps that block current — the file itself is never re-seeded once it exists. The provenance comment is what lets `prism eject` tell a PRISM-seeded `AGENTS.md` apart from one you wrote yourself; delete the comment line if you want to keep a seeded file after ejecting. |
| `CLAUDE.md` | Doesn't already exist | Not created by `prism adopt` at all — you write this yourself, or generate it via Atlas onboarding. If it already exists, adopt never touches it. |

## What `prism doctor` does — nothing gets written

`prism doctor` is read-only: it checks your config, your sync state, the files and hooks PRISM delivered, and your installed version, then prints every finding in one pass. The full list of checks, in the order they run, is in [Check install health with `prism doctor`](./adopt-prism.md#check-install-health-with-prism-doctor). It never writes a file, so running `prism doctor` as often as you like is always safe.

## What `prism eject` removes

`prism eject` is the inverse of `adopt`. It removes the PRISM-owned `.prism/` files the sync manifest lists, the PRISM skills and agents it generated, a root `REVIEW.md` whose first line carries PRISM's marker, a root `AGENTS.md` that still carries the `--seed-agents-md` provenance comment, and the sync manifest. With an install record it also reverses each shared-file edit above, removes every other file adopt created, moves back each recorded file of yours adopt replaced, `.prism/` files included, and restores `core.hooksPath`, so the hook runtime under `.claude/hooks/`, the `.githooks/` shims, and the hooks path go too. On an install adopted before PRISM recorded `.prism/` backups, eject removes PRISM's copy of such a file and your bytes stay at `<file>.bak`, which eject does not name, so move it back by hand. Without a record it removes what carries PRISM's marker or command pattern, the hook runtime and the marked shims included, and lists what it can't attribute rather than deleting it.

Content you wrote stays: `plans/`, `lessons.md`, `custom/`, `review/stack/`, your flat architect docs, and your flat ADRs. The `hooks`, `gitHooks`, and `commands.patterns` keys `adopt` or `update` filled into `.ai-skills/config.json` stay too, because the install record doesn't hold that fill. Delete `commands.patterns` yourself, because eject removes the `ratchet.mjs` it runs ([details](./pattern-ratchet.md#removing-commandspatterns-after-prism-eject)). A PRISM-owned `.prism/` file or a file adopt created that you edited is copied to `.bak` before eject removes it. A skill or agent, `REVIEW.md`, or seeded `AGENTS.md` that still carries PRISM's marker goes whole, so delete the marker first to keep an edited one. `CLAUDE.md` is never removed. `eject` previews unless you pass `--yes`. See [Ejecting PRISM](./adopt-prism.md#ejecting-prism) for the full rules, including what it keeps and reports.

## Diverged files and `.bak` backups

Every write to a PRISM-owned path goes through the same divergence check, whether it happens during `update` or during the sync pass inside `adopt`: PRISM compares the incoming content, what's currently in your repo, and the hash it recorded the last time it wrote that file. If your copy still matches what PRISM last wrote, it's overwritten cleanly. If your copy has changed — meaning you or someone on your team edited a PRISM-owned file directly — the original is preserved as `<file>.bak` (or `.bak.1`, `.bak.2`, and so on, if earlier backups are already sitting there) before the new version replaces it. Nothing is silently discarded, with two exceptions. `REVIEW.md` and the `.claude/hooks/` and `.githooks/` rows under [PRISM-owned paths](#prism-owned-paths-synced-on-every-update) replace a copy that still carries PRISM's marker line without a backup. And on an install with no record, a skill or agent at the path of one PRISM ships (`prism-*` or `tdd`, under `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.claude/agents/`, and `.codex/agents/`) that carries PRISM's marker or header line is rewritten without a backup, as [Generated skills and agents](#generated-skills-and-agents-regenerated-on-every-update) says. Any other skill or agent of yours at such a path needs no backup, because PRISM leaves it alone.

For the full conflict-resolution walkthrough — what to do with a `.bak` once it appears, and how to move a repeat customization into a consumer-owned path so it stops getting backed up on every sync — see [docs/adopting-into-existing-repos.md](./adopting-into-existing-repos.md).

## The sync manifest

Every adopted repo carries a `.sync-manifest.json` inside `.prism/`, recording the hash of every PRISM-owned file as of the last sync, along with the PRISM version and source commit that produced it. This is what lets `update` tell "unchanged" apart from "you edited this" apart from "PRISM changed this since your last sync," and what lets `doctor` report drift without doing a full content diff. You never need to hand-edit this file — it's PRISM's own bookkeeping, written on `adopt`, rewritten by an `update` when the PRISM version, the set of shipped files, or any of their hashes differs from the recorded one, and removed by `eject`.

## The install record

`.prism/.install-record.json` is what lets `prism eject` put your repo back the way `prism adopt` found it. A successful adopt writes it as its last step, and a dry run or a failed adopt writes none. It lists:

- each file adopt created, with its hash, so eject can tell whether you changed it since
- each directory adopt created
- each file of yours a write replaced, such as a `.prism/` file, a platform copy, a hook runtime file, or `paths.json`, with the `.bak` that holds your copy
- each edit to a [shared file](#shared-files-prism-edits), with what the file held before: the `paths.json` keys added, the hook entries registered, the lines appended, the `project_doc_max_bytes` value, and the `AGENTS.md` block's text
- the local and worktree `core.hooksPath` values from before adopt

A backup is never listed as created, because it holds your bytes. `prism update` keeps the record current: a file it creates is added, a recorded file it rewrites gets its new hash, and a recorded path that is gone is dropped. A repo adopted before the record existed has none, and `update` never creates one, so eject on that repo falls back to PRISM's markers. Don't hand-edit it: eject refuses an entry that points outside the paths adopt writes, and a record that doesn't parse stops eject before it changes anything.

## Related pages

- [SECURITY.md](../SECURITY.md) — the trust model this inventory supports, and how to report a security issue
- [docs/adopting-into-existing-repos.md](./adopting-into-existing-repos.md) — the coexistence guide and full `.bak` conflict-resolution workflow
- [docs/adopt-prism.md](./adopt-prism.md) — the full adopt/update/eject command reference, including `--dry-run`
- [docs/troubleshooting.md](./troubleshooting.md) — what to do when adopt, update, or a build fails, or when a hook denies an agent's command
