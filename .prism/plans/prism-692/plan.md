---
title: Write gate reads literal cd forms and git -C values it skips today
ticket: https://github.com/HunterMcGrew/PRISM/issues/692
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-07
---

> Closed: 2026-12-07

## Tasks

Group 1: T1

### T1: Segment exposes commandWords, the words with redirects removed

- files: scripts/ai-skills/hooks/lib/segments.mjs, scripts/ai-skills/hooks/lib/segments.d.mts, scripts/ai-skills/hook-segments.test.ts
- proof: node --test --test-name-pattern=commandWords scripts/ai-skills/hook-segments.test.ts, where every new case's name contains `commandWords` → with base `segments.mjs` the run lists each new case by name as failing, and at head it lists each one as passing with `fail 0`; a run that lists no case by name proves nothing, because a filter matching nothing still reports a pass; then the whole file at head prints `fail 0`
- proof fails on main: yes
- depends on: none

`commandWords` keeps assignments and wrappers, and drops only redirect operators, their targets, and an fd digit before one, because `FOO=1 cd <dir>` must stay a move the gate can't place.

### T2: Write gate reads the three cd forms, symlinked values, and directory-value bases

- files: scripts/ai-skills/hooks/hook.mjs, scripts/ai-skills/hook-gate.test.ts, scripts/ai-skills/hook-gate-read-credit.test.ts
- proof: node --test --test-name-pattern="literal cd form|symlinked directory value|directory-value base" scripts/ai-skills/hook-gate.test.ts scripts/ai-skills/hook-gate-read-credit.test.ts, where every new case's name contains one of those phrases, none of which an existing case carries → the run lists each new case by name, and with base `hook.mjs` every new case fails except the allowed pins, which pass on both: `make -C src`, the REQ-7 no-credit cases, the heredoc-body `gh pr comment`, the absolute-path `rm -rf`, and `rm -rf scripts`, and at head `fail 0`; then the three files `hook-gate.test.ts`, `hook-gate-read-credit.test.ts`, and `hook-segments.test.ts` at head print `fail 0`
- proof fails on main: yes
- depends on: T1

Write the REQ-7 to REQ-9 cases from `spec.md` first: create both AC-4 symlinks (to the session root, to a session subdirectory) as directory junctions on Windows and skip with a logged reason on EPERM, and pair the `make -C src` pin (only `src/make` routed) with `make -C src target.ts` and `src/target.ts` routed, which denies only once value bases exist.
Extract argument placement from `readArgumentsAfterCd` into one helper the value-base scan shares, skipping the command word the walk's `argv[0]` names rather than `words[0]`, so `FOO=1 make -C src` and `env make -C src` don't place `make` either (pin both), and keep `checkSegmentWritesNoFile` on `words`, not `commandWords`.

### T3: Write gate section of hook-runtime.md names the new shapes and the narrowed gaps

- files: .prism/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/hook-runtime.md
- proof: in `.prism/architect/_toolkit/hook-runtime.md`, grep for `cd -- `, `2>/dev/null`, `{ cd`, `symlinked directory value`, `directory-value base`, and `relative argument words` each print a line in the Write gate section, none of which prints today, and grep for `cd "$DIR"` still prints the gap line; `diff` of that copy against the `.claude`, `.codex`, and `.cursor` copies prints nothing; grep for `cd -- ` and `2>/dev/null` in `templates/install/.prism/architect/_toolkit/hook-runtime.md` each print a line
- depends on: T2

Copy the fourth-gap text from the Doc paragraph in `spec.md` verbatim, check every other new claim against `hook.mjs` as T2 left it, and let `pnpm prism:build` regenerate the `.claude`, `.codex`, and `.cursor` copies.
The `templates/install/` copy is a curated twin the build never writes (`architect/_toolkit/hook-runtime.md` sits under `curated` in `.ai-skills/definitions/seed-curation.json`), so edit its consumer-voiced Write gate paragraph by hand per `install-layout.md`, naming the three `cd` forms and the directory-value base.

## Challenge

