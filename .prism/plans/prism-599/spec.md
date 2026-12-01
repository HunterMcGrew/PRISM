---
title: Run a worktree's own gate copies alongside main's, deny-wins
ticket: PRISM-599
stage: spec
status: draft
---

<!--
Copy this file to .prism/plans/<ticket>/spec.md as is, then fill each section. Only a script changes status.

The spec needs no approval. Leave status at draft.
epic and child are for an epic child only, whose folder holds no intent.md. epic names the epic's plan folder, such as epic-123, whose approved intent covers this child, and child is the first-column value of its row in the epic spec's ## Children. Delete both lines for any other spec.
-->

## Requirements

<!-- What the change must do, one numbered requirement per line, each one testable. -->

1. On `PreToolUse`, each of `hook.mjs`, `git-gates.mjs`, `commit-gate.mjs`, `secrets-gate.mjs`, `brief-gate.mjs`, and `approve-guard.mjs` judges the call with its own arms first. A deny from that copy, called main's copy below, is written at once and starts no other copy. (AC-2, AC-3)
2. When main's copy does not deny, and the payload's `cwd` sits in a different checkout of the same repository that holds a file at main's own repo-relative path, main's copy runs that file as a child, with the same argv and stdin. A deny the child prints is written as main's deny, through main's own `emitDeny`, with the child's reason text unchanged. (AC-1)
3. The checkout test first compares the realpaths of the nearest `.git` entry above `cwd` and above main's own file, and runs `git rev-parse` only when they differ. A session in the main checkout, or in an unrelated checkout, spawns no `git` process for the test and no child. (AC-6)
4. Nothing from the child's output reaches the host except a deny reason on `PreToolUse` and an announcement text on `PostToolUse`. An allow, `updatedInput`, `additionalContext` on `PreToolUse`, `systemMessage`, and every other field are dropped. (AC-4, AC-12)
5. A child that cannot start, runs past its time, or prints anything that is not a deny envelope costs only its own verdict. Main's output stands, and stderr gets one line naming the child's path and what went wrong. Empty stdout is a silent pass. (AC-5)
6. The child runs only until a fixed deadline per entry point, set in the table under Design, and is then killed with `SIGKILL`. Main writes its output and exits before the registration's timeout. (AC-5)
7. Main's copy sets the child flag, `PRISM_HOOK_UNION_PARENT`, in the child's environment, holding the realpath of main's own entry file. A copy that sees the flag starts no copy of its own, even when its own checkout test would find one. (AC-14)
8. Under the flag, `git-gates.mjs` skips `commands.lint` and `commands.format`, so a push in a worktree session runs each configured command once. (AC-10)
9. Under the flag, `hook.mjs` saves no read credit on `PostToolUse`. Only main's copy grants credit. (AC-13)
10. Under the flag, `approve-guard.mjs` treats the `plan/approve.mjs` beside the parent's entry file as the approval script, in place of its own, when the parent's checkout shares the child's git common dir. A flag naming any other path still makes the copy a child, and it keeps its own script. (AC-8, AC-9)
11. `approve-guard.mjs` on `UserPromptSubmit` runs main's copy only and starts no child. Its token goes to the git dir of the payload's `cwd`, its reply names main's `approve.mjs`, and a prompt that is not an approval writes no token, whatever the worktree's copy holds. (AC-7, AC-8)
12. `approve-guard.mjs`'s execution arm accepts only main's `approve.mjs` for the one bare chat-approval command. Its `commit.mjs` pass accepts main's `commit.mjs`, and the `commit.mjs` at the same repo-relative path in the payload's checkout when that checkout shares main's git common dir. (AC-8, AC-9)
13. A worktree whose `approve-guard.mjs` predates this change denies the command a chat approval names, with deny text naming `node <rel> <artifact>`, and main re-emits that deny. This is the accepted cost the intent's Regression surface records, and a test pins it. (AC-15)
14. On `PreCompact`, `PostCompact`, and `SessionStart`, `hook.mjs` hands the event to the worktree's copy alone, when the checkout test finds one, and writes the child's stdout through. When the child cannot start, runs past its time, or exits non-zero, main's copy runs its own arm instead. (AC-11)
15. On `PostToolUse`, `hook.mjs` runs the worktree's copy before its own arm. It writes the child's announcement text when it has one, and main's own announcement otherwise. (AC-12)
16. The checkout test, the spawn, the deadline, the child flag, and the readers of a child's output live in `scripts/ai-skills/hooks/lib/worktree-union.mjs`, with a `.d.mts` sidecar. Every entry point above imports it. `approve-guard.mjs` no longer defines `findSessionCopy` or `runSessionCopy`, and no entry point keeps hand-off code of its own. (AC-16)
17. `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts` lists `lib/worktree-union.mjs`, and an `update.test.ts` case finds it in a consumer's `.claude/hooks/lib/` after `runUpdate`. (AC-16)
18. `.prism/architect/_toolkit/hook-runtime.md` and its install twin describe the union in place of the approve guard's Worktrees paragraph, with every claim checked against the source, and no doc still says the guard passes a worktree copy's output through. (AC-17)
19. Every existing hook test passes. The two approve-guard worktree cases named in the intent's Regression surface are rewritten in the other direction, and no other case is removed. (AC-18)
20. The runtime stays zero-dependency `.mjs`, and no registration in `.claude/settings.json`, `templates/install/.claude/settings.json`, or `templates/install/.codex/hooks.json` changes. (Proposed outcome)

