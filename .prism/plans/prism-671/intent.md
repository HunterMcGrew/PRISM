---
title: Write gate names the architect docs in the target path's worktree
ticket: PRISM-671
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: small
---

## Problem

When an agent's shell moves into another worktree and writes there, the write gate's deny can name the architect-doc copies under the session's own checkout instead of the worktree that holds the target path. The agent reads those copies, retries, and is denied again for the target worktree's copies, so it reads every routed doc twice. When the two copies differ, as the main checkout's `hook-runtime.md` differs from `origin/main`, the first read also loads text that does not govern the file being written.

Seen on 2026-12-06: agents writing in the `prism-641` and `prism-658` worktrees were told to read copies under `.claude/worktrees/epic-prism-650` and the main checkout. Reproduced the same day from a session whose directory was the `prism-641` worktree:

- `cd <prism-670 worktree> && grep ... .prism/spec/adrs/_toolkit/README.md | head ...` was denied naming `prism-641`'s copy of `writing-an-adr.md`.
- A `Write` to an absolute path in the `prism-670` worktree was denied naming `prism-670`'s copies, correctly.
- `cd <prism-671 worktree> && grep ... scripts/ai-skills/hooks/hook.mjs` was denied naming only `prism-671`'s copy of a doc whose `prism-641` copy had been read and differs.

Root cause, suspected (from the source, not yet a running repro): `resolveShellCandidatePaths` in `scripts/ai-skills/hooks/hook.mjs` reads a shell command twice. It resolves every unproven path token against the payload's `cwd`, and it adds a second reading that resolves the arguments after a literal `cd` against the directory that `cd` moved to (`readArgumentsAfterCd`). A token written relative to the target worktree therefore also lands in the session's checkout. When that twin path is routed there and its docs are unread, `resolveDenyReason` reports it first, so the deny names the session checkout's docs. The `cwd` reading is kept on purpose, as a backstop for a command the walk splits wrongly (the JSDoc above `resolveArgumentsAfterCd`). The `Write` and `Edit` arms take one absolute path, which is why they name the right copies.

## Proposed outcome

A write the shell makes after a literal `cd <worktree> &&` gets a deny naming only that worktree's copies of the routed docs, and one read of each named doc clears it. The session's own checkout's docs are named only when the write can actually land there.

The gate still over-denies rather than under-denies: a command whose `cd` might not have run before the write (a `;` separator, or a `cd` target the hook cannot resolve), and a command the walk cannot read, keep the `cwd` reading. The content-hash read credit across worktrees (PRISM-598) is unchanged.

## Approach

Chosen: Run `prism-debug` first to confirm the suspected cause with a failing repro, written as a case in `scripts/ai-skills/hook-gate.test.ts` that fails on `origin/main`. Then drop the `cwd` reading for a token the walk places after a top-level literal `cd` joined by `&&`, where the shell cannot reach the write without the `cd` succeeding, and keep it everywhere else. Update the Write gate section of `hook-runtime.md` and its install template copy to match.
Rejected: Keep both readings and report the `cd` reading's deny first. The `cwd` twin still gates on the retry, so the agent still reads the session checkout's copies, and the double read stays. Also rejected: letting a read at any root clear a doc at every root, which PRISM-598 turned down because a read of stale text would clear a write governed by different text.
Unknown: whether the walk can tell, per token, that a `&&`-joined `cd` came before it, or only that some `cd` did. If it can't, the narrowed rule needs that signal added to `walkCommand`'s segments, which may push the fix past the small limits.

## Regression surface