round 1: blocking 3
  - T2 (blocking, major): REQ-5's value scan reads every segment's stdin texts and quoted words as base candidates, so a data-reader heredoc body or a `--body` string that names an existing directory becomes a base, and the command's own words then resolve under it, such as `gh pr comment 12 --body-file - <<'EOF'` with `scripts/ai-skills` in the body gating on `scripts/ai-skills/pr`. The write gate section of hook-runtime.md exempts those bodies from candidates so a PR comment never gates, and no REQ-8 case pins it. Decide whether data-reader stdin and prose feed value bases, and add a case; this is a derived reading of spec.md, not a run
  - T1 (blocking): the proof names no expected output and passes on the pre-change tree: `node --test scripts/ai-skills/hook-segments.test.ts` exits 0 with `ℹ pass 61` and `ℹ fail 0`, and the task carries `proof fails on main: yes` with no gotcha saying why
  - T2 (blocking): same shape: the three-file proof exits 0 with `ℹ pass 247` and `ℹ fail 0` on the pre-change tree, and it names no expected output; name the new cases (`--test-name-pattern`) and the `fail` count they give before the change
  - T3 (non-blocking): the proof opens with `pnpm prism:build`, which ends in the test runner, so it was not run; narrow it to the grep probes plus a mirror diff
  - T2 (non-blocking): the symlink cases run on the windows-latest CI leg and no existing case in hook-gate.test.ts creates a symlink; say to create a directory symlink or junction and what skips on EPERM
  - T3 (non-blocking): the fourth-gap text says a directory gates through `<dir>/<arg>`, but an absolute spelling such as `rm -rf /abs/repo/src` resolves to itself and stays ungated, so the quoted sentence is a diverged claim under architect-doc-verification.md
  - plan (non-blocking): the Decision that only `cd -- <dir>` earns read credit narrows intent.md's Proposed outcome and its Security surface paragraph, and the directory delete now gating is a behavior change no Decision lists; both belong on the PR body's veto list
  - T2 (non-blocking): the scan stats every piece of every word and stdin text on the hook's synchronous path, so a long heredoc costs thousands of `statSync` calls; cap it or skip bodies the data-reader cut already drops

round 2: blocking 3
  - T1 (blocking): the proof still passes before the change: it exits 0 and prints `ℹ pass 1` and `ℹ fail 0` on the tree with no new case, because a name pattern that matches nothing still counts the file as one passing test, so the stated `fail 0` with `pass` of at least 1 is already met; state the exact `pass <N>` the new cases give, with N above 1
  - T2 (blocking): same shape: the proof exits 0 and prints `ℹ tests 3`, `ℹ pass 3`, `ℹ fail 0` before the change, because `directory value` matches two existing cases in scripts/ai-skills/hook-gate.test.ts; use phrases only the new cases carry and state the exact `pass <N>`
  - T3 (blocking): the mirror diff cannot print nothing for templates/install/.prism/architect/_toolkit/hook-runtime.md: it is a curated twin (`architect/_toolkit/hook-runtime.md` under `curated` in .ai-skills/definitions/seed-curation.json), `pnpm prism:build` never writes it, and it differs today (diff exit 1, 257 lines; its Write gate paragraph is consumer-voiced and has no gap list). The task text and REQ-9 in spec.md say the build makes it match, which is wrong for that file; keep the `.claude`, `.codex`, and `.cursor` copies in the diff (all three print nothing now), say the twin is edited by hand under the curated-twin tests in .prism/architect/_toolkit/install-layout.md, and give it its own grep probe
  - T3 (non-blocking): the `symlink` probe already prints lines 27 and 29 of the Write gate section before the change, so it cannot fail; probe `symlinked directory value` instead, and add probes for the directory-value base sentence and the fourth-gap text
  - plan (non-blocking): the round 1 ruling says skipping every body is "just as safe" as the data-reader cut, but a shell or interpreter that runs its heredoc body, such as `bash <<'EOF'` holding `git -C src checkout -- index.ts`, gets no base from the body, so that spelling of the AC-5 shape stays ungated (derived from the code and spec.md, not run); add it to the gaps REQ-9 lists in hook-runtime.md or restore the data-reader cut for bodies

round 3: resolved 3
  - T2 (non-blocking): the proof lists four allowed pins that pass on both trees, but REQ-9's `rm -rf scripts` allowed case in spec.md also passes on base and is not listed, so "every new case fails except the pins" reads false once it is written; add it to the list
  - T2 (non-blocking): the command word is skipped by `words.slice(1)` in `readArgumentsAfterCd`, so `FOO=1 make -C src` or `env make -C src` places `make` under the base as `src/make`, while REQ-5 says a command word never resolves under a base; the only pin is the bare `make -C src`, so name the wrapped form in the gotcha or pin it (derived from hook.mjs, not run)
  - T2 (non-blocking): spec.md Design says `readValueDirectories` reads no stdin text "because a heredoc or here-string body never holds an argument a base would place", which the round 2 ruling makes false for `bash <<'EOF'`, whose body is walked as nested segments; reword the reason so a builder does not drop shell-fed bodies
  - T2 (non-blocking): a shell-fed heredoc whose body does not tokenize (one stray apostrophe) makes `walk.unreadable` non-empty for the whole command, so the command gets no bases at all and `bash <<'EOF'` holding `git -C src checkout -- index.ts` stays ungated; add it to the gaps REQ-9 lists beside "a command the walk cannot read"
  - T2 (non-blocking): paths are every argument word times every value directory, each judged through `findRepoRoot`, which does an uncached `fs.access` walk up the tree per path, so a long `bash -c` string or shell heredoc naming many directories costs thousands of async calls; the 26-call recount predates reading depth-1 segments (derived, not run)
  - plan (non-blocking): a `cd` inside a `bash -c` string, with no leading top-level `cd`, places nothing under its target (`depth === 0` in `readArgumentsAfterCd`), so `bash -c 'cd src && tee index.ts'` stays ungated; the REQ-9 gaps name `eval` and function `cd` but not this, so add it
  - proofs: 2 run, 0 skipped. T1's pattern run exits 0 with `ℹ pass 1` and `ℹ fail 0` and lists no case, and T2's exits 0 with `ℹ pass 2` and `ℹ fail 0` and lists no new case, so both meet their stated "lists each new case by name as failing" only once the cases exist; T3's greps print nothing today and `tasks.mjs` and `bundles.mjs` read the plan clean

## Decisions

