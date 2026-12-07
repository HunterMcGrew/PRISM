---
title: Write gate reads literal cd forms and git -C values it skips today
ticket: https://github.com/HunterMcGrew/PRISM/issues/692
stage: spec
status: draft
---

## Requirements

1. **REQ-1** `cd -- <dir>` is a move into `<dir>`: a leading `cd -- <dir> &&` replaces the working-directory reading the way a plain `cd <dir> &&` does, arguments after any top-level `cd -- <dir>` resolve under `<dir>`, and `cd -- <dir> && cat <doc>` earns read credit for `<dir>`'s copy. (intent AC-1, Proposed outcome)
2. **REQ-2** `cd <dir>` carrying redirects is a move into `<dir>`. The redirect operator, its target, and an fd digit before it are not operands. In the leading position, a redirect whose target is `/dev/null` or an fd duplicate (`>&1`, `2>&1`, `>&-`) leaves the leading-`cd` reading alone. Any other redirect keeps today's working-directory reading beside the `<dir>` reading, because the shell opens that file in the working directory before the move. (intent AC-2)
3. **REQ-3** `{ cd <dir> }` with no `;` is a move into `<dir>` for the arguments after it: a closing `}` word is not an operand when the segment opens with `{`. The leading-`cd` reading still requires the command's first word to be `cd`, so a command opening with `{` keeps its working-directory reading. (intent AC-3)
4. **REQ-4** A directory value after a leading `cd` that exists on disk is compared by realpath, so a symlink whose target is the working directory or a directory above it adds the working-directory reading back. A value that does not exist is compared as spelled, as today. (intent AC-4)
5. **REQ-5** A directory value naming an existing directory inside the session checkout, other than the working directory or a directory above it, adds that directory as one more base: the command's unproven tokens also resolve under it. This holds with and without a leading `cd`. Inside means the value's realpath sits under the realpath of the session's manifest root, and the nearest manifest root above the value is that root. (intent AC-5)
6. **REQ-6** A value under a nested worktree's own manifest root adds no base under REQ-5, so `cd <nested worktree> && <write>` still reads under the worktree alone, including when the command also carries `git -C <path inside the worktree>`. Every existing leading-`cd` and nested-worktree case in `hook-gate.test.ts` passes unchanged. (intent AC-6)
7. **REQ-7** `cd <dir> 2>/dev/null && cat <doc>` and `{ cd <dir> } && cat <doc>` still earn no read credit, because `>`, `{`, and `}` fall outside `SHELL_READ_SAFE_CHARACTERS` and the credit arm stops at that test before it reads any `cd`. A read-credit case pins both, beside the REQ-1 case that now credits. (intent Regression surface)
8. **REQ-8** Each shape in REQ-1 to REQ-5 has a `runPreToolUseArm` case in `hook-gate.test.ts` that fails at the base commit and passes at head: AC-1 to AC-3 with the session checkout's doc read, AC-4 and both AC-5 forms with the other checkout's doc read or with none read. AC-6 gains the nested `git -C` case. (intent AC-1 to AC-6)
9. **REQ-9** The Write gate section of `hook-runtime.md` names `cd -- <dir>`, `cd <dir> 2>/dev/null`, `{ cd <dir> }`, a symlinked directory value, and a subdirectory value as shapes the gate reads. It keeps variable targets, `eval` or function `cd`, and script files as gaps, and still holds the `cd "$DIR"` gap line. The `.claude`, `.codex`, `.cursor`, and `templates/install` copies match it after `pnpm prism:build`. (intent AC-7)

## Options considered

- **Literal `cd` forms: widen `resolveCdTarget`, and give it the segment's words without redirects** — chosen. The walk already computes those words (`argvWords` in `readItems`, `lib/segments.mjs`) and drops them before returning the segment, so exposing them as `commandWords` on `Segment` is the smallest way for `readCdMove` and the read-credit arm to see `cd <dir> 2>/dev/null` as `cd <dir>`.
- **Feed `segment.argv` to `readCdMove`** — rejected. `argv` also strips assignments and wrappers, so `FOO=1 cd <other>` and `command -p cd <other>` would become placed moves. The Write gate section of `hook-runtime.md` says both keep the working-directory reading, and `hook-gate.test.ts` pins them in "a write that can run without the leading cd still gates on the session checkout".
- **Rebuild redirect positions from `segment.words` inside `hook.mjs`** — rejected. `words` holds the fd digit and the target with no operator between them, so `hook.mjs` would guess at what `readItems` already knows.
- **The intent's directory-value approach: count a subdirectory or symlink value as reaching the working directory in `checkStepCanReachCwd`** — rejected for subdirectories, kept for symlinks (REQ-4). Reaching only sets `keepCwd`, and `resolveShellCandidatePaths` then resolves unproven tokens against `cwd`. `git -C <A>/src checkout -- index.ts` writes `<A>/src/index.ts`, and that reading yields `<A>/index.ts`, which `src/**` does not match. The no-`cd` form never calls `checkStepCanReachCwd` at all, because `resolveLeadingCdBase` returns null first. A probe against the base commit allowed both AC-5 forms, and REQ-5's extra base is what makes them deny.
- **Treat every existing directory value as a base, in any checkout** — rejected for this ticket. It would also close `cd <B> && git -C src checkout -- index.ts` inside B, and it needs no root lookup. But the approved outcome scopes the fix to the session checkout, so it goes to the report as a scope idea.
- **Only words after a known directory flag (`-C`, `--chdir`, `--dir`) count** — rejected. PowerShell's prefix binding already showed that a flag list can't stay complete (`readPowerShellCdArguments`), and `checkStepCanReachCwd` reads every word for the same reason.
- **Nested-root test: reuse `findRepoRoot` from `architect-route.mjs`** — chosen. `findRepoRoot(<value realpath>)` equal to the session root's realpath is exactly "no nested manifest root sits between them". It is async, so `resolveShellCandidatePaths` becomes async, with its one caller, `runPreToolUseArm`, already async and already holding `cwdRoot`. A sync copy of the walk was rejected as a second implementation of the same lookup.

