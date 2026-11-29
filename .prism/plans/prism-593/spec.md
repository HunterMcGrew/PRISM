---
title: Close the write gate's PowerShell, NotebookEdit, and Codex argv leaks
ticket: PRISM-593
stage: spec
status: draft
---

## Requirements

1. `HARNESSES.claude.toolKinds` in `scripts/ai-skills/hooks/harnesses.mjs` lists `PowerShell` as `shell` and `NotebookEdit` as `write`. (AC-1, AC-2, AC-7)
2. The shared path reader `filePathFromToolInput` returns `tool_input.notebook_path` when `file_path` is absent, so a `NotebookEdit` on a routed path reaches the deny arm with its real target. (AC-2)
3. A Claude `PowerShell` call is gated with no read-only proof: every path-shaped token in the command is a candidate, and a routed candidate is denied until the route's docs are read. An unrouted path is allowed. (AC-1)
4. A `PowerShell` call earns no read credit and announces nothing on `PostToolUse`, even when a registration delivers it there. (AC-1, intent Decision on PowerShell)
5. `readShellCall` unwraps an argv array of exactly three strings, `[sh|bash|zsh, <flag cluster>, <script>]`, into `<script>`, where the flag cluster is one `-` followed only by the letters `c`, `e`, `i`, `l`, `u`, `v`, `x`, and holds a `c`. Every other argv keeps today's quoted join. (AC-3, AC-4)
6. The write gate's deny arm (`resolveShellCandidatePaths`), its credit channel (`resolveTargets`), and `runGitGatesArm` in `git-gates.mjs` read the shell command only through `readShellCall`. Neither `hook.mjs` nor `git-gates.mjs` reads `tool_input.command` anywhere else. (AC-3, AC-4, AC-5, AC-6)
7. A Codex argv write to a routed path is denied, and the argv `cat` of each named doc credits it, so the retry passes. An argv with a trailing positional argument earns no credit. (AC-3, AC-4)
8. With `hooks.commitCleanupPass: true`, the cleanup-pass hold fires on the first `git commit` of a HEAD sent as a Codex argv array or as a Claude `PowerShell` command. (AC-5)
9. In both `.claude/settings.json` and `templates/install/.claude/settings.json`, the `hook.mjs` `PreToolUse` matcher is `Write|Edit|NotebookEdit|Bash|PowerShell` and the `git-gates.mjs` matcher is `Bash|PowerShell`. The `PostToolUse` credit matcher stays `Read|Grep|Bash`, and every Codex registration stays as it is. (AC-7)
10. A test holds every `write` and `shell` name in `HARNESSES.claude.toolKinds` inside the `hook.mjs` `PreToolUse` matcher of both settings files, and `hook-registrations.test.ts` pins the new matchers. (AC-7)
11. Every existing argv and shell-string case in `secrets-gate.test.ts` and `commit-gate.test.ts` passes with no line of either file removed or changed. (AC-8)
12. `.prism/architect/_toolkit/hook-runtime.md` (Write gate, Git gates), its curated consumer twin, ADR-0072, and the doctor and update test fixtures describe the new registrations, and no file outside plan history states `Write|Edit|Bash` as the current matcher. (AC-9)
13. The runtime stays zero-dependency `.mjs`, and no gate allows a call it denies today. (intent Proposed outcome)

## Design

### Tool classification (`harnesses.mjs`)

Add `PowerShell: "shell"` and `NotebookEdit: "write"` to the Claude row and rewrite its comment so it names the new matcher set. The deny arm acts only on listed names (`resolveListedToolKind`), so the table entry is what turns the gate on, and the matcher is what delivers the call. Both move together, as ADR-0072's Decision already says they must.

`filePathFromToolInput` becomes `file_path ?? notebook_path ?? path`. `notebook_path` is the field Claude Code's `NotebookEdit` schema names (see Unknowns). Add `notebook_path` to the `HookPayload` typedef and to `harnesses.d.mts`. `editTextFromToolInput` is left alone: a `NotebookEdit` carries `new_source`, which it does not read, so the umbrella speed bump finds no heading and passes. The umbrella list names `.md` files anyway, so a notebook never meets it, as the intent's NotebookEdit Decision expects.

### `readShellCall`: one reader for every gate

`SHELL_TOOLS` is deleted. Its comment says it exists because `toolKinds` leaves `PowerShell` out, and that stops being true. A tool is a shell call when `resolveListedToolKind(HARNESSES[tool], toolName) === "shell"`, which yields the same names for Claude (`Bash`, `PowerShell`) and Codex (`Bash`), and adds Cursor's `Shell`. Adding `Shell` is what keeps Cursor's payload shape readable once `hook.mjs` reads through `readShellCall`. The commit and secrets gates accept `--tool=cursor`, but no registration passes it and `HARNESSES.cursor.emitDeny` returns `null`, so their behavior does not change.

