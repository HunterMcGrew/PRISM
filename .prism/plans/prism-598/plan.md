---
title: Share write-gate read credit across worktrees, keyed by doc content
ticket: PRISM-598
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
---

> Closed: 2026-11-29

## Tasks

Group 1: T2
Group 2: T3 (after T2)
Group 3: T4 (after T2, T3)

### T2: Move route state to the git common dir and key credit by root and content hash

- files: scripts/ai-skills/hooks/architect-route.mjs, scripts/ai-skills/hooks/architect-route.d.mts, scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate-read-credit.test.ts, scripts/ai-skills/architect-route.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/architect-route.test.ts && git diff --exit-code "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/hooks/git-gates.mjs && git diff -U0 "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/hooks/hook.mjs
- proof fails on main: yes
- depends on: none
- behavior change: existing cases that seed `read` with bare doc strings, or assert `.read` equals a list of doc strings, move to `{doc, root, hash}` entries and compare the `doc` fields, because spec requirement 6 makes a bare string clear nothing; no case is removed

Spec requirements 1 to 9, 11, and 14, and the State directory resolver, Credit shape, Sweep, and PostCompact designs. Write the AC-1, AC-2, AC-3, AC-4, AC-5, and AC-10 cases from spec.md Tests first (each with its deny control, the AC-10 case restoring the common dir's mode before cleanup), plus an architect-route.test.ts case that a common-dir `architect-route-state.*` file older than 24 hours is swept on save, and see them fail; the AC-10 case is this plan's proof for the spec's sandbox risk, and the last proof command must show hunks only inside `runPostCompactArm`, its JSDoc included, and the import block (AC-7).
Give the resolver's `git rev-parse` a 5-second timeout that falls back to `<root>/.prism/`, run every git call in the new tests with `GIT_DIR`, `GIT_WORK_TREE`, and `GIT_COMMON_DIR` removed and `-c user.name -c user.email` on commits, and before calling the task done measure the median wall time of a `PreToolUse` `Write` and of a `PostToolUse` `Read` through hook.mjs in a git temp repo at the merge base and on this branch (the spec's spawn-cost risk), putting both numbers in the commit body and the build report.

### T3: Move the remaining hook test fixtures to the new credit shape

- files: scripts/ai-skills/hook-gate.test.ts, scripts/ai-skills/umbrella-speed-bump.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/umbrella-speed-bump.test.ts && pnpm prism:test && pnpm run prism:check-types && ! git diff "$(git merge-base origin/main HEAD)" -- scripts/ai-skills/architect-route.test.ts scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/umbrella-speed-bump.test.ts | grep -E '^-\s*(it|test)\('
- depends on: T2
- behavior change: cases that seed `read` with bare doc strings, or assert `.read` as doc strings, move to `{doc, root, hash}` entries and compare `doc` fields, because spec requirement 6 makes a bare string clear nothing; the cold-start leg and its `.gitignore` assertions stay as they are

AC-9 for the whole suite: the last proof command shows no removed `it(` or `test(` line in any of the four test files. Build each seeded credit's `root` from the realpath of the repo root and its `hash` from the sha256 of that root's doc copy, the same values the hook writes, or the seeded credit clears nothing on macOS, where the temp dir sits behind a symlink.

### T4: [HITL] Document the common-dir state location and the credit rule in hook-runtime.md

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md
- proof: pnpm prism:build && pnpm prism:check && ! grep -rln "\.prism/architect-route-state" --exclude-dir=node_modules --exclude-dir=.git . | grep -vE '^(\./)?(\.prism/(plans|archived)/|scripts/ai-skills/|\.gitignore$)'
- depends on: T2, T3

