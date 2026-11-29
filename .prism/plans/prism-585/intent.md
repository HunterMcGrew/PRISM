---
title: Stop the approve guard and read gate from denying legitimate commands
ticket: PRISM-585
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-28
approved_via: chat
size: standard
---

## Problem

Two hooks deny legitimate work, and the write gate's read-only proof denies a third shape. The first two were logged repeatedly during the PRISM-499 children (`.prism/retros/prism-499/2026-11-28-prism-499.md`). Issue #585 tracks them.

1. **Approve guard, unreadable fallback.** A shell command the tokenizer can't read is denied when it contains the word `approve` anywhere (`APPROVE_UNREADABLE` in `scripts/ai-skills/hooks/approve-guard.mjs`). That catches python heredocs, grep proofs, and memory appends that only mention the word. PRISM-575's T10 proof couldn't run as written. Root cause: `suspected` until the replay. The fallback regex is the likely arm, but the recorded denies have not been replayed against today's guard, so another arm may have fired on some of them.
2. **Read gate remedy spelling.** The deny message spells each doc relative to the payload's `cwd` when the doc's root sits at or below it (`spellDocPrefixFrom` in `scripts/ai-skills/hooks/hook.mjs`). When the deny names a doc under the session root and the agent runs the remedy as `cd <nested worktree> && cat <relative>`, the operand resolves inside the worktree and credits the worktree's root, so the gate keeps denying. Root cause: `verified` by reading `spellDocPrefixFrom` and the credit rule in the Write gate section of `.prism/architect/_toolkit/hook-runtime.md`, which resolves a `cat` operand inside the directory a literal `cd` moved to. Two related shapes ride on the same spelling: a worktree subagent whose payload `cwd` is the main checkout (F37), and `commit.mjs` staying denied after the docs were read inside the worktree (F40).
3. **Read-only proof rejects quoted metacharacters (F34).** `checkShellProofSafe` in `hook.mjs` tests the raw command against `SHELL_READ_SAFE_CHARACTERS`, which has no `|`, `&`, `<`, `>`, `(`, or `)`. So `grep "a|b" <routed path>` loses the proof and is gated as a write, though the `|` sits inside quotes and splits nothing. Root cause: `verified` by reading `checkShellProofSafe` and the class.

Each costs the agent a retry or a reworded command, and the approve-guard case blocked a planned proof outright. All three ship before the 1.0.0 npm publish.

## Proposed outcome

- **Approve guard.** In a command the tokenizer can't read, the guard strips quote and backslash characters and denies only on the script-name shape: `approve.mjs`, or the word `approve` next to a glob character. A command that only mentions the word passes. Every deny on a command the tokenizer can read stays exactly as it is. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)".
- **Accepted false deny.** A command that is not read-only and names `approve.mjs` itself still denies, such as a `gh` or `post.mjs` comment that quotes the script name. Hunter ruled on 2026-11-28 that the narrow fix is enough. The header's accepted-false-denies list in `approve-guard.mjs` names it.
- **Read gate remedy.** The deny message spells every doc as an absolute path, so the `cat` credits the doc's own root from whatever directory the remedy runs in, including after a `cd` into a nested worktree.
- **Read-only proof.** Before the class test, `checkShellProofSafe` blanks `|`, `;`, `&`, `<`, `>`, `(`, and `)` inside quotes. Inside double quotes, `$` and backtick stay unsafe, because the shell expands them there. An unquoted `| head` still denies.
- `.prism/architect/_toolkit/hook-runtime.md` matches all three changes: the Approve guard section's fail-closed paragraph and accepted list, the Write gate section's spelling sentence, and its proof paragraph, which gains the quoted-character rule as a widened exemption.

## Approach

Chosen: Replay the recorded denies first and record which arm fired, then narrow only the unreadable fallback to the script-name shape. Spell every remedy `cat` absolute. Blank quoted separators before the proof's class test, with tests for each of the three, plus the F37 and F40 shapes.
Rejected: Spelling the doc absolute only "when the gated doc sits under a root other than the cwd's", as the issue words it. It lost because Problem 2's doc sits under the cwd's own root, so that condition never fires for the case it was meant to fix. Widening the approve guard to judge unreadable commands by segment was also rejected: the parser is frozen per the Approve guard section of hook-runtime.md, and Hunter ruled the narrow fix enough.
Unknown: Which guard arm fired on each recorded deny (PRISM-575 T10 and T11, the PRISM-550 inline comment, the PRISM-572 heredocs); the replay answers it, and a deny from a readable-command arm stays out of scope. Whether the absolute spelling alone clears F40's `commit.mjs` deny is unchecked (see Open questions). Whether `walkCommand` keeps a quoted `|` inside one word after the class test passes was read from the code, not run.

