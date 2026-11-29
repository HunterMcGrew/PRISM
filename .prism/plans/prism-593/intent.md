---
title: Close the write gate's PowerShell, NotebookEdit, and Codex argv leaks
ticket: PRISM-593
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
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

Three kinds of call write to a routed path without the write gate ever judging them, so an agent can edit governed code without reading the architect docs the manifest routes to it. Each claim below was checked against the source at `d2af0122`, and the two marked "probed" were reproduced by piping a payload into `node scripts/ai-skills/hooks/hook.mjs`.

- **PowerShell (probed).** `hook.mjs` is registered on Claude's `PreToolUse` with matcher `Write|Edit|Bash`, in both `.claude/settings.json` and `templates/install/.claude/settings.json`. The deny arm also acts only on a tool name that `HARNESSES.claude.toolKinds` in `harnesses.mjs` lists as `write` or `shell`, and that table lists neither `PowerShell` nor `NotebookEdit`. So fixing the matcher alone would change nothing. A `PowerShell` call running `Set-Content .prism/architect/_toolkit/hook-runtime.md x` is allowed, while the same write through `Bash` is denied.
- **NotebookEdit.** Claude Code's tools reference, read 2026-11-29, lists `NotebookEdit` as a tool that modifies notebook cells on disk. It is absent from both the matcher and `toolKinds`, and ADR-0072 already records it as a known ungated tool.
- **Codex argv arrays (probed).** `resolveShellCandidatePaths` and `resolveTargets` in `hook.mjs`, and `runGitGatesArm` in `git-gates.mjs`, read `tool_input.command` raw. On a Codex call whose command is an argv array, `parseUnprovenShellPaths` returns no paths because `typeof command !== "string"`, so `["bash","-lc","cat .prism/architect/_toolkit/hook-runtime.md"]` is allowed. `readShellCall` in `harnesses.mjs` already joins argv arrays, and the commit gate and secrets gate read through it.
- **A naive fix deadlocks Codex (probed).** When the argv is joined the way `readShellCall` joins it today (`'bash' '-lc' 'cat <doc>'`), the gate denies it, because the outer `bash` segment is not provably read-only. A `PostToolUse` with the same string credits nothing, so the retry is denied too. Codex has no read tool, so a Codex session that sends argv could never clear a deny.
- **`MultiEdit` is not a current tool.** The issue names it. Claude Code's tools reference, read 2026-11-29, lists `Edit`, `Write`, and `NotebookEdit` as its file editors and never mentions `MultiEdit`. The official changelog has no entry for it either, so this ticket drops it.

## Proposed outcome

- A Claude `PowerShell` or `NotebookEdit` call that touches a routed path is denied until the route's docs are read, exactly as a `Bash` or `Edit` call is.
- A Codex argv-array command is judged on the words it runs. A write to a routed path is denied, and a `cat` of a routed doc earns read credit, so the deny's own remedy clears it.
- Every gate that reads a shell command reads it through `readShellCall`: the write gate's deny arm, its read-credit channel, and the git gates, beside the commit and secrets gates that already do.
- Each gate's Claude matcher covers every tool its arm handles. Codex's registrations already match its only shell tool, `Bash`, and stay as they are.
- `hook-runtime.md`, ADR-0072's Consequences, and the doctor and registration test fixtures describe the new registrations. A consumer gets the new matchers on the next `prism update`, because `mergeHookEventEntries` in `update.ts` replaces PRISM's matcher groups whole.
- The runtime stays zero-dependency `.mjs`, and no gate starts allowing a call it denies today.

## Approach

Chosen: Add `PowerShell` (as `shell`) and `NotebookEdit` (as `write`) to Claude's `toolKinds` and to the matchers. Make `readShellCall` unwrap the exact argv form `[sh|bash|zsh, <short-flag cluster holding c>, <script>]` into `<script>`, and route the deny arm, the credit channel, and `git-gates.mjs` through it.
Rejected: Join argv in each gate, or widen only the matchers. Per-gate joins leave the `bash -lc` deadlock in place and make four copies that can drift. A matcher-only change never reaches the deny arm, because the arm acts only on names `toolKinds` lists.
Unknown: The argv shape Codex sends on a live host. `readShellCall` says only "on some builds", and the `bash -lc` form comes from PRISM's own test fixtures, not a probe. Also unknown: whether Codex's `PostToolUse` fires for that call so credit arrives, and whether the field holding `NotebookEdit`'s target is `notebook_path`. The spec stage checks the last one against the tools reference.