Spec requirement 12 and AC-8: edit the canonical doc first and walk each changed claim against architect-route.mjs and hook.mjs; the curated install twin has only a State file paragraph, so update that paragraph by hand, its `.gitignore` sentence saying the lines stay for the fallback location and leftover pre-598 files, and let `pnpm prism:build` write the three host copies.
Start only after `approve.mjs` has recorded the person's approval of the reworded `intent.md` (the OPEN entry under Decisions), because `pnpm prism:check` fails on its citations until then; spell the fallback location in the new text without the literal `.prism/architect-route-state` path, since the grep fails on any hit outside `.prism/plans`, `.prism/archived`, `scripts/ai-skills/`, and the root `.gitignore`.

## Challenge

round 1: clean
  - T2 (minor): the AC-7 and git-gates proofs diff against `origin/main`, which has already moved past the branch base, so use `git merge-base origin/main HEAD` and make the `hook.mjs` hunk check assert, not just print
  - T3 (minor): the removed-`it(`/`test(` proof diffs against `origin/main`, so a test main adds later reads as a removed line; diff from the merge base
  - T2 (minor): the resolver's `git rev-parse` spawn has no timeout, so a hung git stalls the hook; give it one, as the commit gate does, and fall back to `.prism/`
  - T2 (minor): the AC-10 test must restore the common dir's mode before `fs.rm`, and the git-worktree tests need `-c user.name -c user.email` on their commits
  - T4 (minor): the proof's `grep` cannot fail and AC-8's allowed-hit list omits the fallback-location tests, and the install twin has only a State file paragraph, so requirement 12's "same claims" overreaches
  - plan (minor): the one-PR Decision at 14 files carries no `prism-architect` verdict, which the standing stack-cut rule asks for
  - plan (minor): the intent's benefit is unverified for subagents, since credit stays per scope and a subagent in its own worktree gets nothing from this change

round 2: blocking 2
  - T1 (major): the `<root>/.prism/` fallback still writes `architect-route-state.*` files into the working tree, so a fresh install that stops receiving the ignore lines shows them as untracked in exactly the sandboxed case the fallback exists for
  - T4 (blocking): its proof runs `pnpm prism:build`, which runs the whole suite, but it depends only on T1 and T2, so it can dispatch beside T3 and fail on fixtures T3 has not migrated yet
  - T2 (minor): the spawn-cost measurement times a `PreToolUse` `Write`, but the extra `git rev-parse` also lands on every `PostToolUse` `Read`, which takes the state lock before any route check
  - T2 (minor): the plan says hunks stay inside `runPostCompactArm`, but its JSDoc sits above the function and claims `pruneStaleRouteState` is the one owner of state hygiene
  - T2 (minor): the per-process hash cache must key on the doc path and not outlive a save, or an in-process test that edits a doc and re-reads it records a stale hash

round 3: blocking 1
  - T4 (blocking, major): the approved intent.md holds three section-sign citations (lines 41, 71, 91, the last inside AC-8), so `pnpm run prism:plan-citations` exits 1 and the T4 proof's `pnpm prism:check` can never pass, nor can CI; reword them in intent.md and get a fresh `approve`, ideally in the same edit that strikes AC-6 and the sixth outcome bullet
  - plan (minor): intent.md still lists AC-6 and the sixth outcome bullet, and the review's intent-conformance pass grades criteria from intent.md and not from `## Decisions`, so every review round will find AC-6 unmet or ungradeable
  - T3 (minor): neither T2's nor T3's proof runs `pnpm run prism:check-types`, which type-checks the tests and the `.mjs` runtime (checkJs), so a type error in T2 or in T3's migrated fixtures first shows in T4's docs-only proof; add it to T3's proof
  - T4 (minor): the proof's `grep -vE '^\./(...)'` filter assumes `./` path prefixes, which GNU grep prints and the ugrep wrapper in the Claude shell does not, so there the filter excludes nothing and the proof fails on `.gitignore` and `scripts/ai-skills/` hits; use `^(\./)?(...)`

