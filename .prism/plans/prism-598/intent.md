---
title: Share write-gate read credit across worktrees, keyed by doc content
ticket: PRISM-598
stage: intent
status: draft
size: standard
---

<!--
Copy this file to .prism/plans/<ticket>/intent.md as is, then fill each section. Only a script changes status.

Frontmatter:
- title: a short name for the work.
- ticket: the ticket ID or URL from your tracker. Plan lookup reads this line.
- size: small, standard, or epic. Use small only for code-only work with no design whose diff fits the small limits: at most 100 added product lines, one new product file, one area, and no stop path. Use epic only inside an epic-<id>/ folder, for work split into several stories under one tracker parent.
- Leave status at draft. Only the approval script changes it, after the person approves.

The approval script reads the section headings below by name, so keep them exactly as written.
-->

## Problem

The write gate's read credit is stored per checkout, so a session that works across git worktrees reads the same architect doc once per worktree before the gate lets it write there. The doc text is usually identical in every worktree, so the extra reads buy nothing. Each claim below was checked against the source at `d357d412`.

- **Where credit lives.** `buildStateFilePath` in `scripts/ai-skills/hooks/architect-route.mjs` puts the state at `<repoRoot>/.prism/architect-route-state.<scope>.json`. `<repoRoot>` is whichever root the path is judged under, and `resolveGateRoots` in `hook.mjs` judges each path under the session's root and the path's own root. A worktree nested under `.claude/worktrees/<name>/` is its own root, so it has its own state file.
- **What credit is.** The `read` array holds bare doc paths such as `_toolkit/hook-runtime.md`, and `resolveUnreadDocs` clears a doc when its path is in that root's array. Nothing ties a credit to the text that was read.
- **The cost, observed.** In one session, agents re-read the same 4 to 7 architect docs once per worktree before each gated command. Writing this intent reproduced it: from the main checkout, a command touching the worktree's plan folder was denied until `spec-editing.md`, `writing-a-plan.md`, `plan-authoring.md`, and `audit-workflow.md` were read under both roots, and `skills-ecosystem.md` and `hook-runtime.md` were each read twice for the same reason.
- **A correction to the issue.** The issue says the approval token and hook log already live in the git common dir. They don't: `plan/chat-approval.mjs` and `lib/hook-log.mjs` both resolve `git rev-parse --absolute-git-dir`, which is each worktree's own git dir, so a session in another worktree can't reach them. The common dir would be a new location for runtime state. `git-hooks/install.mjs` already resolves it, with `--path-format=absolute --git-common-dir`.

## Proposed outcome

- A doc read in one worktree clears the write gate in another worktree of the same repo while that worktree's copy has the same text.
- A doc whose text differs in the other worktree still needs one read of that worktree's copy.
- Within one worktree, the gate behaves as it does today: a doc the scope read there stays credited there after the scope edits it.
- Every worktree of one repo shares one state file per scope, in the git common dir, with its lock and `.tmp` beside it. A root outside any git repo keeps today's `<root>/.prism/` location.
- `PostCompact` clears the scope's state, and its subagents', in that shared location, so a compaction resets credit in every worktree at once.
- New installs stop receiving the two `architect-route-state` `.gitignore` lines, because the file no longer sits in the working tree. The `git-gates-state` lines stay.
- `hook-runtime.md` § State file and § Write gate ("Read credit follows the same split") describe the new location and credit rule, verified against the source.
- The runtime stays zero-dependency `.mjs`, and no gate allows a write whose routed doc differs from every copy the scope has read.

## Approach

Chosen: Resolve each root's git common dir once per process and keep `architect-route-state.<scope>.json` there. Each credit records the doc, the root it was read under, and a sha256 of the bytes read. A credit clears that doc at its own root whatever the hash, as today, and at any other root only when that root's copy hashes the same.
Rejected: Key credit to the main checkout's root, as the issue records: on a branch that edits an architect doc, reading main's copy would clear a write gated on the branch's different text. Also rejected, pure `<doc>@<hash>` credit with no root: a scope that edits a doc it has read would have to re-read it before every later gated write, and re-crediting on the scope's own edit needs `PostToolUse` to see `Edit` and `Write`, a registration change every consumer would pick up.
Unknown: Whether a host sandbox, such as Codex's workspace-write mode, lets a hook write into the git common dir. The approval token is written into a git dir by a hook today, which suggests it does, but that is the per-worktree git dir and nobody has probed the common dir. Also unchecked: the added cost of one `git rev-parse` spawn per root per hook process.

## Regression surface