- **Directory values become bases, in any checkout.** Any existing directory a command names becomes a base for its argument words and redirect targets, across every segment, because counting it as reaching `cwd` only re-adds the `cwd` reading and can't place `git -C <A>/src checkout -- index.ts` on `<A>/src/index.ts`. No root test is needed, because `resolveGateRoots` already judges each path against its own root and the session root. The intent scoped the fix to the session checkout, so this widening to other checkouts (it also gates `cd <B> && git -C src checkout -- index.ts` under B's routes) is a scope change listed for the person's veto. Cost, from replaying 2,859 recorded Bash calls on 2026-12-07: about 26 gain a one-time doc read, 18 from session-checkout routes and 8 from another checkout's, mostly piped greps naming a routed directory. Fallback if that proves too costly: count only session-checkout directories, which removes the 8.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Read credit is earned by `cd -- <dir>` only.** The intent's Proposed outcome says all three `cd` forms earn credit. `cd <dir> 2>/dev/null && cat` and `{ cd <dir> } && cat` earn none, because `>`, `{`, and `}` fall outside `SHELL_READ_SAFE_CHARACTERS` and the credit arm stops before it reads a `cd`. Widening that class was rejected, because the class is kept raw on purpose and the deny message already prescribes an absolute `cat` that needs no `cd`. This narrows the intent's Proposed outcome and its Security surface paragraph, so it goes on the PR body's veto list.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Deleting or moving a directory can now gate.** A side effect of directory-value bases: `rm -rf src` with `src/**` routed denies, because the operand `src` also resolves under itself as `src/src`. A directory above a deeper route still passes. The intent doesn't name this behavior change, so it goes on the PR body's veto list.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **The no-leading-`cd` cause, corrected.** The intent said `git -C <subdir>` with no leading `cd` passes because only `cwd` or above counts as reaching it. In fact `resolveLeadingCdBase` returns null without a leading `cd`, so `checkStepCanReachCwd` never runs and nothing resolves operands under a `-C` value. The directory-value base covers both forms.
  - → no promotion needed (it corrects the intent's diagnosis, and the behavior it describes is in `.prism/architect/_toolkit/hook-runtime.md` under the directory-value base)
- **Value bases come from the command line, never from a heredoc or here-string body.** Challenge round 1 found that a PR-comment body naming `scripts/ai-skills` would make `gh pr comment 12` gate on `scripts/ai-skills/pr`. prism-architect ruled, not intent-level: a base places only the command's argument words and redirect targets, which a body never moves, so a body-derived base adds only false catches. Values are read from every walked segment at any depth, so a heredoc fed to a shell or a `bash -c` string, which `lib/segments.mjs` walks as nested segments, still gives bases, and `bash <<'EOF'` holding `git -C src checkout -- index.ts` gates. A data-reader body is never walked, so it adds none. prism-architect chose this over top-level-only values plus a listed gap, because it closes the gap without reopening the `gh pr comment` false catch and drops a filter. `cd` moves stay top-level only, because a nested `cd` can't move the outer shell. Where `spec.md`'s Directory values design gives "a body never holds an argument a base would place" as the reason no stdin text adds a base, this Decision governs: shell-fed bodies are walked segments, not stdin texts, and do give bases.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Gaps T3 also lists.** Challenge round 3 found two more shapes the gate can't place, beyond those in `spec.md`: a shell-fed heredoc body that doesn't tokenize (one stray apostrophe makes the whole command unreadable, so it gets no bases), and `bash -c 'cd src && tee index.ts'`, whose nested `cd` moves nothing because only a top-level `cd` places arguments. Both over-deny nothing and under-deny the same way the listed `eval` gap does, so they are documented rather than fixed here.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Candidate count is capped by an overflow deny.** Paths are argument words times value directories. Review round 1 measured 9.4 s at head against 15 ms on base for a heredoc naming 600 existing directories, and a hook that times out allows. prism-architect ruled: remove duplicate tokens and value directories first, then count value directories into the same set the `cd` moves fill, so one `MAX_CD_DIRECTORIES` limit and its overflow deny cover both. If 256 directories times that fixture's tokens still takes more than about one second, cap the product instead, with the number taken from the measurement. A cap that drops candidates silently stays rejected, because it lets a write through. This one denies. Measured on the review's fixture: 255 deduped value directories took 1.7 s, over the line, so the cap is on the product as `MAX_VALUE_PATHS` (65,536 bases times placed tokens: 0.88 s just under, an 8 ms deny just past), and value directories do not count into `MAX_CD_DIRECTORIES`. Review round 2 found the values-times-placed-directories readings ran before that cap, so 8 piped `cd`s with a 4,000-line `bash` heredoc ran out of memory, and a crashed hook allows. A second cap, `MAX_VALUE_READINGS` (262,144, counted per segment before any disk check), now denies first. It was measured at about 0.7 µs per reading on 2026-12-07, and 65,536 was rejected because a plain 5,000-line shell heredoc would hit it. One deny reason (`OVERFLOW_DENY_REASON`) now covers moves and values.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **A symlinked value also places its target through the session's own spelling.** Keeping the written spelling for output (review round 1) left a symlink into a session subdirectory placing `link/index.ts`, which sits under no manifest, so AC-4 would fail. So a symlinked value also adds its target spelled through the nearest of `cwd` and its ancestors whose realpath holds it (`spellThroughCwd` in `hook.mjs`). It only adds candidates.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **`env make -C src` over-denies under `src/**`.** Only `argv[0]` is skipped when placing tokens, not wrapper words, so `env` places `src/env`. This is documented in `hook-runtime.md` as an accepted over-deny, not fixed, because it costs one read and never lets a write through.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Value directories resolve against every directory the walk has placed.** Review round 1 found `cd B; git -C src checkout -- index.ts`, `true && cd B && ...`, and `pushd B && ...` still allowed, because values resolved only against the leading-`cd` bases. prism-architect ruled to collect value directories inside `readArgumentsAfterCd`'s single walk, trying each value against every directory placed so far plus `cwd`, which also deletes a second directory model and two extra walks. Keeping the shape and listing the miss as a gap lost, because the fix shrinks the code. A move behind an assignment or `command` (`cd B && FOO=1 cd A && git -C src ...`) joins the set additively if that costs a few lines, and is otherwise named in the doc's gaps.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`
- **Filesystem probes in the deny path never throw.** Review round 1 found `statSync(..., { throwIfNoEntry: false })` still throws ENAMETOOLONG, EACCES, and ELOOP, and the deny arm's catch then allows the call, so a word over 255 characters let a routed write through. Every probe goes through a helper that returns false on any error. Realpaths are used only to compare and remove duplicates, and output keeps the spelling the path was written in. Quoted words still split into pieces, because inline code (`node -e "process.chdir('src'); ..."`) names its directory inside a string, so a `--body "..."` string naming an existing directory can still cost one doc read. Value paths are reduced to unique values before `statSync`, and no cap is set, because a cap would drop a base silently and let a write through.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`, as corrected: the no-cap clause is superseded by the cap Decision, and the doc states the caps
- **PROPOSAL — Shell walk: read cd --, -L, and -P as moves into the target.** https://github.com/HunterMcGrew/PRISM/issues/705. `changeDir` in `lib/segments.mjs` reads `cd -- <dir>` as a move into a directory named `--`. The write gate doesn't read that tracked directory, but the commit gate and the git gates do, so the fix belongs to those gates.
  - → no promotion needed (filed as issue 705, and the fix belongs to the commit gate and the git gates, outside this change)

## Verification

verdict: done
base: 1e5d43c6
head: ebf197f678ac12768acd8a365ade208f107bac69

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.nFwpdYkGgp/typecheck.log |
| lint | pass | /tmp/tmp.nFwpdYkGgp/lint.log |
| test | fail | /tmp/tmp.nFwpdYkGgp/test.log |
| build | fail | /tmp/tmp.nFwpdYkGgp/build.log |
| format | n/a: not configured | none |
| patterns | pass | /tmp/tmp.nFwpdYkGgp/patterns.log |
| spec | fail | /tmp/tmp.nFwpdYkGgp/spec.log |
| catching | pass | /tmp/tmp.nFwpdYkGgp/catching.json |

### Failures

- test: scripts/ai-skills/approve-guard.test.ts
- build: scripts/ai-skills/approve-guard.test.ts
- spec: scripts/ai-skills/approve-guard.test.ts

## Review

- review round 1 at 0d4038ad: 1 critical, 4 major, 0 minor, 4 nit
- review round 2 at 9fad60ae: 0 critical, 2 major, 2 minor, 3 nit
- architect ruling at a6086df0: merge
  - prism-architect: "All four review round 2 findings are fixed in 4a02dbc0, 9d5b4d83 and efd52221, and the diff matches each claimed fix. `seen` now starts from the realpath of `cwd` alone, so a placed directory can still become a base, and a test pins `cd src; cd ..; git -C src checkout -- index.ts`. `MAX_VALUE_READINGS` is checked per segment before any value is resolved, and it shares one `OVERFLOW_DENY_REASON` with the move cap. Past the cap the hook denies, which over-denies rather than lets a write through. The doc's 'assignment or `command -p`' matches the code: `command` alone is a prefix word `stripCdPrefixWords` drops, so `command cd` is placed, while `FOO=1 cd` and `command -p cd` are reached only through `argv` and add their target without moving the arguments after them. All five mirror copies changed together. Nothing here reverses a ruling the person made or changes the approved outcome. The 14 approve-guard failures come from the `+` in this worktree's path, in a file the branch doesn't touch."
- architect ruling at 735417b8: merge
  - prism-architect: "735417b8 fixes the Windows failure at its cause: `scanPathShapedTokens` splits `C:/…/src` at the colon, and `listPlacedTokens` then resolved the stray `C` under the base. Leaving out absolute values, after taking a flag's value from after `=` and before scanning, loses nothing that matters, because an absolute value resolves to itself under any base and the command-wide scan already judges it. The change keeps the documented rule that an absolute argument is not gated, and it touches no other placement path."

## PR Readiness

Retro: .prism/retros/per-pr/prism-692.md