**OPEN — TBD, needs Hunter input.** The remedy is spelled with absolute paths always, not only when the doc's root differs from the cwd's (architect default, recorded for Hunter's veto). The cost is longer deny text in the common case where the relative spelling worked. **Default path (used until resolved):** absolute always, because it is the one spelling that credits the right root from any directory and needs no condition to get wrong.

## Regression surface

- **Approve guard.** `scripts/ai-skills/approve-guard.test.ts` holds the readable-command arms. Narrowing the unreadable fallback must not change any of them, and a command the tokenizer can't read that names `approve.mjs`, spelled through quotes or backslashes, must still deny.
- **Write gate deny text.** Tests in `scripts/ai-skills/hook-gate.test.ts` and `scripts/ai-skills/hook-gate-read-credit.test.ts` that assert the relative spelling will change. Removing an asserted line from a test file needs a task carrying `behavior change:`, per the commit gate's weakened-tests check in the Commit gate section of hook-runtime.md.
- **Read-only proof.** Widening `checkShellProofSafe` is a security exemption. `hook-gate.test.ts` runs every listed read-only command against a scratch file; a quoted `>` or `|` must not let a write through, and an unquoted one must still gate.
- **Read credit.** `checkShellReadSafe`, the credit channel's own class test, is not changed, so a quoted metacharacter earns no new credit.
- **Docs and mirrors.** hook-runtime.md is routed agent context, so a claim that diverges from the code is Major per `.prism/rules/architect-doc-verification.md`. `pnpm prism:build`'s drift check catches a stale generated copy under `templates/install/`.

## Security surface

The change narrows two accident backstops and widens one exemption, and adds no input source, auth, secret, or endpoint.

- **Approve guard.** A command the tokenizer can't read that holds `approve` but not the script-name shape now passes where it denied. Stripping quotes and backslashes first keeps `appr"o"ve.mjs` and `appr\ove.mjs` denied. A name built at run time was already a known miss, so this adds no new miss beyond the mention-only shapes the fix intends to pass. The guard is a backstop, and the person reading the commit that carries `approved_by` stays the real control.
- **Write gate proof.** A quoted `|;&<>()` no longer breaks the proof. The segment head and flag checks still decide, so a quoted script handed to a command off the read-only list, such as `bash -c "a|b"`, still fails the proof. `$` and backtick inside double quotes still fail the class test, so a command substitution can't hide a write.

## Design

not needed — no UI. The change is two hook scripts, their tests, and one architect doc.

## Acceptance criteria

- [ ] **AC-1** Given each recorded deny (PRISM-575 T10 and T11, the PRISM-550 inline comment, the PRISM-572 heredocs), When it is replayed against the guard as it stands before the fix, Then `plan.md` records which arm fired for each, and the fix touches only the arm the replays name as the unreadable fallback. Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)". (REQ-1)
  - Evidence (human): read `plan.md`'s `## Decisions` → one line per recorded deny naming the arm that fired · UNMET looks like: a recorded deny with no arm named, or a readable-command arm changed in the diff.
- [ ] **AC-2** Given a command the tokenizer can't read that mentions `approve` only as a word, such as a python heredoc or a grep proof, When the approve guard judges it, Then it passes; and given one that names `approve.mjs`, spelled plainly, through quotes (`appr"o"ve.mjs`), or through a backslash, or that puts `approve` next to a glob character (`approve*`), Then it still denies. (REQ-1)
  - Evidence (machine): `pnpm prism:test` with new cases in `scripts/ai-skills/approve-guard.test.ts` → the mention-only cases allow, and each script-name control denies · UNMET looks like: a mention-only case denies, or any control allows.
- [ ] **AC-3** Every deny the guard issues on a command the tokenizer can read is unchanged, and the accepted false deny is listed. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)". (REQ-1)
  - Evidence (machine): `git diff origin/main -- scripts/ai-skills/approve-guard.test.ts` shows no removed lines, `pnpm prism:test` passes, and the accepted-false-denies paragraph in the `approve-guard.mjs` header names a non-read-only command that names approve.mjs · UNMET looks like: an existing case removed or changed, a failing test, or the header silent on the new accepted deny.
- [ ] **AC-4** Given a write-gate deny that names a doc under the session root, When the agent runs the remedy as `cd <nested worktree> && <remedy cat>`, Then the doc is credited to the session root and the retried call passes. (REQ-2)
  - Evidence (machine): a new case in `scripts/ai-skills/hook-gate-read-credit.test.ts` → the deny text spells the doc absolute, and after the remedy the retry passes; a positive control running today's relative spelling from the nested worktree still denies · UNMET looks like: the deny spells the doc relative, the retry still denies, or the control passes (meaning the test never reproduced the bug).
