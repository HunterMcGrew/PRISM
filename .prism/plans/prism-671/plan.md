---
title: Write gate names the architect docs in the target path's worktree
ticket: PRISM-671
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
---

> Closed: 2026-12-06

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.

A commit that edits or removes a test line older than the branch needs a `behavior change:` line in `plan.md`, below this comment and above `## Verification`, written in its own command before the commit, because the commit gate reads it in place of a task's field. verify/record.mjs rewrites everything under `## Verification`, so a line there is erased. It covers every test file the branch changes, so the review reads it against each one. For example:

behavior change: a blank title is now rejected, so the parser test's empty-title case expects an error
-->

behavior change: a write after a leading `cd <worktree> &&` gates only on the worktree's copies, so hook-gate-read-credit.test.ts's commit.mjs control now passes after a worktree-relative cat, and its remedy loop needs one read

## Decisions

- **Root cause, confirmed.** `resolveShellCandidatePaths` in `hooks/hook.mjs` resolved every unproven token against the payload `cwd` as well as the directory a literal `cd` moved to, and `resolveDenyReason` reports the first target, which was the `cwd` twin. So `cd B && tee src/x` from checkout A named A's docs, and after B's docs were read it still denied on A's.
  - Evidence: `prism-debug` drove `runPreToolUseArm` with two temp roots. The new AC-1 case in `hook-gate.test.ts` failed before the fix with A's prefix in the deny.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md
- **Only a leading `cd <dir> &&` drops the `cwd` reading.** The command has to open with a literal `cd`, and every later top-level operator has to be `&&`, a pipe, or a redirect (a trailing `;` or newline is ignored). Under those conditions nothing runs without the `cd`. Unplaced text (heredoc bodies and top-level substitution words) then resolves under `<dir>`. Every other shape keeps today's reading.
  - Narrower than the intent's "after a literal `cd`": `git status && cd B && tee x` still over-denies. Winston ruled this a fit and not intent-level, because it only over-denies.
  - Rejected: per-segment guarding with a set difference against the deduped scan (Sasha's shape). It hides an under-deny risk in the dedupe.
  - Rejected: resolving the whole scan under `<dir>`. Command words land in a routed directory, so `cd src && make` would gate on `src/make`.
  - Guards Winston found, each with a case: a redirect, assignment, or substitution in the `cd` segment; a `(cd B)` subshell; a `popd`; a `cd` nested inside a shell, `eval`, or substitution.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md
- **Proposed AC adjustment (AC-4 evidence), for Hunter's veto.** `hook-gate-read-credit.test.ts` can't pass unchanged. Its PRISM-585 control, "commit.mjs inside a nested worktree stays denied when the docs were read only through a worktree-relative cat", asserted the `cwd` twin this ticket removes, so it now asserts a pass, and the comment on its sibling's remedy loop is corrected. Every content-hash case (AC-4's criterion, PRISM-598) passes unedited. The ~:351 case still proves that a worktree-relative cat does not credit the session root. Winston ruled this local, not intent-level.
  - Hunter accepted the adjustment on 2026-12-06 ("Accept").
  - → no promotion needed (a test-evidence edit with no architect-doc subject)
- **Review round 2 F4 (Major, under-deny): fixed in a stacked PR that merges right after this one.** Hunter ruled on 2026-12-06 to "Fix before merge". The guards took the branch past the small size limit, so he then chose "Stack the guards": they ship as their own small ticket on top of this branch, and the two merge back to back, so main never carries this branch without them. After a leading `cd B &&`, a later step can return to the session checkout without a shell `cd` the walk reads, and the write then goes through with A's docs unread. Base denied all of these only because the `cwd` twin also matched a route.
  - Shapes: a program's directory flag (`env -C A`, `git -C A checkout`, `tar -C A`), an expanded command word (`${X:-cd} -`), a `trap`, and an interpreter `chdir`.
  - It was found after the second and last review round. The fix is more guards (an expansion or `trap` in a command word, or an argument that resolves to the session root), which would push the product diff past the small limit and land unreviewed in a gate.
  - The gap stays named in `hook-runtime.md` on this branch, and the stacked ticket's PR rewrites that paragraph.
  - → no promotion needed (the stacked ticket's plan owns the guards and their doc change)

## Verification

verdict: done
base: 1b968cf0
head: d7c85519

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.86K1YmolK1/typecheck.log |
| test | pass | /tmp/tmp.86K1YmolK1/test.log |
| lint | pass | /tmp/tmp.86K1YmolK1/lint.log |
| format | n/a: not configured | none: no command configured |
| build | pass | /tmp/tmp.86K1YmolK1/build.log |
| spec | pass | /tmp/tmp.86K1YmolK1/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 7ee7bc9c: 0 critical, 2 major, 1 minor, 0 nit
- review round 2 at a1aac457: 0 critical, 1 major, 0 minor, 0 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-671.md