round 4: blocking 1
  - T4 (blocking, major): `intent.md` still holds the three section-sign citations (`pnpm run prism:plan-citations` exits 1 on lines 41, 71, and 91 today), AC-6 and the sixth outcome bullet are not yet withdrawn, and the person has not approved the reworded intent; the architect's `proceed with changes` is intent-level and goes to the person, so it is not exempt from major
  - plan (minor): the AC-6 Decision still says "`intent.md` stays as approved", which the OPEN entry below it now contradicts; say "until the OPEN entry lands"

## Decisions

- **Existing test fixtures move to the new credit shape.** The intent's regression surface says the existing cases pass with only the location changed, but many seed `read` with bare doc strings or assert `.read` as strings, and the approved old-format Decision makes a bare string clear nothing, so those fixtures and assertions change shape while every case and its contract stay (T2, T3). Accepting bare strings in `saveRouteState` lost, because it adds a credit path only tests would call.
  - → no promotion needed (a test-only change: the migrated fixtures are the durable result, AC-9's diff shows no removed `it(` or `test(` line, and hook-runtime.md already says a bare string clears nothing)
- **One PR, not a stack.** The change touches 12 files, past the 10-file point for proposing a split, but four are build-written copies of one doc, and no part has value alone: the state move and its test fixtures land together or the suite fails, and moving the state without the docs leaves `hook-runtime.md` wrong. A stack of T2-T3 then T4 lost because that follow-on docs PR has no value alone. `prism-architect` ruled `proceed` on one PR (2026-11-29) and found it not intent-level; the PR body lists it for Hunter's veto.
  - → no promotion needed (a call about this PR's shape, recorded in the PR body for Hunter's veto, and not a rule about how the system works)
- **Spawn cost is measured in T2.** The intent's watch item is settled by the before-and-after median T2 records. Default: when the added time looks material, the question goes to `prism-architect` before any change, because reading `.git` and `commondir` by hand was rejected in the intent.
  - → no promotion needed (the measurement ran once: the T2 commit body records a median of 41 runs per arm, a 4 to 5 ms rise per hook call, and hook-runtime.md already says the lookup runs once per root per process)
- **The sandbox case stays half-probed.** AC-10 proves `access(W_OK)` catches a read-only common dir by mode bits. Whether a Landlock- or Seatbelt-style sandbox lets `access` report writable while the write fails is still unprobed. Default: ship the `access` check as the spec designs it, list the gap in the PR body, and switch to a `mkdir` and `rmdir` probe if a live session shows credit never sticking, which stays inside the approved outcome.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the State file paragraph: the access check catches a read-only mount or a mode bit, and whether a sandbox can report the directory writable and still refuse the write is unprobed)
- **The resolver's `git` call times out after 5 seconds.** A hung `git` would otherwise stall every gated tool call, and a timeout is a failed `git` call, which the intent already sends to `<root>/.prism/`. The commit gate uses the same 5-second limit per git call.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the State file paragraph: a root with no repo, a `git` call that fails or runs past 5 seconds, or an unwritable common dir keeps the file in the root's `.prism/`)
- **The AC-7 hunk check stays a printed diff.** T2's proof prints `hook.mjs`'s zero-context hunks for the builder and the review to read, because AC-7's own evidence is a reading of those hunks and a script that maps hunks to functions would be its own untested parser.
  - → no promotion needed (a proof tactic for this plan only; the review read the hunks, which all sat inside `runPostCompactArm`, its JSDoc, and the import block)
- **Subagent benefit is unmeasured.** Credit stays per scope, so a subagent working in its own worktree gains nothing from this change, and the intent's observed re-reads may have been partly subagents. Default: build as approved, since the per-scope rule is an approved intent Decision; the retro can check the effect.
  - → no promotion needed (the retro could not check it: the diffs, PR threads, and CI hold no measurement of subagent re-reads, so it stays unmeasured; the per-scope credit rule is already in hook-runtime.md's Write gate section)

- **AC-6 and the intent's sixth outcome bullet are withdrawn, and the `.gitignore` lines stay.** `prism-architect` ruled (2026-11-29) that the `<root>/.prism/` fallback still writes `architect-route-state.*` files, their `.tmp`, and their `.lock` in the working tree, in exactly the sandboxed case where an agent runs `git add -A` unwatched, so `prism update` keeps delivering all four hook-state lines; the lines also cover leftover pre-598 files. Shipping the fallback unignored lost, because a line that matches nothing costs nothing. The verdict found it intent-level but neither build-blocking nor changing a later PR, so it went ahead without the person: spec.md requirements 10, 12, and 13 and its Affected systems were amended, `intent.md` was revised and re-approved as the Decision below records, the old T1 was dropped before any build, and the PR body lists it for Hunter's veto.
  - → promoted to templates/install/.prism/architect/_toolkit/hook-runtime.md (the State file paragraph: the read-tracking `.gitignore` lines stay because the `.prism/` fallback still writes those files, and they also cover files an earlier runtime left); the same claim is in .prism/architect/_toolkit/hook-runtime.md
- **The hash cache lives for one resolve call.** The spec caches each computed hash per process, which in a one-call hook process is the same thing, but an in-process test that edits a doc and resolves again would read a stale hash. Scoping the cache to one `resolveUnreadDocs`, `creditAndAnnounce`, or umbrella call keeps the shell arm's many-token case to one hash per doc and never outlives a save.
  - → no promotion needed (an implementation detail of the resolve functions; the contract a reader needs, that a doc no credit names is never hashed, is in hook-runtime.md's Write gate section)

- **A PostCompact reset whose own git lookup fails leaves the common-dir credit until 24 hours after the scope's last save.** The sweep reads file modified time, and every save by the same scope refreshes it, so the credit lasts as long as the session keeps saving. Review round 1 found the reset cleared only the directory its own process resolved. The fix clears both the common dir and `<root>/.prism/`, but a process whose `git rev-parse` fails resolves both to `.prism/`, so it cannot find the common dir. Reaching it would mean reading `.git` and `commondir` by hand, which the intent rejected. The gap needs a failing or hung `git` in the reset's own process, and it only lets a doc this session already read keep its credit, so it ships listed in the PR body rather than as a second resolver.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the PostCompact reset text: a reset whose own lookup fails resolves both directories to `.prism/`, cannot reach a common-dir file, and leaves it to the 24-hour sweep)
- **The intent's citations were reworded and AC-6 withdrawn, with Hunter's fresh approval.** `pnpm run prism:plan-citations`, which `pnpm prism:check` and CI run, failed on three section-sign citations in the approved `intent.md`, so T4's proof could never pass. Following `prism-architect`'s `proceed with changes` (2026-11-29), the session reworded the three citations in plain words with AC-8's claims and evidence unchanged, replaced AC-6 with a withdrawn marker without renumbering, and replaced the sixth outcome bullet with the rule that ships (`prism update` keeps delivering the route-state ignore lines, because the fallback still writes those files). Hunter approved the revised `intent.md` and then this plan on 2026-11-29, which unblocks T4. Allowlisting the intent in `plan-folder-citations.ts` lost, because that list only shrinks and the file is outside Affected systems.
  - → no promotion needed (a one-time repair to this plan's own intent; the prevention is the lessons entry "Check plan citations after writing plan text, before landing it", extended by this retro to cover an intent before its approval)

## Verification

verdict: done
base: 046a6eff
head: 0685bfd3

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.rzMtnO4Sqx/typecheck.log |
| lint | pass | /tmp/tmp.rzMtnO4Sqx/lint.log |
| test | pass | /tmp/tmp.rzMtnO4Sqx/test.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.rzMtnO4Sqx/build.log |
| spec | pass | /tmp/tmp.rzMtnO4Sqx/spec.log |

### Failures

- none

## Review

- review round 1 at 295c7222: clean
- review round 2 at 080fe098: clean

## PR Readiness

Retro: .prism/retros/per-pr/prism-598.md
