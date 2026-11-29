---
title: Share write-gate read credit across worktrees, keyed by doc content
ticket: PRISM-598
stage: spec
status: draft
---

## Requirements

1. Each root's route-state directory is the realpath of `git rev-parse --path-format=absolute --git-common-dir`, resolved once per root per hook process and cached. A root outside any git repo, a `git` call that fails, or a common dir that fails `fs.access(dir, W_OK)` uses `<root>/.prism/`. (AC-4, AC-10)
2. `architect-route-state.<scope>.json`, its `.tmp`, and its `.lock` directory all sit in that directory, so every worktree of one repo shares one state file per scope. Neither checkout's `.prism/` gains an `architect-route-state` file while the common dir is usable. (AC-4)
3. A credit records `{doc, root, hash}`: the doc value relative to `.prism/architect/`, the realpath of the root it was read under, and the sha256 hex of that root's copy of the doc, read from disk when the credit is saved. (AC-1, AC-2, AC-3)
4. A credit clears its doc at a root whose realpath equals the credit's `root`, whatever the doc's current text. (AC-3)
5. A credit clears its doc at any other root only when that root's copy of the doc hashes to the credit's `hash`. A doc with no same-root credit and no matching hash stays unread, and the deny names it. (AC-1, AC-2)
6. A `read` entry that is not an object with string `doc`, `root`, and `hash` fields clears nothing, so a pre-598 state file costs one re-read per doc and never allows a write. (AC-9, intent Decision on old-format entries)
7. The announce arm counts a doc as read by the same rule as the deny arm (requirements 4 and 5), so a doc credited in one worktree with matching text is not announced in another. `announced` and `umbrellaAcks` stay keyed by doc path and shared across worktrees in a scope.
8. `PostCompact` deletes every `architect-route-state.<session>.` file ending `.json` in the session root's state directory, as resolved by requirement 1, so one compaction clears the scope and its subagent scopes in every worktree sharing that directory. A sibling session whose id only starts with the same characters keeps its file. (AC-5)
9. Every save sweeps the state directory for `architect-route-state.*` `.json`, `.json.tmp`, and `.json.lock` entries older than 24 hours, and also runs the existing `pruneStaleRouteState(repoRoot)` so leftover `.prism/architect-route-state.*` files age out. (intent Decision on old state files)
10. `prism update` stops appending `.prism/architect-route-state.*.json` and `.prism/architect-route-state.*.json.tmp` to a consumer's `.gitignore`, keeps appending the two `git-gates-state` lines, and never removes a line already present. (AC-6)
11. `hook.mjs` changes only inside `runPostCompactArm` and its import block from `./architect-route.mjs`. `resolveUnreadDocs`, `resolveArchitectNag`, `resolveUmbrellaSpeedBump`, and `pruneStaleRouteState` keep their parameter lists, and `scripts/ai-skills/hooks/git-gates.mjs` does not change. (AC-7)
12. The canonical `hook-runtime.md` State file paragraph and the "Read credit follows the same split" sentence in its Write gate section describe the common-dir location, the non-git and unwritable fallback, the credit rule, and the shared `PostCompact` reset, verified against the source. The Umbrella-section speed bump paragraph's "`PostCompact` deletes the state file" sentence and the `.gitignore` sentence agree with the change. The curated install twin carries the same claims. (AC-8)
13. Existing write-gate, read-credit, umbrella, and update tests keep every case. A case that asserts the old location or the old `.gitignore` lines is updated to the new behavior, not removed. (AC-9)
14. The runtime stays zero-dependency `.mjs`, importing only `node:` builtins and its siblings. (intent outcome)

## Design

### State directory resolver (`architect-route.mjs`)

A new exported `resolveRouteStateDir(repoRoot): Promise<string>` owns the location rule, with a module-level `Map<string, Promise<string>>` cache keyed by `repoRoot`.

