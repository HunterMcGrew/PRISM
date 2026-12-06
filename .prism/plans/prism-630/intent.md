---
title: Make adopt and eject safe on a repo with its own AI tooling
ticket: PRISM-630
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-05
approved_via: chat
size: standard
---

<!--
Size: standard, not small. The work spans adopt, eject, doctor, the CLI dispatcher, a new install record, tests against a fixture repo, and docs, well past the small limits. Not an epic: every item lands in the same few CLI modules and one tracker issue (GitHub #630).
-->

## Problem

A smoke test of the packed 1.0.0 tarball against a local clone of a repo that already has its own skills, hooks, and `.ai-skills/definitions/paths.json` found that adopt damages the host repo and eject cannot undo it (GitHub issue #630). It blocks 1.0, because every repo with existing tooling hits it. Root causes below are `verified` against source and the smoke logs unless marked `suspected`.

1. **adopt replaces `paths.json`** (verified). `ensureConsumerPathDefinitions` in `scripts/ai-skills/utils.ts` writes PRISM's copy byte for byte whenever the host file lacks a key PRISM needs; its docstring says "Full-replace, not merge-missing-keys". The smoke repo lost `canonical.partialsRoot` and `generated.pluginRoot`, which its own scripts read. Nothing records the old file, so eject cannot restore it.
2. **eject removes only what the sync manifest lists** (verified). `.prism/.sync-manifest.json` holds hashes of the `.prism/` seed only. Eject never removes the hook runtime under `.claude/hooks/`, the git hook shims `.githooks/pre-commit` and `pre-push`, the platform copies under `.claude/`, `.codex/`, and `.cursor/` that `refreshPlatformDirs` writes, `.codex/config.toml`, or the seeded `.prism/architect/manifest.json` (classified consumer-owned). It never touches the tracked edits adopt makes: PRISM's hook registrations merged into `.claude/settings.json` and `.codex/hooks.json`, the lines appended to `.gitignore` and `.gitattributes`, and `core.hooksPath`. PRISM's hooks stay registered and runnable after an eject. The issue also lists root `REVIEW.md`, but the smoke eject log shows it was removed ("Removed PRISM-delivered REVIEW.md"), so that item is already handled.
3. **doctor never checks projected output exists** (verified). `runDoctor` in `scripts/ai-skills/doctor.ts` has no check for PRISM's skills and agents under an active host's roots; `checkHostOutput` only warns about leftovers for dropped hosts. The smoke repo's post-adopt status shows no `prism-*` skill directories at all, and doctor did not flag it (suspected: the projection itself failed in that repo; the spec confirms why).
4. **`adopt --dry-run` over-predicts writes** (suspected, from reading the code). The dry run skips the seed step, so the sync pass sees every seeded file as absent and counts it as written; the real run seeds first and counts those files as no-op. 138 predicted = 47 written + 91 no-op.
5. **`--help` is not handled per subcommand** (verified). `scripts/ai-skills/cli.ts` handles `--help` only as the first argument. `adopt --help` runs adopt and exits 1 on the missing-config error; `eject --help` runs an eject preview.
6. **`npx --yes <local tgz> adopt` exits 126** (suspected, cause unknown). The tarball's `dist/cli.js` is mode 755 with a node shebang, and `npx --package <tgz> prism adopt` works, so mode bits in the package are not the cause. No test runs the bin through npx; every packed-CLI test spawns `node dist/cli.js` directly.
7. **The eject docs describe the broken behavior.** `docs/adopt-prism.md` and `docs/what-prism-writes.md` say eject leaves the hooks behind. The docs move here from PRISM-627 so they are written against the fixed code.

## Proposed outcome

- adopt merges `paths.json`: it adds only the keys PRISM needs that the host file lacks, and keeps every existing key and value.
- adopt writes an install record listing each file it created (with its hash), each file it edited and the exact edit (keys added, hook entries added, lines appended), and the prior `core.hooksPath`. `prism update` keeps the record current.
- eject on a fresh adopt returns the repo to its pre-adopt state: every file adopt created is removed, every tracked edit is reversed, and `core.hooksPath` is restored to its prior value or unset if there was none. A file the user changed after adopt is kept per the existing `.bak` convention and named in eject's output, and a user's own edits to a shared file survive eject.
- eject on an install that predates the record falls back to the ownership markers and command patterns PRISM already uses, and lists what it could not attribute instead of guessing.
- doctor fails when an active host is missing a PRISM skill or agent it should have projected, and names the missing paths.
- `adopt --dry-run` predicts the same written and no-op counts the real run reports.
- `prism <subcommand> --help` and `-h` print that subcommand's usage, exit 0, and change nothing, for every subcommand.
- `npx --yes <tgz> adopt` and `npx --package <tgz> prism adopt` both work, or the 126 is shown to come from the environment and the docs name the form that works.
- The adopt and eject docs describe the fixed behavior, and the architect docs that describe install and eject match the code.

## Approach

Chosen: adopt writes an install record of its own creates and edits, and eject reverses each recorded change surgically (remove PRISM's keys, hook entries, and lines from shared files), never by restoring a pre-adopt snapshot.
Rejected: snapshot the shared files before adopt and restore them on eject. It is simpler, but it silently throws away every edit the user made to `settings.json`, `.gitignore`, or `paths.json` after adopt, which is worse than the bug it fixes.
Unknown: why the smoke repo got no projected `prism-*` skills (item 3), and why `npx --yes <tgz>` exits 126 (item 6). Neither has been reproduced; the spec stage reproduces both before designing the fix.

## Regression surface

- **Existing installs and `prism update`.** The record is new, so every repo adopted before this change has none. A bad fallback path could make eject remove a consumer file or skip a PRISM one. Caught by eject tests on a fixture adopted without a record.
- **`paths.json` merge.** A repo whose `paths.json` holds a key PRISM needs with a different value keeps its value; if PRISM's build reads that key, outputs land somewhere else. Caught by an adopt test with a conflicting value and by doctor.
- **Hook registration merge.** Eject's removal reuses `mergeHookRegistration` and `PRISM_HOOK_COMMAND_PATTERN`; a pattern too broad would strip a host repo's own hook. Caught by the fixture's own hooks surviving eject.
- **`core.hooksPath`.** A host repo that set it to its own `.githooks/` before adopt would lose its hooks if eject only unset it. Caught by the fixture setting `core.hooksPath` before adopt.
- **doctor exit codes.** The new check turns some installs from healthy to failing; CI that runs `prism doctor` sees it. Intended, and named in the changelog.
- **CLI dispatch.** Intercepting `--help` must not swallow a subcommand's own flags. Caught by `cli.test.ts` and `cli-bundle.test.ts`.

## Security surface

- eject deletes files and edits tracked files in the user's repo. A path in the install record is data a user or another tool can edit, so eject resolves every recorded path inside the repo root and refuses one that escapes it (`..`, absolute paths, symlinks out of the repo).
- No new network calls, secrets, or user input beyond the record file and existing CLI flags. The git hook shims and hook runtime that eject now removes are what run code on commit and push, so removing them shrinks what runs.

## Design

not needed — CLI and file behavior only, no UI.

## Acceptance criteria

Each criterion cites `REQ-N`, item N of GitHub issue #630 as numbered under Problem.

**Background:** a fixture repo with its own skills, its own hook registrations in `.claude/settings.json`, its own `.githooks/` with `core.hooksPath` set to it, its own `.gitignore` and `.gitattributes`, and a `paths.json` holding extra keys (`partialsRoot`, `pluginRoot`), committed clean before adopt.

- [ ] **AC-1** When PRISM is adopted into the fixture, Then every key and value the fixture's `paths.json` held before is still present, and the keys PRISM needs are added (REQ-1)
  - Evidence (machine): adopt test on the fixture compares pre and post `paths.json` → every pre key path has the same value post, and `isPathDefinitionsComplete` is true · UNMET looks like: `partialsRoot` or `pluginRoot` missing, or a pre value changed
- [ ] **AC-2** When PRISM is adopted and then ejected with `--yes` with no edits in between, Then the fixture's working tree and git config match the pre-adopt commit (REQ-2)
  - Evidence (machine): eject test runs `git status --porcelain --ignored` and compares `core.hooksPath` → empty status apart from paths the fixture already ignored, and `core.hooksPath` equals its pre-adopt value · UNMET looks like: any `??` or ` M` line (hook runtime, platform copies, `.githooks/pre-commit`, `settings.json`, `.gitignore`), or `core.hooksPath` unset or changed
- [ ] **AC-3** Given the user added their own hook entry to `.claude/settings.json` and their own line to `.gitignore` after adopt, When PRISM is ejected, Then the user's entry and line remain and PRISM's are gone (REQ-2)
  - Evidence (machine): eject test edits both files after adopt, ejects, then inspects them → user entry and line present; no command matching `PRISM_HOOK_COMMAND_PATTERN` and none of PRISM's appended lines remain · UNMET looks like: user edit lost, or a PRISM hook still registered
- [ ] **AC-4** Given the user changed a file adopt created, When PRISM is ejected, Then that file is kept as a `.bak` per the existing removed-with-backup rule and eject's output names it (REQ-2)
  - Evidence (machine): eject test edits one created file, ejects → `.bak` exists with the edited content and the summary line lists the path · UNMET looks like: edit lost with no `.bak`, or the file left in place silently
- [ ] **AC-5** Given an install with no install record, When PRISM is ejected, Then PRISM's hook registrations, hook runtime, git hook shims, and platform copies are removed by marker and pattern, and eject lists anything it could not attribute instead of deleting it (REQ-2)
  - Evidence (machine): eject test on a fixture adopted then stripped of its record → the PRISM-owned paths are gone, the fixture's own hooks and skills remain, and output has an "unattributed" list (empty or naming paths) · UNMET looks like: a fixture-owned file removed, or PRISM's hooks still registered
- [ ] **AC-6** Given an install record holding a path outside the repo root, When PRISM is ejected, Then eject refuses that entry, names it, and touches nothing outside the repo (REQ-2)
  - Evidence (machine): eject test with a `../outside` entry and a sentinel file there → sentinel survives and output names the refused entry · UNMET looks like: the sentinel deleted
- [ ] **AC-7** Given an adopted repo with one projected PRISM skill directory deleted for an active host, When `prism doctor` runs, Then it exits non-zero and names the missing path (REQ-3)
  - Evidence (machine): doctor test deletes one `prism-*` skill dir → non-zero exit and the path in output; with nothing deleted, the same check reports ok (positive control) · UNMET looks like: exit 0 with the dir missing
- [ ] **AC-8** When `prism adopt --dry-run` runs and then `prism adopt` runs on an identical copy of the fixture, Then the written and no-op counts the dry run predicts equal the real run's (REQ-4)
  - Evidence (machine): adopt test runs both on two copies and compares the parsed summary counts → equal · UNMET looks like: dry run reporting more written than the real run
- [ ] **AC-9** When any subcommand runs with `--help` or `-h`, Then it prints that subcommand's usage, exits 0, and the repo is unchanged (REQ-5)
  - Evidence (machine): CLI test loops every subcommand in the dispatcher with both flags in an un-adopted temp repo → exit 0, output starts with the usage line, and `git status --porcelain` is empty · UNMET looks like: exit 1, an eject preview, or any file written
- [ ] **AC-10** When the packed tarball is run through `npx --yes <tgz> adopt --help` and `npx --package <tgz> prism adopt --help`, Then both exit 0, or the spec records the reproduced cause of the 126 as environmental and the docs name the form that works (REQ-6)
  - Evidence (machine): a packed-CLI test runs both forms against a fresh `npm pack` → exit 0 for each · UNMET looks like: exit 126 with no recorded cause
- [ ] **AC-11** The adopt and eject docs in `docs/` and the architect docs that describe install and eject state what eject removes, reverses, keeps, and reports, matching the code (REQ-7)
  - Evidence (human): walk each claim in the "Ejecting PRISM" section of `docs/adopt-prism.md`, the "What `prism eject` removes" section of `docs/what-prism-writes.md`, `docs/adopting-into-existing-repos.md`, and `docs/troubleshooting.md` against `eject.ts` → every claim verified, none diverged or missing · UNMET looks like: a doc still saying eject leaves hooks behind

## Open questions

none — Hunter was not available for questions, so the defaults below stand as assumptions for him to veto at approval.

- **Reversing an edit to a file the user changed after adopt.** Eject removes only what the record says PRISM added (keys, hook entries, lines) and leaves everything else, so the user's later edits survive. A PRISM-added key or line whose value the user changed is kept and reported, because the user now owns it.
- **Created files the user changed** follow the existing removed-with-backup rule (a `.bak`), so eject and `prism update` treat divergence the same way.
- **A shared file adopt created** (for example `.codex/hooks.json` when it did not exist) is deleted on eject when nothing but PRISM's content is left in it, and kept otherwise.
- **`.codex/config.toml`'s `project_doc_max_bytes`** is removed on eject when adopt added it and the value is unchanged. This reverses the documented "leaves the key in place" behavior in `consumer-sync-flow.md`, because the issue's done line asks for the pre-adopt state.
- **`.prism/architect/manifest.json`** is removed when its hash still matches the seeded stub, and kept when onboarding or the user customized it.
- **The install record lives at `.prism/.install-record.json`**, beside the sync manifest, and eject deletes it last. Whether it merges into the sync manifest is a spec call.
- **Item 6 is reproduce-first.** If the 126 only happens in a sandboxed or noexec npx cache, the fix is a docs line naming the working form, not a code change.
- **Ship as a stack of three PRs**, for Winston to approve per the stacked-PR rule: (1) adopt side, which is the `paths.json` merge, the install record, the dry-run counts, `--help`, and the npx fix; (2) eject reversal and the doctor check, with their architect doc updates; (3) the `docs/` pages. Part 1 has value alone (adopt stops damaging repos), part 2 depends on part 1's record, and part 3 follows Hunter's ruling that the docs are written against the fixed eject.