- **Under-deny.** The `cwd` reading is the backstop for a mis-split command. Dropping it after `cd <dir> &&` could let a write through unread if the walk places a token after a `cd` it actually precedes. The existing `hook-gate.test.ts`, `hook-shell-walk.test.ts`, and `hook-segments.test.ts` cases, plus new `;` and unreadable-command cases, are how we would notice.
- **Read credit.** `hook-gate-read-credit.test.ts` covers the content-hash rule, and it has to keep passing unchanged.
- **PowerShell and Codex argv.** A PowerShell move is ambiguous and keeps both readings; a Codex `bash -lc` script goes through the same walk as a `Bash` string. Neither should change.
- **Single-checkout sessions.** `cd scripts && tee hooks/x.mjs` inside one checkout loses its `cwd` twin (`hooks/x.mjs` at the root), which today only over-denies when that twin is routed.

## Security surface

The write gate is friction, not a wall (`hook-runtime.md`, Write gate section), and this change narrows what it denies. The exposure is an under-deny: a write to a routed path that goes through without its docs read. It touches no secret, approval token, or input outside the hook's own payload, and the secrets gate, approve guard, and commit gate read the command through their own paths and are unchanged.

## Design

not needed — no UI. The change is hook logic, its tests, and the doc that describes it.

## Acceptance criteria

- [ ] **AC-1** Given a session in checkout A with the routed docs unread in both A and worktree B, When it runs `cd <B> && tee <path routed in B, written relative to B>`, Then the deny names B's doc copies and no path under A (REQ-1)
  - Evidence (machine): the new case in `scripts/ai-skills/hook-gate.test.ts` passes at the head and fails on `origin/main` with a deny naming A's prefix · UNMET looks like: A's architect directory appears in the deny text.
- [ ] **AC-2** Given that deny, When the session reads each named doc once with an absolute `cat`, Then the same command passes with no further deny (REQ-1)
  - Evidence (machine): a test case credits only B's docs, replays the command, and gets no deny · UNMET looks like: a second deny naming A's copies.
- [ ] **AC-3** Given `cd <B>; tee <path>` (a `;` separator) or a command the walk cannot read, When the gate judges it, Then the path is still judged under A as well (REQ-2)
  - Evidence (machine): test cases with A's docs unread get a deny naming A's copies · UNMET looks like: either command passes with A's docs unread.
- [ ] **AC-4** Given B's copy of a doc differs from A's, When only A's copy has been read, Then a write in B is still denied naming B's copy (REQ-3)
  - Evidence (machine): `scripts/ai-skills/hook-gate-read-credit.test.ts` passes unchanged · UNMET looks like: a failing or edited case in that file.
- [ ] **AC-5** The Write gate section of `hook-runtime.md` and its install template copy describe when the `cwd` reading applies, matching the source (REQ-1)
  - Evidence (human): walk the changed claims against `resolveShellCandidatePaths` and `readArgumentsAfterCd` per `.prism/rules/architect-doc-verification.md` · UNMET looks like: a sentence still says the arguments after any `cd` also resolve against `cwd`.
- [ ] **AC-6** The checks pass (REQ-1)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: a nonzero exit.

## Open questions

none blocking. Defaults taken without a grilling, for the approver to confirm or override:

1. **Debug runs inside this ticket**, as the session's first step, and its verified root cause replaces the suspected one above in a `## Decisions` entry. If the cause turns out to be elsewhere, the session asks before changing the outcome.
2. **Only `&&` drops the `cwd` reading.** `;`, `||`, and newline separators keep it, because the write can run after a failed `cd`.
3. **Outgrowing small.** If the Unknown above needs `walkCommand` to carry new per-segment state, the ticket goes on as standard per the size rule, with a fresh approval.

<!--
Size: small, estimated. The product change is in `scripts/ai-skills/hooks/hook.mjs`, one area, no new product file and no stop path; tests and the architect doc don't count toward the limits. Confirm with `size.mjs origin/main` once the diff exists.

REQ-1 is the ticket's outcome: the gate names, and accepts reads of, the doc copies in the target path's worktree. REQ-2 is the gate's standing rule that it over-denies rather than under-denies. REQ-3 is PRISM-598's content-hash read credit, which stays as it is.
-->
