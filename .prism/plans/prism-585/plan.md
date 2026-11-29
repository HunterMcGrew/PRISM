---
title: Stop the approve guard and read gate from denying legitimate commands
ticket: PRISM-585
stage: plan
status: draft
---

## Tasks

Three independent fixes, then one doc task and one build task. The approve guard (T2) shares no file with the write gate. The remedy spelling (T3) and the quoted-character proof (T4) both edit `hook.mjs` and `hook-gate.test.ts`, so T4 waits on T3.

Each fix task writes its failing cases first, per the `tdd` reference, and commits them with the fix. A case that fails before the fix carries `[red]` in its name and a control that already passes carries `[control]`, so the builder can show the red run with `--test-name-pattern` before touching source. The tags stay, so a later reader can find the cases this ticket added.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-585/plan.md`):

Group 1: T1 (architect context `_toolkit/audit-workflow.md`, `_toolkit/plan-authoring.md`, `_toolkit/spec-editing.md`, `guides/writing-a-plan.md`).
Group 2: T3 (architect context `_toolkit/hook-runtime.md`, `_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
Every other task waits on one of these, so later groups print as tasks finish.

### T1: Replay the recorded approve-guard denies against the base guard

- files: .prism/plans/prism-585/plan.md
- proof: for t in 'PRISM-575 T10' 'PRISM-575 T11' 'PRISM-550' 'PRISM-572'; do grep -q "^- \*\*Replay: $t" .prism/plans/prism-585/plan.md || exit 1; done
- depends on: none

Find each command in `.prism/retros/prism-499/prism-575.md`, `prism-550.md`, `prism-572.md`, and the matching plan folders; feed it to the guard at this plan's base commit as a JSON payload on stdin with `--tool=claude`, and write one `**Replay: <ticket> <what>**` Decision per deny naming the arm: the top-level fallback when stderr carries `approve-guard hook: ... denying`, else the arm that fired, such as the nested catch in `namesApprove`.
Where the exact text was never recorded, rebuild its real shape from the retro, apostrophes and heredoc bodies included rather than an unbalanced top-level quote, and say "reconstructed" in the line; build the payload in a file, because a command that holds the word trips the guard under test.

### T2: [HITL] Narrow the approve guard's unreadable fallback to the script-name shape

- files: scripts/ai-skills/approve-guard.test.ts, scripts/ai-skills/hooks/approve-guard.mjs
- proof: npx tsx --test scripts/ai-skills/approve-guard.test.ts && grep -n 'approve\.m\*' scripts/ai-skills/hooks/approve-guard.mjs
- proof fails on main: yes
- depends on: T1

Blocked on the open Decision about the nested `namesApprove` fallback; its ruling sets where the named predicate is called and which realistic shapes are `[red]` and which are labeled residue. Tests are appended only (AC-3), and `[control]` keeps unreadable `approve.mjs`, `appr"o"ve.mjs`, `appr\ove.mjs`, `approve*`, a carriage-return command holding the word, and `bash -c` strings naming the script denied.
Header: word the accepted false deny from what the replay shows fires (a `gh` comment quoting the script name already passes), and list the known miss as every glob past the dot (`approve.*`, `approve.m*`, `approve.[m]js`, `approve.{m,x}js`); `grep -n 'approve\.m\*'` is the proof's check for that line.

### T3: Spell every remedy `cat` absolute

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate-read-credit.test.ts, scripts/ai-skills/hook-gate.test.ts
- proof: npx tsx --test scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/hook-gate.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: assertions in both test files that the deny message spells a doc's `cat` relative to the payload `cwd` now expect the absolute `/`-joined path, because REQ-5 spells every remedy absolute.

Read-credit tests: `[red]` AC-4 (deny text absolute, then `cd <nested worktree> && <remedy>` credits the session root and the retry passes), AC-5 (payload `cwd` at the main checkout, target under the worktree, deny text absolute), AC-6 (`commit.mjs` passes after the remedy); `[control]` the old relative spelling from the nested worktree, and a worktree-relative `cat` before `commit.mjs`, still deny.
Drop `cwd` from `resolveDenyReason` too when nothing else reads it; if AC-6 still denies after the absolute spelling, report `needs-replan` so the session records a `proposed` AC adjustment instead of building around it.

### T4: Blank quoted separators before the read-only proof's class test

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate.test.ts
- proof: npx tsx --test scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/hook-gate-read-credit.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T3

Tests: `[red]` `grep "a|b"` and one case each for `;&<>()` inside single and double quotes prove read-only and leave the scratch file unmodified; `[control]` `"$X"`, a backtick in double quotes, and an unquoted `| head` still gate.
Only `checkShellProofSafe` changes (`checkShellReadSafe` keeps the raw class, unbalanced quotes go to the class test unchanged); update the JSDoc of `SHELL_READ_SAFE_CHARACTERS`, `checkShellProofSafe`, and the class-test sentence in `parseUnprovenShellPaths`.

### T5: Bring hook-runtime.md and its consumer copy in line with the code

- files: .prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: ! grep -n 'The spelling is relative when' .prism/architect/_toolkit/hook-runtime.md && ! grep -n 'denied when it contains `approve`' .prism/architect/_toolkit/hook-runtime.md && pnpm prism:crossref-lint
- depends on: T2, T3, T4