1. Run `git -C <repoRoot> rev-parse --path-format=absolute --git-common-dir` through `node:child_process` `execFile`, with `GIT_DIR`, `GIT_WORK_TREE`, and `GIT_COMMON_DIR` removed from the child's env so a hook launched from inside a git hook or a scripted shell resolves the root's own repo. stderr is ignored.
2. Realpath the trimmed output. `realpathSync.native` matches the other common-dir readers (`approve-guard.mjs`, `git-hooks/install.mjs`); what matters is that roots and dirs are compared after the same call.
3. `fs.access(dir, fs.constants.W_OK)`. On success return the dir. On any failure in steps 1 to 3 return `path.join(repoRoot, ".prism")`.

`buildStateFilePath` becomes async and joins the resolved directory with the existing file name. `loadRouteState`, `saveRouteState`, and `withRouteStateLock` keep their `(repoRoot, scopeId, ...)` signatures and await it, so every caller picks up the new location without a signature change. The resolver is the one import `hook.mjs` gains.

The existing helper in `git-hooks/install.mjs` is not imported, because that module is the git hooks installer and pulling it into every gate process couples two entry points for one short call. Three small readers of the same `git` command is the accepted cost, per the "three similar lines" rule in `code-standards.md`.

### Credit shape and the clear rule

`read` becomes an array of `{doc, root, hash}` objects. `loadRouteState` keeps returning `read` as an array and keeps its tolerance for unreadable files. Entries that fail the shape check in requirement 6 are dropped on load, so the next save writes only well-formed entries.

`creditAndAnnounce` computes the credit on a credited read: `root` is the realpath of `repoRoot`, and `hash` is `node:crypto` sha256 over the bytes of `<repoRoot>/.prism/architect/<doc>`. A read that fails, such as a doc deleted between the `Read` and the hook, saves no credit, which costs one re-read. The new entry replaces any entry with the same `doc` and `root`, so a re-read after an in-place edit refreshes the recorded hash, and entries for other roots stay.

One private helper, such as `checkDocCredited(state, repoRoot, doc)`, decides both arms:

- Any entry with `entry.doc === doc` and `entry.root === realpath(repoRoot)` credits it.
- Otherwise, if any entry has `entry.doc === doc`, hash this root's copy once and credit it when some entry's `hash` matches. A doc with no entry at all is never hashed.

`resolveUnreadDocs` and `creditAndAnnounce` call it in place of today's `readSet.has(doc)`. The realpath of each root and each computed hash are cached per process, because the shell arm asks about every path-shaped token and an uncached hash per token would read the same doc many times.

### Sweep

A new private function runs the same 24-hour rule over a state directory that is not `<repoRoot>/.prism`. `saveRouteState` calls it in that case, then calls the unchanged `pruneStaleRouteState(repoRoot)` either way, which keeps reaping the `.prism/` family, leftover pre-598 files included. `pruneStaleRouteState` and `git-gates.mjs` stay byte-for-byte as they are, because PRISM-599 edits `git-gates.mjs` and a shared signature change would collide with it. The new function repeats the short directory loop rather than extracting a helper out of `pruneStaleRouteState`, which would edit its body.

### `PostCompact` (`hook.mjs`)

`runPostCompactArm` replaces `const stateDir = path.join(repoRoot, ".prism")` with `const stateDir = await resolveRouteStateDir(repoRoot)`, and its comment follows. The prefix filter, the trailing-dot rule, and the error handling stay. In the fallback case each root keeps its own `.prism/` file, so the reset clears only the session root's file there, as it does today.

### `.gitignore` lines (`update.ts`)

`HOOK_STATE_GITIGNORE_LINES` drops its two `architect-route-state` entries. The append stays append-only, so an existing consumer's lines are left in place. PRISM's own root `.gitignore` keeps its lines for leftover files and is not edited.