## Design

<!-- How the change works: the approach, the data flow, and the shapes that cross a boundary. -->

### Host facts the design rests on

Each fact was read from the host's own documentation on 2026-12-01 (Central), and the cost figures were measured the same day.

- **Default timeout.** Claude Code's hooks reference (`https://code.claude.com/docs/en/hooks`, Common fields) gives a `command` hook a 600-second default, lowered to 30 seconds on `UserPromptSubmit`. The Claude Code changelog entry for 2.1.3 reads "Changed tool hook execution timeout from 60 seconds to 10 minutes", so builds before 2.1.3 used 60 seconds. Codex's hooks page (`https://developers.openai.com/codex/hooks`, which redirects to `https://learn.chatgpt.com/docs/hooks`) gives 600 seconds when `timeout` is omitted. This matches what `hook-runtime.md` already records under Git gates.
- **A timed-out `PreToolUse` hook.** Claude Code's reference, Timeouts: "On `PreToolUse`, a timed-out `command`, `http`, or `mcp_tool` hook doesn't block the tool call", unless `onFailure: "block"` is set, and the hook's output is discarded. It is the same non-blocking outcome as a hook that exits 1 without JSON. The page carries one exception, a Code Mode session in which Claude has already run code, where a timeout blocks the call. Codex's page: "A `PreToolUse` error, timeout, or malformed response can let the tool run." So a main copy killed at its registration's timeout loses its own deny too. That is why the child gets a deadline inside the registration's timeout, rather than whatever time is left before the host kills the whole hook.
- **Where Codex runs a hook command.** Codex's page: "Commands run with the session `cwd` as their working directory." It also recommends a git-root path over a relative one. So the consumer template's `node ".claude/hooks/<entry>.mjs"` runs the copy in the session's own checkout. In a Codex session working in a worktree, that copy is the branch's, its checkout test finds its own checkout, and no union forms. This is documentation-read and not probed. The intent's Codex Decision stands: no Codex change here, and the doc states the gap plainly.
- **Where Claude Code runs a hook command.** Claude Code's reference, Reference scripts by path, and its worktrees page say `${CLAUDE_PROJECT_DIR}` stays at the directory the session started in after Claude enters a worktree, and the payload's `cwd` follows Claude. For a worktree session started from the desktop app, `${CLAUDE_PROJECT_DIR}` points at the main checkout. Neither page says where it points for a CLI session started inside a worktree directory. The union needs the registration to resolve to the main checkout, so the doc names the documented cases and does not claim the undocumented one.
- **Parallel hooks.** Claude Code runs every hook that matches an event in parallel, so a worktree session's added time per call is the slowest child, not the sum.
- **Cost, measured on Linux with Node 24.22.3 and git 2.56.1.**