The return shape grows one field: `{ command, cwd, dialect }`, where `dialect` is `"powershell"` for a Claude `PowerShell` call and `"posix"` otherwise. `readShellCall` already branches on that tool name for the backslash rewrite. Returning the branch keeps host-specific tool names inside `harnesses.mjs`, whose header promises that `hook.mjs` never inspects one. The commit and secrets gates ignore the new field.

The argv unwrap runs before the quoted join:

```text
argv.length === 3, every word a string
argv[0] is exactly sh, bash, or zsh
argv[1] matches ^-[ceiluvx]*c[ceiluvx]*$
→ command = argv[2]
```

Why the form is this narrow:

- **Three words.** With no word after the script, the shell has no `$0` or positional parameters to expand, so the script's own text names every path it touches. `["bash","-c","cat \"$1\"","_","<doc>"]` keeps the quoted join and earns no credit.
- **The letter set.** `-o` and `-O` take an argument, and `+` forms turn options off. The allowed letters take no argument, so the third word is always the script.
- **Bare names only.** `/bin/bash` keeps the join, which over-denies. The live argv shape is unverified, so this follows the intent's "exact form" until a probe shows otherwise.

Once unwrapped, `bash -lc 'cat <doc>'` reaches the credit channel as `cat <doc>`. That is what breaks the deadlock the intent's Problem probed. The secrets and commit gates already walk into `-c` strings through `lib/segments.mjs`, so they judge the same words with one less quoting layer. Requirement 11 checks that.

### Write gate (`hook.mjs`)

- `resolveShellCandidatePaths(cwd, call)` takes the `readShellCall` result. For `dialect: "posix"` it runs exactly as today. For `dialect: "powershell"` it skips `removeDataHeredocBodies` and `checkCommandWritesNoFile`, both POSIX-only, and returns every path-shaped token from `scanPathShapedTokens(normalizeShellSeparators(command))`, plus the `resolveArgumentsAfterCd` additions. Those additions only add candidates, so they can never clear one.
- `runPreToolUseArm` calls `readShellCall(tool, payload)` when `kind === "shell"`. A `null` (no command) means no candidates, which is today's result for a missing command.
- `resolveTargets(tool, spec, payload)` gains `tool`. Its shell branch reads through `readShellCall`, returns `[]` for `dialect: "powershell"`, and otherwise calls `parseShellReadTargets(call.command)` as today. The `[]` makes "PowerShell earns no credit" a property of the script and not of the `PostToolUse` matcher. That follows the rule in the `hook.mjs` header that every safety check lives in the script, never in a host's matcher. Update `hook.d.mts`. `runPostToolUseArm` is the only caller.
- `cwd` keeps today's `payload.cwd ?? process.cwd()`. `readShellCall` turns an empty `cwd` into `null`, and both forms resolve to the process directory.

### Git gates (`git-gates.mjs`)

Replace the `resolveListedToolKind(...) !== "shell"` check and the raw `tool_input.command` read with `const call = readShellCall(tool, payload)`. Return `null` when it is `null`, and pass `call.command` to `detectGitSegments`. `PowerShell` now reaches the gate through the `toolKinds` entry and the widened matcher. The cleanup-pass hold and the push gate stay off until a consumer sets the `hooks` block, so only opted-in repos see it.

### Registrations

Both Claude settings files get the matchers in requirement 9. Their commands keep their existing per-file paths. `mergeHookEventEntries` in `update.ts` replaces PRISM's matcher groups whole, so a consumer picks the new matchers up on the next `prism update` and keeps their own groups. `prism doctor` gains no matcher check (intent Decision), so only its fixtures change.

### Docs

House rules for these edits come from `.prism/architect/_toolkit/hook-runtime.md` (which owns the gate descriptions), `.prism/architect/guides/writing-an-architect-doc.md`, and `.prism/architect/guides/writing-an-adr.md`. The architect docs must be source-verified per `.prism/rules/architect-doc-verification.md`.

- **`hook-runtime.md`, Write gate.** Name the new registration. Say that a `PowerShell` command gates with no read-only proof and earns no credit, so only a rangeless `Read` clears it, and say why: the proof's flag and command lists are POSIX. Say that a Codex argv in the exact `sh|bash|zsh -c` form is judged on its script, and that any other argv is judged on its quoted join and over-denies.
- **`hook-runtime.md`, Git gates.** Replace "registered on its own `Bash` matcher group" with `Bash|PowerShell`.
- **`templates/install/.prism/architect/_toolkit/hook-runtime.md`.** This is a curated twin, so it gets a hand edit: its "What triggers it" list gains `NotebookEdit` and `PowerShell`, with the PowerShell no-proof sentence. Curated twins are not rewritten by the build (`.prism/architect/_toolkit/install-layout.md`).
- **ADR-0072.** Follow the in-place "has since shipped" precedent its Codex bullet already sets. The Decision's `NotebookEdit` example and its Registration line say the tool is now listed and matched (PRISM-593), and Consequences gains one bullet: PowerShell gates as a shell with no proof and no credit, and the cost is over-denial on Windows hosts without Git Bash.
- **Generated copies.** `pnpm prism:build` rewrites the `.claude/`, `.codex/`, and `.cursor/` copies of both files. They are listed below so the plan can claim them.

