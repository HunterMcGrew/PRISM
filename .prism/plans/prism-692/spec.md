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
5. **REQ-5** A directory value read from a segment's words or assignments, or from a piece of one, that names an existing directory adds that directory's realpath as one more base. A heredoc or here-string body adds no base, because a base places only the command's argument words and redirect targets, which a body never moves. A value in a segment that is itself a `cd` move adds no base. A base equal to `cwd`, or to a base the command already has, adds nothing. Under each base, the gate resolves the argument words and redirect targets of every segment in the command, not only the segment that holds the value, because `export GIT_WORK_TREE=src; git checkout -- index.ts` sets the value in one segment and writes in the next. It places them the way `readArgumentsAfterCd` does: a command word never resolves under a base, and a dash word contributes only its value after `=`. So `make -C src` never gates on `src/make`. This holds with and without a leading `cd`, for a POSIX command the walk can read and the proof does not clear. Each resulting path is judged against its own root and the session root, as every candidate is today, so a base in the session checkout gates under the session checkout's routes. (intent AC-5)
6. **REQ-6** A base inside a nested worktree gates only under the worktree's routes. Each path is judged against its own root, the worktree, and against the session root, where it reads `.claude/worktrees/<name>/...` and no session route matches. So `cd <nested worktree> && <write>` still names only the worktree's doc copies, including when the command also carries `git -C <path inside the worktree>`. Every existing leading-`cd` and nested-worktree case in `hook-gate.test.ts` passes unchanged. (intent AC-6)
7. **REQ-7** `cd <dir> 2>/dev/null && cat <doc>` and `{ cd <dir> } && cat <doc>` still earn no read credit, because `>`, `{`, and `}` fall outside `SHELL_READ_SAFE_CHARACTERS` and the credit arm stops at that test before it reads any `cd`. A read-credit case pins both, beside the REQ-1 case that now credits. (intent Regression surface)
8. **REQ-8** Each shape in REQ-1 to REQ-5 has a `runPreToolUseArm` case in `hook-gate.test.ts` that fails at the base commit and passes at head: AC-1 to AC-3 run with the session checkout's doc read. AC-4 has two cases, both after `cd <other> &&` with the other checkout's doc read. One uses a symlink to the session root, which REQ-4 catches through the working-directory reading. The other uses a symlink to a session subdirectory, which REQ-5's base catches. AC-5 has one case with a leading `cd <other> &&` and one without. AC-6 gains the nested `git -C` case. REQ-5 also gets two cases. One shows that a command word alone doesn't gate under a base: `make -C src` is allowed when the only route is the exact path `src/make`. Under `src/**` the case would deny anyway, because the argument `src` joins itself as `src/src`, the same way `rm -rf src` gates. The other shows that a value set in one segment places the next segment's arguments: `export GIT_WORK_TREE=src; git checkout -- index.ts` denies. Two more cases pin what REQ-5 and REQ-9 leave out. `gh pr comment 12 --body-file - <<'EOF'` with `scripts/ai-skills` in the body and `scripts/ai-skills/**` routed is allowed. `rm -rf <absolute path of src>` with `src/**` routed is allowed. (intent AC-1 to AC-6)
9. **REQ-9** The Write gate section of `hook-runtime.md` names `cd -- <dir>`, `cd <dir> 2>/dev/null`, `{ cd <dir> }`, a symlinked directory value, and a directory value as a base as shapes the gate reads. It keeps variable targets, `eval` or function `cd`, and script files as gaps, and still holds the `cd "$DIR"` gap line. Its fourth gap, about deleting or moving a directory, reads as the Doc paragraph in Design quotes it. One `hook-gate.test.ts` case shows `rm -rf src` denied with `src/**` routed, and another shows `rm -rf scripts` allowed with only `scripts/ai-skills/**` routed. The `.claude`, `.codex`, `.cursor`, and `templates/install` copies match it after `pnpm prism:build`. (intent AC-7)

## Options considered

- **Literal `cd` forms: widen `resolveCdTarget`, and give it the segment's words without redirects** — chosen. The walk already computes those words (`argvWords` in `readItems`, `lib/segments.mjs`) and drops them before returning the segment, so exposing them as `commandWords` on `Segment` is the smallest way for `readCdMove` and the read-credit arm to see `cd <dir> 2>/dev/null` as `cd <dir>`.
- **Feed `segment.argv` to `readCdMove`** — rejected. `argv` also strips assignments and wrappers, so `FOO=1 cd <other>` and `command -p cd <other>` would become placed moves. The Write gate section of `hook-runtime.md` says both keep the working-directory reading, and `hook-gate.test.ts` pins them in "a write that can run without the leading cd still gates on the session checkout".
- **Rebuild redirect positions from `segment.words` inside `hook.mjs`** — rejected. `words` holds the fd digit and the target with no operator between them, so `hook.mjs` would guess at what `readItems` already knows.
- **The intent's directory-value approach: count a subdirectory or symlink value as reaching the working directory in `checkStepCanReachCwd`** — rejected for subdirectories, kept for symlinks (REQ-4). Reaching only sets `keepCwd`, and `resolveShellCandidatePaths` then resolves unproven tokens against `cwd`. `git -C <A>/src checkout -- index.ts` writes `<A>/src/index.ts`, and that reading yields `<A>/index.ts`, which `src/**` does not match. The no-`cd` form never calls `checkStepCanReachCwd` at all, because `resolveLeadingCdBase` returns null first. A probe against the base commit allowed both AC-5 forms, and REQ-5's extra base is what makes them deny.
- **Treat every existing directory value as a base, in any checkout** — chosen. `resolveGateRoots` already judges each candidate against `findRepoRoot(dirname(path))` and the session root. So a base needs no root test of its own, and the nested-worktree case holds without one. It also closes `cd <B> && git -C src checkout -- index.ts` inside B, the same miss in another checkout. This widening goes beyond the session checkout the intent names, so the plan records it as a scope change.
- **Only a directory inside the session checkout, with no nested manifest root between, counts as a base** — rejected, and kept as the fallback if the wider rule's over-deny proves too costly. It needs an async `findRepoRoot` per value, and it makes `resolveShellCandidatePaths` async to catch a case `resolveGateRoots` already handles. On the recount below, it would remove only the 8 commands whose added docs belong to another checkout.
- **Only words after a known directory flag (`-C`, `--chdir`, `--dir`) count** — rejected. PowerShell's prefix binding already showed that a flag list can't stay complete (`readPowerShellCdArguments`), and `checkStepCanReachCwd` reads every word for the same reason.

## Design

**`cd` operands.** `Segment` in `lib/segments.mjs` and `lib/segments.d.mts` gains `commandWords`: every word as written, with redirect targets and the fd digit before a redirect removed, and assignments and wrappers kept. `readArgumentsAfterCd`, `resolveLeadingCdBase`'s later-segment loop, and `parseShellReadTargets` pass `commandWords` to `readCdMove` or `resolveCdTarget`. `checkSegmentWritesNoFile` keeps reading `words`, so a `cd` with a redirect is never proven read-only, because a redirect can write.

`resolveCdTarget` sets aside `-L` and `-P` as today, then one `--` that ends the options, then a last `}` word when the segment's first word opened with `{`. One operand must remain, and `checkCdTargetKnowable` still rejects `-`, `~`, `$`, and substitutions.

In `resolveLeadingCdBase`, `end` becomes the first top-level operator outside `REDIRECTS`, and the target comes from the opening walk segment's `commandWords`. `keepCwd` starts true when that segment's `redirects` hold a target other than `/dev/null` or an fd duplicate. That keeps the existing `cd ${B} > log && tee src/index.ts` case naming A's copies. The function also returns the `bases` list it builds, the leading target and each placed `cd` after it, for REQ-5.

**Directory values.** A small reader shared by `checkStepCanReachCwd` and the new scan yields a segment's value candidates: the pieces of its words and assignments, each run through `readDirectoryValues`. `checkStepCanReachCwd` also passes the segment's stdin texts to it, as it does today. `readValueDirectories` does not.

- `checkStepCanReachCwd` resolves each value with `resolveDir`, and when the result exists, it compares `fs.realpathSync` of it against the realpath of `cwd`. The "cwd or a directory above it" rule is otherwise unchanged.
- A new `readValueDirectories(command, bases, cwd)` walks the command once and stays synchronous. It skips segments that are directory moves (`readCdMove` not null), because a placed `cd` target is already a base and `cd src && make` must not gate on `src/make`. It reads no `stdinTexts`, because a heredoc or here-string body never holds an argument a base would place. It resolves each remaining value with `resolveDir` against each base, and keeps the realpath of every result that `statSync` says is a directory, except `cwd` and the bases themselves. Resolved value paths are reduced to unique values before `statSync`, so each distinct path is checked once. `bases` is `[cwd]` without a leading `cd`, and the leading-`cd` `bases` with one.
- The tokens placed under each value directory come from every walked segment's arguments and redirect targets, read as `readArgumentsAfterCd` reads them. The command word is skipped. A dash word contributes only its value after `=`. Each word then passes through `scanPathShapedTokens`. Extract that placement into one helper both readers call, so the rule that a command word or flag name never resolves under a directory has one implementation.
- `resolveShellCandidatePaths` stays synchronous and keeps its signature. When the command has unproven tokens, it adds the placed tokens under each value directory to its paths. It runs the scan where it already places a leading `cd`: a POSIX command with no `\`. A command the walk cannot read gets no value directories. `resolveGateTargets` then judges each path against its own root and the session root, unchanged. That is what gates a base under the checkout it sits in, and what keeps a nested worktree's base out of the session checkout's routes.

**Doc.** The Write gate section of `hook-runtime.md` follows `writing-an-architect-doc.md` (every claim checked against source):

- The leading-`cd` paragraph names the three `cd` forms, the `/dev/null` and fd-duplicate exception, the realpath comparison, and the directory-value base. The base applies with or without a leading `cd`.
- It adds this text under the directory-value base: "A base comes from the command line's words and assignments, never from a heredoc or here-string body. A quoted word is still split into pieces, because inline code names its directory inside a string. So a prose flag such as `--body "..."` that names an existing directory can add a base and ask for a doc read."
- The "What clears it" paragraph names `cd -- <dir> &&` as a crediting form, and says the redirect and brace forms earn no credit because they fail the read-safe class.
- "Four gaps survive" replaces its fourth gap's directory sentences with this text: "Deleting or moving a directory gates when a route matches the directory's own path. Since the directory-value base, it also gates when a route matches what one of the command's relative argument words resolves to under that directory. That is how `rm -rf src` gates with `src/**` routed: `src` resolves under itself to `src/src`. An absolute argument resolves to itself, so `rm -rf /abs/repo/src` is not gated. Neither is a directory above a deeper route (`rm -rf scripts` with only `scripts/ai-skills/**` routed), a nested worktree's root, or any PowerShell command."
- The gaps also name what REQ-5 does not read: a PowerShell `-C` value, a command the walk cannot read, and a directory spelled inside inline code that the piece split does not isolate.

`pnpm prism:build` regenerates the four mirror copies.

**What over-denies.** REQ-5 reads every word for values, so a command the proof does not clear gains a base for each existing directory it names. A false match costs a doc read, the trade the gate already makes. The recount below is approximate: it replays the 2,859 Bash calls in this repo's local session transcripts against the filesystem as of 2026-12-07, and approximates the gate's tokenizer and read-only proof. It also undercounts worktree sessions, because most worktrees those calls ran in are gone.

- 223 calls name an existing directory other than `cwd`, and 129 of those directories sit under a manifest root.
- 26 calls (under 1 percent) gain a routed doc the current reading never asks for: 18 from the session checkout's routes and 8 from another checkout's. Resolving every word, command words included, gave 30 (18 and 12). Leaving command words and flag names out drops only calls from another checkout.
- **Most of the 26 are reads the proof cannot clear because of a pipe or a `;`**, such as `grep -rn x scripts/ai-skills | head`. `PATH_SHAPED_RUN` makes every bare word path-shaped, so the argument `x` resolves to `scripts/ai-skills/x`, and the operand joins itself as `scripts/ai-skills/scripts/ai-skills`. `scripts/ai-skills/**` matches both. The rest are scripts, and commands run from a nested worktree that name the main checkout's path and so ask for the main checkout's docs.
- Each costs one read per doc per scope, and the credit stays. Neither class is a loop or a deny that a read can't clear, so the wider rule stands. The session-only fallback would remove only the 8 other-checkout calls.

Under REQ-4, the same transcripts hold no directory value whose realpath differs from its spelling. This checkout has no symlinks outside `node_modules`, and pnpm's `node_modules/<pkg>` links resolve inside the same checkout.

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
round 2: proceed with changes
round 3: proceed
