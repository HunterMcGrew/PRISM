---
title: Write gate keeps the session checkout's docs when a later step can go back there
ticket: PRISM-682
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Goal

After a leading `cd B &&`, a later step that can run in the session checkout by any route other than a shell `cd` the walk places keeps the cwd reading, so a write there is denied while that checkout's routed docs are unread. A step with no such route keeps PRISM-671's behavior.

- **Criteria:** intent AC-1 to AC-5. T1's proof covers AC-1 to AC-3, the walk in `.prism/rules/architect-doc-verification.md` covers AC-4, and verify's `pnpm prism:check` run covers AC-5.
- **Regression:** a false match only adds the cwd reading back, costing one extra doc read. The PRISM-671 cases in `hook-gate.test.ts` and the read-credit, shell-walk, and segments tests pass unchanged, and the test diff only adds lines.
- **Security:** the gate only denies more. The `~` reading goes through `resolveDir` and `os.homedir()`, and the secrets gate, approve guard, and commit gate are untouched.

## Tasks

Group 1: T1

### T1: Keep the cwd reading when a later step can reach the session checkout

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate.test.ts, .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: f=scripts/ai-skills/hook-gate.test.ts; grep -q 'a later step that can go back to the session checkout without a shell cd still gates there' $f && grep -q "a directory flag naming the leading cd's own checkout reads only there" $f && grep -q '~nobody/x' $f && pnpm exec tsx --test $f scripts/ai-skills/hook-gate-read-credit.test.ts scripts/ai-skills/hook-shell-walk.test.ts scripts/ai-skills/hook-segments.test.ts (expect pass 253, fail 0)
- proof fails on main: yes
- depends on: none

Apply `/tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/prism-671-f4-final.patch`, then the spec's departures: `readDirectoryValues` returns raw values so `resolveDir` does the `~` reading (drop the `node:os` import), and a `~user` value `resolveDir` returns null for counts as reaching the cwd.
The test diff only adds lines; the install template copy has no `~/` sentence, so its `~user` clause goes after the clause naming "your working directory or a directory above it".

## Challenge

round 1: blocking 1
  - T1 (blocking): the proof passes on the pre-change tree though T1 carries `proof fails on main: yes`, and it states no expected output. Its test half names no new case, so on 373f96e8 it exits 0 with `ℹ pass 251` and `ℹ fail 0`. Prepend `grep -q` checks for both new case names and `~nobody` in scripts/ai-skills/hook-gate.test.ts, and state the expected `pass 253`, `fail 0`
  - T1 (non-blocking): the proof chains `pnpm prism:check`, an aggregate, so it was not run; narrow the proof to the four test files and leave AC-5 to verify
  - T1 (non-blocking): the gotcha points at a patch in a session scratchpad under /tmp, which a reboot or cleanup can remove, and a durable plan should not name session paths. Apply it before the scratchpad goes, or keep a copy the build can reach
  - T1 (non-blocking): templates/install/.prism/architect/_toolkit/hook-runtime.md has its own consumer paragraph without the "a value of `~` or one starting `~/`" sentence, so the spec's "same edit, that clause included" can't apply word for word there. Add a gotcha saying where the `~user` clause goes in that copy
  - plan (non-blocking): intent AC-1 says 16 return-to-A commands, and the case will hold 17 with the `~nobody/x` command
round 2: resolved 1
  - T1 (non-blocking): the `~user` rule also catches `~-` and `~+`, which the shell expands to OLDPWD and PWD, so `cd B && git -C ~- checkout -- <file>` returns to A. The patch's own reading resolved `~-` under B and let it through. No command in the case pins `~-`, and the doc clause names only `~user`. Add `git -C ~-` to the return-to-A case and name `~-` in the clause, or accept the gap as covered by `~nobody/x`

## Decisions

- **Sized standard because of the stack on #679, though the diff is small.** Per intent Open question 1, `size.mjs` reads `small` against #679's head and `standard` against `origin/main` only because #679's lines count, and the commit gate measures from `origin/main`. Keeping `size: small` would mean committing after #679 merges, which leaves `main` without these guards for a whole review cycle and breaks the back-to-back merge ruling.
  - → no promotion needed (a sizing call for this stacked ticket; the stacked-branch sizing rule already lives in `plan-chain-scripts.md`, Size section)
- **Reuse `resolveDir` for directory values instead of the patch's own `~` rule.** Winston ruled at fit review (`spec.md`, Fit review rounds 1 to 3) that `resolveDir` in `scripts/ai-skills/hooks/lib/segments.mjs` replaces the patch's second copy of the `~` rule, and that a `~user` value it returns null for counts as reaching the cwd, with a doc clause saying so. The patch's own reading lost because it resolves `~user` as a relative name under B, which lets a `git -C ~user/...` step back into the session checkout through.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (Write gate section: a value of `~` or `~/` reads through `resolveDir`, and a `~user` value counts as reaching the working directory)
- **The build applies a patch kept in the session scratchpad.** The patch is the tested code, tests, and doc edit the intent's Approach describes, and the build runs from the same session that holds it, so copying 72 KB of diff into the plan folder buys nothing. If the scratchpad is gone, the spec's Design and this plan's T1 are enough to rebuild it by hand.
  - → no promotion needed (build mechanics for this ticket; a8f22ba8 applied the patch)
