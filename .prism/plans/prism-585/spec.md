---
title: Stop the approve guard and read gate from denying legitimate commands
ticket: PRISM-585
stage: spec
status: draft
---

## Requirements

1. Before any guard change, each recorded deny (PRISM-575 T10 and T11, the PRISM-550 inline comment, the PRISM-572 heredocs) is replayed against `approve-guard.mjs` as it stands at the plan's base commit, and `plan.md`'s `## Decisions` names the arm that fired for each, one line per deny. (AC-1)
2. When the top-level `tokenize` call in `inspectCommand` throws, or the nested `tokenize` call in `namesApprove`'s `catch` throws on a word the tokenizer already read, the approve guard denies only when the command, with every `"`, `'`, and `\` removed, holds the script-name shape: `approve.mjs` as `SCRIPT_WORD` matches it, or `approve` with a glob character directly before or after it. Otherwise it allows. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". (AC-2)
3. Every other approve-guard path is unchanged: the carriage-return check, the token arm's `TOKEN_UNREADABLE`, the nested fallback in `holdsTokenWord`, and every other verdict on a command the tokenizer reads. No existing line in `approve-guard.test.ts` is removed or changed. Hunter's ruling on 2026-11-28, to "Should that inner fallback switch to the same script-name check?": "Yes, widen it (Recommended)". (AC-3)
4. The accepted-false-denies paragraph in the `approve-guard.mjs` header names the new accepted deny: a command the tokenizer can't read that is not read-only and names `approve.mjs`, such as a `gh` or `post.mjs` comment quoting the script name. The header's fail-closed sentences describe the script-name fallback. (AC-3)
5. The write gate's deny message spells every doc's `cat` as an absolute, `/`-joined path, whatever the payload's `cwd` and the doc's root. (AC-4)
6. After a deny that names a doc under the session root, `cd <nested worktree> && <the remedy cat>` credits the session root, and the retried call passes. A control running the old relative spelling from the nested worktree still denies. (AC-4)
7. A worktree subagent whose payload `cwd` is the main checkout, denied on a target under the worktree, clears the deny by running the remedy as written, and the retry passes (F37). (AC-5)
8. After the docs are read inside a nested worktree through the remedy the deny named, `node <rel>/plan/commit.mjs "<subject>" <paths>` passes the write gate (F40). A control that reads the docs only through a worktree-relative `cat` still denies. If the absolute spelling cannot clear this, the build records a `proposed` AC adjustment rather than building around it. (AC-6)
9. The write gate's read-only proof treats `|`, `;`, `&`, `<`, `>`, `(`, and `)` inside single or double quotes as inert, so `grep "a|b" <routed path>` is proven read-only. `$` and backtick inside double quotes stay unsafe, an unquoted `| head` still gates, and none of the new cases modifies the scratch file the executable probe watches. (AC-7)
10. `checkShellReadSafe`, the read-credit channel's class test, is unchanged, so a quoted metacharacter earns no new read credit. (AC-7)
11. `hook-runtime.md` matches the code: the Approve guard section's fail-closed paragraph describes the script-name fallback and names the new accepted false deny, and the Write gate section says the remedy is spelled absolute and that quoted separators no longer break the proof, with `$` and backtick inside double quotes still unsafe. Its mirrors match. (AC-8)
12. `pnpm prism:check` exits 0. (AC-9)

## Design

Three independent fixes in two hook scripts, each with its own tests, then one doc pass. None changes an exported signature, so neither `.d.mts` sidecar changes.

**Replay first (requirement 1).** Each recorded command is fed to the guard at the base commit through the test harness's `runHook`. The stderr line `approve-guard hook: <error>, denying the command`, or its absence, shows whether the top-level fallback fired. A deny with no such line came from a readable-command arm, most likely the nested `/approve/i` fallback in `namesApprove`, which judges a word inside a command the tokenizer did read. That arm switches to the script-name predicate too, per requirement 2, and the replay line names it. The replay output lives in `plan.md`, not in a committed script.

**Approve guard fallback (requirements 2 to 4).** Two `catch` branches change, and only for the script's own name: the one after `tokenize(command)` in `inspectCommand`, and the one in `namesApprove`, which re-tokenizes a quoted word the tokenizer already read and throws on an apostrophe. `holdsTokenWord`'s nested fallback stays as it is. The token arm passes `context.unreadable`, so that context field stays for the token arm, and the script's default becomes a predicate instead of a regex: strip `"`, `'`, and `\`, then test `SCRIPT_WORD`, or `approve` directly beside a character from `GLOB_CHARS` (`*?[{`) or a closing `]` or `}`. The fallback shares `GLOB_CHARS`'s character set with the readable rule, not its definition: the readable rule tests the whole word for a glob character plus `approve` anywhere in it, while the fallback's adjacency test is narrower and needs `approve` directly beside one. `holdsCarriageReturn` keeps the broad `/approve/i` for the script, because a command holding `\r` may still tokenize, and every deny on a readable command stays fixed except the `namesApprove` fallback Hunter ruled on. The parser stays frozen, as the Approve guard section of `.prism/architect/_toolkit/hook-runtime.md` requires, so no tokenizer change rides along.