| Step | Median |
| --- | --- |
| Nearest-`.git` walk for `cwd` and for main's file, either session | under 0.03 ms |
| `findSessionCopy` today: two `git rev-parse` calls, on every call | 1.5 ms |
| Worktree session: the walk plus two `git rev-parse` calls | 1.5 ms |
| One child run: `brief-gate`, `secrets-gate`, `commit-gate` on `ls` | 18 ms |
| One child run: `approve-guard`, `git-gates`, `hook.mjs` `PreToolUse` on `ls` | 21 ms |
| One child run: `hook.mjs` `PostToolUse` on a `Read` | 25 ms |
| One child run: `commit-gate` on a real `git commit -- <path>` | 37 ms |

A main-checkout session gains about 0.03 ms per gated call, and saves the 1.5 ms the approve guard spends today. A worktree session gains the `git` calls and its slowest child, about 40 ms on a commit.

- **Killing a child.** `spawnSync` with `timeout` and the default `SIGTERM` never returned from a child that ignores `SIGTERM`. The run was still blocked when a 12-second wall clock killed it. With `killSignal: "SIGKILL"` it returned at the timeout. A grandchild holding the child's stdout open did not delay the return under either signal. Today's `runSessionCopy` sets no timeout at all, so a hung worktree guard holds the call until the host's own timeout. Windows was not measured.

### The module

`scripts/ai-skills/hooks/lib/worktree-union.mjs` owns the union, so the six entry points share one checkout test and one output reader.