The cold-start leg in `hook-gate.test.ts` asserts the delivered lines and uses the `architect-route-state` line as its negative control, so that control moves to a `git-gates-state` line. These edits to `update.test.ts` and `hook-gate.test.ts` remove assertion lines, so the plan task that owns them carries `behavior change:` for the commit gate's weakened-tests check.

### Tests

New cases go in `scripts/ai-skills/hook-gate-read-credit.test.ts`, each run through `hook.mjs` over stdin as the file's existing cases are, in a temp dir that is `git init`-ed with a committed manifest and doc and a `git worktree add` worktree:

- AC-1: read under the main root, `Write` under the worktree root, allow. Control: no read, deny naming the doc.
- AC-2: worktree copy edited, deny naming the doc. Then a `Read` of the worktree copy, allow.
- AC-3: read, rewrite the doc on disk, same-root `Write` allows. Control: a worktree with the old text allows, one with the new text denies.
- AC-4: the state file is listed in the common dir and in neither `.prism/`. Control: a non-git temp dir keeps `<root>/.prism/` and still gates.
- AC-5: credit both roots for `<session>` and `<session>.<agent>`, send `PostCompact`, both `Write`s deny. A sibling session keeps its credit.
- AC-10: the common dir set to mode `0o555`, deny then allow with the file in `<root>/.prism/`. Skipped when `process.getuid?.() === 0` and on Windows, where the mode does not block writes.

Existing cases run in `mkdtemp` dirs under the OS temp dir with no `git init`, so they take the `.prism/` fallback and keep passing with no location change. Any existing case that sits in a git repo and reads the state file by path is pointed at the resolved directory instead, with no case removed.

The `architect-route.d.mts` sidecar gains `resolveRouteStateDir` and the `{doc, root, hash}` element type for `ArchitectRouteState.read`.

### House rules followed

- Zero-dependency `.mjs` with a `.d.mts` sidecar: `hook-runtime.md`, Hook-runtime ownership and recovery.
- State is a cache, not a record, and an unrecognized file reads as absent: `hook-runtime.md`, State file paragraph.
- Under-credit beats over-credit: the `credit` JSDoc on `resolveArchitectNag`, and the write gate's "over-denies on purpose" paragraph in `hook-runtime.md`.
- The canonical architect doc changes first and its curated twin is edited by hand, with platform copies rebuilt by `pnpm prism:build`: `install-layout.md`, Curated seed twins.
- Architect-doc claims are source-verified: `.prism/rules/architect-doc-verification.md`.

### Risks

- **A sandbox that keeps `.git` read-only for hooks.** Codex workspace-write mode may, and nobody has probed it. `access(W_OK)` catches a read-only mount (`EROFS`) and a mode bit (`EACCES`). It is unverified whether a Landlock- or Seatbelt-style sandbox lets `access` report writable while the write itself fails. In that case every save throws, credit never sticks, and the gate denies the same doc on every retry. Fallback: `PRISM_HOOK_DENY_DISABLE=1` gets the session through, and the fix is a real write probe in the resolver, such as `mkdir` and `rmdir` of a uniquely named directory, which stays inside the approved "can't be written" outcome.
- **`git rev-parse` spawn cost.** One spawn per root per hook process, two at most for a nested worktree, unmeasured. The build measures the median wall time of a `PreToolUse` `Write` through `hook.mjs` before and after, in a git temp repo, and records both numbers in the plan. If the added time looks material, the question goes to `prism-architect` before any change, because the alternative, reading `.git` and `commondir` by hand, was rejected in the intent.
- **Over-allow.** A wrong root comparison or hash check lets a write through unread. Every new case carries its deny control, and realpath on both sides of the root compare covers a symlinked worktree path.

## Affected systems

```text
scripts/ai-skills/hooks/architect-route.mjs
scripts/ai-skills/hooks/architect-route.d.mts
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/hook-gate-read-credit.test.ts
scripts/ai-skills/hook-gate.test.ts
scripts/ai-skills/architect-route.test.ts
scripts/ai-skills/umbrella-speed-bump.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
```
