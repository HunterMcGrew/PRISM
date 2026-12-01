---
title: Run a worktree's own gate copies alongside main's, deny-wins
ticket: PRISM-599
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-01
---

> Closed: 2026-12-01

## Tasks

Part 1 of 2: T1-T4, T9
Part 2 of 2: T5-T8

Group 1: T1, T9

### T1: Add the union module with its unit tests

- files: scripts/ai-skills/hooks/lib/worktree-union.mjs, scripts/ai-skills/hooks/lib/worktree-union.d.mts, scripts/ai-skills/hook-worktree-union.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/hook-worktree-union.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

Spec requirements 2 to 7 and 16, and the Module and Deadlines designs: write first the AC-14 case (flag set, stub marker stays empty; no flag, one line), a same-checkout case with a `git` shim first on `PATH` that proves no `git` process runs, an unrelated-repo case, the reader cases that drop an allow, `updatedInput`, and `additionalContext`, and a sleeper under a lowered `PRISM_HOOK_UNION_DEADLINE_MS` that returns early with a stderr line naming the copy.
The module's first line carries the `@prism-hook-runtime` marker and it imports only `node:` builtins; test git calls drop `GIT_DIR`, `GIT_WORK_TREE`, and `GIT_COMMON_DIR` from the environment and pass `-c user.name -c user.email` on commits.

### T2: Deliver the module through prism update

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts
- proof: grep -q "lib/worktree-union.mjs" scripts/ai-skills/update.test.ts && pnpm exec tsx --test scripts/ai-skills/update.test.ts
- proof fails on main: yes
- depends on: T1

