---
title: Share write-gate read credit across worktrees, keyed by doc content
ticket: PRISM-598
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3 (after T1, T2)
Group 4: T4 (after T1, T2)

### T1: Stop delivering the architect-route-state .gitignore lines

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/update.test.ts
- proof fails on main: yes
- depends on: none
- behavior change: update.test.ts drops the two architect-route-state entries from HOOK_STATE_GITIGNORE_GLOBS, and the "left in place when both hosts are dropped" and "no trailing newline" cases assert a git-gates-state line in place of the route-state one, because a fresh install no longer receives the route-state lines

Spec requirement 10 and AC-6. Write the AC-6 cases first and see them fail: a fresh `.gitignore` holds both git-gates-state lines and no architect-route-state line, and a `.gitignore` that already holds both route-state lines keeps them after `appendHookStateGitignoreLines` runs.

### T2: Move route state to the git common dir and key credit by root and content hash

- files: scripts/ai-skills/hooks/architect-route.mjs, scripts/ai-skills/hooks/architect-route.d.mts, scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate-read-credit.test.ts, scripts/ai-skills/architect-route.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/architect-route.test.ts && git diff --exit-code "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/hooks/git-gates.mjs && git diff -U0 "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/hooks/hook.mjs
- proof fails on main: yes
- depends on: none
- behavior change: existing cases that seed `read` with bare doc strings, or assert `.read` equals a list of doc strings, move to `{doc, root, hash}` entries and compare the `doc` fields, because spec requirement 6 makes a bare string clear nothing; no case is removed

Spec requirements 1 to 9, 11, and 14, and the State directory resolver, Credit shape, Sweep, and PostCompact designs. Write the AC-1, AC-2, AC-3, AC-4, AC-5, and AC-10 cases from spec.md Tests first (each with its deny control, the AC-10 case restoring the common dir's mode before cleanup), plus an architect-route.test.ts case that a common-dir `architect-route-state.*` file older than 24 hours is swept on save, and see them fail; the AC-10 case is this plan's proof for the spec's sandbox risk, and the last proof command must show hunks only inside `runPostCompactArm` and the import block (AC-7).
Give the resolver's `git rev-parse` a 5-second timeout that falls back to `<root>/.prism/`, run every git call in the new tests with `GIT_DIR`, `GIT_WORK_TREE`, and `GIT_COMMON_DIR` removed and `-c user.name -c user.email` on commits, and before calling the task done measure the median wall time of a `PreToolUse` `Write` through hook.mjs in a git temp repo at the merge base and on this branch (the spec's spawn-cost risk), putting both numbers in the commit body and the build report.

### T3: Move the remaining hook test fixtures to the new credit shape and the cold-start leg off the route-state lines

- files: scripts/ai-skills/hook-gate.test.ts, scripts/ai-skills/umbrella-speed-bump.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/umbrella-speed-bump.test.ts && pnpm prism:test && ! git diff "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/architect-route.test.ts scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/umbrella-speed-bump.test.ts scripts/ai-skills/update.test.ts | grep -E '^-\s*(it|test)\('
- depends on: T1, T2
- behavior change: cases that seed `read` with bare doc strings, or assert `.read` as doc strings, move to `{doc, root, hash}` entries and compare `doc` fields; the cold-start leg's expected `.gitignore` list drops the two architect-route-state lines and asserts neither is present, and its negative control filters `git-gates-state` lines in place of `architect-route-state`, because T1 stopped delivering them

AC-9 for the whole suite: the last proof command shows no removed `it(` or `test(` line in any of the five test files. Build each seeded credit's `root` from the realpath of the repo root and its `hash` from the sha256 of that root's doc copy, the same values the hook writes, or the seeded credit clears nothing on macOS, where the temp dir sits behind a symlink.

### T4: Document the common-dir state location and the credit rule in hook-runtime.md

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md
- proof: pnpm prism:build && pnpm prism:check && ! grep -rln "\.prism/architect-route-state" --exclude-dir=node_modules --exclude-dir=.git . | grep -vE '^\./(\.prism/(plans|archived)/|scripts/ai-skills/|\.gitignore$)'
- depends on: T1, T2

