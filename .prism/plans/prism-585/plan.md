---
title: Stop the approve guard and read gate from denying legitimate commands
ticket: PRISM-585
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-28
---

## Tasks

Three independent fixes, then one doc task and one build task. The approve guard (T2) shares no file with the write gate. The remedy spelling (T3) and the quoted-character proof (T4) both edit `hook.mjs` and `hook-gate.test.ts`, so T4 waits on T3.

Each fix task writes its failing cases first, per the `tdd` reference, and commits them with the fix. In the task lists below, "red" marks a case that fails before the fix and "control" one that already passes. The builder runs the new cases before touching source and reports which failed. Test names state the contract and carry no red or control tag, because a tag describes the session that wrote the test, not the behavior it pins.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-585/plan.md`):

Group 1: T1 (architect context `_toolkit/audit-workflow.md`, `_toolkit/plan-authoring.md`, `_toolkit/spec-editing.md`, `guides/writing-a-plan.md`).
Group 2: T3 (architect context `_toolkit/hook-runtime.md`, `_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
Every other task waits on one of these, so later groups print as tasks finish.

### T1: Replay the recorded approve-guard denies against the base guard

- files: .prism/plans/prism-585/plan.md
- proof: for t in 'PRISM-575 T10' 'PRISM-575 T11' 'PRISM-550' 'PRISM-572'; do grep -q "^- \*\*Replay: $t" .prism/plans/prism-585/plan.md || exit 1; done
- depends on: none

Find each command in `.prism/retros/prism-499/prism-575.md`, `prism-550.md`, `prism-572.md`, and the matching plan folders; feed it to the guard at this plan's base commit as a JSON payload on stdin with `--tool=claude`, and write one `**Replay: <ticket> <what>**` Decision per deny naming the arm: the top-level fallback when stderr carries `approve-guard hook: ... denying`, else the arm that fired, such as the nested catch in `namesApprove`.
Where the exact text was never recorded, rebuild its real shape (apostrophes and heredoc bodies, not an unbalanced top-level quote), say "reconstructed", and build the payload in a file; a deny that no longer reproduces, or that comes from an arm T2 leaves alone (such as the execution arm on a `bash -c` wrapper naming the script), is recorded as such, and if no recorded deny comes from either fallback T2 changes, report `needs-replan`.

### T2: Narrow the approve guard's unreadable fallbacks to the script-name shape

- files: scripts/ai-skills/approve-guard.test.ts, scripts/ai-skills/hooks/approve-guard.mjs
- proof: npx tsx --test scripts/ai-skills/approve-guard.test.ts && grep -n 'approve\.m\*' scripts/ai-skills/hooks/approve-guard.mjs
- proof fails on main: yes
- depends on: T1

Call the named predicate from both the top-level `catch` (only when `context.unreadable` is unset) and the `catch` in `namesApprove`, leaving `holdsTokenWord` alone; red: `echo "don't approve" >> mem.md` and the heredoc shapes T1's replay shows denying today allow (a shape that already allows on the base guard is a control, not red). Tests are appended only (AC-3), and the controls keep unreadable `approve.mjs`, `appr"o"ve.mjs`, `appr\ove.mjs`, `approve*`, a carriage-return command holding the word, `bash -c "node scripts/ai-skills/hooks/plan/approve.mjs x 'y"`, and `bash -c "node appr'ove.mjs x"` denied; `bash -c "node appr\"o\"ve.mjs 'y"` (allows on the base guard) is red and must deny, the one case that shows the nested catch's deny side.
Header: word the accepted false deny from what the replay shows fires (a `gh` comment quoting the script name already passes; a `bash -c` wrapper naming the script stays denied by the execution arm), and list the known miss as every glob past the dot (`approve.*`, `approve.m*`, `approve.[m]js`, `approve.{m,x}js`); `grep -n 'approve\.m\*'` is the proof's check for that line.

### T3: Spell every remedy `cat` absolute

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate-read-credit.test.ts, scripts/ai-skills/hook-gate.test.ts
- proof: npx tsx --test scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/hook-gate.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: assertions in both test files that the deny message spells a doc's `cat` relative to the payload `cwd` now expect the absolute `/`-joined path, because REQ-5 spells every remedy absolute.

Read-credit tests: red: AC-4 (deny text absolute, then `cd <nested worktree> && <remedy>` credits the session root and the retry passes), AC-5 (payload `cwd` at the main checkout, target under the worktree, deny text absolute), AC-6 (`commit.mjs` passes after the remedy); control: the old relative spelling from the nested worktree, and a worktree-relative `cat` before `commit.mjs`, still deny.
Drop `cwd` from `resolveDenyReason` too when nothing else reads it; if AC-6 still denies after the absolute spelling, report `needs-replan` so the session records a `proposed` AC adjustment instead of building around it.

### T4: Blank quoted separators before the read-only proof's class test

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate.test.ts
- proof: npx tsx --test scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/hook-gate-read-credit.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T3

Tests: red: `grep "a|b"` and one case each for `;&<>()` inside single and double quotes prove read-only and leave the scratch file unmodified; control: `"$X"`, a backtick in double quotes, an unquoted `| head`, `echo "'" > f "'"`, and `echo '"' > f '"'` still gate, because the scan treats the other quote character as literal inside a quoted region.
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

round 2: blocking 1
  - plan (blocking, major): `spec.md` still says the nested fallbacks in `namesApprove` stay unchanged (requirement 3, and Design's "Only the `catch` branch after `tokenize(command)`" and "That arm stays out of scope"), and intent AC-1/AC-3 say every deny on a command the tokenizer reads is unchanged, while T2 and the ruling change the nested arm; the person already ruled, so the fix is to record it in those spec lines and in AC-3's wording through `prism-spec`, not a new decision
  - T2 (non-blocking): the `[red]` `python3 - <<'EOF'` body line `# it's approve time` already allows on main (probed against the guard), so it is not red; only `echo "don't approve" >> mem.md` denies today, and T1's replay should supply the real PRISM-572 heredoc shapes
  - T1 (non-blocking): the PRISM-575 T10 proof `! grep -n "auto-approves or asks you" docs/workflow.md` allows as written, also inside `bash -c '...'`, so the arm that denied it is unknown and may be neither arm T2 narrows; T1/T2 name no branch for a replay that points elsewhere, so add one (T1 reports `needs-replan`)
  - T2/T3/T4 (non-blocking): `[red]` and `[control]` tags kept in test names after the fix describe the session, not the contract, against the Tests section of `code-standards.md` and the session-context leakage rule in `writing-voice.md`; keep the tags in the red run only

round 3: resolved 1
  - plan (resolved): `spec.md` requirements 2 and 3 and its Design now carry the nested-fallback ruling, so spec, T2, and the Decisions agree
  - T2 (non-blocking): no listed control reaches the deny side of the nested `catch` in `namesApprove`; every control matches `SCRIPT_WORD` on the raw word first, so a `catch { return false }` passes them all; add `bash -c "node appr\"o\"ve.mjs 'y"` (allows on the base guard, must deny after) as the nested-arm control
  - T4 (non-blocking): add controls with the other quote kind inside a quoted region, `echo "'" > f "'"` and `echo '"' > f '"'`, which must still gate, so the scan's quote state cannot drift from the shell's

## Decisions

- **The remedy is spelled absolute always.** The intent's open item defaults to absolute in every case, because it is the one spelling that credits the right root from any directory with no condition to get wrong; a conditional spelling lost because Problem 2's doc sits under the cwd's own root, so the condition never fires for the case it fixes. prism-architect verdict (2026-11-28): default holds, not intent-level. Hunter may still veto it.
- **The nested fallback in `namesApprove` uses the script-name predicate too.** The realistic mention-only denies, such as `echo "don't approve" >> mem.md` and heredoc bodies holding an apostrophe, fire in the `catch` in `namesApprove`, which re-tokenizes a quoted word the tokenizer already read and throws on the apostrophe, not in the top-level fallback; narrowing only the top-level one would leave the shapes this ticket exists for denied. A string that reaches a shell and spells the script name still denies after quote and backslash stripping. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". prism-architect verdict (2026-11-28): proceed with changes, intent-level; its earlier ruling to keep the nested fallback is withdrawn. Keeping the nested fallback lost because AC-2's mention-only commands would still deny.
- **The carriage-return check keeps the broad match.** `holdsCarriageReturn` still uses `APPROVE_UNREADABLE`, because a command holding `\r` may still tokenize and so falls under the readable-command rule; only the `catch` branch switches to the predicate, and only when `context.unreadable` is unset, so the token arm keeps `TOKEN_UNREADABLE`. prism-architect verdict (2026-11-28): default holds, not blocking.
- **Glob adjacency only, with a new known miss.** `approve` counts as the script name when a glob character sits directly beside it; a glob past the dot, such as `approve.m*`, now passes in an unreadable command, and the `approve-guard.mjs` header lists it as a known miss. Matching a glob anywhere in the word lost because it re-admits mention-only shapes such as a grep pattern. prism-architect verdict (2026-11-28): default holds, and the header line is in T2.
- **The absolute remedy can deadlock under an unusual repo path.** `SHELL_READ_SAFE_CHARACTERS` admits ASCII word characters only, so a repo whose absolute path holds `(`, `#`, `[`, or a non-ASCII letter yields a remedy `cat` that cannot earn credit, where the relative spelling sometimes worked. T5 documents it beside the existing deadlock gap in hook-runtime.md. A relative fallback when the absolute spelling fails the class lost because spec requirement 5 spells every doc absolute, and the conditional spelling is the shape the intent rejected.
- **Each failing test rides in its fix task.** The `prism-plan` skill asks for a bug's failing test as its own earlier task, but `bundles.mjs` adds an import edge from a test file to the source task it imports, so a red-test task over `hook-gate.test.ts` and its `hook.mjs` fix form a cycle. Each fix task writes its red cases first and shows them failing before the source edit, which keeps the test-first order inside one commit.
- **Replay: PRISM-575 T10 docs edit and its proof.** The recorded deny is the T10 builder's command, copied verbatim from its session transcript: a `python3 - <<'EOF'` edit of `docs/workflow.md` followed by the proof `! grep -n "auto-approves or asks you" docs/workflow.md`. Against the guard at `b766b53a` it still denies, and the arm is the direct word match in `namesApprove`, not either fallback: the heredoc body holds a `[` and the word `approve`, and a glob character plus `approve` anywhere in one word counts as naming the script, while `python3` is not read-only. The proof alone allows, also inside `bash -c '...'`, and the earlier python heredoc that wrote the proof into the PRISM-575 plan denies through the same glob test.
- **Replay: PRISM-575 T11 proof.** No deny of this proof is recorded, because verify respelled it with `appr*` globs before running it, so the replay uses the proof as the plan wrote it: `pnpm prism:check && git diff --quiet main -- <approve.mjs path> <approve-guard.mjs path>`. As a bare command it allows, because `git` is read-only and writes no file. Wrapped in `bash -c "..."` it denies through the execution arm, since `bash` is not read-only and the re-tokenized string names the script, which is an arm T2 leaves alone.
- **Replay: PRISM-550 inline review comment.** The recorded command, copied verbatim from the review agent's transcript, set three comment bodies as shell assignments (`B1='...'`, `B2='...'`, `B3='...'`) and then posted each with `gh api .../pulls/551/comments -f body="$B2"`. It denies at `b766b53a` through a readable arm: `B2='...'` is a segment with no command word, its text holds `` `node <approve.mjs> <path>` ``, and the script-name match fires because `<` sits before the name. Its quoting is balanced, so the tokenizer reads the command and neither fallback runs, and the `gh api` segments alone pass.
- **Replay: PRISM-572 heredoc edits.** Three recorded `python3 - <<'EOF'` edits, of `skill-routing.md`, `git-conventions.md`, and `workflow.md`, copied verbatim from the transcripts, all deny at `b766b53a` through the same direct glob test in `namesApprove`: each body holds a `[` from a Python list or index and an approval word such as "approved intent", and `python3` is not read-only. Every body tokenizes, so neither fallback runs. The memory append from the same run, a `printf '...**2026-11-28 queue:**...approved text...' >> <memory file>`, denies the same way through its `**`.

## Verification

## Review

## PR Readiness

Retro:
