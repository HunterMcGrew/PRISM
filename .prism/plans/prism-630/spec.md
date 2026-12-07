---
title: Make adopt and eject safe on a repo with its own AI tooling
ticket: PRISM-630
stage: spec
status: draft
---

<!--
Requirements trace to the intent's Problem items (REQ-N) and acceptance criteria (AC-N).
Smoke evidence: a packed 1.0.0 tarball adopted into a clone of a repo with its own skill generator, then ejected. Findings below marked verified were checked against that run and the source; suspected ones were not reproduced.
-->

## Requirements

### Part 1: adopt side

1. adopt merges `.ai-skills/definitions/paths.json`: it adds only the keys `isPathDefinitionsComplete` requires that the host file lacks, keeps every existing key and value, and writes nothing when the file is already complete. An absent file is still provisioned from the package copy. (REQ-1, AC-1)
2. A host key PRISM needs that holds a different value keeps the host's value, and adopt prints one line naming the key and the path PRISM will use. (REQ-1, regression surface)
3. In a consumer run (adopt or update), the skill and agent prune removes only entries whose ID passes `checkIsPrismSkillId`, so a host's own marker-bearing skill directories, `.toml` adapters, and `.md` agent files survive. (REQ-3 root cause, AC-5)
4. In a consumer run, the platform content cleanup removes only a file whose source path the previous sync manifest recorded as PRISM-owned and which is now gone from the content root. A host's own file under `.claude/rules/`, `.cursor/rules/`, `.codex/rules/`, or another copied area is never removed. (REQ-2, AC-2)
5. In a consumer run, a write that would replace a pre-existing file PRISM did not write (a platform copy whose name matches a host file, or a `codex-config.toml` that is not PRISM's) first backs the file up as `.bak` and records the replacement, so eject can put it back. (REQ-2, AC-2, AC-5)
6. adopt writes `.prism/.install-record.json`, listing every file it created with its hash, every directory it created, every pre-existing file it replaced with the backup path, every edit to a shared file (keys added to `paths.json`, PRISM hook entries registered in `.claude/settings.json` and `.codex/hooks.json`, lines appended to `.gitignore` and `.gitattributes`, `project_doc_max_bytes` set in `.codex/config.toml`, the AGENTS.md block filled), and the prior local and worktree-scope `core.hooksPath`. A dry run writes no record. (REQ-2)
7. `prism update` keeps the record current: a file it creates is added, a recorded file it removes is dropped, a recorded file it rewrites gets its new hash, and a new edit to a shared file is added. An install with no record gets none from update. (REQ-2)
8. `adopt --dry-run` reports the same written and no-op counts as a real adopt on an identical repo. (REQ-4, AC-8)
9. `prism <subcommand> --help` and `-h` print that subcommand's usage, starting with a `Usage: prism <subcommand>` line, exit 0, and write nothing, for every subcommand the dispatcher lists, `hooks install` included. A flag value or an argument after `--` is never read as a help request. (REQ-5, AC-9)
10. A packed-CLI test runs `npx --yes --package <tgz> prism adopt --help` against a fresh `npm pack` and asserts exit 0. (REQ-6, AC-10)

### Part 2: eject reversal and doctor

11. eject with a record removes every recorded created file whose hash still matches, and every recorded created directory left empty. A created file whose hash differs is backed up as `.bak` and removed, and the summary names it. (REQ-2, AC-2, AC-4)
12. eject reverses each recorded edit and nothing else: it removes the recorded `paths.json` keys whose values are unchanged, PRISM's hook entries (`PRISM_HOOK_COMMAND_PATTERN`, `PRISM_CODEX_HOOK_COMMAND_PATTERN`), the recorded appended lines, the recorded `project_doc_max_bytes` key when its value still equals the recorded one, and the recorded AGENTS.md block, restoring its prior content. A user's own entries, lines, and keys survive. A PRISM-added key or line whose value the user changed is kept and reported. (REQ-2, AC-3)
13. A shared file adopt created is deleted when nothing but PRISM's content was left in it, and kept otherwise. A shared file that existed before adopt and is left semantically equal to its pre-adopt content gets its pre-adopt bytes back, so formatting returns too. (REQ-2, AC-2)
14. eject restores each recorded replacement from its `.bak` when the replacing file still matches PRISM's recorded hash, and reports it otherwise. (REQ-2, AC-2)
15. eject restores `core.hooksPath` to its recorded prior value, or unsets it when there was none, only while the current value is still the one adopt left. A value the user changed since is left alone and reported. (REQ-2, AC-2)
16. eject resolves every path in the record inside the repo root and refuses an absolute path, a path with a `..` segment, and a path whose parent resolves outside the repo through a symlink. It never follows a symlink at the target. Each refused entry is named in the output and nothing outside the repo is touched. (Security surface, AC-6)
17. eject with no record falls back to markers and patterns: hook runtime files carrying `HOOK_RUNTIME_MARKER` at `HOOK_RUNTIME_FILES` paths, marked git hook shims, PRISM hook entries by command pattern, the known `.gitignore` and `.gitattributes` lines, `prism-*` skills and agents by ID plus marker, and platform copies whose source the sync manifest recorded as PRISM-owned. It prints an "Unattributed" list, possibly empty, of what carries a PRISM signal but could not be attributed (such as a `codex-config.toml` with the generic header, a `paths.json` key, a `project_doc_max_bytes` line), and deletes none of it. `core.hooksPath` is unset only when it is `.githooks` and `.githooks/` is gone. (REQ-2, AC-5)
18. eject never removes `codex-config.toml` on the generic generated-header line alone: with a record it removes the file only when recorded as created, and without one it lists the file as unattributed. (REQ-2, AC-5)
19. eject deletes the install record last, after the sync manifest. (REQ-2)
20. `prism doctor` on an adopted repo reports an error, and exits non-zero, when an active host is missing a PRISM skill (`<skillsRoot>/<id>/SKILL.md`) or agent file it should have projected, naming each missing path. The roster is the PRISM source's skill directories and `roles.json`, and the check is gated on the sync manifest as `checkSeedDelivery` is. A complete projection reports nothing. (REQ-3, AC-7)
21. The architect docs that describe install and eject state the new behavior and match the code: `consumer-sync-flow.md`, `hook-runtime.md`, `git-hooks.md`, and `install-layout.md`, with their seed twins and platform copies. The changelog names the doctor exit-code change. (REQ-7, AC-11)

### Part 3: user docs

22. the "Ejecting PRISM" section of `docs/adopt-prism.md`, the "What `prism eject` removes" section of `docs/what-prism-writes.md`, `docs/adopting-into-existing-repos.md`, and `docs/troubleshooting.md` state what eject removes, reverses, keeps, and reports, and none says eject leaves the hooks behind. (REQ-7, AC-11)
23. The docs name the install record, the `paths.json` merge, the doctor projection check, and the working tarball form `npx --package <tgz> prism <command>`, with the reason the positional `npx <tgz>` form fails. (REQ-6, REQ-7, AC-10, AC-11)

## Design

### Root causes confirmed

- **Item 3 (no projected `prism-*` skills) is two generators pruning each other**, verified from source and the smoke repo's timestamps. The smoke repo runs its own skill generator, a fork of PRISM's: it marks its skill directories with the same `.ai-skill-generated` file and its `.toml` adapters with the same `# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.` header. `generatePlatformSkills` (`scripts/ai-skills/generate-skills.ts`) ends with `removeDeletedManagedSkills` and `removeDeletedManagedAgentFiles` against PRISM's roster, which delete every marker-bearing entry not in that roster. So adopt deleted the host's projected skills and agents. The host's `skills-sync.sh` then ran from its `post-checkout` hook or a session start, 52 seconds after adopt, rebuilt its own tree, and pruned PRISM's marker-bearing `prism-*` directories by the same rule. Both trees are gitignored there, so `git status` showed neither change. Eject then found no `prism-*` entries ("1 skill(s)/agent(s) removed", which was the host's own `codex-config.toml`).
- **adopt deletes host files in every copied content area**, verified. `copyContentToPlatformDir` (`scripts/ai-skills/build.ts`) writes the area's `.ai-skill-generated` marker, then `removeDeletedManagedContent` deletes every file in that area with no source under `.prism/`. That is how the tracked `.cursor/rules/next-image.mdc` showed ` D` after adopt. Any repo with its own `.claude/rules/` or `.cursor/rules/` hits this, with or without a forked generator.
- **eject deletes a host `codex-config.toml`** on the header line alone (`collectCodexConfigOutcome` in `eject.ts`), verified: the smoke repo's own file is gone after eject.
- **Item 4 (dry-run counts)** is as the intent suspected: the dry run skips the seed, so `applyIncomingFile` sees each seeded path as absent and counts it written. The seed source and `resolvePrismContentRoot` are the same directory, so every seeded file is byte-equal to its incoming copy and a real run counts it no-op.
- **Item 6 (`npx --yes <tgz>` exits 126)** is npm, not PRISM, reproduced on npm 12.2.3 and Node 24.22.3 in an empty directory. npx runs a positional path as the command, so the shell tries to execute the `.tgz` file and fails with "Permission denied". `npx --yes --package <tgz> prism --help` exits 0 in the same directory. No code change fixes it, so AC-10 takes its second branch: a test of the working form and a docs line.

### Install record

A new module, `scripts/ai-skills/install-record.ts`, owns the record's type, its read and atomic write, and path validation. It lives at `.prism/.install-record.json`, beside the sync manifest and separate from it. The manifest is a hash map of the content root that update, doctor, and eject each read with their own skip and rewrite rules. The record covers paths outside the content root and has a different lifecycle, and folding it in would change a format three readers depend on. `classifyPath` leaves it `unknown`, so the file pass never touches it.

```json
{
	"schemaVersion": 1,
	"created": { "<repo-relative path>": "sha256:<hex>" },
	"createdDirs": ["<repo-relative dir>"],
	"replaced": { "<repo-relative path>": { "backup": "<path>.bak", "hash": "sha256:<hex>" } },
	"edits": {
		".ai-skills/definitions/paths.json": { "kind": "json-keys", "added": { "<dotted key>": "<value>" }, "prior": "<bytes>" },
		".claude/settings.json": { "kind": "hook-registration", "prior": "<bytes> | null" },
		".codex/hooks.json": { "kind": "hook-registration", "prior": "<bytes> | null" },
		".gitignore": { "kind": "lines", "added": ["<line>"], "addedSeparator": true },
		".gitattributes": { "kind": "lines", "added": ["<line>"], "addedSeparator": false },
		".codex/config.toml": { "kind": "toml-key", "key": "project_doc_max_bytes", "value": 196608 },
		"AGENTS.md": { "kind": "agents-md-block", "prior": "<inner block text>" }
	},
	"gitHooksPath": { "local": ".githooks | null", "worktree": "<value> | null" }
}
```

- **Created files come from a before-and-after listing** of the roots a run can write: `.prism/`, the three platform content dirs, the five skill and agent roots and the Codex config file from the merged `paths.json`, `.claude/hooks/`, `.githooks/`, and the root `REVIEW.md` and `AGENTS.md`. A path absent before and present after is created. A listing catches every writer, where threading a recorder through each one would miss the next writer someone adds. Hash refresh on update uses the paths the writers already report (`FileOutcome`s and the `changedPaths` lists `refreshPlatformSkills` and `refreshPlatformDirs` now discard), which `runUpdate` returns.
- **Edits come from the writers themselves.** `appendHookStateGitignoreLines`, `appendReviewMissesAttribute`, `syncCodexProjectDocLimit`, the `paths.json` merge, the AGENTS.md block refresh, and `mergeHookRegistration` each return what they added. `addedSeparator` records a newline adopt added to a file that lacked one; the smoke repo's `.gitattributes` was such a file.
- **`prior` bytes are stored only for the JSON files adopt rewrites and the AGENTS.md block.** `mergeHookRegistration` re-serializes the whole file with tabs, so a file in another style shows ` M` after a correct semantic reversal. eject writes the prior bytes back only when the de-PRISMed content parses equal to them, so it never discards an edit the user made after adopt. This is not the rejected snapshot restore, which would overwrite the file whatever it held.
- **`gitHooksPath`** is read through `install.mjs`'s scope reader before `installGitHooks` runs. The smoke repo had `.githooks` set for its own hooks, and the installer treated it as PRISM's and changed nothing, so eject must leave it set.
- **Write timing.** The record is written once, at the end of a successful adopt. A failed adopt leaves no record, and eject takes the fallback path.

### Consumer-run prune scoping (requirements 3 to 5)

`generatePlatformSkills`, `removeDeletedManagedContent`, and `syncAllPlatformContentCopies` serve PRISM's own build and the consumer sync. Each takes a consumer-run option rather than changing its default, because PRISM's own build must keep pruning every marker-bearing orphan in its committed output. With the option set, the skill and agent prune adds `checkIsPrismSkillId` as a second gate after the marker, the area cleanup takes the previous manifest's PRISM-owned paths as the only candidate set, and a pre-existing target the run did not write is backed up before it is replaced. `runUpdate` passes the option. This fixes PRISM's half of the mutual prune. The host's generator will still prune `prism-*` directories on its next run, and requirement 20 is what surfaces that.

### Dry run (requirement 8)

`runAdopt` passes `seed.written` into `applyFilePass` as paths present with the incoming bytes when `dryRun` is set, so they classify as `no-op` the way a real run classifies them. Nothing else in the dry run changes.

### Help (requirement 9)

`cli.ts` holds one usage string per subcommand and checks the argv after the subcommand for `--help` or `-h`, stopping at `--`, before it dispatches. `hooks-cli.ts` and `onboard.ts` export their existing `USAGE` for it. The check runs before any subcommand code, so no subcommand can write before it prints. `onboard`'s flags take values, so the check reads only words in flag position, not the word after a value-taking flag.

### Eject (requirements 11 to 19)

`runEject` gains a record pass before the existing passes. With a record, the record decides every path outside `.prism/`, and the existing manifest and skill passes still run for `.prism/` and the `prism-*` roster. Without one, the fallback in requirement 17 runs, reusing `mergeHookRegistration(..., deliver = false)` for registrations, `removeDeliveredGitHookShims` semantics for the shims, and `removeGitHooksPath` for the unset. `EjectReport` gains `unattributed`, `refused`, `restored`, and `reverted` lists, and `formatEjectReport` prints each. Path validation lives in `install-record.ts` and runs before any `fs` call on a recorded path.

### Doctor (requirement 20)

A new `checkProjectedRoster` in `doctor.ts` reads the active hosts with `resolveHosts`, the roster from `prismSourceRoot`, and the target roots with `resolveConsumerSkillTargetRoots`, and emits one `error` finding listing every missing path. It runs inside the sync-manifest gate in `runDoctor`, beside `checkSeedDelivery`, following the rule in `.prism/architect/_toolkit/install-layout.md` that a check reading installed state is gated at the `runDoctor` call site. The message says another generator using `.ai-skill-generated` can remove the skills, and that `prism update` restores them.

### Stack cut

The intent's three-part stack holds and is for `prism-architect` to approve at plan time.

1. **Adopt side**, requirements 1 to 10. It has value alone: adopt stops deleting and replacing host files, and the record starts accumulating.
2. **Eject reversal and doctor**, requirements 11 to 21, with the architect docs. It depends on part 1's record and prune scoping.
3. **User docs**, requirements 22 and 23, written against part 2's eject.

Part 1 is likely past 10 changed files with its tests and fixture. The plan stage can split it further if the challenge rounds call for it.

### Test fixture

A builder under `scripts/ai-skills/__fixtures__/host-repo/` creates the Background repo in a temp directory at test time: its own skills under `.ai-skills/skills/` with marker-bearing projections in the gitignored skill roots, a tracked `.cursor/rules/` file, its own `.claude/settings.json` hook entries, `.githooks/` with `core.hooksPath` set to it, `.gitignore`, a `.gitattributes` with no trailing newline, a `codex-config.toml` with the generic header, and a `paths.json` carrying `partialsRoot` and `pluginRoot`. Adopt runs from source against it with `prismSourceRoot` at the repo root. A second builder variant sets `core.hooksPath` unset, so both hooksPath branches are covered.

### Shared contracts

`runUpdate`'s return shape (gains written and created paths), `ensureConsumerPathDefinitions` (merge semantics), `EjectReport`, `generatePlatformSkills`' and `syncAllPlatformContentCopies`' options, and the adopt summary lines AC-8 parses. All are internal to the package. The record file is a new on-disk format in consumer repos, versioned by `schemaVersion`.

## Affected systems

```text
scripts/ai-skills/adopt.ts
scripts/ai-skills/adopt.test.ts
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/utils.ts
scripts/ai-skills/build.ts
scripts/ai-skills/content-copy.test.ts
scripts/ai-skills/generate-skills.ts
scripts/ai-skills/generate-skills.test.ts
scripts/ai-skills/codex-project-doc.ts
scripts/ai-skills/codex-project-doc.test.ts
scripts/ai-skills/agents-md-block.ts
scripts/ai-skills/agents-md-block.test.ts
scripts/ai-skills/install-record.ts
scripts/ai-skills/install-record.test.ts
scripts/ai-skills/eject.ts
scripts/ai-skills/eject.test.ts
scripts/ai-skills/doctor.ts
scripts/ai-skills/doctor.test.ts
scripts/ai-skills/cli.ts
scripts/ai-skills/cli.test.ts
scripts/ai-skills/cli-bundle.test.ts
scripts/ai-skills/hooks-cli.ts
scripts/ai-skills/onboard.ts
scripts/ai-skills/pack-adopt-doctor.test.ts
scripts/ai-skills/hooks/git-hooks/install.mjs
scripts/ai-skills/hooks/git-hooks/install.d.mts
scripts/ai-skills/git-hooks-install.test.ts
scripts/ai-skills/__fixtures__/host-repo/**
**/architect/_toolkit/consumer-sync-flow.md
**/architect/_toolkit/hook-runtime.md
**/architect/_toolkit/git-hooks.md
**/architect/_toolkit/install-layout.md
docs/adopt-prism.md
docs/what-prism-writes.md
docs/adopting-into-existing-repos.md
docs/troubleshooting.md
docs/publishing-prism.md
docs/getting-started.md
docs/distribution.md
README.md
CHANGELOG.md
```