- [ ] **AC-5** Given a subagent working in a nested worktree whose payload `cwd` is the main checkout (F37), When it is denied and runs the remedy the message names, Then the retried call passes. (REQ-2)
  - Evidence (machine): a new case in `hook-gate-read-credit.test.ts` with the payload `cwd` at the main checkout and the target under the worktree → after the remedy the retry passes · UNMET looks like: the retry still denies.
- [ ] **AC-6** Given a session that read the routed docs inside a nested worktree through the remedy the deny named (F40), When it runs `node <rel>/plan/commit.mjs "<subject>" <paths>`, Then the write gate passes the commit. (REQ-2)
  - Evidence (machine): a new case in `hook-gate-read-credit.test.ts` → the `commit.mjs` command passes after the remedy; a control that reads the docs only through a worktree-relative `cat` still denies · UNMET looks like: the commit still denies after the remedy, or the control passes. If the absolute spelling can't clear it, the plan records a `proposed` AC adjustment instead of building around it.
- [ ] **AC-7** Given a read-only command whose quoted argument holds `|`, `;`, `&`, `<`, `>`, `(`, or `)`, such as `grep "a|b" <routed path>`, When the write gate judges it, Then it passes as proven read-only; and given `$` or a backtick inside double quotes, or an unquoted `| head`, Then the routed path is still gated. (REQ-3)
  - Evidence (machine): new cases in `scripts/ai-skills/hook-gate.test.ts` → the quoted cases allow and leave the scratch file unmodified, and the `"$X"`, backtick, and `| head` controls deny · UNMET looks like: a quoted case denies, a control allows, or any case changes the scratch file.
- [ ] **AC-8** hook-runtime.md matches the code: the Approve guard section describes the script-name fallback and lists the accepted false deny, and the Write gate section says the remedy is spelled absolute and that quoted separators no longer break the proof, with `$` and backtick inside double quotes still unsafe. (REQ-1, REQ-2, REQ-3)
  - Evidence (human): read both sections against `approve-guard.mjs`, `spellDocPrefixFrom`, and `checkShellProofSafe` → each claim matches the code · UNMET looks like: the doc still says the spelling is relative when the root is at or below the cwd, still says any `approve` in an unreadable command denies, or omits the quoted-character rule.
- [ ] **AC-9** The full check passes. (REQ-1, REQ-2, REQ-3)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: any step fails.

### AC Adjustment: AC-1, the fix follows the arms the replays named
- **Original:** the fix touches only the arm the replays name as the unreadable fallback.
- **Proposed:** the fix changes the arms the replays named, the glob test and the nested catch in `namesApprove`, plus the top-level fallback, all to the same-piece rule.
- **Reason:** Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)".
- **Status:** `accepted`

### AC Adjustment: AC-3, readable denies the same-piece rule narrows
- **Original:** Every deny the guard issues on a command the tokenizer can read is unchanged, and the accepted false deny is listed.
- **Proposed:** Every deny the guard issues on a command the tokenizer can read is unchanged except those the same-piece rule narrows, and the accepted false deny is listed.
- **Reason:** Hunter's ruling on 2026-11-28, to "Should #585 make that change?": "Yes, use it everywhere (Recommended)".
- **Status:** `accepted`

## Open questions

none — F40 is covered by AC-6's fallback: if the absolute spelling does not clear the `commit.mjs` deny, the build records a `proposed` AC adjustment and the question goes to Hunter, without blocking the spec.

<!--
Size: standard. Against the size.mjs limits the diff fits one area (scripts/ai-skills), adds no new product file, and touches no stop path, but the added product lines are estimated at 80 to 130: three separate fixes in hook.mjs and approve-guard.mjs, each with the JSDoc and header updates those files carry. That sits at or over the 100-line limit, and a small branch that crosses it is denied mid-build by the commit gate. The proof widening is a security exemption, which also earns the plan stage's challenge rounds.

Out of scope, named so the spec stage doesn't absorb them:
- F32 and F33: MultiEdit and PowerShell leaks, and Codex argv leaks.
- D47: the gate's runtime root.
- F47: the closed-plan weakened-test deny.
- F41 and F42.
REQ-1 is the approve-guard scope in issue #585, REQ-2 its read-gate scope plus F37 and F40, REQ-3 is F34, folded in by Hunter and prism-architect on 2026-11-28.
-->