## Regression surface

- **PowerShell over-denies.** Under the PowerShell Decision below, every PowerShell command that names a routed path is denied while that route's docs are unread, reads included. A `Read` with no range clears it. We would notice as deny noise on Windows sessions without Git Bash, where PowerShell is the only shell.
- **The unwrap changes the words the secrets and commit gates see.** Both already descend into `-c` strings through `lib/segments.mjs`, so they should judge the same words with one less quoting layer. Their existing argv cases in `secrets-gate.test.ts` and `commit-gate.test.ts` must pass unchanged. A failure there is the signal.
- **git-gates now spawns on PowerShell.** The cleanup-pass hold and the push gate start judging PowerShell `git commit` and `git push`. Both stay off until a consumer sets the `hooks` block, so only opted-in repos notice.
- **Consumer settings change on update.** The matcher change rides PRISM's whole-group replacement, and a consumer's own matcher groups survive, per `mergeHookEventEntries`.

## Security surface

The ticket tightens a control and exposes no new input, endpoint, or secret. The one risk is in the unwrap, which parses untrusted command text. A form that also accepted trailing positional arguments would let `bash -c 'cat "$1"' _ <path>` hide the path it touches, so the unwrap takes only the exact three-word form. Any other argv keeps today's quoted join, which over-denies.

## Design

not needed — no UI. The change is in hook scripts, registration files, tests, and docs.

## Acceptance criteria

`REQ-n` is the nth Proposed outcome bullet in issue 593: REQ-1 every gate reads through `readShellCall`, REQ-2 every matcher covers each tool that can write, REQ-3 tests show each leak denied, and REQ-4 doctor and `hook-runtime.md` match the registrations.

- [ ] **AC-1** Given a Claude scope that has not read the docs routed to `.prism/architect/_toolkit/hook-runtime.md`, When a `PowerShell` call writes that path, Then the write gate denies it; and after a full `Read` of each named doc, the same call passes. (REQ-2, REQ-3)
  - Evidence (machine): a new case in `scripts/ai-skills/hook-gate.test.ts` → deny before the reads, allow after; a positive control sending the same command as `Bash` also denies, and one naming an unrouted path allows · UNMET looks like: the PowerShell call allows before the reads, or still denies after them.
- [ ] **AC-2** Given the same unread scope, When a `NotebookEdit` call targets a routed `.ipynb` path, Then the write gate denies it, and after the reads it passes. (REQ-2)
  - Evidence (machine): a new case in `hook-gate.test.ts` using the target field the spec verified → deny then allow; a control with an unrouted notebook path allows · UNMET looks like: the routed call allows before the reads, which also happens when the field name is wrong.
- [ ] **AC-3** Given a Codex scope with unread docs, When a `Bash` call sends `["bash","-lc","echo x > <routed path>"]`, Then the write gate denies it. (REQ-1, REQ-3)
  - Evidence (machine): a new case in `hook-gate.test.ts` with `--tool=codex` → deny; a control sending the same payload as one string also denies · UNMET looks like: the argv call allows.
- [ ] **AC-4** Given that deny, When the Codex agent runs `["bash","-lc","cat <each named doc>"]`, Then `PostToolUse` credits each doc and the retried write passes. (REQ-1, REQ-3)
  - Evidence (machine): a new case in `scripts/ai-skills/hook-gate-read-credit.test.ts` → after the argv `cat`, the retry allows. A control argv carrying a trailing positional argument (`["bash","-c","cat \"$1\"","_","<doc>"]`) earns no credit and stays denied · UNMET looks like: the retry still denies, or the control earns credit.
- [ ] **AC-5** Given a repo with `hooks.commitCleanupPass: true`, When a Codex argv `git commit` or a Claude `PowerShell` `git commit` runs, Then the cleanup-pass hold fires as it does for a `Bash` string. (REQ-1, REQ-2)
  - Evidence (machine): new cases in `scripts/ai-skills/git-gates.test.ts` → the hold denies both forms on the first commit of a HEAD · UNMET looks like: either form passes on the first commit.
- [ ] **AC-6** No gate reads `tool_input.command` outside `readShellCall`, except the approve guard and the Codex `apply_patch` readers, whose payload is patch text and not a shell command. (REQ-1)
  - Evidence (machine): `grep -n "tool_input?.command\|tool_input.command" scripts/ai-skills/hooks/hook.mjs scripts/ai-skills/hooks/git-gates.mjs` → no hits outside the `apply_patch` path · UNMET looks like: a raw read left in either file.