Spec requirement 12 and AC-8: edit the canonical doc first and walk each changed claim against architect-route.mjs and hook.mjs; the curated install twin has only a State file paragraph, so update that paragraph, its `.gitignore` sentence included, by hand, and let `pnpm prism:build` write the three host copies.
The grep fails on any hit outside `.prism/plans`, `.prism/archived`, `scripts/ai-skills/` (the fallback and legacy-sweep code and the fallback-location tests), and the root `.gitignore` lines kept for old files.

## Challenge

round 1: clean
  - T2 (minor): the AC-7 and git-gates proofs diff against `origin/main`, which has already moved past the branch base, so use `git merge-base origin/main HEAD` and make the `hook.mjs` hunk check assert, not just print
  - T3 (minor): the removed-`it(`/`test(` proof diffs against `origin/main`, so a test main adds later reads as a removed line; diff from the merge base
  - T2 (minor): the resolver's `git rev-parse` spawn has no timeout, so a hung git stalls the hook; give it one, as the commit gate does, and fall back to `.prism/`
  - T2 (minor): the AC-10 test must restore the common dir's mode before `fs.rm`, and the git-worktree tests need `-c user.name -c user.email` on their commits
  - T4 (minor): the proof's `grep` cannot fail and AC-8's allowed-hit list omits the fallback-location tests, and the install twin has only a State file paragraph, so requirement 12's "same claims" overreaches
  - plan (minor): the one-PR Decision at 14 files carries no `prism-architect` verdict, which the standing stack-cut rule asks for
  - plan (minor): the intent's benefit is unverified for subagents, since credit stays per scope and a subagent in its own worktree gets nothing from this change

## Decisions

- **Existing test fixtures move to the new credit shape.** The intent's regression surface says the existing cases pass with only the location changed, but many seed `read` with bare doc strings or assert `.read` as strings, and the approved old-format Decision makes a bare string clear nothing, so those fixtures and assertions change shape while every case and its contract stay (T2, T3). Accepting bare strings in `saveRouteState` lost, because it adds a credit path only tests would call.
- **One PR, not a stack.** The change touches 14 files, past the 10-file point for proposing a split, but four are build-written copies of one doc, and no part has value alone: dropping the `.gitignore` lines before the state moves leaves a fresh install's state files unignored, and moving the state without the docs leaves `hook-runtime.md` wrong. A stack of T1 then T2-T4 lost for that reason, and so did T2-T3 then T1 with T4, because that follow-on PR has no value alone either. `prism-architect` ruled `proceed` on one PR (2026-11-29) and found it not intent-level; the PR body lists it for Hunter's veto.
- **Spawn cost is measured in T2.** The intent's watch item is settled by the before-and-after median T2 records. Default: when the added time looks material, the question goes to `prism-architect` before any change, because reading `.git` and `commondir` by hand was rejected in the intent.
- **The sandbox case stays half-probed.** AC-10 proves `access(W_OK)` catches a read-only common dir by mode bits. Whether a Landlock- or Seatbelt-style sandbox lets `access` report writable while the write fails is still unprobed. Default: ship the `access` check as the spec designs it, list the gap in the PR body, and switch to a `mkdir` and `rmdir` probe if a live session shows credit never sticking, which stays inside the approved outcome.

- **The resolver's `git` call times out after 5 seconds.** A hung `git` would otherwise stall every gated tool call, and a timeout is a failed `git` call, which the intent already sends to `<root>/.prism/`. The commit gate uses the same 5-second limit per git call.
- **The AC-7 hunk check stays a printed diff.** T2's proof prints `hook.mjs`'s zero-context hunks for the builder and the review to read, because AC-7's own evidence is a reading of those hunks and a script that maps hunks to functions would be its own untested parser.
- **Subagent benefit is unmeasured.** Credit stays per scope, so a subagent working in its own worktree gains nothing from this change, and the intent's observed re-reads may have been partly subagents. Default: build as approved, since the per-scope rule is an approved intent Decision; the retro can check the effect.

## Verification

## Review

## PR Readiness

Retro:
