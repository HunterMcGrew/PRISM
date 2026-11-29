---
title: Stop the approve guard and read gate from denying legitimate commands
ticket: PRISM-585
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-28
---

> Closed: 2026-11-29

## Tasks

Three independent fixes, then one doc task and one build task. The approve guard (T2) shares no file with the write gate. The remedy spelling (T3) and the quoted-character proof (T4) both edit `hook.mjs` and `hook-gate.test.ts`, so T4 waits on T3.

Each fix task writes its failing cases first, per the `tdd` reference, and commits them with the fix. In the task lists below, "red" marks a case that fails before the fix and "control" one that already passes. The builder runs the new cases before touching source and reports which failed. Test names state the contract and carry no red or control tag, because a tag describes the session that wrote the test, not the behavior it pins.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-585/plan.md`):

Group 1: T2 (architect context `_toolkit/hook-runtime.md`, `_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
T1, T3, and T4 are done; T5 waits on T2 and T6 on T5, so later groups print as tasks finish.

### T1: Replay the recorded approve-guard denies against the base guard

- files: .prism/plans/prism-585/plan.md
- proof: for t in 'PRISM-575 T10' 'PRISM-575 T11' 'PRISM-550' 'PRISM-572'; do grep -q "^- \*\*Replay: $t" .prism/plans/prism-585/plan.md || exit 1; done
- depends on: none

Find each command in `.prism/retros/prism-499/prism-575.md`, `prism-550.md`, `prism-572.md`, and the matching plan folders; feed it to the guard at this plan's base commit as a JSON payload on stdin with `--tool=claude`, and write one `**Replay: <ticket> <what>**` Decision per deny naming the arm: the top-level fallback when stderr carries `approve-guard hook: ... denying`, else the arm that fired, such as the nested catch in `namesApprove`.
Where the exact text was never recorded, rebuild its real shape (apostrophes and heredoc bodies, not an unbalanced top-level quote), say "reconstructed", and build the payload in a file; a deny that no longer reproduces, or that comes from an arm T2 leaves alone (such as the execution arm on a `bash -c` wrapper naming the script), is recorded as such, and if no recorded deny comes from either fallback T2 changes, report `needs-replan`.

### T2: Name the script by the same-piece rule in every approve-guard glob and fallback check

- files: scripts/ai-skills/approve-guard.test.ts, scripts/ai-skills/hooks/approve-guard.mjs
- proof: npx tsx --test scripts/ai-skills/approve-guard.test.ts && grep -n 'body=@' scripts/ai-skills/hooks/approve-guard.mjs && ! grep -n 'contains `approve`, and allowed otherwise' scripts/ai-skills/hooks/approve-guard.mjs
- proof fails on main: yes
- depends on: T1
- amended: scripts/ai-skills/hooks/approve-guard.mjs: T1 returned needs-replan, because the recorded denies fire in the depth-0 glob test and the nested catch in `namesApprove`, never the top-level fallback, and Hunter ruled the same-piece rule replaces all three checks.
- amended: scripts/ai-skills/approve-guard.test.ts: the red cases are now the seven replay commands, and glob adjacency gave way to the same-piece rule because adjacency let `approve.m*s x` and `approve.mj? x` through.

One named predicate (a word names the script when `SCRIPT_WORD` matches, or one whitespace-free piece holds both a `GLOB_CHARS` character and `approve`) runs at every depth of `namesApprove`, in its nested catch, and in the top-level fallback after stripping `"`, `'`, and `\`; red: the seven replay commands (572 heredocs 1 to 3, the 575 T10 builder edit and plan edit, the 572 memory append, `echo "don't approve" >> mem.md`), each pasted into the test as literal text, because the scratchpad payloads are not durable; also red, `bash -c "node appr\"o\"ve.mjs 'y"` (allows on the base guard, must deny), the only case that fails if the nested catch returns false. Controls: existing `approve.m*s` and `approve.mj?` tests untouched, add `node .../approve.[m]js x`, and keep the PRISM-550 assignment, `bash -c`, quote, and backslash cases denying.
Header: rewrite the word rule (lines 57 to 60), the unreadable-command sentence (line 98 to 99), and "it denies when the command holds `approve`" (lines 131 to 133), keeping the carriage-return sentence, which stays broad; list the 550 assignment (workaround `gh api ... -F body=@file`), plus spec requirement 4's unreadable comment only if a test shows it still denies, under accepted false denies; list interpreter code building the path across whitespace, and `$X` or `$A` spliced into the name in an unreadable command, under names built at run time.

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
- amended: .prism/architect/_toolkit/hook-runtime.md: the Approve guard text describes the same-piece rule at all three checks, not a fallback-only narrowing.

Source: the Approve guard section's fail-closed paragraph (the same-piece rule, readable and unreadable alike) and accepted list (the PRISM-550 assignment), the Write gate section's spelling sentence and proof paragraph (quoted-character rule, `$` and backtick in double quotes still unsafe), and the deadlock gap, which gains a repo whose absolute path holds a character outside the read-safe class; walk each claim against the code per `architect-doc-verification.md`.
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

round 4: clean
  - T2 (non-blocking): the round 3 nested-arm control is still not in the task; with the nested `catch` set to `return false`, all 530 existing guard tests and every listed control still pass, so add `bash -c "node appr\"o\"ve.mjs 'y"` (allows on the base guard, must deny after) to T2's controls; it is also a readable-command deny the adjusted AC-3 wording ("unchanged except those the same-piece rule narrows") does not cover, though Hunter's ruling does
  - T2 (non-blocking): the header has no `approve.m*` known miss to drop (lines 138 to 147 list `plan/a*` and `appr?ve.mjs`), so the proof's `! grep -n 'approve\.m\*'` already passes on main; name the header lines that do change: the word rule at lines 57 to 60 (a glob character and `approve` anywhere in a word) and the two fail-closed sentences at lines 97 to 99 and 131 to 133 ("denied when it contains `approve`")
  - T2 (non-blocking): spec requirement 4 names an unreadable `gh` or `post.mjs` comment as the new accepted false deny, but T2 lists only the PRISM-550 assignment, a readable-command deny; list both or amend the spec line, so the builder and the spec agree

round 5: clean
  - T2 (non-blocking): the same-piece rule still denies a mention whose one piece holds both a glob character and `approve`, such as a python heredoc line `print('**approve** the plan')` (denies on the base guard, probed); list that shape under the header's accepted false denies, so the doc does not promise that every mention passes

## Decisions

- **The remedy is spelled absolute always.** The intent's open item defaults to absolute in every case, because it is the one spelling that credits the right root from any directory with no condition to get wrong; a conditional spelling lost because Problem 2's doc sits under the cwd's own root, so the condition never fires for the case it fixes. prism-architect verdict (2026-11-28): default holds, not intent-level. Hunter may still veto it.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Write gate section, in the repo-root paragraph: the deny message spells each `cat` as an absolute path)
- **The nested fallback in `namesApprove` uses the script-name predicate too.** The realistic mention-only denies, such as `echo "don't approve" >> mem.md` and heredoc bodies holding an apostrophe, fire in the `catch` in `namesApprove`, which re-tokenizes a quoted word the tokenizer already read and throws on the apostrophe, not in the top-level fallback; narrowing only the top-level one would leave the shapes this ticket exists for denied. A string that reaches a shell and spells the script name still denies after quote and backslash stripping. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". prism-architect verdict (2026-11-28): proceed with changes, intent-level; its earlier ruling to keep the nested fallback is withdrawn. Keeping the nested fallback lost because AC-2's mention-only commands would still deny. The predicate it uses is the same-piece rule in the Decision below.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Approve guard section: the nested check applies the same rule when a re-tokenized word throws)
- **The carriage-return check keeps the broad match.** `holdsCarriageReturn` still uses `APPROVE_UNREADABLE`, because a command holding `\r` may still tokenize and so falls under the readable-command rule; only the `catch` branch switches to the predicate, and only when `context.unreadable` is unset, so the token arm keeps `TOKEN_UNREADABLE`. prism-architect verdict (2026-11-28): default holds, not blocking.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Approve guard section: a command holding a carriage return is still denied when it holds `approve` anywhere)
- **One same-piece rule for every glob and fallback check.** A word names the script when `SCRIPT_WORD` matches it or one whitespace-free piece holds both a glob character and `approve`, at every depth of `namesApprove`, in its nested catch, and in the top-level fallback. The replays showed the mention-only denies come from the depth-0 glob test, which counts a `[` and `approve` anywhere in one heredoc word. Glob adjacency, the earlier choice, lost because on a readable command it is a bypass: `approve.m*s x` and `approve.mj? x`, both pinned by existing tests, would pass. Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)". prism-architect recommended it and ran all existing guard tests green with it. The `approve.m*` known miss is gone, and interpreter code that builds the path across whitespace joins the names-built-at-run-time misses. A mention whose one piece holds both a glob character and the word, such as `print('**approve** the plan')`, stays denied, so the header's accepted false denies list it and the docs don't promise that every mention passes.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Approve guard section: the same-piece rule paragraph and the accepted false denies paragraph). The sentence above that the `approve.m*` known miss is gone is wrong as written, because the base header listed no such miss (challenge round 4 found it, and `git show origin/main:scripts/ai-skills/hooks/approve-guard.mjs` shows no match); the promoted text does not repeat it.
- **The absolute remedy can deadlock under an unusual repo path.** `SHELL_READ_SAFE_CHARACTERS` admits ASCII word characters only, so a repo whose absolute path holds `(`, `#`, `[`, or a non-ASCII letter yields a remedy `cat` that cannot earn credit, where the relative spelling sometimes worked. T5 documents it beside the existing deadlock gap in hook-runtime.md. A relative fallback when the absolute spelling fails the class lost because spec requirement 5 spells every doc absolute, and the conditional spelling is the shape the intent rejected.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Write gate section, the deadlock gap: the absolute spelling widens it to every directory above the repo)
- **Each failing test rides in its fix task.** The `prism-plan` skill asks for a bug's failing test as its own earlier task, but `bundles.mjs` adds an import edge from a test file to the source task it imports, so a red-test task over `hook-gate.test.ts` and its `hook.mjs` fix form a cycle. Each fix task writes its red cases first and shows them failing before the source edit, which keeps the test-first order inside one commit.
  - → no promotion needed (the import-edge cycle is already described in plan-chain-scripts.md under Bundle check, and the red-first order is the tdd reference's)
- **Replay: PRISM-575 T10 docs edit and its proof.** The recorded deny is the T10 builder's command, copied verbatim from its session transcript: a `python3 - <<'EOF'` edit of `docs/workflow.md` followed by the proof `! grep -n "auto-approves or asks you" docs/workflow.md`. Against the guard at `b766b53a` it still denies through two arms in `namesApprove`, each enough on its own and neither the top-level fallback: the depth-0 glob test (the body holds a `[` and the word `approve`, and a glob character plus `approve` anywhere in one word counts as naming the script) and the nested catch, which re-tokenizes the body and returns `/approve/i` when that throws; `python3` is not read-only. The proof alone allows, also inside `bash -c '...'`, and the earlier python heredoc that wrote the proof into the PRISM-575 plan denies through the same two arms.
  - → no promotion needed (a replay record; the behavior it traced lives in the approve-guard.mjs header and the promoted same-piece rule)
- **Replay: PRISM-575 T11 proof.** No deny of this proof is recorded, because verify respelled it with `appr*` globs before running it, so the replay uses the proof as the plan wrote it: `pnpm prism:check && git diff --quiet main -- <approve.mjs path> <approve-guard.mjs path>`. As a bare command it allows, because `git` is read-only and writes no file. Wrapped in `bash -c "..."` it denies through the execution arm, since `bash` is not read-only and the re-tokenized string names the script, which is an arm T2 leaves alone.
  - → no promotion needed (a replay record; the execution arm on a `bash -c` wrapper is unchanged and already documented)
- **Replay: PRISM-550 inline review comment.** The recorded command, copied verbatim from the review agent's transcript, set three comment bodies as shell assignments (`B1='...'`, `B2='...'`, `B3='...'`) and then posted each with `gh api .../pulls/551/comments -f body="$B2"`. It denies at `b766b53a` through a readable arm: `B2='...'` is a segment with no command word, its text holds `` `node <approve.mjs> <path>` ``, and the literal script-name match fires because `<` sits before the name. It stays denied after the fix, as an accepted false deny. Its quoting is balanced, so the tokenizer reads the command and neither fallback runs, and the `gh api` segments alone pass.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (the Approve guard section, accepted false denies: a shell assignment whose value names the script, with the `-F body=@file` workaround)
- **Replay: PRISM-572 heredoc edits.** Three recorded `python3 - <<'EOF'` edits, of `skill-routing.md`, `git-conventions.md`, and `workflow.md`, copied verbatim from the transcripts, all deny at `b766b53a` through the same two arms in `namesApprove`, each enough on its own: the depth-0 glob test (each body holds a `[` from a Python list or index and an approval word such as "approved intent") and the nested catch; `python3` is not read-only, and the top-level tokenize reads every command, so the top-level fallback never runs. The memory append from the same run, a `printf '...**2026-11-28 queue:**...approved text...' >> <memory file>`, denies through the depth-0 glob test alone, on its `**`.
  - → no promotion needed (a replay record; the same-piece rule it motivated is promoted under its own Decision)

## Verification

verdict: done
base: 68dfd3cb
head: 6b066a0a

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify/check-types.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify/test.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify/crossref-lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify/build.log |
| spec | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify/check.log |

### Failures

- none

## Review

- review round 1 at 2cc7777f: clean
- review round 2 at 28ef40a0: clean

## PR Readiness

Retro: .prism/retros/per-pr/prism-585.md