Spec requirement 17 (AC-16's delivery half): the case runs `runUpdate` and finds `.claude/hooks/lib/worktree-union.mjs` carrying the marker.

### T3: Put the approve guard on the union module

- files: scripts/ai-skills/hooks/approve-guard.mjs, scripts/ai-skills/approve-guard.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/approve-guard.test.ts && ! git grep -nE "findSessionCopy|runSessionCopy" -- ':(glob)scripts/ai-skills/hooks/*.mjs' && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1
- behavior change: "prompt arm in a worktree names the worktree's own approve.mjs" and "execution arm in a worktree passes the worktree's approve.mjs and denies the main checkout's" are rewritten in the other direction, main's `approve.mjs` named and accepted and the worktree's denied, per the intent's Regression surface; "prompt arm in an unrelated checkout holding a guard copy keeps this guard" stays as it is

Spec requirements 1, 2, 5 to 7, and 10 to 13, and the Approve guard design: write first the approve guard's AC-1 to AC-5 cases with a stub copy in a `makeWorktreePair` worktree, then AC-7, AC-8, AC-9 (with its `&& true` control), and AC-15, and see them fail; the header comment that says the guard passes a copy's output through goes too.
AC-15 runs the real `87de7b42` copy when `git cat-file -e 87de7b42` succeeds in this repo, and otherwise a copy of the current guard with the flag name renamed so it never reads it, because CI checks out at depth 1 (see Decisions).

### T4: Describe the approve guard's union in hook-runtime.md and list the module in what-prism-writes.md

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, docs/what-prism-writes.md
- proof: grep -q "PRISM_HOOK_UNION_PARENT" .prism/architect/_toolkit/hook-runtime.md && grep -q "PRISM_HOOK_UNION_PARENT" docs/what-prism-writes.md && grep -q "lib/worktree-union.mjs" docs/what-prism-writes.md && ! grep -rn "passes its output through" .prism/architect templates/install/.prism/architect && pnpm exec tsx scripts/ai-skills/build.ts && pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && pnpm prism:test && ! (git diff "$(git merge-base origin/main HEAD)" -- 'scripts/ai-skills/*.test.ts' | grep -E '^-\s*(it|test)\(' | grep -vE "names the worktree's own approve.mjs|passes the worktree's approve.mjs and denies the main checkout's")
- depends on: T2, T3, T9

Spec requirement 18 for the Approve guard, Delivery path, Switches, and Commit gate paragraphs only, describing what part 1 ships: the guard alone on the union, its prompt arm on main's copy, main's `approve.mjs`, the two accepted `commit.mjs` copies, the child flag and `PRISM_HOOK_UNION_DEADLINE_MS` in Switches, and the commit gate denying an assignment of the flag; walk each changed claim against `approve-guard.mjs`, `lib/worktree-union.mjs`, and `commit-gate/parse.mjs`.
The install twin is curated, so edit its Worktrees bullet by hand and let `pnpm prism:build` write the three host copies; the what-prism-writes.md row follows the `lib/hook-log.mjs` row's shape and calls the module the helper the approval guard uses to also run a worktree's own copy, and the commit gate row names the flag beside the kill switches.

### T5: Put hook.mjs on the union module

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hooks/hook.d.mts, scripts/ai-skills/hook-gate.test.ts
- proof: grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/hook.mjs && grep -q "WT-NOTE" scripts/ai-skills/hook-gate.test.ts && pnpm exec tsx --test scripts/ai-skills/hook-gate.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1

Spec requirements 1, 9, 14, and 15, and the Per event design for `hook.mjs`: write first the AC-11 case for each of `PreCompact`, `PostCompact`, and `SessionStart`, the AC-12 pair, AC-13 with its no-flag control, and a `PostToolUse` case whose worktree `hook.mjs` is a marker stub that never names `lib/worktree-union.mjs` (marker stays empty; the same stub naming it leaves one line), and see them fail.
On `PostToolUse` the child runs before main's own arm, and only when its copy's text names `lib/worktree-union.mjs`, so a branch copy from before the union saves no credit; under the flag every `resolveArchitectNag` call passes `credit: false` while still marking what it announces, and a hand-off child that fails, times out, or exits non-zero falls back to main's own arm, with main always exiting 0.

### T6: Put git-gates.mjs on the union module

- files: scripts/ai-skills/hooks/git-gates.mjs, scripts/ai-skills/git-gates.test.ts
- proof: grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/git-gates.mjs && pnpm exec tsx --test scripts/ai-skills/git-gates.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1, T5

Spec requirement 8 and the git gates row of the Deadlines table: write the AC-10 counter case and its main-checkout control first; under the flag the push gate returns before `runPushGate` and the cleanup hold still runs.
The child's deadline leaves out the time main's push commands ran, and a child's deny replaces main's fail-open allow envelope.

### T7: Put the commit, secrets, and brief gates on the union module, with the six-entry-point table

- files: scripts/ai-skills/hooks/commit-gate.mjs, scripts/ai-skills/hooks/secrets-gate.mjs, scripts/ai-skills/hooks/brief-gate.mjs, scripts/ai-skills/hook-worktree-union.test.ts, scripts/ai-skills/hooks/lib/worktree-union.mjs
- amended: scripts/ai-skills/hooks/lib/worktree-union.mjs: the checkout test's git calls need their own short timeout, because a hung git otherwise costs two more 5 s waits after the commit gate's own and the existing hung-git case in commit-gate.test.ts runs past its 9 s limit
- proof: grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/commit-gate.mjs && grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/secrets-gate.mjs && grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/brief-gate.mjs && pnpm exec tsx --test scripts/ai-skills/hook-worktree-union.test.ts scripts/ai-skills/commit-gate.test.ts scripts/ai-skills/secrets-gate.test.ts scripts/ai-skills/brief-gate.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T5, T6

Write first the AC-1 to AC-6 table across all six entry points, with each AC-2 payload the intent names and the AC-5 sleeper under a lowered `PRISM_HOOK_UNION_DEADLINE_MS`, and see the commit, secrets, and brief gate rows fail.
Every early exit in `main()` (a kill switch, an unknown `--tool`, unreadable stdin) still returns before any child, and the brief gate calls the module only on its Claude path, after the Codex branch returns, so `SubagentStart` never reaches it; the checkout test's `git rev-parse` calls each get their own timeout of at least 1 s, about 1.5 s, so a hung git adds at most about 3 s to main's own 5 s and the hung-git commit-gate case passes as written.

### T8: Describe the union for every entry point in hook-runtime.md and what-prism-writes.md

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, docs/what-prism-writes.md
- proof: grep -q "^### Worktree union" .prism/architect/_toolkit/hook-runtime.md && grep -q "every gate entry point" docs/what-prism-writes.md && pnpm exec tsx scripts/ai-skills/build.ts && pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm run prism:crossref-lint && pnpm prism:test && ! grep -rn "passes its output through" .prism/architect templates/install/.prism/architect && ! (git diff "$(git merge-base origin/main HEAD)" -- 'scripts/ai-skills/*.test.ts' | grep -E '^-\s*(it|test)\(')
- depends on: T5, T6, T7

Spec requirement 18 and the `hook-runtime.md` design (AC-17): add the union section, headed `### Worktree union`, after Brief gate, shrink the approve guard's Worktrees paragraph to its own rules with a pointer there, and widen the what-prism-writes.md row to say "every gate entry point" in those words, walking each claim against the six entry points and `lib/worktree-union.mjs`.
Name the documented `$CLAUDE_PROJECT_DIR` cases, and the CLI session started inside a worktree as unverified with its consequence (the branch's copies alone, no union), beside the Codex gap, the accepted limit that a deliberately written child can write shared state and the token, and the `PostToolUse` skip of a branch copy that does not import the module.

### T9: Deny a command that sets the union child flag

- files: scripts/ai-skills/hooks/commit-gate/parse.mjs, scripts/ai-skills/hooks/commit-gate/checks.mjs, scripts/ai-skills/commit-gate.test.ts
- proof: grep -q "PRISM_HOOK_UNION_PARENT" scripts/ai-skills/hooks/commit-gate/parse.mjs && grep -q "PRISM_HOOK_UNION_PARENT" scripts/ai-skills/commit-gate.test.ts && pnpm exec tsx --test scripts/ai-skills/commit-gate.test.ts scripts/ai-skills/commit-gate-parse.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

Add `PRISM_HOOK_UNION_PARENT` to `KILL_SWITCHES`, fix the header and `readKillSwitch` JSDoc, and give the flag its own `kill-switch` reason and remedy while the two switches keep "turns the agent hooks off", which `commit-gate.test.ts` asserts; write first a deny case for `PRISM_HOOK_UNION_PARENT=x git commit ...` and one for its `export` form.
Leave the test file's local `KILL_SWITCHES` array as it is, because its loop asserts the gate goes silent under a switch and the gate never obeys this flag.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 5
  - T2 (blocking): the proof already passes on the pre-change tree while the task carries `proof fails on main: yes`. Run: `pnpm exec tsx --test scripts/ai-skills/update.test.ts` exit 0, `ℹ pass 88` / `ℹ fail 0`. Chain a check that fails before the change, such as `grep -q worktree-union scripts/ai-skills/update.ts &&`, the way T3 chains its `git grep`.
  - T5 (blocking): same. `pnpm exec tsx --test scripts/ai-skills/hook-gate.test.ts` exit 0, `ℹ pass 128` / `ℹ fail 0`, and `pnpm run prism:check-types` exit 0 on the pre-change tree. Chain a check that fails before the change, such as a grep for the child flag in `hook.mjs`.
  - T6 (blocking): same. `pnpm exec tsx --test scripts/ai-skills/git-gates.test.ts` exit 0, `ℹ pass 33` / `ℹ fail 0`. Chain a check that fails before the change.
  - T9 (blocking): same. `pnpm exec tsx --test scripts/ai-skills/commit-gate.test.ts scripts/ai-skills/commit-gate-parse.test.ts` exit 0, `ℹ pass 123` / `ℹ fail 0`, and `pnpm run prism:check-types` exit 0 on the pre-change tree. Chain a check that fails before the change, such as `grep -q PRISM_HOOK_UNION_PARENT scripts/ai-skills/hooks/commit-gate/parse.mjs &&`.
  - T9 (blocking): rewording the `kill-switch` reason removes the phrase `/turns the agent hooks off/`, which `scripts/ai-skills/commit-gate.test.ts:563` asserts for the two existing switches, so the task rewrites an existing test line and carries no `behavior change:`; the commit gate's weakened-tests check would deny the commit. Either add `behavior change:` naming the reworded reason, or word the flag's text apart from the two switches' and keep that phrase for them.
  - T4 and T8 (non-blocking): both proofs start with `pnpm prism:build` and `pnpm prism:check`, which are aggregate (`prism:build` ends in `prism:test`), so neither ran. Narrow each to the task's own check. T8's proof will also already pass when T8 starts, since T4 removes the `passes its output through` text, so nothing in it fails before the union section is written; add a `grep -q` for the new section's heading and a gotcha line saying why the rest passes before the change.
  - T7 (non-blocking): "see the five non-guard rows fail" is wrong. T7 depends on T5 and T6, so the `hook.mjs` and `git-gates.mjs` rows already pass when T7 starts and only the commit, secrets, and brief rows fail. Reword to three, or a builder will read the passing rows as a defect.
  - plan (non-blocking): a branch copy of `hook.mjs` cut before this change ignores the child flag and saves read credit by its own rules on `PostToolUse`, where today it never runs in a worktree session. The Decisions record only the push commands and the approve guard as the older-copy cost. Name this in T8's accepted limits.

round 2: blocking 1
  - T7 (blocking): the proof passes on the pre-change tree while the task carries `proof fails on main: yes`. Run: `pnpm exec tsx --test scripts/ai-skills/hook-worktree-union.test.ts scripts/ai-skills/commit-gate.test.ts scripts/ai-skills/secrets-gate.test.ts scripts/ai-skills/brief-gate.test.ts && pnpm run prism:check-types` exit 0, `ℹ pass 177` / `ℹ fail 0`; `tsx --test` skips the missing `hook-worktree-union.test.ts` when other files sit beside it, and when T7 starts that file holds only T1's cases, which pass. Chain `grep -q "lib/worktree-union.mjs" scripts/ai-skills/hooks/commit-gate.mjs &&` and the same for `secrets-gate.mjs` and `brief-gate.mjs`, the way T5 and T6 chain theirs; that also covers AC-16's import check for the three.
  - T4 and T8 (non-blocking): both proofs still open with `pnpm prism:build && pnpm prism:check`, which are aggregate, so neither ran. Narrow each to the task's own checks.
  - T4 (non-blocking): the flag also changes the Commit gate section of `hook-runtime.md` ("A command that assigns or exports `PRISM_HOOK_DISABLE` or `PRISM_HOOK_DENY_DISABLE` is judged first") and the commit gate row of `docs/what-prism-writes.md` ("any command that sets a kill switch"), but T4 names only the Switches paragraph. Add both claims to T4's walk, or they read as diverged.
  - T8 (non-blocking): nothing in the proof fails when the widened `docs/what-prism-writes.md` row is dropped, since T4's grep for `lib/worktree-union.mjs` already passes. Add a `grep -q` for a phrase only the widened row carries.
  - T3 (non-blocking): `git grep -nE "findSessionCopy|runSessionCopy" -- 'scripts/ai-skills/hooks/*.mjs'` crosses directories, so it also scans `lib/worktree-union.mjs`, where AC-16 bars the names only from the entry points. A module that keeps the old function names fails a correct task; add a gotcha line telling T1 to name the exports otherwise.

round 3: resolved 1
  - T4 and T8 (non-blocking): proofs still open with `pnpm prism:build && pnpm prism:check`, aggregate, so neither ran. The Decision's reason for keeping them, that narrowing would let an unrewritten host copy pass, does not hold: `tsx scripts/ai-skills/build.ts` writes the host copies and `build.ts --check` catches a drifted one, and `prism:build` and `prism:check` both run them as steps apart from the test run, so they can replace the aggregates; `pnpm run prism:crossref-lint` is single-purpose too.
  - T4 (non-blocking): nothing in the proof fails when the docs omit `PRISM_HOOK_UNION_PARENT`, though the task adds it to the Switches and Commit gate paragraphs and the commit gate row of `docs/what-prism-writes.md`. Add `grep -q PRISM_HOOK_UNION_PARENT` for `.prism/architect/_toolkit/hook-runtime.md` and `docs/what-prism-writes.md`.
  - T6 (non-blocking): `git-gates.mjs` imports `hook.mjs`, which T5 owns, so `bundles.mjs` adds an edge from T6 to T5 that the task's `depends on: T1` does not show. It orders correctly as is; add T5 to `depends on` if the plan should read the same as the bundle.

## Decisions

<!--
One entry per scope change or open question. Lead each entry with a bold title, then the reason.
A routine implementation choice goes in the commit message, not here.
At close, add a verdict line under each entry: "→ promoted to <path>" or "→ no promotion needed (<reason>)".
-->

- **On `PostToolUse` the worktree's announcement wins, ruled `proceed` by `prism-architect` (2026-12-01).** `hook.mjs` runs the child before its own arm, so a doc only main's arm names is marked announced and not shown. Credit and announcement are stored apart and the write gate reads credit only, so this costs one announcement and never a gate. Appending main's leftover docs to the child's text lost, because AC-12 counts both announcements as unmet. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **`PRISM_HOOK_UNION_DEADLINE_MS` lowers deadlines and never raises one, ruled `proceed` by `prism-architect` (2026-12-01).** The AC-5 sleeper tests run each entry point as a process, so an environment value is the only way to shorten the 18 and 50 second deadlines without touching argv or registrations. The worst a stray value does is skip the child, which drops only the branch's added denies. It carries no trust, so the commit gate does not deny it, unlike the child flag. `hook-runtime.md` names it under Switches (T4). Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **The undocumented `$CLAUDE_PROJECT_DIR` case is named as unverified, ruled `proceed with changes` by `prism-architect` (2026-12-01).** Claude Code's docs don't say where it points for a CLI session started inside a worktree. `hook-runtime.md` names that case as unverified, with its consequence: if the registration resolves to the worktree, the session runs the branch's copies alone and no union forms, as before this change (T8). Leaving the case out, the spec's default, lost, because silence reads as coverage. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **No union for the brief gate on Codex `SubagentStart`, ruled `proceed` by `prism-architect` (2026-12-01).** Codex cannot block there, so a child could add only a second `would-deny` log row, and Codex's cwd-relative registration already runs the session checkout's copy. The module is called only on the Claude path (T7), so this does not rest on the checkout test finding nothing. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **The commit gate denies a command that sets `PRISM_HOOK_UNION_PARENT`, ruled `proceed with changes` by `prism-architect` (2026-12-01).** A nested agent session inherits its parent's environment, so a command that sets the flag would make every copy, main's included, run as a child: no union, push commands skipped, and the approve guard trusting the `approve.mjs` beside whatever entry file the flag names. That is the reason the commit gate already denies the two kill switches. It lands in part 1 with the flag (T9), and `prism-spec` added `commit-gate/parse.mjs` and `commit-gate/checks.mjs` to Affected systems. Hardening the flag reader lost: neither "not the reader's own path" nor "same checkout as `cwd`" stops a flag naming another worktree's real guard, and a deliberate nested session can already get its own token, so friction matches the guard's accident-backstop scope. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **`docs/what-prism-writes.md` gains a row for `lib/worktree-union.mjs`, ruled `proceed with changes` by `prism-architect` (2026-12-01).** The page lists the delivered `lib/` helpers one row each, and the module is a delivered file. Part 1 describes it as the approve guard's helper (T4) and part 2 widens it to every gate entry point (T8), so neither merged state claims something false. `prism-spec` added the doc to Affected systems. Listed in the PR body for Hunter's veto.
  - → promoted to `docs/what-prism-writes.md`
- **A Codex session outside a checkout root holding `.claude/hooks/` runs no gates, out of scope, ruled by `prism-architect` (2026-12-01).** The consumer's `.codex/hooks.json` runs `node ".claude/hooks/<entry>.mjs"` relative to the session's `cwd`, so a worktree whose runtime is untracked or ignored, or any subdirectory, has no copy at that path, and a hook that fails to start does not block the call (documentation-read, unprobed). It predates this ticket and sits on the Codex registration path the intent's Codex Decision excludes, so it goes to its own issue.
  - → no promotion needed (tracked as issue #614, post-1.0; it is out of this ticket's scope, and the `### Worktree union` section of `.prism/architect/_toolkit/hook-runtime.md` already says a Codex worktree session may run only the branch's copies)
- **The stack cut holds with part 1 widened, approved by `prism-architect` (2026-12-01).** Part 1 is T1 to T4 and T9: the module, its delivery, the approve guard on it, the flag's commit-gate deny, and their docs. Part 2 is T5 to T8: the other five entry points and the rest of the docs. Part 1 passes the 10-file point once the three build-written `hook-runtime.md` copies count, and a third part lost because none of its pieces has value alone. `hook-worktree-union.test.ts` (T1, T7), `hook-runtime.md` and its copies (T4, T8), and `docs/what-prism-writes.md` (T4, T8) are changed in both parts, because the approved cut splits the docs and the union table across them; the part-2 task depends on the part-1 task through the part order. Listed in the PR body for Hunter's veto.
  - → no promotion needed (the shape of this ticket's two PRs, and no lasting system behavior rides on it)
- **A `PostToolUse` child runs only when its copy imports the union module, ruled `proceed with changes` by `prism-architect` (2026-12-01), raised by challenge round 1.** A branch's `hook.mjs` from before the union ignores the child flag, so as a `PostToolUse` child it would save read credit by its own rules into the shared state file, and a branch that loosened its credit rule could clear main's write gate, against the intent's outcome that only main's copy grants read credit. So `hook.mjs` skips a `PostToolUse` child whose file text never names `lib/worktree-union.mjs`, and main's announcement stands (T5). The check reads the copy's own text rather than testing for the module beside it, because a branch cut after part 1 merges holds the module beside a `hook.mjs` that predates part 2. It applies to `PostToolUse` only: on `PreToolUse` an older child saves no credit, and skipping it there would remove the approve guard regression AC-15 pins. Accepting the exposure lost, because it breaks an approved outcome line, and snapshotting the read list around the child lost, because other hook processes in the scope save credit in the same window and the child needs the same state lock.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **AC-15 falls back to a flag-blind guard when `87de7b42` is unreachable.** CI checks out at depth 1, so `git show 87de7b42:<guard>` fails there. The test runs the real `87de7b42` copy when `git cat-file -e 87de7b42` succeeds, as it does in a full clone and at the verify stage, and otherwise a copy of the current guard with the flag's name changed so it never reads it, which is the one behavior the regression note rests on (T3). Vendoring the old guard as a fixture lost, because it adds a 1,700-line file outside Affected systems that imports siblings at their current versions anyway. Listed in the PR body for Hunter's veto.
  - → no promotion needed (a fixture choice for one test, recorded in the comment above `makeFlagBlind` in `scripts/ai-skills/approve-guard.test.ts`)
- **Part-1 text that describes part-2 behavior is accepted until part 2 merges, ruled by the session on review round 1 (2026-12-01).** Several texts describe the union on every entry point, while only the approve guard uses it until part 2 merges: the flag's deny reason in `commit-gate/checks.mjs` ("every hook copy", "the push commands are skipped"), the `KILL_SWITCHES` comment in `commit-gate/parse.mjs`, and the module header and `isUnionChild` text in `lib/worktree-union.mjs`. Both parts ship before the 1.0 release, and the text is true once part 2 merges. Writing it once for part 1 and again for part 2 lost. The `commit-gate.mjs` header sentence naming the flag is a T7 file, and it lands in part 1 under this entry. Listed in the PR body for Hunter's veto.
  - → no promotion needed (a temporary accommodation that holds only until part 2 merges, after which the union is on every entry point and `.prism/architect/_toolkit/hook-runtime.md` describes it)
- **The checkout test's `git` calls get their own short timeout, ruled by the session on T7's `needs-replan` (2026-12-01).** The builder confirmed the cause with a control run: `commit-gate.test.ts`'s case "a git call that hangs is given up on after 5 s and the commit passes" puts a 10 s sleeping `git` on `PATH`, and after the gate gives up at 5 s, main runs the union's checkout test. The gate's checkout and the test's temp repo have different `.git` entries, so `findCheckout` in `lib/worktree-union.mjs` runs two `git rev-parse` calls, each waiting out the 5 s `GIT_TIMEOUT_MS`, and the case takes 15.1 s against its 9 s limit; with `PRISM_HOOK_UNION_PARENT` set, which skips the checkout test, it passes in 5.0 s. So T7 adds `lib/worktree-union.mjs` to its files and gives those calls their own timeout, merged into one `git rev-parse` process where they read the same checkout, so a hung git costs at most about 3 s more than main's own 5 s and the test stays as written. Each timeout stays at least 1 s, so a slow Windows runner doesn't time out on a healthy git. A timeout means no child runs, which drops only a branch's added denies and leaves main's verdict. Raising the test's limit lost, because a gate would then wait three times git's timeout on every passed call while git hangs. Moving the duplicated "payload `cwd`, else `process.cwd()`" fallback into the module lost, because five one-line copies don't earn a shared helper in this fix.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Main's PostCompact reset runs after the worktree hand-off, ruled by the session on part-2 review round 1 (2026-12-01).** `hook.mjs` hands `PostCompact` to the worktree's copy and then runs its own `runPostCompactArm`. A branch copy from before PRISM-598 resets only `<worktree>/.prism/`, so without main's reset its common-dir read credit would survive the compaction and a branch copy would loosen main's write-gate verdict. Main's reset prints nothing and is safe to run twice, so the child's output still stands alone. This follows the approved outcome that a branch copy can't loosen main's verdict, so it took no architect verdict. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`

## Verification

verdict: done
base: 47c844d5
head: d091af53

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.Lst5PmVi6r/typecheck.log |
| test | pass | /tmp/tmp.Lst5PmVi6r/test.log |
| lint | pass | /tmp/tmp.Lst5PmVi6r/lint.log |
| build | pass | /tmp/tmp.Lst5PmVi6r/build.log |
| format | n/a: not configured | none |
| spec | pass | /tmp/tmp.Lst5PmVi6r/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at b13dae2d (part 1 of 2): 0 critical, 1 major, 3 minor, 1 nit
- review round 2 at d33382a3 (part 1 of 2): clean
- review round 1 at a5a7e8b6 (part 2 of 2): 0 critical, 3 major, 3 minor, 6 nit
- review round 2 at e3ba4a79 (part 2 of 2): 0 critical, 1 major, 1 minor, 0 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-599.md