Controls that must still deny, each made unreadable by an unbalanced quote: plain `approve.mjs`, `appr"o"ve.mjs`, `appr\ove.mjs`, and `approve*`. Mention-only cases that must pass, each unreadable: a python heredoc printing the word, a grep proof for `approve`, and a memory append.

**Remedy spelling (requirements 5 to 8).** `spellDocPrefixFrom` loses its relative branch and returns `path.resolve(root, ARCHITECT_DIR_PREFIX)` joined with `/`, and its `cwd` parameter goes. `resolveDenyReason`'s JSDoc says why the spelling is absolute: a remedy run after a `cd` into a nested worktree, or from a shell whose directory differs from the payload's `cwd`, resolves a relative operand under the wrong root. An absolute operand already credits the root it sits under, per the read-credit rule in the Write gate section. `/` and `:` are inside `SHELL_READ_SAFE_CHARACTERS`, so the absolute `cat` stays both provable and creditable, including a Windows drive path after the `\` to `/` rewrite. The single-quoting of an operand that would split into several words is unchanged.

Existing assertions of the relative spelling in `hook-gate.test.ts` and `hook-gate-read-credit.test.ts` change, so the plan task that edits them carries `behavior change:`, as the commit gate's weakened-tests check requires. The F37 and F40 cases are new tests in `hook-gate-read-credit.test.ts`, built on that file's nested-worktree fixtures.

**Quoted metacharacters (requirements 9 and 10).** `checkShellProofSafe` blanks the seven characters inside quotes, then runs the class test as today. A small scan walks the command and tracks single and double quotes. Inside either kind it replaces `|;&<>()` with a space and leaves every other character, so `$` and backtick inside double quotes still fail the class. A command whose quotes don't balance is left as is, so the class test sees its raw metacharacters.

The blanked text feeds only the class test. `walkCommand` still parses the original command, and a run on 2026-11-28 confirmed it keeps a quoted `|`, `>`, `(`, or `;` inside one word: `grep "a|b" x.md` walks to the argv `grep`, `a|b`, `x.md`. So a quoted script handed to a command off the read-only list, such as `bash -c "a|b"`, still fails the head check. A quoted word on the list reaches a program only as data, bounded by the existing flag sets: `jq` has no write builtin, and `sed`, `sort`, and `uniq` are already absent from `SHELL_INSPECTION_COMMANDS`. The `SHELL_READ_SAFE_CHARACTERS` JSDoc, `checkShellProofSafe`'s JSDoc, and the class-test sentence in `parseUnprovenShellPaths`'s JSDoc each gain the quoted-character rule. `checkShellReadSafe` keeps the raw class, so read credit still needs a command with no metacharacter at all.

**Docs (requirement 11).** `.prism/architect/_toolkit/hook-runtime.md` is the source. The `.claude`, `.codex`, and `.cursor` copies are build output and regenerate through `pnpm prism:build`. The consumer copy under `templates/install/` is written in consumer voice and edited by hand: its Approve guard bullets "Shell it cannot read" and "Accident backstop, not a sandbox" change. Its Write gate section never states the relative spelling, so it needs no spelling edit. Every claim is walked against the code, per `.prism/rules/architect-doc-verification.md`.

**Open questions.** All three open questions from the spec stage were ruled by `prism-architect` on 2026-11-28: the recommended defaults hold.

## Affected systems

```text
scripts/ai-skills/hooks/approve-guard.mjs
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/approve-guard.test.ts
scripts/ai-skills/hook-gate.test.ts
scripts/ai-skills/hook-gate-read-credit.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
.prism/plans/prism-585/**
```
