---
title: Make adopt and eject safe on a repo with its own AI tooling
ticket: PRISM-630
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-05
---

> Closed: 2026-12-06

<!--
Copy this file to .prism/plans/<ticket>/plan.md as is, then fill each section. Only a script changes status.

Leave status at draft. Only the auto-approval script, or the approval script after the person approves, changes it.
-->

## Tasks

Part 1 of 3: T1-T6
Part 2 of 3: T7, T8, T10-T14, T16, T17
Part 3 of 3: T15

Group 1: T17

### T1: Merge paths.json and scope the consumer skill and agent prune to prism-* IDs

- files: scripts/ai-skills/utils.ts, scripts/ai-skills/generate-skills.ts, scripts/ai-skills/generate-skills.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/generate-skills.test.ts (with the consumer-run option a host's marker-bearing non-prism skill dir, `.toml` adapter, and `.md` agent survive the render; without it PRISM's own build still prunes every marker-bearing orphan)
- proof fails on main: yes
- depends on: none

`ensureConsumerPathDefinitions` merges and returns the keys it added and the conflicts it kept (an unparseable host file is backed up as `.bak`, then provisioned), and `resolveRunPathDefinitions` computes the same merge in memory on a dry run; T4's AC-1 and AC-8 cases prove both.
`removeDeletedManagedSkills` and `removeDeletedManagedAgentFiles` take the `checkIsPrismSkillId` gate as an option, so PRISM's own build keeps its current prune.

### T2: Limit consumer content cleanup to manifest-recorded paths and back up host files before replacing them

- files: scripts/ai-skills/build.ts, scripts/ai-skills/content-copy.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/content-copy.test.ts (with the consumer-run option a host's own `.cursor/rules/` and `.claude/rules/` files survive both the per-file cleanup and `removeManagedContentAreas`, a recorded PRISM path whose source is gone is removed, and a host file at a name PRISM copies to becomes `.bak` with its bytes before PRISM's copy lands)
- proof fails on main: yes
- depends on: T1

A target is host-owned when the previous sync manifest, loaded before `applyFilePass` rewrites it, has no entry for its source; the backup step returns each replaced path and its backup for T10 and T11.
Only the backup half of requirement 5 lands in part 1; recording the replacement is T10 and T11, per the stack-cut Decision.