### Tests

- **`hook-gate.test.ts`.** AC-1: PowerShell deny before the reads and allow after, a `Bash` control that also denies, and an unrouted control that allows. AC-2: `NotebookEdit` with `notebook_path` denies then allows, and an unrouted notebook allows. AC-3: Codex argv write denies, and the same text as one string denies. The consumer-delivery assertions near the top of the file move to the new `hook.mjs` and `git-gates.mjs` matchers. The existing `WRITE_TOOL_NAMES` loop picks up `NotebookEdit` from the table on its own.
- **`hook-gate-read-credit.test.ts`.** AC-4: argv `cat` credits and the retry passes, a trailing-positional argv earns nothing, and a `PowerShell` `cat` credits nothing.
- **`git-gates.test.ts`.** AC-5: the hold denies a Codex argv commit and a `PowerShell` commit.
- **`hook-harnesses.test.ts`.** The unwrap accepts `-c` and `-lc` and rejects a four-word argv, `-oc`, `--login`, and `/bin/bash`, each of which keeps the join. `dialect` is reported, and Cursor `Shell` is read.
- **`hook-registrations.test.ts`.** New matcher rows, plus the AC-7 test that every listed `write` and `shell` name sits inside the `hook.mjs` matcher.
- **`doctor.test.ts`, `update.test.ts`.** Fixtures that mirror the current template take the new matchers, and `update.test.ts`'s git-gates assertion expects `Bash|PowerShell`.

## Unknowns

- **The Codex argv shape on a live host. Unverified.** No Codex install is available here, and the repo's only evidence is the `bash -lc` test fixtures and the "on some builds" comment on `readShellCall`. Default: unwrap only the exact form above. Any other shape keeps the quoted join, which over-denies and never under-denies.
- **Whether Codex's `PostToolUse` fires for that call. Unverified.** `templates/install/.codex/hooks.json` registers `hook.mjs` on `PostToolUse` with `^(Bash|apply_patch|Edit|Write)$`, so the delivery exists. No live session has shown it firing. AC-4 proves the credit logic at the unit level only.
- **`NotebookEdit`'s target field. Verified: `notebook_path`.** This was checked against the installed Claude Code binary (2.1.332), not the web tools reference, which this session could not fetch. Its input schema declares `notebook_path`, described as "The absolute path to the Jupyter notebook file to edit (must be absolute, not relative)". Its file-tool table maps `NotebookEdit` to input `notebook_path` and `Edit` to `file_path`.
- **`MultiEdit`. Inconclusive.** The same binary still lists `MultiEdit` in its permission and display tables (`["Write","Edit","MultiEdit","NotebookEdit"]`, and `MultiEdit:{input:"file_path"}`). That does not show a live tool, because the tables may only map a legacy name, but it weakens the intent's "not a current tool" claim. The intent's open `MultiEdit` Decision is unchanged, and this spec follows its default: no entry.

## Pending architect verdicts

- **`readShellCall` changes its return shape, and `SHELL_TOOLS` becomes a lookup in `toolKinds`.** These are shared-utility contract changes beyond the unwrap the intent names: an additive `dialect` field, and Cursor `Shell` becoming readable. Default followed: both, as designed above. The alternative is to keep `SHELL_TOOLS`, add `cursor: ["Shell"]`, and test `tool_name === "PowerShell"` in `hook.mjs`, which breaks the `harnesses.mjs` header's promise that `hook.mjs` never inspects a host field.
- **AC-9's grep against the older-PRISM fixture in `update.test.ts`.** The test "a settings file from an older PRISM with hook.mjs entries only gains the git-gates entry" models an old install, so `Write|Edit|Bash` is correct there, and it would still hit AC-9's grep. Default followed: keep that fixture and treat its hit as expected, because changing it would make the test stop modeling an older install. Every fixture that mirrors the current template changes.

## Affected systems

```text
scripts/ai-skills/hooks/harnesses.mjs
scripts/ai-skills/hooks/harnesses.d.mts
scripts/ai-skills/hooks/hook.mjs
scripts/ai-skills/hooks/hook.d.mts
scripts/ai-skills/hooks/git-gates.mjs
.claude/settings.json
templates/install/.claude/settings.json
scripts/ai-skills/hook-gate.test.ts
scripts/ai-skills/hook-gate-read-credit.test.ts
scripts/ai-skills/git-gates.test.ts
scripts/ai-skills/hook-harnesses.test.ts
scripts/ai-skills/hook-registrations.test.ts
scripts/ai-skills/doctor.test.ts
scripts/ai-skills/update.test.ts
.prism/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
.prism/spec/adrs/_toolkit/0072-write-gate-on-routed-paths.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
.claude/spec/adrs/_toolkit/0072-write-gate-on-routed-paths.md
.codex/spec/adrs/_toolkit/0072-write-gate-on-routed-paths.md
.cursor/spec/adrs/_toolkit/0072-write-gate-on-routed-paths.md
```