- **Checkout test.** Walk up from `cwd` and from the directory of main's own file, stopping at the first `.git` entry, file or directory, and compare their native realpaths. Equal means the same checkout: stop. Otherwise run `git rev-parse --path-format=absolute --show-toplevel --git-common-dir` from each, and go on only when the toplevels differ and the common dirs match. A submodule's `.git` file ends there, because its common dir is not main's. The copy is the session toplevel joined to main's file's path relative to main's toplevel. It counts only when it exists and its native realpath differs from main's. This is the logic `findSessionCopy` and `findCheckout` hold today, lifted out, with the walk added in front. Paths compare through `realpathSync.native` so a Windows 8.3 short name still matches.
- **Spawning.** `spawnSync(process.execPath, [copy, ...argv])` with the payload as stdin, the parent's environment plus `PRISM_HOOK_UNION_PARENT=<realpath of main's file>`, `timeout` set to the time left before the deadline, and `killSignal: "SIGKILL"`. When no time is left, the child is skipped with the stderr line. The child's stderr is forwarded to main's stderr.
- **Reading a deny.** Parse the child's trimmed stdout as JSON, whatever its exit code, because Claude Code reads a hook's JSON fields under any exit but 2. A deny is an object whose `hookSpecificOutput.permissionDecision` is `"deny"` with a string `permissionDecisionReason`. That is the envelope `HARNESSES.claude.emitDeny` and `HARNESSES.codex.emitDeny` write. Any other parse is no deny. A child that timed out or failed to start is not read at all. An exit code of 2 without that envelope is not read as a deny, because no PRISM copy denies that way.
- **Reading an announcement.** On `PostToolUse`, the text is the string at `hookSpecificOutput.additionalContext`. Main re-wraps it through its own `spec.emitNag`.
- **Child flag.** One reader answers "am I a child" and "which approval script does my parent name". The approval script is accepted only when the parent's checkout and the child's share a git common dir. An environment variable reaches the child because a host passes its own environment to the hook process, and an agent's command never reaches it. Main sets the flag on every child, including on the three hand-off events. The commit gate's `KILL_SWITCHES` in `commit-gate/parse.mjs` gains `PRISM_HOOK_UNION_PARENT`, with the deny reason and remedy in `commit-gate/checks.mjs` reworded to fit, so a command that sets the flag is denied the way one that sets a kill switch is.

Each entry point keeps its own arms and changes only at the site where it writes output. It computes the string it would write, asks the module for the final output, and writes that. Every early exit in `main()` that runs before the arms, such as a kill switch, an unknown `--tool`, or unreadable stdin, still exits before any child, because the child would inherit the same condition. A child inherits `PRISM_HOOK_DISABLE` and `PRISM_HOOK_DENY_DISABLE`, so neither switch needs handling of its own.

### Deadlines

A deadline is measured from the parent's process start (`performance.now()`), and the child's `timeout` is whatever is left of it.

| Entry point | Smallest registration timeout | Child's deadline |
| --- | --- | --- |
| `secrets-gate.mjs`, `commit-gate.mjs`, `brief-gate.mjs` | 21 s, on both hosts | 18 s after start |
| `hook.mjs`, `approve-guard.mjs` on `PreToolUse` | none, so 600 s, or 60 s on Claude Code before 2.1.3 | 50 s after start |
| `git-gates.mjs` | none, so 600 s | 50 s after start, not counting the time main's push commands ran |

The 3-second margin under 21 seconds covers killing the child, writing output, and node's exit. A gate whose own work takes longer than 18 seconds, such as the commit gate with several slow `git` calls, runs no child, and stderr says so. 50 seconds keeps a hung child from getting the hook killed on a pre-2.1.3 Claude Code build, which would also drop main's deny. Waiting up to 600 seconds would stall every call in the session behind a branch bug for ten minutes. The git gates' push commands are excluded because main already budgets them at up to twice `pushVerificationTimeoutMs`, 240 seconds by default. With the 50 seconds added that is 290 seconds, inside 600. `hook-runtime.md` already warns that a budget of 300,000 ms or more can let the host kill the gate.

`PRISM_HOOK_UNION_DEADLINE_MS`, when it parses as a non-negative number, lowers every deadline to that many milliseconds and never raises one. It lets the AC-5 tests run a 120-second sleeper against each entry point without waiting 18 or 50 seconds. Lowering it can only cut a child short, which costs the branch's own verdict and never main's.

### Per event

- **`PreToolUse`, all six entry points.** Main's own arms run first, as Requirement 1 says. When main's output is not a deny, main runs the checkout test, then the child, and writes the child's deny or else its own output. This holds when main's output is the git gates' fail-open allow envelope, so a child's deny replaces that allow. Main's deny is final, which keeps one deny per cleanup hold: the hold and the umbrella speed bump save their state before they deny, and the retry finds it.
- **`UserPromptSubmit`, approve guard.** Main's copy only. The prompt arm writes the token through `findTokenPath(promptCwd)`, which already resolves to the worktree's git dir from a worktree `cwd`, and its reply names main's script through `approveCommandPath`.
- **`PostToolUse`, `hook.mjs`.** The child runs first, and main's own arm runs after it. Ordered the other way, main's arm would mark every doc it names as announced in the shared state file, the child would find nothing left to say, and the worktree's text would show only for docs main does not route. That would defeat Requirement 15. `PostToolUse` cannot deny, so the deny ordering of the intent's Run order Decision is not involved. Under the flag the child passes `credit: false` to every `resolveArchitectNag` call and still marks the docs it announces. When the child's text wins, a doc only main's arm named is marked announced and not shown. The write gate's deny still names it, so this costs an announcement and never a gate.
- **`PreCompact`, `PostCompact`, `SessionStart`, `hook.mjs`.** When the checkout test finds a copy, the child alone runs and its stdout is written through, as the approve guard's hand-off does today. A child that fails to start, times out, or exits non-zero falls back to main's own arm, so a broken branch copy still gets the compaction note and the git hooks installer. Main always exits 0, because a `PreCompact` exit of 2 blocks compaction.
- **`SubagentStart`, `brief-gate.mjs` on Codex.** No union. Codex cannot block there, and Codex runs the session checkout's copy anyway.

### What the flag switches off

- `git-gates.mjs` returns before `runPushGate` on a push segment. The cleanup hold still runs, and it finds the state main's hold saved.
- `hook.mjs` saves no read credit.
- `approve-guard.mjs` judges the chat-approval command against the parent's `approve.mjs` (Requirement 10). Its frontmatter and token arms are unchanged.
- Every entry point starts no child.

A copy from before this change ignores the flag. As a child it runs the push commands a second time, and its approve guard denies main's `approve.mjs`, which the intent records as the cost of an unmerged branch.

### Approve guard

`main()` drops the `findSessionCopy` branch. `APPROVE_SCRIPT` stays main's own outside the flag. Under the flag it becomes the parent's (Requirement 10), and `approveCommandPath` reads the same value, so a child's deny text names the parent's script. The `commit.mjs` pass in the execution arm compares the resolved script to main's `COMMIT_SCRIPT`, or to the `commit.mjs` at the same repo-relative path in the payload's checkout when that checkout shares main's git common dir, per the intent's commit-pass Decision. The rest of the pass, a single bare segment with no leading assignment, is unchanged. The tests that become wrong are the two named in Requirement 19. "prompt arm in an unrelated checkout holding a guard copy keeps this guard" stays as it is.

### `hook-runtime.md`

A new section, after the Brief gate section, describes the union for every entry point. It covers main first and the child only after main allows, the checkout test, the deadline table, the child flag and what it switches off, the fields a child's output can and cannot carry, the worktree-only events, `PostToolUse` order and credit, and the push commands running once. It also states the accepted limit that a deliberately written child can write shared state and the token, and that the union needs the registration to resolve to the main checkout. That last point names the documented Claude Code cases and the Codex gap from the host facts above. The approve guard's Worktrees paragraph shrinks to the guard's own rules, the prompt arm on main's copy, main's `approve.mjs`, and the two accepted `commit.mjs` copies, and it points to the new section. The Delivery path paragraph names `lib/worktree-union.mjs` beside the other `lib/` modules it lists. The install twin, `templates/install/.prism/architect/_toolkit/hook-runtime.md`, is curated, so it gets the same edits by hand, and `pnpm prism:build` rewrites the three platform copies.

### Stack cut

The intent's two parts map onto the requirements this way.

- **Part 1, the security fix.** The module with the checkout test, spawn, deadline, flag, and deny reader. `HOOK_RUNTIME_FILES` and its `update.test.ts` case. `approve-guard.mjs` on the module, with its tests. The approve guard paragraph of `hook-runtime.md` and its twin. The commit gate's flag entry, and a `docs/what-prism-writes.md` row for `lib/worktree-union.mjs`. Requirements 1 to 7, 10 to 13, 16, 17, 19, and 20 as they apply to the approve guard, and 18 for its paragraph.
- **Part 2, the other entry points.** `hook.mjs`, `git-gates.mjs`, `commit-gate.mjs`, `secrets-gate.mjs`, and `brief-gate.mjs` on the module, the announcement reader and hand-off path it adds, the new doc section, and the table-driven union tests. Requirements 1 to 9, 14, 15, and 18 to 20.

Part 1 has to carry the delivery entry, because a consumer guard that imports a module `prism update` never delivered fails at import, and a hook error leaves the call unguarded.

## Affected systems

<!--
One path pattern per line inside the text block, with no comments in the block.
The plan's auto-approval reads this block.
Patterns: ** crosses directories, * stays within one segment, and a **/ prefix does not match a file at the repo root.
-->

```text
scripts/ai-skills/hooks/lib/worktree-union.mjs
scripts/ai-skills/hooks/lib/worktree-union.d.mts
scripts/ai-skills/hooks/approve-guard.mjs
scripts/ai-skills/hooks/approve-guard.d.mts
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/hooks/hook.d.mts
scripts/ai-skills/hooks/git-gates.mjs
scripts/ai-skills/hooks/git-gates.d.mts
scripts/ai-skills/hooks/commit-gate.mjs
scripts/ai-skills/hooks/commit-gate.d.mts
scripts/ai-skills/hooks/commit-gate/parse.mjs
scripts/ai-skills/hooks/commit-gate/checks.mjs
scripts/ai-skills/hooks/secrets-gate.mjs
scripts/ai-skills/hooks/secrets-gate.d.mts
scripts/ai-skills/hooks/brief-gate.mjs
scripts/ai-skills/hooks/brief-gate.d.mts
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/approve-guard.test.ts
scripts/ai-skills/hook-worktree-union.test.ts
scripts/ai-skills/hook-gate.test.ts
scripts/ai-skills/git-gates.test.ts
scripts/ai-skills/commit-gate.test.ts
scripts/ai-skills/secrets-gate.test.ts
scripts/ai-skills/brief-gate.test.ts
.prism/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
docs/what-prism-writes.md
```