- **Over-allow is the risk that matters.** A wrong root comparison or hash check would let a write through on a doc the scope never read in that text. The cross-worktree tests (AC-1, AC-2) each carry the deny case as a control.
- **Shared state between worktrees.** `announced` and `umbrellaAcks` stay keyed by doc path, so a doc announced, or a heading acknowledged, in one worktree is not repeated in another within the same scope. The deny still names every unread doc, so this costs a nag and never a gate.
- **Concurrency.** Worktrees in one scope now share one lock. `withRouteStateLock` already serializes every hook process in a scope, so this adds contention only when one scope runs tools in two worktrees at once.
- **`pruneStaleRouteState` is shared.** `git-gates.mjs` calls it with its own prefix to reap `.prism/git-gates-state.*`. That family stays in `.prism/`, so its sweep has to keep reading `.prism/` after the route-state sweep moves.
- **Upgrade.** Old state files in `.prism/` are no longer read, so the first session after the update re-reads each doc once. A session that mixes a pre-598 runtime copy with this one keeps two state files and re-reads, and never over-allows.
- **Tests that name the old path.** `architect-route.test.ts`, `hook-gate.test.ts`, `hook-gate-read-credit.test.ts`, `umbrella-speed-bump.test.ts`, and `update.test.ts` reference `architect-route-state`. Their existing cases must pass with only the location changed.
- **PRISM-599 lands after this and also edits `hook.mjs`.** This ticket changes `runPostCompactArm` and nothing else in `hook.mjs`, so `resolveGateRoots`, `judgeRoot`, and gate delegation stay as 599 will find them.

## Security surface

The ticket loosens when a gate clears, so its one risk is an over-allow, covered above. It adds no input, endpoint, or secret. The state file moves from the working tree into the git common dir, where `git status` never shows it and nothing commits it. An agent could still hand-write credits into it, as it can into today's file, so the gate stays friction and not a wall. A hash only proves two copies match; it carries no secret, so a collision buys nothing an agent couldn't get by editing the file.

## Design

not needed — no UI. The change is in hook scripts, the update script, tests, and one architect doc.

## Acceptance criteria

`REQ-n` is a bullet of issue 598: REQ-1 move the state into the git common dir, REQ-2 key credit by content hash, REQ-3 move the `PostCompact` sweep and `.gitignore` lines with the file, REQ-4 rewrite `hook-runtime.md` § State file and § Write gate, and REQ-5 the issue's done-when line.

**Background:** a git repo with PRISM's manifest and a linked worktree of it, each holding the same routed docs, and a hook scope that starts with no credit.

- [ ] **AC-1** When the scope reads a routed doc in full in the main checkout, and then writes a path in the worktree gated on that doc while the worktree's copy has identical text, Then the write is allowed. (REQ-2, REQ-5)
  - Evidence (machine): a new case in `scripts/ai-skills/hook-gate-read-credit.test.ts` that runs `git worktree add`, pipes a `PostToolUse` `Read` of the doc under the main root into `hook.mjs`, then a `PreToolUse` `Write` under the worktree → allow. Control: the same `Write` with no prior read → deny naming the doc · UNMET looks like: the write is denied after the read, or the control allows.
- [ ] **AC-2** When the worktree's copy of that doc differs from the copy the scope read, Then the worktree write is denied naming the doc, and after the scope reads the worktree's copy the same write is allowed. (REQ-2, REQ-5)
  - Evidence (machine): a case in the same file that edits the worktree's copy before the `Write` → deny naming the doc; then a `Read` of the worktree's copy → the retried `Write` allows · UNMET looks like: the first write allows, or the retry still denies.
- [ ] **AC-3** When the scope reads a doc in one checkout, the doc's text then changes in that same checkout, and the scope writes a gated path there, Then the write is allowed, as it is today. (REQ-2)
  - Evidence (machine): a case that reads the doc, rewrites the file on disk, then sends a `Write` under the same root → allow. Control: a different checkout with the old text still clears through the recorded hash, and one with the new text denies · UNMET looks like: the same-root write denies after the edit.
- [ ] **AC-4** When the scope earns credit from inside the worktree, Then the state file sits in the repo's git common dir, and neither checkout's `.prism/` holds an `architect-route-state` file. (REQ-1)
  - Evidence (machine): after the credited read, list `git rev-parse --path-format=absolute --git-common-dir` → one `architect-route-state.<scope>.json`; list both `.prism/` dirs → no such file. Control: the same flow in a directory with no git repo writes `<root>/.prism/architect-route-state.<scope>.json` and the gate still denies, then clears, as today · UNMET looks like: the file lands in a `.prism/`, or the non-git root stops gating.
- [ ] **AC-5** When `PostCompact` fires for a session whose scope, and a subagent scope of it, earned credit in both checkouts, Then a gated write in either checkout is denied again. (REQ-3)
  - Evidence (machine): a case in `hook-gate-read-credit.test.ts` that credits under both roots for `<session>` and `<session>.<agent>`, pipes a `PostCompact` payload into `hook.mjs`, then sends a `Write` in each checkout → deny in both. A sibling session whose id starts with the same characters keeps its credit · UNMET looks like: either write allows, or the sibling's credit is lost.