Source: the Approve guard section's fail-closed paragraph and accepted list, the Write gate section's spelling sentence and proof paragraph (quoted-character rule, `$` and backtick in double quotes still unsafe), and the deadlock gap, which gains a repo whose absolute path holds a character outside the read-safe class; walk each claim against the code per `architect-doc-verification.md`.
Consumer copy is consumer voice, edited by hand: only its Approve guard bullets "Shell it cannot read" and "Accident backstop, not a sandbox" change.

### T6: Regenerate the hook-runtime.md mirrors

- files: .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md
- proof: pnpm prism:build && pnpm prism:check
- depends on: T5

Commit only the listed paths `git status -s` shows changed, because `plan/commit.mjs` rejects an unchanged path; report any other changed path as `unlisted:`, and fix a failure in the task that owns the source file.

## Challenge

round 1: blocking 2
  - plan (blocking, major): the realistic mention-only denies come from the nested `namesApprove` fallback, not the top-level one the plan narrows; T2's cases only pass because they are made unreadable by an unbalanced top-level quote, and the plan has no branch for a replay that says so
  - T1 (blocking): the proof `grep -c '^- \*\*Replay: '` names no expected count, so one line passes it
  - T3 (non-blocking): the absolute spelling makes every ancestor directory part of the `cat`, so a repo under a path with `(`, `#`, `[` or a non-ASCII letter fails the read-safe class and the remedy deadlocks where the relative one worked
  - T2 (non-blocking): the accepted false deny is described as an unreadable command, but `gh ... --body "approve.mjs"` already passes and `post.mjs` is denied by a readable-command arm, so the header and doc text would diverge from the code
  - T2 (non-blocking): the header names `approve.m*` as the new known miss, but adjacency-only also passes `approve.*`, `approve.[m]js`, and `approve.{m,x}js` in an unreadable command

## Decisions

- **The remedy is spelled absolute always.** The intent's open item defaults to absolute in every case, because it is the one spelling that credits the right root from any directory with no condition to get wrong; a conditional spelling lost because Problem 2's doc sits under the cwd's own root, so the condition never fires for the case it fixes. prism-architect verdict (2026-11-28): default holds, not intent-level. Hunter may still veto it.
- **OPEN — TBD, needs Hunter input. Does the nested fallback in `namesApprove` switch to the script-name predicate?** Challenge round 1 showed, and the plan stage confirmed, that `echo "don't approve" >> mem.md` and heredoc bodies holding an apostrophe are denied by the `catch` in `namesApprove`, which re-tokenizes a quoted word the tokenizer already read, not by the top-level fallback the intent narrows. Switching it changes a verdict on a readable command, which the intent's outcome and AC-3 rule out in writing. prism-architect verdict (2026-11-28): proceed with changes, intent-level, blocks T2 and T5's approve-guard paragraph only, and recommends yes; its earlier ruling to keep the nested fallback is withdrawn. **Default path (used until resolved):** none for T2, which waits. On yes, the predicate is called from both catches, the `[red]` cases are readable shapes such as `echo "don't approve" >> mem.md` and a `python3 - <<'EOF'` body line `# it's approve time`, and intent.md, AC-3, and spec requirements 2 and 3 record the ruling in Hunter's words. On no, T2 ships the narrow fix, one realistic readable shape is a test labeled as accepted residue, and the PR body lists those shapes as not fixed.
- **The carriage-return check keeps the broad match.** `holdsCarriageReturn` still uses `APPROVE_UNREADABLE`, because a command holding `\r` may still tokenize and so falls under the readable-command rule; only the `catch` branch switches to the predicate, and only when `context.unreadable` is unset, so the token arm keeps `TOKEN_UNREADABLE`. prism-architect verdict (2026-11-28): default holds, not blocking.
- **Glob adjacency only, with a new known miss.** `approve` counts as the script name when a glob character sits directly beside it; a glob past the dot, such as `approve.m*`, now passes in an unreadable command, and the `approve-guard.mjs` header lists it as a known miss. Matching a glob anywhere in the word lost because it re-admits mention-only shapes such as a grep pattern. prism-architect verdict (2026-11-28): default holds, and the header line is in T2.
- **The absolute remedy can deadlock under an unusual repo path.** `SHELL_READ_SAFE_CHARACTERS` admits ASCII word characters only, so a repo whose absolute path holds `(`, `#`, `[`, or a non-ASCII letter yields a remedy `cat` that cannot earn credit, where the relative spelling sometimes worked. T5 documents it beside the existing deadlock gap in hook-runtime.md. A relative fallback when the absolute spelling fails the class lost because spec requirement 5 spells every doc absolute, and the conditional spelling is the shape the intent rejected.
- **Each failing test rides in its fix task.** The `prism-plan` skill asks for a bug's failing test as its own earlier task, but `bundles.mjs` adds an import edge from a test file to the source task it imports, so a red-test task over `hook-gate.test.ts` and its `hook.mjs` fix form a cycle. Each fix task writes its `[red]` cases first and shows them failing before the source edit, which keeps the test-first order inside one commit.

## Verification

## Review

## PR Readiness

Retro:
