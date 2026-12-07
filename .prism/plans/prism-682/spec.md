---
title: Write gate keeps the session checkout's docs when a later step can go back there
ticket: PRISM-682
stage: spec
status: draft
---

## Requirements

1. **REQ-1** After a leading `cd B &&`, a later step that can run in the session checkout A, or a directory above it, by any route other than a shell `cd` the walk places, keeps the cwd reading, so a write it makes is denied while A's routed docs are unread. Every shape the intent lists under Problem is denied: a program's directory flag (`env -C`, `env --chdir=`, `git -C`, `git --work-tree=`, `tar -C`, attached `-C<dir>`, `~`-relative values), an expansion (`"$OLDPWD"`, `${X:-cd} -`), a brace command word (`{cd,-}`), a `trap`, and inline code or an interpreter heredoc that changes directory. The Write gate section of `hook-runtime.md` and its four copies describe each check and the gap that remains. (intent AC-1, AC-4, AC-5)
2. **REQ-2** A later step with none of those routes keeps PRISM-671's behavior: the deny names only B's doc copies, and one read of each clears it. A directory flag that names B itself is such a step. The existing PRISM-671 cases in `hook-gate.test.ts` pass unchanged. (intent AC-2, AC-3)
3. **REQ-3** The content-hash read credit (PRISM-598) and the PRISM-585 worktree controls are unchanged: `hook-gate-read-credit.test.ts`, `hook-shell-walk.test.ts`, and `hook-segments.test.ts` pass, and the ticket's test diff only adds lines. (intent AC-3)

## Options considered

- **Chosen: a per-segment `checkStepCanReachCwd(segment, base, cwd)` inside `resolveLeadingCdBase`.** It returns true, and the function returns null to keep the cwd reading, on any route back to A. It can only add the cwd reading back, so a false match costs one extra doc read and never lets a write through. This is the intent's Approach, and the patch built from it passed the 16 bypass commands and 253 tests on 2026-12-06.
- **Rejected: fold the guards into PRISM-671 (#679).** Per the intent's Approach: they pushed #679 past the small limit after its last review round and would have landed in a gate unreviewed.
- **Rejected: restore the cwd reading after every leading `cd`.** Per the intent's Approach: it brings back the double read #679 removed for the common `cd <worktree> && tee <path>` case.
- **Chosen over the patch's own `~` handling: reuse `resolveDir` from `scripts/ai-skills/hooks/lib/segments.mjs`.** A repo search found it already resolves a directory "the way `cd` would", with `~` and `~/` read from `os.homedir()` and Windows drive paths mapped through `toHostPath`. `hook.mjs` already imports from that module, so calling it drops the patch's `node:os` import and its second copy of the `~` rule. It differs from the patch in two inputs. A `$` word returns null, but the expansion check has already caught it. A `~user` or `~user/...` value also returns null, where the patch resolved it as a relative name under `base`. Since the shell expands `~user` to that user's home, which can be or contain the session checkout, the design counts that null as reaching the cwd.

## Design

`resolveLeadingCdBase` in `scripts/ai-skills/hooks/hook.mjs` computes `base = path.resolve(cwd, target)` once, and for each later segment returns null when the existing unplaced-move test or `checkStepCanReachCwd` is true. Otherwise it returns `base` as today.

`checkStepCanReachCwd` reads the segment's `words`, `argv`, and `stdinTexts` (the walk's existing segment shape) and is true when:

- any command word, argument, or stdin body holds `$` or a backtick;
- a command word holds a brace or glob character, other than a bare `{`, `[`, or `[[`;
- a command word's basename is `trap`;
- an argument or body holds the word `cd`, `pushd`, `popd`, `chdir`, `cwd`, or `OLDPWD`, case-insensitive;
- an argument, read through `readDirectoryValues` (the word whole, after its first `=`, and each tail of a single-dash word) and resolved against `base` with `resolveDir`, is the cwd or a directory above it;
- a value from `readDirectoryValues` starts with `~` and `resolveDir` returns null for it (`~user`, `~user/...`). The gate can't tell where that home is, and a false match costs only one extra doc read.

The tests are the patch's two `runPreToolUseArm` cases in `scripts/ai-skills/hook-gate.test.ts`, added with no existing line changed. The case "a later step that can go back to the session checkout without a shell cd still gates there" gains one command, `cd B && git -C ~<user>/<path to A> checkout -- <file>`. Any unknown user, such as `~nobody/x`, works there, so the case does not depend on the real home directory. The doc change is the patch's edit to the Write gate section: the leading-`cd` paragraph names the checks, and "Four gaps survive" narrows the leading-`cd` gap to a script file that changes directory. One clause is added after "a value of `~` or one starting `~/` reads from the home directory": a value starting `~user`, whose home the gate can't place, counts as reaching the working directory. The `.claude`, `.codex`, `.cursor`, and install template copies carry the same edit as the `.prism` source, that clause included.

## Affected systems

```text
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/hook-gate.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
```

## Fit review

round 1: proceed with changes
  - Design (checkStepCanReachCwd, directory-flag check); a value from readDirectoryValues that starts with `~` and that resolveDir returns null for (`~user`, `~user/...`) counts as reaching the cwd, and the hook-gate.test.ts case gains one added `cd B && git -C ~<user>/<path to A> checkout -- <file>` command; the shell expands `~user` to that user's home, which can be or contain the session checkout, and neither the patch (which resolves it as a relative name under base) nor resolveDir (null) reads it, so it passes the gate today, and the intent's rule that a false match costs only one extra doc read makes the conservative reading the right one
round 2: proceed with changes
  - Design (doc change paragraph); add to the Write gate edit, in the `.prism` source and its `.claude`, `.codex`, `.cursor`, and install template copies, a clause after "a value of `~` or one starting `~/` reads from the home directory" saying that a value starting `~user`, whose home the gate can't place, counts as reaching the working directory; the spec now says "the doc change is the patch's edit", and the patch's sentence names only `~` and `~/`, so the shipped doc would leave out a check `checkStepCanReachCwd` makes, and AC-4 (the doc describes each check and matches the source) would grade unmet
round 3: proceed