### T3: Pass the consumer-run option through prism update, including the dropped-host sweep

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/update.test.ts (an update keeps a host's own skills, agents, and rule files; dropping a host sweeps only `prism-*` entries and manifest-recorded content copies, and a host rule file under the dropped host's dir survives; an orphaned overlay copy under `rules/custom/` is still removed; a host `codex-config.toml` is backed up as `.bak` before PRISM's lands; a second update makes no new `.bak`)
- proof fails on main: yes
- depends on: T2
- behavior change: update.test.ts's "the Codex config is removed only when it still carries PRISM's generated header" now expects a header-only `codex-config.toml` to stay with a printed line when codex is dropped, because the header alone no longer proves PRISM wrote it

Use the `consumerManifest` `runUpdate` loads up front, since a re-read after `applyFilePass` records every source; an install with no previous manifest removes nothing.
After a dropped host's scoped sweep, remove the area marker and any directory left empty, so the existing dropped-host test still sees `.claude/rules` gone when it held only PRISM's copies.

### T4: Adopt keeps the host's paths.json keys and files, and its dry run counts match

- files: scripts/ai-skills/adopt.ts, scripts/ai-skills/adopt.test.ts, scripts/ai-skills/__fixtures__/host-repo/build-host-repo.ts
- proof: pnpm exec tsx --test scripts/ai-skills/adopt.test.ts (AC-1 on the host-repo fixture, a conflicting key keeping the host value with one printed line, AC-8 on two fixture copies, and the fixture's own skills, agents, tracked `.cursor/rules/` file, and `codex-config.toml` present after adopt with their bytes or a `.bak` holding them)
- proof fails on main: yes
- depends on: T3
- behavior change: adopt.test.ts's Mode B repair case and any case asserting a byte-for-byte package copy of paths.json now expect a merge that keeps the consumer's keys, because requirement 1 reverses the full-replace

The fixture builder is the spec's Background repo with options for `core.hooksPath` unset and for no `.gitignore`, `.gitattributes`, or `.codex/config.toml`; every later fixture test imports it, and part 2 does not edit it.
A conflicting host key must give equal dry-run and real counts, which T1's in-memory merge in `resolveRunPathDefinitions` makes possible.

### T5: Print per-subcommand usage on --help and -h

- files: scripts/ai-skills/cli.ts, scripts/ai-skills/hooks-cli.ts, scripts/ai-skills/onboard.ts, scripts/ai-skills/cli.test.ts, scripts/ai-skills/cli-bundle.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/cli.test.ts scripts/ai-skills/cli-bundle.test.ts (AC-9: every dispatcher subcommand, `hooks install` included, with both flags in an un-adopted temp repo exits 0, prints `Usage: prism <subcommand>` first, and leaves `git status --porcelain` empty; `--` and an onboard flag value are not read as help)
- proof fails on main: yes
- depends on: T4

### T6: Test the npx --package tarball form

- files: scripts/ai-skills/pack-adopt-doctor.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/pack-adopt-doctor.test.ts (AC-10: `npx --yes --package <tgz> prism adopt --help` exits 0 against a fresh `npm pack`)
- depends on: T5

The form already works on main, so this is a regression guard that passes before and after, and the positional `npx <tgz>` form fails in npm itself (spec Root causes), so no test asserts it.
Pack after rebuilding `dist/cli.js`, since `npm pack --ignore-scripts` ships whatever bundle is on disk, and run npx with a temp `npm_config_cache` so a cached tarball can't answer.

### T7: Add the install-record module

- files: scripts/ai-skills/install-record.ts, scripts/ai-skills/install-record.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/install-record.test.ts (round-trips the spec's schema atomically; path validation refuses absolute paths, `..` segments, and a parent that resolves outside the repo through a symlink, and never follows a symlink at the target; a path outside the roots adopt writes and the shared-file allowlist, such as `src/x.ts` or `.git/config`, is refused)
- proof fails on main: yes
- depends on: none

`toml-key` carries `prior` (null when the key was absent) and `lines` and `toml-key` carry `created`, extending the spec's schema per the record-schema Decision.
`classifyPath` must keep `.prism/.install-record.json` as `unknown`, so the file pass never touches it.

### T8: Read the prior AGENTS.md block text

- files: scripts/ai-skills/agents-md-block.ts, scripts/ai-skills/agents-md-block.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/agents-md-block.test.ts (a new helper returns the inner text of the generated block, or null when the file has none)
- proof fails on main: yes
- depends on: none

Add a helper rather than change `replaceTier1Block`'s return type, because its callers in build.ts and update.ts belong to other tasks.

### T10: Report update's shared-file edits and keep the record current

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts, scripts/ai-skills/codex-project-doc.ts, scripts/ai-skills/codex-project-doc.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/update.test.ts scripts/ai-skills/codex-project-doc.test.ts (`syncCodexProjectDocLimit` returns the value it set, the prior value or null when the key was absent, and whether it created the file; the `.gitignore`, `.gitattributes`, and hook-registration writers return what they added and whether they created the file; `runUpdate` returns written and created paths, edits, and the replaced paths with their backups from T2's backup step; update adds, drops, and rehashes record entries and writes no record when none exists; dropping codex removes a `codex-config.toml` the record lists as created)
- proof fails on main: yes
- depends on: T7, T8
- behavior change: update.test.ts's Codex config drop case now expects removal only with a record listing the file as created, which completes the T3 change

`prior` bytes are kept only for the JSON files adopt rewrites and the AGENTS.md block, per the spec's Install record design.
The `.bak` `refreshHookRuntime` makes of a host's unmarked file at a delivered `.claude/hooks/` path joins the replaced list too, so eject can restore it.

### T11: Write the install record at the end of a successful adopt

- files: scripts/ai-skills/adopt.ts, scripts/ai-skills/adopt.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/adopt.test.ts (on the fixture the record lists created files with hashes, created dirs, replacements with backups, every shared-file edit, and the prior `core.hooksPath`; a dry run and a failed adopt write none)
- proof fails on main: yes
- depends on: T10

The prior `core.hooksPath` is `readGitHooksState(repo).scopes` from install.mjs, read before `runUpdate`; created paths come from a before-and-after listing of the roots the spec names; `replaced` entries come from `runUpdate`'s replaced list, since a listing sees only new paths.
Shared files a writer created (`.gitignore`, `.gitattributes`, `.codex/config.toml`) are recorded through the edit's `created` flag, proven on the fixture option with none of them.

### T12: Eject reverses the record, or falls back to markers and patterns without one

- files: scripts/ai-skills/eject.ts, scripts/ai-skills/eject.test.ts, scripts/ai-skills/update.ts
- amended: scripts/ai-skills/update.ts: eject's no-record fallback reuses four update.ts helpers, which the builder exported rather than copy (Decision "Eject's fallback reuses four update.ts exports")
- proof: pnpm exec tsx --test scripts/ai-skills/eject.test.ts (AC-2 on every fixture option, including the one with no `.gitignore`, `.gitattributes`, or `.codex/config.toml`, via `git status --porcelain --ignored` and `core.hooksPath`; a host's overwritten `project_doc_max_bytes` gets its prior value back; AC-3 a user hook entry and `.gitignore` line survive; AC-4 `.bak` named; AC-5 no-record fallback with an "Unattributed" list; AC-6 `../outside` refused with its sentinel intact; the record deleted last)
- proof fails on main: yes
- depends on: T11
- behavior change: eject.test.ts's "runEject removes a generated .codex/codex-config.toml and reports it" and "runEject previews but does not remove .codex/codex-config.toml under dry-run or without --yes" now expect the file kept and listed as unattributed without a record, because requirement 18 stops removal on the header line alone

Prior bytes are written back only when the de-PRISMed content parses equal to them, so a later user edit is never discarded.
In the fallback, `core.hooksPath` is unset only when it is `.githooks` and `.githooks/` is gone.

### T13: Doctor fails when an active host is missing projected skills or agents

- files: scripts/ai-skills/doctor.ts, scripts/ai-skills/doctor.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/doctor.test.ts scripts/ai-skills/pack-adopt-doctor.test.ts (the packed install's healthy doctor report is the real-roster positive control; AC-7: deleting one `prism-*` skill dir gives an error naming the path and a non-zero exit; a complete projection reports nothing; a never-adopted repo is not checked)
- proof fails on main: yes
- depends on: T8, T10

Gate the check at the `runDoctor` call site on the sync manifest, beside `checkSeedDelivery`.
Derive the roster with the rules `generatePlatformSkills` uses, so a utility skill with no agent file is not reported missing, and report nothing, without throwing, when the source has no skills dir or `roles.json`.

### T14: Update the install and eject architect docs and the changelog

- files: .prism/architect/_toolkit/consumer-sync-flow.md, .prism/architect/_toolkit/hook-runtime.md, .prism/architect/_toolkit/git-hooks.md, .prism/architect/_toolkit/install-layout.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md, templates/install/.prism/architect/_toolkit/hook-runtime.md, templates/install/.prism/architect/_toolkit/git-hooks.md, templates/install/.prism/architect/_toolkit/install-layout.md, .claude/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/hook-runtime.md, .claude/architect/_toolkit/git-hooks.md, .claude/architect/_toolkit/install-layout.md, .codex/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/hook-runtime.md, .codex/architect/_toolkit/git-hooks.md, .codex/architect/_toolkit/install-layout.md, .cursor/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/hook-runtime.md, .cursor/architect/_toolkit/git-hooks.md, .cursor/architect/_toolkit/install-layout.md, CHANGELOG.md
- proof: pnpm exec tsx scripts/ai-skills/build.ts --check and pnpm prism:crossref-lint pass; git grep -nE "Dropping Codex from .hosts., or ejecting, leaves the key in place|even a customized one\) is left untouched" -- .prism/architect templates/install/.prism/architect prints nothing; a human walks each changed claim against eject.ts, update.ts, adopt.ts, and doctor.ts per architect-doc-verification
- depends on: T10, T12, T13

`consumer-sync-flow.md`, `hook-runtime.md`, and `install-layout.md` are curated seed twins edited by hand; `git-hooks.md` is mirrored by the build, and the platform copies come from `pnpm prism:build`.
The changelog names the doctor exit-code change and links with absolute GitHub URLs, per npm-packaging.md.

### T15: Rewrite the user docs for the fixed adopt and eject

- files: docs/adopt-prism.md, docs/what-prism-writes.md, docs/adopting-into-existing-repos.md, docs/troubleshooting.md, docs/publishing-prism.md, README.md, docs/getting-started.md, docs/distribution.md
- amended: README.md: the adopt doc items moved from PRISM-627 (Decision "PRISM-627's adopt doc fixes move into part 3") name this page, which leaves `.agents/skills` out of adopt's output dirs and describes seed contents adopt does not write
- amended: docs/getting-started.md: the adopt doc items moved from PRISM-627 (Decision "PRISM-627's adopt doc fixes move into part 3") name this page, which leaves `.agents/skills` out of adopt's output dirs
- amended: docs/distribution.md: the adopt doc items moved from PRISM-627 (Decision "PRISM-627's adopt doc fixes move into part 3") name this page, which claims opt-in rules, shipped ADRs, and a sync state file adopt does not write
- proof: git grep -nE "What it leaves behind|does not yet remove the hook runtime|keep running after an eject" -- docs prints nothing (it prints two lines on main); grep -n "install-record" docs/what-prism-writes.md and grep -n "npx --package" docs/troubleshooting.md each match; a human walks each eject claim against eject.ts (AC-11)
- depends on: T14

`publishing-prism.md` gains the working tarball form for smoke tests, `npx --package <tgz> prism <command>`, and why the positional form fails.

### T16: Narrow consumer-classified cleanup to what the install record or manifest lists

- files: scripts/ai-skills/build.ts, scripts/ai-skills/content-copy.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/content-copy.test.ts (with an install record present, a platform copy the record or the previous sync manifest lists is cleaned, and an unrecorded consumer-classified copy, such as a flat `architect/*.md` copy whose source is gone or under a dropped host, stays with its bytes and gets no `.bak`; with no record the part 1 rule still backs up and removes it)
- proof fails on main: yes
- depends on: T7

The record only narrows `resolveCleanupAction`: with no record, the backup-then-remove rule from the "Consumer cleanup of a consumer-classified copy" Decision stays as it is, because a never-adopted install has nothing else to go on.

### T17: Pass the install record's targets into update's content cleanup and describe the rule

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts, .prism/architect/_toolkit/consumer-sync-flow.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/consumer-sync-flow.md
- proof: pnpm exec tsx --test scripts/ai-skills/update.test.ts (through `runUpdate` with an install record present, a host file in a platform `architect/` dir with no source survives with its bytes and no `.bak`); the "Orphan cleanup" paragraph says that with an install record an unrecorded consumer-classified copy is kept, and without one it is backed up and removed
- proof fails on main: yes
- depends on: T16

`recordedTargets` holds the record's `created` and `replaced` keys, joined to the repo root as absolute paths: a replaced path holds PRISM's copy and the host's bytes already sit in its backup, so leaving it out would strand a stale PRISM copy forever once its source is deleted.
The platform copies come from `pnpm prism:build`, and the templates twin is a curated seed edited by hand, as in T14.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 6
  - T15 (blocking): the first proof grep prints nothing on the pre-change tree, so it cannot fail, while the stale text exists at docs/adopt-prism.md line 235 and docs/what-prism-writes.md line 121
  - T6 (blocking): the proof passes once T5 lands and the task has no gotcha line saying why, and `npm pack --ignore-scripts` ships no fresh dist/cli.js, so the packed bundle is stale
  - T3 (blocking): `removeManagedContentAreas` in scripts/ai-skills/build.ts still deletes a dropped host's whole `.cursor/rules/` or `.claude/rules/` tree, host files included, and no task scopes it
  - T2 (blocking): overlay copies under `custom/` never appear in the sync manifest, so manifest-only cleanup never removes an orphaned overlay copy and the task states no handling
  - T8 (blocking): `syncCodexProjectDocLimit` overwrites a host's smaller existing `project_doc_max_bytes`, and the record keeps no prior value, so eject would delete the host's key
  - T11 (blocking): the record schema has no created flag for `.gitignore`, `.gitattributes`, or `.codex/config.toml`, and the listing roots miss them, so eject leaves an empty `??` file when the host lacked one
  - T14 (non-blocking): the proof runs `pnpm prism:check`, an aggregate left unrun, so narrow it to the single seed-drift or crossref check
  - T12 (non-blocking): behavior change names one test, but the "previews but does not remove .codex/codex-config.toml" test in scripts/ai-skills/eject.test.ts also asserts `removed` for a header-only file
  - T1 (non-blocking): the paths.json merge is proven only in T4, so adopt.test.ts goes red from T1 to T4, and `resolveRunPathDefinitions` still returns the package copy on a dry run
  - T13 (non-blocking): add pack-adopt-doctor.test.ts as the real-roster positive control, and reuse generatePlatformSkills' roster rules so utility skills get no false agent-file error
  - T12 (non-blocking): path validation refuses only root escape, so a tampered record can still name `src/` files or `.git/config` and get them removed
  - T11 (non-blocking): the plan does not say how `replaced` entries are detected, since a before-and-after listing sees only created paths

round 2: blocking 1
  - T8 (blocking): T8 owns scripts/ai-skills/codex-project-doc.ts, which imports `FileOutcome` from scripts/ai-skills/update.ts that T10 owns, while T10 depends on T8, so `bundles.mjs` reports `Dependency cycle: T8 -> T10 -> T8`; move codex-project-doc.ts and codex-project-doc.test.ts from T8 into T10
  - plan (non-blocking): `pnpm run prism:plan-citations` fails on the tree, with a section sign at .prism/plans/prism-630/intent.md line 90 and at .prism/plans/prism-630/spec.md line 44, so `prism:check` would fail the PR
  - T8 (non-blocking): the block refresh that returns the prior inner text should be a new helper in scripts/ai-skills/agents-md-block.ts, not a changed return type on `replaceTier1Block`, which scripts/ai-skills/build.ts and scripts/ai-skills/update.ts call
  - T13 (non-blocking): `depends on: none` while doctor.ts imports files T8, T9, and T10 own, so `bundles.mjs` adds three edges; declare them
  - plan (non-blocking): the test-file proofs for T1 to T5 and T8 to T13 run whole existing files that pass on the pre-change tree, so the proofs cannot fail before the builder writes the new cases first

round 3: blocking 2
  - T9 (blocking): scripts/ai-skills/hooks/git-hooks/install.mjs already exports `readGitHooksState`, typed in install.d.mts, whose `scopes.local` and `scopes.worktree` are the prior values, doctor.ts already calls it, and git-hooks-install.test.ts already asserts `scopes.local`, so no new test can fail on main; drop T9, have T11 read `readGitHooksState` before `runUpdate`, and remove T9 from the T11 and T13 `depends on`
  - T4 (blocking): the gotcha makes the dry run resolve the merged paths.json, but `resolveRunPathDefinitions` in scripts/ai-skills/utils.ts returns the package copy on a dry run and `runUpdate` calls it, so adopt.ts cannot make AC-8 hold for a conflicting host key; add the in-memory merge to T1's text, which owns utils.ts
  - T2 (non-blocking): the plan never says how a pre-existing target counts as host-owned; state it as "the previous sync manifest has no entry for its source", and note `applyFilePass` rewrites the manifest before `refreshPlatformDirs`, so T2 and T3 must use the `consumerManifest` `runUpdate` loads up front
  - T3 (non-blocking): a manifest-only sweep of a dropped host leaves PRISM's copies of consumer-owned sources such as architect/manifest.json and flat architect docs, and the existing test "runUpdate takes back a dropped host's roster, agent files, and content copies" expects `.claude/rules` gone, so remove the area marker and empty directories after the sweep
  - plan (non-blocking): ran 13 test-file proofs and the T14 and T15 grep checks (both print lines on the pre-change tree), left T14's build and crossref commands unrun, and no proof wrote the tree; the test-file proofs all exit 0 on the pre-change tree with no new cases yet, as in round 2, and install-record.test.ts alone fails (exit 1, file absent)
  - T13 (non-blocking): add pack-adopt-doctor.test.ts to the proof command as the real-roster positive control, since it asserts a healthy doctor report on a packed install

round 4: resolved 2
  - plan (non-blocking): `pnpm run prism:plan-citations` still exits 1 on a section sign at .prism/plans/prism-630/intent.md line 90 and .prism/plans/prism-630/spec.md line 44, the open Decision's default path covers it
  - plan (non-blocking): the test-file proofs for T1 to T5, T8, and T10 to T13 exit 0 on the pre-change tree and install-record.test.ts alone fails, so the builder writes each new case before running its proof
  - T13 (non-blocking): the new roster check must report nothing, and not throw, when the source root has no skills directory or roles.json, since the existing doctor.test.ts manifest-gated cases use a temp source root with neither
  - T10 (non-blocking): `replaced` covers only T2's backup step, so a host's unmarked file at a delivered `.claude/hooks/` path, which `refreshHookRuntime` already backs up as `.bak`, is not restored by eject

## Decisions

<!--
One entry per scope change or open question. Lead each entry with a bold title, then the reason.
A routine implementation choice goes in the commit message, not here.
At close, add a verdict line under each entry: "→ promoted to <path>" or "→ no promotion needed (<reason>)".
-->

- **Prune scoping follows from the approved outcome, and covers the dropped-host sweep too, per prism-architect (2026-12-05).** Spec requirements 3 to 5 (prune only `prism-*` IDs and manifest-recorded files, and back up host files before replacing them) follow from the approved outcome. The dropped-host sweep in `refreshPlatformSkills` is scoped the same way, including its header-only removal of `codex-config.toml`, because the smoke repo's own file carried the same generic header. Leaving the sweep unscoped was rejected because a host that drops codex would lose its own skills and config on the next update.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: a consumer run prunes PRISM-owned skill and agent IDs only, and the dropped-host sweep of skill and agent roots follows the same gate)
- **A header-only codex-config.toml is kept in part 1 and removed only on a record entry from part 2.** Part 1 has no install record, so the dropped-host sweep keeps a header-only `codex-config.toml` and prints a line (T3), and T10 removes it once the record lists it as created. Comparing the file to what PRISM would render now was rejected because a config from an older PRISM version would read as the host's.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: a header-only `codex-config.toml` is removed only on a record entry, otherwise kept with a printed line)
- **The forked-generator shared marker is a follow-up ticket, not this one, per prism-architect (2026-12-05).** Doctor's projection check (requirement 20) plus `prism update` cover 1.0: doctor names the missing `prism-*` paths and update restores them. A distinct marker for PRISM's own output was rejected here because it changes the marker contract every existing install and the host's forked generator read.
  - → no promotion needed (a deferral: the constraint it rests on, that a host's own generator can write the same marker, is already stated in consumer-sync-flow.md Orphan cleanup, and the distinct-marker change is a proposed follow-up issue)
- **Stack cut approved with one move, per prism-architect (2026-12-05).** Requirements 6 and 7, and the "records the replacement" half of requirement 5, move from part 1 to part 2. Part 1 is requirements 1 to 5 and 8 to 10 (T1-T6), part 2 is the install record, eject reversal, and doctor (T7-T14), and part 3 is the user docs (T15). If part 2 proves too big, split requirements 8 to 10 out, never the record from eject, because a record nothing reads ships an on-disk format with no consumer. Listed in the PR body so Hunter can veto it.
  - → no promotion needed (the shape of this ticket's three PRs, listed in each PR body; no lasting system behavior rides on it)
- **The dropped-host content-area sweep is scoped too, under the same prism-architect ruling.** `removeManagedContentAreas` deletes a dropped host's whole marked area, and adopt marks a host's own `rules/` dir, so with the consumer-run option it removes only manifest-recorded copies (T2, T3). It is the `refreshPlatformDirs` half of the sweep the ruling scoped in `refreshPlatformSkills`, so it needed no second verdict.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: `refreshPlatformDirs` sweeps a dropped host's content area through `removeManagedContentAreas`, scoped to recorded and classified copies)
- **Overlay cleanup under `custom/` stays marker-based.** Overlay copies come from consumer-owned `.prism/custom/`, which the sync manifest never records, so manifest-only cleanup would never remove an orphaned overlay copy. The `custom/` subdir and its marker are written only by PRISM's overlay pass, so the existing source-is-gone rule stays safe there; widening the manifest to record overlay sources was rejected because it changes a format update, doctor, and eject all read.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: overlay copies under `custom/` keep the marker-based cleanup)
- **Consumer cleanup of a consumer-classified copy is off without a manifest and backs up before removal with one, following from the approved outcome (review round 2).** A path such as a flat `architect/*.md` is never recorded, so the round-1 rule removed it on classification alone, and on a first sync or a host drop that deleted a host's own file in a marked `architect/`, `spec/adrs/`, or `review/stack/` dir. With no previous manifest nothing consumer-classified is removed, and with one an unrecorded consumer-classified copy goes to a free `.bak` name through `backupFile` before removal, so a deleted flat doc's copies still leave every host. Removing outright was rejected because it can destroy host bytes, and keeping every such copy was rejected because a deleted flat doc would leave stale copies forever. The fix landed after the final review round, so Hunter merges part 1.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: with no previous manifest nothing is removed, and an install with no record copies a consumer-classified copy to a free `.bak` before removal)
- **The record schema adds `created` to `lines` and `toml-key` edits, and `prior` to `toml-key`.** A host with no `.gitignore`, `.gitattributes`, or `.codex/config.toml` would otherwise get an empty file left after eject, and `syncCodexProjectDocLimit` raises a host's smaller value, so removing the key would delete the host's own setting. Both follow from the approved outcome's pre-adopt state, and requirement 13 already says a created shared file is deleted when only PRISM's content was in it.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (The install record: the `created` flag on appended lines and the `project_doc_max_bytes` key, and a null prior on a hook registration file)
- **Adopt tests may go red between T1 and T4.** The `paths.json` merge lands in utils.ts (T1) but is proven in adopt.test.ts (T4), because adopt.test.ts imports files T3 and T4 own. The part ships as one PR and verify runs at its head, so the red window never reaches a merge; moving the merge into T4 was rejected because utils.ts would then need two owners.
  - → no promotion needed (a red window between two tasks of one part that never reached a merge; no lasting behavior)
- **Section signs in intent.md and spec.md reworded for the citation lint.** `pnpm prism:plan-citations` failed on a `§` in the AC-11 evidence and requirement 22, so both now name the doc sections in words. Spec in 6134ba62; the intent line was re-approved by Hunter in chat on 2026-12-05.
  - → no promotion needed (a one-time lint fix; the lesson "Check plan citations after writing plan text, before landing it" in `.prism/lessons.md` already carries the rule)
- **A host-owned target is judged by the previous sync manifest (T2).** With no previous manifest every existing target is the host's and gets a `.bak` before replacement; with one, only an unrecorded PRISM-owned source counts. Treating every differing target as the host's was rejected because a consumer-owned copy such as `architect/manifest.json` gained a fresh `.bak` on each edit.
  - → no promotion needed (the replacement-backup rule is in `build.ts`'s copy pass and pinned by `content-copy.test.ts`; no architect doc states the replacement half today)
- **A replaced `codex-config.toml` is backed up whenever its bytes differ (T3).** Part 1 has no record to tell a host file from an older PRISM render, so an upgrade that changes PRISM's own config also leaves one `.bak`, printed as one line. Part 2's record narrows it.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: a render that replaces `codex-config.toml` backs up the old bytes unless the record holds them as PRISM's)
- **The adopt dry-run count is fixed in `adopt.ts`, and one existing assertion changed (T4).** `runAdopt` relabels seed files the file pass already wrote from `written` to `no-op` on a dry run, because `update.ts` belonged to T3. The existing dry-run test's `written` assertion became `no-op`, which T4's `behavior change` field did not name: the old count was the bug AC-8 targets. `AdoptSummary.pathsProvisioned` is renamed `pathDefinitions`; it is an internal CLI summary type with no consumer outside `scripts/ai-skills/`.
  - → no promotion needed (a fix to adopt's dry-run counts and an internal summary type rename, both visible in the diff and pinned by AC-8's test)
- **A consumer-classified copy is a content cleanup candidate too, per prism-architect (2026-12-05).** In a consumer run a platform copy may be removed when the previous sync manifest recorded its source or its mapped source classifies `consumer` in `classifyPath`, because the manifest never records a consumer-owned source such as a flat `architect/*.md` while every sync copies it, so a deleted product doc kept a stale copy in every host. `removeDeletedManagedContent` removes such a copy only when its source is gone, and `removeManagedContentAreas` (dropped host) removes it whether or not the source exists. A host's own file under `rules/` maps to a PRISM-owned source, so it stays unless recorded. Part 2's install record narrows the rule to what adopt actually wrote.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: a consumer-classified copy is a cleanup candidate, narrowed to recorded `created` and `replaced` paths when the repo has a record)
- **The paths.json and scoped-sweep paragraphs of `consumer-sync-flow.md` move from T14 into part 1, per prism-architect (2026-12-05).** Part 1 changes both behaviors, and an architect doc that contradicts the code it routes for misleads every session that loads it until part 2 lands. The rest of the doc's changes stay in T14.
  - → no promotion needed (task sequencing for the plan; the paragraphs it moved now live in consumer-sync-flow.md)
- **One task owns each source file within a part.** `bundles.mjs` adds a dependency from every task whose listed file imports a file another open task owns, so two tasks sharing `utils.ts`, `update.ts`, or `adopt.ts` formed a cycle. Tasks follow the import order instead (utils and generate-skills, then build, update, adopt, cli), and a behavior proven only through a higher module, such as the `paths.json` merge, is proven by the task that owns that module's test.
  - → no promotion needed (the import-edge rule that forced it is already in `.prism/architect/_toolkit/plan-chain-scripts.md` under "Bundle check")
- **Part 2 adds T16 so the install record narrows the consumer-classified cleanup rule (re-plan).** The Decisions above say part 2's record narrows part 1's rule, but no part-2 task listed build.ts or content-copy.test.ts, so the builder returned needs-replan. Folding the change into a done task was rejected because a commit naming a done task completes nothing the bundler can track.
  - → no promotion needed (a re-plan record; the narrowing it added is promoted under the install-record entries above)
- **Eject's fallback reuses four update.ts exports (T12).** The builder exported four existing helpers from update.ts for eject's no-record fallback rather than copy them, so the fallback and update judge PRISM's files the same way. A copy in eject.ts was rejected because two versions of the same rule drift.
  - → no promotion needed (code reuse the imports show; the no-record fallback itself is described in consumer-sync-flow.md)
- **The `.git/info/exclude` line is recorded only for the repo's own exclude file (T10).** A linked worktree's exclude file sits in the main checkout's git dir, outside this repo root, where the record's path validation refuses it and eject has no business editing. Recording it by absolute path was rejected because the record holds only repo-relative paths.
  - → no promotion needed (the scope list and its reason sit in the `SHARED_FILES` comment in `install-record.ts`, and consumer-sync-flow.md's eject paragraph covers an unreachable `.git/info/exclude`)
- **A `.bak` or `.bak.N` file is never recorded as created (T10).** Backups hold the host's bytes, so eject names them and leaves them, per AC-4. Recording them as created was rejected because eject deletes created files, which would destroy the only copy of a replaced host file.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (The install record: a backup is never a created file, because it holds the host's bytes)
- **Eject refuses a recorded path that is a symlink (T12).** A link's target can sit outside the paths adopt wrote, which is the tampered-record case AC-6 guards, so the path is listed under refused entries and left alone. Following the link was rejected because eject would then remove or rewrite a file the record never named.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (`prism eject` reverses the record: `resolveRecordedPath` refuses a symlink at the target and a symlinked directory on the way)
- **Eject's no-record platform-copy removal reuses `removeManagedContentAreas` (T12).** The fallback removes the same manifest-recorded copies a dropped host loses, so it calls the same scoped sweep. A separate walk in eject.ts was rejected because it would miss the scoping part 1 added to that function.
  - → no promotion needed (code reuse the imports show; the scoping it reuses is promoted under the dropped-host sweep entry)
- **Part 2 adds T17 so the record narrowing reaches `prism update` (re-plan).** T16 added `recordedTargets` to the cleanup options, but `runUpdate` reads the record and never passes it, so the narrowing ran only in unit tests. The record's `replaced` keys count as recorded targets beside `created`, because those paths hold PRISM's copy with the host's bytes in a backup; counting only `created` was rejected because a deleted source would leave its copy at a replaced path forever.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (Orphan cleanup: `runUpdate` passes the record's `created` and `replaced` paths as `recordedTargets`, and a replaced path counts because its backup holds the host's bytes)
- **T17 also corrected the seed twin's codex-config.toml sentence.** While rewriting the "Orphan cleanup" paragraph, the twin still said update never removes a header-only `codex-config.toml`, which T10 made false: update removes one the install record lists as created. Checked against the `recordedAsCreated` branch in update.ts.
  - → no promotion needed (a correction already applied: consumer-sync-flow.md Orphan cleanup now says update removes a `codex-config.toml` the record lists as created)
- **PRISM-627's adopt doc fixes move into part 3 (T15), per Hunter's "Yes to D346" on 2026-12-06.** Both tickets edit the same pages, and the adopt docs must describe the install record this part adds, so one docs pass replaces two PRs on the same files. PRISM-627 shrinks to the consumer skill header fix. The moved items: what adopt edits in existing files (adopting-into-existing-repos.md), the `.bak` and ownership-list gaps, the what-prism-writes.md inventory gaps (`.codex/hooks.json`, `.codex/config.toml`, `.agents/skills`, agent roots, `codex-config.toml`, the install record), README and distribution.md seed claims, `.agents/skills` missing from adopt-prism.md, getting-started.md and README.md, and five adopt claims to check against the code. Part 1 already fixed some of these lines, so T15 re-checks each against main.
  - → no promotion needed (a scope change; its output is the doc fixes shipped in part 3's pages under `docs/`)
- **A no-record eject leaves PRISM's copies of consumer-owned sources in place, listed as unattributed (AC-5), so `git status` is not clean on that path (T12 fix).** Without an install record nothing says which platform copy of a flat architect doc, flat ADR, or `review/stack/` file PRISM wrote, and that path may hold the host's own file in a dir adopt marked, so eject names each one under "Unattributed" and deletes none of it, as AC-5 asks for anything it cannot attribute. Backing up and removing them was rejected because it changes the host's tree on a guess, and AC-2's clean round trip still holds, because an adopt followed by an eject always has a record.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (`prism eject` reverses the record: with no record a platform copy of a consumer-owned source is listed under "Unattributed" and not deleted)
- **Part 2's two remaining Majors were fixed after the final review round and not re-reviewed, so Hunter merges part 2.** Eject keeps a created `REVIEW.md`, seeded `AGENTS.md`, hook runtime file, or git hook shim that lost PRISM's marker whatever its hash, because `prism update` rehashes a seeded `AGENTS.md` whole when it refreshes the block, so a disowned file matched its record and was deleted with no `.bak`; the hash now decides only whether a removed file gets a `.bak` (c52f6c4e). `updateInstallRecord` drops a `replaced` entry whose path is gone, as it already did for `created` and `createdDirs`, so eject no longer reports a path update removed as changed after adopt (b59590ba). A test now fails if the no-record eject removes a platform `SPEC.md` that differs from `.prism/SPEC.md`. Left for a follow-up, all Minor: 12 surviving mutants in doctor.ts and install-record.ts, the link at CHANGELOG.md:14, and no manifest.json route from eject.ts or install-record.ts to consumer-sync-flow.md.
  - → promoted to .prism/architect/_toolkit/consumer-sync-flow.md (`prism eject` reverses the record: a created `REVIEW.md`, seeded `AGENTS.md`, hook runtime file, or shim that lost PRISM's marker stays whatever its hash, and the install record paragraph drops a `replaced` entry whose path is gone)
- **Part 3's docs describe three eject gaps the code still has, and the code fixes are follow-ups (review round 1).** A host file at a shipped skill or agent ID (`prism-*` or `tdd`) is overwritten by `generatePlatformSkills` with no `.bak` and no record entry, so eject deletes it. A `.prism/` file adopt backs up never reaches the record's `replaced`, so eject removes it and leaves the user's bytes at an unnamed `.bak`. The platform-copy pass copies `.prism/**/*.bak` into every platform dir. All three were reproduced against a packed tarball, and the docs now name them. Fixing the code in part 3 was rejected because it changes part 1 and part 2 code on a docs-only part with one review round left.
  - → promoted to docs/adopt-prism.md (Ejecting PRISM names the shipped-ID overwrite and the `.prism/` backup that eject does not name; docs/troubleshooting.md names the mirrored `.bak`; the code fixes are proposed follow-up issues)

## Verification

verdict: done
base: 881ee09b
head: 2ec8d7be

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify2/check-types.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify2/test.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify2/crossref-lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify2/build.log |
| spec | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/b0840a51-e844-4baa-b46e-ea88566ea84b/scratchpad/verify2/check.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 89d0d2f9 (part 1 of 3): 0 critical, 1 major, 5 minor, 3 nit
- review round 2 at 0619f8aa (part 1 of 3): 0 critical, 1 major, 0 minor, 2 nit
- review round 1 at e4e665c7 (part 2 of 3): 0 critical, 7 major, 19 minor, 11 nit
- review round 2 at 320c2f1b (part 2 of 3): 0 critical, 2 major, 4 minor, 3 nit
- review round 1 at 57753c65 (part 3 of 3): 0 critical, 2 major, 6 minor, 7 nit
- review round 2 at 6e78f4eb (part 3 of 3): clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-630.md