## Design

**`cd` operands.** `Segment` in `lib/segments.mjs` and `lib/segments.d.mts` gains `commandWords`: every word as written, with redirect targets and the fd digit before a redirect removed, and assignments and wrappers kept. `readArgumentsAfterCd`, `resolveLeadingCdBase`'s later-segment loop, and `parseShellReadTargets` pass `commandWords` to `readCdMove` or `resolveCdTarget`. `checkSegmentWritesNoFile` keeps reading `words`, so a `cd` with a redirect is never proven read-only, because a redirect can write.

`resolveCdTarget` sets aside `-L` and `-P` as today, then one `--` that ends the options, then a last `}` word when the segment's first word opened with `{`. One operand must remain, and `checkCdTargetKnowable` still rejects `-`, `~`, `$`, and substitutions.

In `resolveLeadingCdBase`, `end` becomes the first top-level operator outside `REDIRECTS`, and the target comes from the opening walk segment's `commandWords`. `keepCwd` starts true when that segment's `redirects` hold a target other than `/dev/null` or an fd duplicate. That keeps the existing `cd ${B} > log && tee src/index.ts` case naming A's copies. The function also returns the `bases` list it builds, the leading target and each placed `cd` after it, for REQ-5.

**Directory values.** A small reader shared by `checkStepCanReachCwd` and the new scan yields a segment's value candidates: the pieces of its words, assignments, and stdin texts, each run through `readDirectoryValues`. The pieces are what `checkStepCanReachCwd` reads today.

- `checkStepCanReachCwd` resolves each value with `resolveDir`, and when the result exists, it compares `fs.realpathSync` of it against the realpath of `cwd`. The "cwd or a directory above it" rule is otherwise unchanged.
- A new `readSessionValueDirectories(command, bases, cwd, cwdRoot)` walks the command once. It skips segments that are directory moves (`readCdMove` not null), because a placed `cd` target is already a base and `cd src && make` must not gate on `src/make`. For each remaining value, under each base, it keeps the result when all of these hold:
  - `statSync` says it is a directory.
  - Its realpath sits under the realpath of `cwdRoot`.
  - It is neither `cwd` nor above it.
  - `await findRepoRoot(<realpath>)` equals `cwdRoot`'s realpath.
  The lookup is cached per directory for one call. `bases` is `[cwd]` without a leading `cd`, and the leading-`cd` `bases` with one.
- `resolveShellCandidatePaths(cwd, cwdRoot, call)` adds `unproven × valueDirectories` to its paths. It runs the scan only where it already places a leading `cd`: a POSIX command with no `\`, and a session with a manifest root. A command the walk cannot read gets no value directories. `resolveGateTargets` then judges each path against its own root and the session root as today, so the deny names the session checkout's copies.

**Doc.** The Write gate section of `hook-runtime.md` follows `writing-an-architect-doc.md` (every claim checked against source):

- the leading-`cd` paragraph names the three `cd` forms, the `/dev/null` and fd-duplicate exception, realpath comparison, and the subdirectory base;
- the "What clears it" paragraph names `cd -- <dir> &&` as a crediting form;
- "Four gaps survive" narrows its fourth gap: deleting or moving an existing directory inside the session checkout, named by a relative or absolute path, now gates on the routes under it through REQ-5. A nested worktree's root, a directory in another checkout, and every PowerShell command stay ungated.

`pnpm prism:build` regenerates the four mirror copies.

**What over-denies.** REQ-5 reads every word, so a command that is not proven read-only gains a base for each existing session directory it names. A false match costs a doc read, the trade the gate already makes. In the 2,859 Bash calls recorded in this repo's local session transcripts, 93 name such a directory somewhere in their text. That count comes from the filesystem as of 2026-12-07 and is an upper bound, because read-only-proven commands gain no candidates. Examples: `node --test scripts/ai-skills` now asks for `scripts/ai-skills/**`'s docs, and `rm -rf src` gates on `src/**`. Under REQ-4, the same transcripts hold no directory value whose realpath differs from its spelling. This checkout has no symlinks outside `node_modules`, and pnpm's `node_modules/<pkg>` links resolve inside the same checkout, so realpath cannot move a value across the inside-or-outside line here.

## Affected systems

```text
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/hooks/lib/segments.mjs
scripts/ai-skills/hooks/lib/segments.d.mts
scripts/ai-skills/hook-gate.test.ts
scripts/ai-skills/hook-gate-read-credit.test.ts
scripts/ai-skills/hook-segments.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
```

## Fit review

round 1: proceed with changes