- [ ] **AC-6** When `prism update` writes a fresh consumer's `.gitignore`, Then it holds the two `git-gates-state` lines and no `architect-route-state` line, and an existing consumer's `architect-route-state` lines are left as they are. (REQ-3)
  - Evidence (machine): `scripts/ai-skills/update.test.ts` asserts both cases and passes · UNMET looks like: a fresh install gets an `architect-route-state` line, or an existing one loses its lines.
- [ ] **AC-7** `hook.mjs` changes only inside `runPostCompactArm` and the imports it needs, so PRISM-599's scope is untouched. (REQ-3)
  - Evidence (machine): `git diff origin/main -- scripts/ai-skills/hooks/hook.mjs` → every hunk falls inside `runPostCompactArm` or the import block. Control: the same command shows the `runPostCompactArm` hunk, so the diff is reading the right file · UNMET looks like: a hunk in `resolveGateRoots`, `judgeRoot`, or any other function.
- [ ] **AC-8** `hook-runtime.md` § State file and § Write gate describe the common-dir location, the non-git fallback, the credit rule (same root clears, another root needs a matching hash), and the shared `PostCompact` reset, and no doc outside plan history still places route state at `.prism/architect-route-state` as current. (REQ-4)
  - Evidence (human): the review's architect-doc pass walks each changed claim against `architect-route.mjs` and `hook.mjs` and finds none diverged or missing; `grep -rn "\.prism/architect-route-state" --exclude-dir=node_modules --exclude-dir=.git .` → hits only in `.prism/plans`, `.prism/archived`, legacy-sweep code and its tests, and the `.gitignore` lines kept for old files · UNMET looks like: a diverged or missing claim, or a doc still stating the old location as current.
- [ ] **AC-9** Existing write-gate, read-credit, umbrella, and update tests pass with no case removed. (REQ-1, REQ-2)
  - Evidence (machine): `git diff origin/main` on the four test files named under Regression surface shows no removed `it(` or `test(` lines, and `pnpm prism:test` passes · UNMET looks like: a removed case or a failing test.

## Open questions

none — no one was available to grill, so each call below carries Mira's recommended default for Hunter's veto. None blocks the spec.

## Decisions

- **OPEN — TBD, needs Hunter input.** How credit is keyed. **Default path (used until resolved):** each credit records the doc, the root it was read under, and a sha256 of the bytes read. It clears the doc at its own root whatever the hash, and at another root only when that root's copy hashes the same. This differs from the issue's pure `<doc>@<hash>` shape, which would make a scope re-read a doc after every edit it makes to that doc, and keeps today's in-worktree behavior exactly.
- **OPEN — TBD, needs Hunter input.** Where the state lives. **Default path (used until resolved):** directly in the root's git common dir, under the existing name `architect-route-state.<scope>.json`, with its `.lock` and `.tmp` beside it. The dir comes from `git rev-parse --path-format=absolute --git-common-dir`, realpathed, as `git-hooks/install.mjs` does. Parsing `.git` and `commondir` by hand would re-implement git's own rules to save one spawn.
- **OPEN — TBD, needs Hunter input.** What happens with no git common dir. **Default path (used until resolved):** a root outside any git repo, or a `git` call that fails, keeps `<root>/.prism/`. A common dir that exists but can't be written fails the save as an unwritable `.prism/` does today, with no fallback, because a second location would split one scope's credit in two.
- **OPEN — TBD, needs Hunter input.** `announced` and `umbrellaAcks`. **Default path (used until resolved):** both stay keyed by doc path and become shared across worktrees in a scope. A nag that doesn't repeat costs nothing the deny doesn't recover.
- **OPEN — TBD, needs Hunter input.** Credit stays per scope. **Default path (used until resolved):** a parent session's credit does not reach its subagents, or the reverse. Each subagent needs the doc in its own context, and sharing across scopes is a different design from sharing across worktrees.
- **OPEN — TBD, needs Hunter input.** `git-gates-state` stays in `.prism/`. **Default path (used until resolved):** out of scope. It is keyed by HEAD sha, which differs per worktree, so sharing it gains nothing, and `pruneStaleRouteState` takes the directory to sweep so its `.prism/` sweep keeps working.
- **OPEN — TBD, needs Hunter input.** Old state files and `.gitignore` lines. **Default path (used until resolved):** `update.ts` stops appending the two `architect-route-state` lines on new installs, and existing lines, PRISM's own included, stay to cover leftover files. The route-state sweep also reaps `.prism/architect-route-state.*` by the existing 24-hour age, so leftover files go away without a migration.
- **OPEN — TBD, needs Hunter input.** Old-format credit entries. **Default path (used until resolved):** an entry without a root and hash reads as unrecognized, like any other unrecognized state, so an upgrade costs one re-read per doc and never an over-allow.
