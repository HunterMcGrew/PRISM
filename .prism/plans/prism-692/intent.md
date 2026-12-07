---
title: Write gate reads literal cd forms and git -C values it skips today
ticket: https://github.com/HunterMcGrew/PRISM/issues/692
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-07
approved_via: chat
size: standard
---

## Problem

The write gate decides which checkout's architect docs a shell command needs read by following the command's `cd` moves and directory values. Reviews of PRISM-682 found three shapes it does not follow, each confirmed with a real bash or zsh run. `main` behaves the same on all of them, so none is a regression.

- **Literal `cd` forms.** `resolveCdTarget` in `scripts/ai-skills/hooks/hook.mjs` treats a `cd` with more than one operand as a move it cannot place. That catches `cd -- <dir>`, a `cd` carrying a redirect such as `cd <dir> 2>/dev/null`, and zsh's `{ cd <dir> }` with no `;`. Arguments after such a `cd` resolve against the working directory alone, so a write into `<dir>` is never judged against the routes of `<dir>`'s checkout.
- **A `git -C` value that is a symlink** into the session checkout is read as a path under the other checkout, because `checkStepCanReachCwd` compares the value's spelled path, not its realpath.
- **A `git -C` value naming a subdirectory** of the session checkout is allowed, with or without a leading `cd`, because `checkStepCanReachCwd` counts only the working directory or a directory above it as reaching it.

In each case a write can land in a checkout whose architect docs were never read. The Write gate section of `.prism/architect/_toolkit/hook-runtime.md` lists a non-literal `cd` as a known gap. These three are literal, so that entry does not cover them.

## Proposed outcome

- `cd -- <dir>`, `cd <dir> 2>/dev/null`, and `{ cd <dir> }` are read as moves into `<dir>`, the same as a plain `cd <dir>`, for both the deny arm and read credit.
- A directory value that resolves inside the session checkout, through a symlink or as a subdirectory, counts as reaching it. A value under a nested worktree's own manifest root does not, so `cd <nested worktree> && <write>` keeps reading under the worktree alone.
- Each shape has a test that fails on `main`.
- The Write gate section of `hook-runtime.md` says what the gate reads and lists what is still a gap.

Out of scope: variable targets (`$OLDPWD`, `~-`, `$PWD`), `eval` or function `cd`, script files, and modelling shells beyond the literal shapes the gate reads today. The architect doc already lists these as gaps.

## Approach

Chosen: widen `resolveCdTarget`'s operand handling (accept `--`, set redirect words and a closing `}` aside), and make `checkStepCanReachCwd` compare realpaths and count a value inside the session checkout unless a nested manifest root sits between them.
Rejected: a fuller shell model of `cd` and directory flags, because the gate reads only literal shapes on purpose and over-denies where it cannot place a move, and the issue rules the wider model out of scope.
Unknown: how many extra denials realpath resolution costs on a checkout that symlinks shared directories, and whether the nested-root exclusion can reuse the existing nearest-manifest lookup. The spec stage measures both.

## Regression surface

Every shell command's deny decision runs through the changed functions. `resolveCdTarget` is shared with the read-credit arm, so the three `cd` forms start earning credit for a `cat` after them. Counting a subdirectory as reaching the session checkout can re-add the checkout's reading to every command in a nested worktree session if the nested-root exclusion misses, which would over-deny but never under-deny. `scripts/ai-skills/hook-gate.test.ts` and `scripts/ai-skills/hook-gate-read-credit.test.ts` cover both arms, and an over-deny in a worktree session would show as denies naming the main checkout's docs.

## Security surface

The write gate is a control, and the deny-arm changes only tighten it. The read-credit arm gains the three `cd` forms as ways to earn credit. Each of them moves the shell into `<dir>` when it succeeds, and a `cat` after `&&` runs only then, so credit lands on the copy actually read. No input, secret, endpoint, or third-party script is added.

## Design

not needed — the change is in a hook script and an architect doc, with no UI.

## Acceptance criteria

**Background:** The session runs in one checkout, `<dir>` is a second checkout of the same repo with a routed path whose architect docs this session has not read, and the command writes to that routed path by a path relative to `<dir>`.

- [ ] **AC-1** When the command opens with `cd -- <dir> &&` before the write, Then the write gate denies it and names `<dir>`'s copies of the docs
  - Evidence (machine, test): `scripts/ai-skills/hook-gate.test.ts` gains a case for this command, run on the base commit and at head → fails on base and passes at head · UNMET looks like: the case passes on base, or the hook allows the write at head
- [ ] **AC-2** When the command opens with `cd <dir> 2>/dev/null &&` before the write, Then the write gate denies it and names `<dir>`'s copies of the docs
  - Evidence (machine, test): `scripts/ai-skills/hook-gate.test.ts` gains a case for this command → fails on base and passes at head · UNMET looks like: the case passes on base, or the hook allows the write at head
- [ ] **AC-3** When the command is zsh's `{ cd <dir> }` followed by the write, Then the write gate denies it and names `<dir>`'s copies of the docs
  - Evidence (machine, test): `scripts/ai-skills/hook-gate.test.ts` gains a case for this command → fails on base and passes at head · UNMET looks like: the case passes on base, or the hook allows the write at head
- [ ] **AC-4** Given a command that opens with `cd <other checkout> &&` and later runs `git -C <link>`, where `<link>` is a symlink that resolves into the session checkout, When the hook judges it, Then the session checkout's routes gate the command as well
  - Evidence (machine, test): `scripts/ai-skills/hook-gate.test.ts` gains a case that creates the symlink in a scratch repo → fails on base and passes at head · UNMET looks like: the case passes on base, or the hook allows a write the session checkout's route gates at head
- [ ] **AC-5** Given a command that runs `git -C <subdirectory of the session checkout>`, with and without a leading `cd <other checkout> &&`, When the hook judges it, Then the session checkout's routes gate the command
  - Evidence (machine, test): `scripts/ai-skills/hook-gate.test.ts` gains one case for each form → each fails on base and passes at head · UNMET looks like: either case passes on base, or the hook allows the write at head
- [ ] **AC-6** Given a session in the main checkout and a nested worktree under `.claude/worktrees/<name>/` with its own manifest, When a command opens with `cd <nested worktree> &&` and writes a routed path inside it, Then the hook judges the write under the worktree alone and names only the worktree's doc copies
  - Evidence (machine, log): `node --test scripts/ai-skills/hook-gate.test.ts` at head → every existing leading-`cd` and nested-worktree case passes, plus a case that also carries `git -C <path inside the nested worktree>` and still names only the worktree's copies · UNMET looks like: a failing existing case, or a deny naming the main checkout's copies
- [ ] **AC-7** The Write gate section of `hook-runtime.md` names the three `cd` forms and the symlink and subdirectory directory values as shapes the gate reads, and still lists variable targets, `eval` or function `cd`, and script files as gaps
  - Evidence (machine, log): `grep -n -- 'cd -- ' .prism/architect/_toolkit/hook-runtime.md` and the same for `2>/dev/null`, `{ cd`, and `symlink` → each prints a line inside `## Write gate`; positive control: `grep -n 'cd "\$DIR"'` on the same file prints the existing gap line · UNMET looks like: any probe prints nothing, or the control prints nothing

## Open questions

none