- [ ] **AC-7** The Claude registrations name each tool the arms handle, identically in `.claude/settings.json` and `templates/install/.claude/settings.json`. `hook.mjs` on `PreToolUse` matches `Write`, `Edit`, `NotebookEdit`, `Bash`, and `PowerShell`, and `git-gates.mjs` matches `Bash|PowerShell`. The `toolKinds` comment in `harnesses.mjs` names the same set. (REQ-2, REQ-4)
  - Evidence (machine): `scripts/ai-skills/hook-registrations.test.ts` asserts the new matchers for both files and passes; a test holds every `write` and `shell` name in `HARNESSES.claude.toolKinds` inside the `hook.mjs` matcher · UNMET looks like: the files differ, or a listed kind is missing from the matcher.
- [ ] **AC-8** The secrets gate and commit gate judge every existing argv and shell-string case as before. (REQ-1)
  - Evidence (machine): `git diff origin/main -- scripts/ai-skills/secrets-gate.test.ts scripts/ai-skills/commit-gate.test.ts` shows no removed lines, and `pnpm prism:test` passes · UNMET looks like: an existing case edited or removed, or a failing test.
- [ ] **AC-9** `hook-runtime.md` (Write gate, Git gates), ADR-0072's Consequences, and the doctor test fixtures describe the new registrations, and nothing outside plan history still states the old `Write|Edit|Bash` matcher as current. (REQ-4)
  - Evidence (machine): `grep -rn "Write|Edit|Bash\"" --exclude-dir=node_modules --exclude-dir=.git . | grep -v "\.prism/plans\|\.prism/archived"` → no hits · UNMET looks like: any remaining hit, or ADR-0072 still listing `NotebookEdit` as ungated.

## Open questions

none — `prism-architect` judged the four scope calls below on 2026-11-29 and found none intent-level. Each carries a default for Hunter's veto.

## Decisions

- **OPEN — TBD, needs Hunter input.** Drop `MultiEdit` from the issue's scope. **Default path (used until resolved):** no matcher or `toolKinds` entry for it, because Claude Code's tools reference no longer lists it and an AC for it could never be met. The approve guard's existing `MultiEdit` entries stay as they are, since removing them is outside this ticket.
- **OPEN — TBD, needs Hunter input.** Unwrap Codex argv in `readShellCall`, and only the exact form `[sh|bash|zsh, <short-flag cluster holding c>, <script>]`. **Default path (used until resolved):** that form passes `<script>` on, and every other argv keeps the quoted join. One place serves all four gates, which is what fixes the credit deadlock. It is a shared-utility change, so AC-8 is the proof it changes nothing for the secrets and commit gates.
- **OPEN — TBD, needs Hunter input.** PowerShell gates as `shell`, with no read-only proof and no read credit. **Default path (used until resolved):** every PowerShell command naming a routed path is a candidate, and only a full `Read` clears it. The proof's flag and command lists are POSIX, so exempting a PowerShell "read" through them is the one way this change could let a write through. Claude always has `Read`, so the cost is over-denial only. The `PostToolUse` credit matcher stays `Read|Grep|Bash`.
- **OPEN — TBD, needs Hunter input.** `NotebookEdit` is in scope. **Default path (used until resolved):** one `toolKinds` entry plus its target field in the shared path reader, verified against the tools reference in the spec. It gets no umbrella speed bump, because the umbrella list names `.md` files and a notebook never matches one.
- **OPEN — TBD, needs Hunter input.** Widen `git-gates.mjs` to `Bash|PowerShell` on Claude. **Default path (used until resolved):** widen it, matching the commit gate and secrets gate, which already register `Bash|PowerShell`.
- **OPEN — TBD, needs Hunter input.** `prism doctor` gains no matcher check. **Default path (used until resolved):** doctor keeps checking that each registration's command and runtime file exist, and only its fixtures change. `prism update` already replaces PRISM's matcher groups whole, so a stale matcher can't survive an update. A consumer who edited PRISM's command is the existing dead-registration case doctor already reports.
- Codex registrations stay unchanged. Its matchers already name `Bash`, its only shell tool, and `apply_patch`, `Edit`, and `Write`.
