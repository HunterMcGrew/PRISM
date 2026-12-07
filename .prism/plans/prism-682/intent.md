---
title: Write gate keeps the session checkout's docs when a later step can go back there
ticket: PRISM-682
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
size: standard
---

## Problem

PRISM-671 (PR #679) made the write gate drop the session-cwd reading after a leading `cd B &&`, so a write in worktree B names only B's doc copies. Review round 2 on #679 found F4 (Major, under-deny): a later step can go back to the session's checkout A without a shell `cd` the walk places, and a write there then goes through with A's docs unread. Before #679 every one of these was denied, because the cwd reading also matched a route in A.

The shapes that get through on #679's head (e38cbb2f):

- a program's own directory flag: `env -C A`, `env --chdir=../A`, `git -C A`, `git --work-tree=A`, `tar -C A`, `tar -C<dir>` attached, `env -C ~/A`
- an expansion: `git -C "$OLDPWD"`, `${X:-cd} -`
- a brace command word: `{cd,-}`
- a `trap 'cd -' DEBUG`
- inline code that moves itself or a child: `node -e 'process.chdir(...)'`, `python3 -c 'os.chdir(...)'`, `node -e` running `execSync("cd - && ...")` or `execSync(..., { cwd: process.env.OLDPWD })`, and a `node <<'EOF'` heredoc that calls `process.chdir`

Hunter ruled on 2026-12-06 to fix F4 before #679 merges, as its own small ticket stacked on #679, with the two PRs merged back to back so `main` never carries #679 without these guards (PRISM-671 plan, Decision "Review round 2 F4").

## Proposed outcome

After a leading `cd B &&`, a later step that can run in the session checkout, or a directory above it, by any route other than a shell `cd` the walk places, keeps the cwd reading. A write that step makes is then judged under the session checkout too, and denied while that checkout's routed docs are unread. Every shape listed under Problem is denied.

A step with none of those routes keeps #679's behavior: the deny names only B's copies, and one read of each clears it. That includes a directory flag that points back at B itself. The new checks only add the cwd reading back, never remove it, so a false match costs one extra doc read and never lets a write through.

## Approach

Chosen: `resolveLeadingCdBase` in `scripts/ai-skills/hooks/hook.mjs` calls a new `checkStepCanReachCwd(segment, base, cwd)` for each later segment, and returns null (keeps the cwd reading) when it is true. It is true for a `$` or backtick in a later word or body; a brace or glob character in a command word other than a `[` test or a `{` group; a `trap`; the word `cd`, `pushd`, `popd`, `chdir`, `cwd`, or `OLDPWD` in a later argument or body; and an argument that resolves against B to the cwd or a directory above it (a new `readDirectoryValues` helper reads a word whole, after its first `=`, as each tail of a single-dash word, and with `~` expanded through `node:os`). The Write gate section of `hook-runtime.md`, its `.claude`, `.codex`, and `.cursor` copies, and the install template copy describe the checks. The code, two test cases, and the doc change exist as a patch that applies cleanly to #679's head.
Rejected: fold the guards into #679. The guards took #679 past the small limit after its last review round, and they would have landed unreviewed in a gate. Also rejected: restore the cwd reading after every leading `cd` (revert #679's outcome). That brings back the double read #679 fixed for the common `cd <worktree> && tee <path>` case.
Unknown: none — run on 2026-12-06, each of the patch's 16 bypass commands passed the gate on #679's head (e38cbb2f) with A's docs unread and is denied with the patch applied, and `hook-gate.test.ts`, `hook-gate-read-credit.test.ts`, `hook-shell-walk.test.ts`, and `hook-segments.test.ts` pass with it (253 tests).

## Regression surface

- **#679's outcome.** A false match puts back the cwd reading for a command that never leaves B, so the agent reads A's copies again. The 671 cases in `hook-gate.test.ts` (the AC-1 to AC-3 cases of PRISM-671) are how we would notice; they have to pass unchanged.
- **Read credit.** `hook-gate-read-credit.test.ts` covers the content-hash rule (PRISM-598) and the PRISM-585 worktree controls #679 adjusted, and it has to pass unchanged.
- **Hook latency.** The new checks are string tests and `path.resolve` calls per word of each later segment, run only for a command that opens with `cd <dir> &&`.
- **Remaining gap.** Code the command runs from a file (a script that calls `cd` or `chdir`) is not read, so it can still write in A with A's docs unread. `hook-runtime.md` names it as part of the first of the four surviving gaps, alongside a path built from a variable.

## Security surface

The write gate is friction, not a wall (`hook-runtime.md`, Write gate section). This change only widens what it denies, closing an under-deny #679 opened. It reads `HOME` or `USERPROFILE` through `os.homedir()` to resolve a `~` argument, and touches no secret, approval token, or input outside the hook's own payload. The secrets gate, approve guard, and commit gate are unchanged.

## Design

not needed — no UI. The change is hook logic, its tests, and the doc that describes it.

## Acceptance criteria

- [ ] **AC-1** Given a session in checkout A with A's routed docs unread and B's read, When it runs any of the 16 return-to-A commands listed under Problem after a leading `cd B &&`, Then the deny names A's doc copies (REQ-1)
  - Evidence (machine): the case "a later step that can go back to the session checkout without a shell cd still gates there" in `scripts/ai-skills/hook-gate.test.ts` passes at the head, and the same case fails on #679's head (e38cbb2f) · UNMET looks like: any command in the case returns no deny, or a deny without A's prefix.
- [ ] **AC-2** Given `cd B && git -C B checkout -- src/index.ts`, a directory flag that names B itself, When the gate judges it, Then the deny names B's copies and no path under A, and one read of B's doc lets the same command pass (REQ-2)
  - Evidence (machine): the case "a directory flag naming the leading cd's own checkout reads only there" in `scripts/ai-skills/hook-gate.test.ts` passes · UNMET looks like: A's prefix in the deny, or a second deny after B's doc is read.
- [ ] **AC-3** #679's behavior and the read credit rule are unchanged (REQ-2, REQ-3)
  - Evidence (machine): `git diff huntermcgrew/prism-671-write-gate-resolves-docs-in-target-worktree...HEAD -- scripts/ai-skills/*.test.ts` shows only added lines, and `hook-gate.test.ts`, `hook-gate-read-credit.test.ts`, `hook-shell-walk.test.ts`, and `hook-segments.test.ts` pass · UNMET looks like: a removed or edited existing test line, or a failing case.
- [ ] **AC-4** The Write gate section of `hook-runtime.md`, its `.claude`, `.codex`, and `.cursor` copies, and the install template copy describe each check `checkStepCanReachCwd` makes and the gap that remains, matching the source (REQ-1)
  - Evidence (human): walk the changed sentences against `checkStepCanReachCwd` and `readDirectoryValues` per `.prism/rules/architect-doc-verification.md` · UNMET looks like: a sentence that still says a program flag or an expansion gets through, or a check the doc names that the source does not make.
- [ ] **AC-5** The checks pass (REQ-1)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: a nonzero exit.

## Open questions

1. **Sized standard because of the stack, not the diff.** The diff alone is small: `size.mjs` against #679's head prints `small` and exits 0. It reads `standard` against `origin/main` (163 added product lines, limit 100) only because #679's own lines count, and the commit gate's size check (`checkSize` in `scripts/ai-skills/hooks/commit-gate/checks.mjs`) always measures from the merge base with `origin/main`. `plan-chain-scripts.md`, Size section, says a branch stacked on another feature branch reads standard, and its Outgrowing paragraph routes such a ticket through `size: standard`. Winston ruled for `size: standard` on 2026-12-06, so the ticket runs the spec, fit review, plan, and challenge stages over the existing patch.
   - Rejected: keep `size: small` and commit after #679 merges. `main` would then carry #679 without these guards for this PR's whole verify and review cycle, which breaks Hunter's ruling to merge the two back to back.
   - Rejected: make `checkSize` measure from a stack parent. That is a new design that would land too late for this stack.
2. **PR base.** The PR targets `huntermcgrew/prism-671-write-gate-resolves-docs-in-target-worktree`, not `main`. When #679 squash-merges, GitHub retargets it to `main`, and the branch is rebased onto `main` per `git-conventions.md`, Keeping a Branch Current section, so the squash doesn't replay #679's commits.

<!--
Size: standard because of the stack (Open question 1). By its own diff the ticket is small: `size.mjs origin/huntermcgrew/prism-671-write-gate-resolves-docs-in-target-worktree --tree <patched tree>` printed `small` on 2026-12-06. The patch adds about 65 product lines, all in `scripts/ai-skills/hooks/hook.mjs`, one area, no new product file, no stop path. Tests and the architect docs don't count toward the limits. Against `origin/main`, which the commit gate measures from, the same tree printed `standard` (163 added product lines).

REQ-1 is the ticket's outcome: a later step that can reach the session checkout keeps the cwd reading. REQ-2 is #679's outcome, which stays for a step that can't. REQ-3 is PRISM-598's content-hash read credit, which stays as it is.
-->