- **The return-to-A case holds 17 commands, one more than intent AC-1's 16.** The 16 are the shapes the intent lists under Problem, and the 17th is the `~nobody/x` command fit review round 1 added in `spec.md`. AC-1 still grades on the same case name, so no criterion changes.
  - → no promotion needed (a count note on this ticket's test case)
- **Review round 1 widened the checks past the intent's listed shapes, and a firing check keeps the leading `cd` checkout's reading too.** The review found three more routes back to the session checkout: a leading assignment like `GIT_WORK_TREE=../A`, a directory value inside inline code such as `execFileSync("git", ["-C", "../A", ...])`, and `os.fchdir`. All sit inside the Proposed outcome's "any route other than a shell `cd` the walk places", so the directory test now reads every word, assignment, and split piece of inline code. It also found that a firing check dropped B's reading for heredoc and substitution text, so such a write passed where #679's head denied it. The fix keeps B's reading beside the cwd reading (`keepCwd`), for the older unplaced-move check as well, which only adds denies.
  - Rejected: limiting the fix to the listed shapes. The outcome names the class of route, not the list, and each new route passed the gate with A's docs unread.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md (Write gate section: every word, assignment, and split piece of inline code is read, and a firing check reads under both `<dir>` and the working directory)
- **Placed-`cd` values resolve against every placed directory.** Review round 2's Major found that a directory value resolved only against the leading `cd` target, so `cd B && cd src && git -C ../../A checkout -- src/index.ts` passed with A's docs unread. `resolveLeadingCdBase` now keeps the leading target and each placed `cd` target after it, and `checkStepCanReachCwd` fires when a value reaches the working directory from any of them. A `cd` on either side of a pipeline (`|` or `|&`) is never placed for directory values: it keeps the cwd reading. For arguments it adds its target beside the directories before it, as a PowerShell move does, so `true | cd src && tee index.ts` gates on both `index.ts` and `src/index.ts`. Bash runs every side of a pipeline in a subshell and zsh runs the last side in the current shell, so the hook cannot say whether such a `cd` moved: placing it let `cd B && cd src/deep | true && cd lib && git -C ../../A ...` through with A's docs unread, and skipping it let a zsh write after `true | cd src` through.
  - Rejected: modelling which side of a pipeline runs in the current shell for each shell. Reading both outcomes under the existing `MAX_CD_DIRECTORIES` cap covers bash and zsh alike, and nine piped `cd`s get the same overflow deny nine PowerShell moves do.
  - Rejected: keeping the cwd reading on any second `cd`, which brings back the double read #679 removed. Also rejected: firing on any `..` in a value, which is common in real commands.
  - → promoted to .prism/architect/_toolkit/hook-runtime.md
- **Hunter's standing ruling covers the confirming rounds past the two-round cap: "Record and merge, and do the same for any later PR in this exact situation".** Round 2's Major was fixed after the last allowed round, and it took three fix commits. A confirming review of 2b09c18b found a piped `cd` still slipped through. A second, of 90acdc22, found that fix let a zsh write through that `origin/main` denies. The architect then ruled the read-both-outcomes change and limited any further round to a pipeline-`cd` shape where a real bash or zsh run writes to a directory the reading does not hold, or a regression against `origin/main`. The third confirming review ran 170 shapes against this head and `origin/main`, each for real in bash and zsh, and found nothing in that scope. `review/record.mjs` refuses a round past 2, so the round 3 line is written by hand, as on PR 680.
  - → no promotion needed (a ruling on this PR; PRISM-683 adds the general rule for what review leaves open)
- **The merge of `origin/main` after PR 679 squash-merged carries the tree of a conflict-free merge, under Hunter's ruling "Record and merge, and cover later hand-resolved main merges too (Recommended)".** Main's squash of PR 679 and this branch's copy of that PR's original commits hold the same change but conflict under a three-way merge. Main's tree equals the tree of PR 679's final head 081215c9, and merging that head into this branch has no conflict, so merge 96024829 was committed with that result's tree and no line was chosen by hand. The merge bar still reads it as differing from git's automatic merge, so a fresh review reproduced the tree with `git merge-tree`, ran `pnpm prism:check`, and found nothing; its round 4 line is written by hand.
  - → no promotion needed (a ruling on this PR; rebasing was rejected because it would orphan the reviewed shas the review lines name)
- **PROPOSAL: literal `cd` forms the walk does not read as a move.** The third confirming review found that `cd -- <dir>`, a `cd` with a redirect such as `cd <dir> 2>/dev/null`, and zsh's `{ cd <dir> }` with no `;` are not read as moves in `readCdMove` and `resolveCdTarget`, so a write after one can land with the target's docs unread. `origin/main` behaves the same, and this ticket's diff does not touch that code, so it is outside this ticket. It goes to the person as a `proposal` issue together with two older gaps the reviews noted: a `git -C` value that is a symlink into the session checkout, and a `git -C` value naming a subdirectory of it.
  - → no promotion needed (out of this ticket's scope; the `proposal` issue carries it)

## Verification

verdict: done
base: e38cbb2f
head: 76eb95e2

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.DSLKjm3YzH/typecheck.log |
| lint | pass | /tmp/tmp.DSLKjm3YzH/lint.log |
| test | pass | /tmp/tmp.DSLKjm3YzH/test.log |
| build | pass | /tmp/tmp.DSLKjm3YzH/build.log |
| format | n/a: not configured | none |
| spec | pass | /tmp/tmp.DSLKjm3YzH/spec.log |

### Failures

- none

## Review

- review round 1 at ec834993: 0 critical, 4 major, 1 minor, 1 nit
- review round 2 at 2beac941: 0 critical, 1 major, 2 minor, 1 nit
- review round 3 at 86813b92: clean
- review round 4 at 96024829: clean

## PR Readiness

Retro: .prism/retros/per-pr/prism-682.md
