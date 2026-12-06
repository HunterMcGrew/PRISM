---
title: Ship the git hooks and git gates switched on
ticket: PRISM-633
stage: spec
status: draft
---

## Requirements

1. A detection module reads a repo and returns a `gitHooks.preCommit` entry when the repo declares a known formatter and a `gitHooks.prePush` entry when it declares a known linter, from the fixed table under Design. Every entry's `globs` ends with the fixed excludes `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, `!.ai-skills/**`, `!REVIEW.md`, and `!AGENTS.md`, whatever `hosts` holds. A repo that declares neither gets neither, never a guessed or empty command. (AC-1, AC-2, AC-3, AC-7)
2. `prism init` writes `hooks.commitCleanupPass: true` and `hooks.pushVerification: true` on every run, plus each `gitHooks` entry detection returns. It prints one line per key it wrote, and one line saying no formatter or linter was detected, and where to set `gitHooks`, when detection returns neither entry. (AC-1, AC-2, AC-3)
3. `toOnDiskConfig` carries `hooks` and `gitHooks` from the flow config to the on-disk config when present, and emits neither key when absent. (AC-4)
4. `prism onboard write-config` accepts `hooks` and `gitHooks` in the answers file, type-checks them, and names the first bad field. A block the answers omit keeps the block already on disk. After that, every key still absent is filled from the defaults (requirement 6), so a new config with no `hooks` answer gets both booleans as `true`. (AC-4)
5. `prism detect` reports the `gitHooks` entries detection returns, beside `commands`, so Atlas proposes from the same detection `init` uses. (Proposed outcome, onboard bullet)
6. One shared merge adds a default key only when it is absent: `hooks.commitCleanupPass`, `hooks.pushVerification`, `gitHooks.preCommit`, and `gitHooks.prePush`, each judged on its own. A key that is present keeps its value whatever it holds, `false` and an entry with an empty `command` included. A `hooks` or `gitHooks` value that is not a plain object is left alone and gets nothing added. (AC-5, AC-12)
7. `prism adopt` and `prism update` both apply that merge to `.ai-skills/config.json` on every run, through `runUpdate`. A run that adds a key keeps every other key and value, the file's indentation, and its final newline. A run with nothing to add does not write the file, so its bytes are unchanged. (AC-5, AC-6, AC-12)
8. Adopt and update each print one line per key added, under their own prefix. With `--dry-run`, each prints the keys it would add and writes nothing. (AC-5, AC-12)
9. The runtime readers keep their defaults: `git-gates.mjs`, `pre-commit.mjs`, and `pre-push.mjs` still read an absent key as off, and the git hooks' only changes are requirements 14 and 15. The push gate's one change is that it skips a `commands` slot only when PRISM's git hook runs the same command, trimmed, so a broader `commands.lint` still runs at push. Turning a gate on is a config write, so a fresh install's first agent commit is held once and its push runs `commands.lint`. (AC-7, AC-8)
10. PRISM's own `.ai-skills/config.json` gains `gitHooks.prePush` running `pnpm run prism:crossref-lint` on `**/*`, and no `preCommit`. Every pushed file matches, because the gate defers to the hook when the commands are equal and crossref-lint reads references from files of any type. (AC-9)
11. The onboarding skill proposes `gitHooks` from `prism detect`, writes it through the answers file, and no longer asks the agent to merge `gitHooks` by hand. Its reconfigure carry-over list names `gitHooks` and `hooks`. It still hand-merges `retroEvidence`. (AC-10)
12. No doc, schema description, or skill says the git gates or git hooks are off until a consumer sets them. Each place that described them as opt-in describes the new default and how to turn one off: `false` for a `hooks` boolean, and an entry with `"command": ""` for a git hook. (AC-11)
13. Every command and glob the merge writes is a fixed string from the detection table. Only the choice of tool and package runner comes from the repo's files. (Security surface)
14. In `pre-commit.mjs` and `pre-push.mjs`, a glob that starts with `!` maps to the pathspec `:(exclude,glob)<rest>`, and every other glob keeps mapping to `:(glob)<glob>`. A `globs` list with no positive glob skips with a notice and exits 0, as a list with no globs does. `git-hooks.md` and the `globs` descriptions in `.ai-skills/config.schema.json` document the `!` form. (AC-7, AC-9, Scope change: detected globs also match files PRISM writes)
15. Each git hook's `runGit`, in `pre-commit.mjs` and `pre-push.mjs`, passes `--no-literal-pathspecs` to git, so the `:(glob)` and `:(exclude,glob)` pathspecs match when the hook runs with `GIT_LITERAL_PATHSPECS=1` in its environment. The rest of the environment still passes through untouched. A commit made with `GIT_LITERAL_PATHSPECS=1` set that stages an unformatted file fails the pre-commit hook. (AC-7, Scope change: `plan/commit.mjs` commits with `--literal-pathspecs`)
16. `pnpm prism:check` passes.

## Design

### Shapes

`scripts/ai-skills/lib/config-defaults.ts` owns the types and the merge. It imports no detection code, so it is the seam every other part builds on.

```ts
export interface GitHooksPreCommit { command: string; globs: string[]; fix?: string }
export interface GitHooksPrePush { command: string; globs: string[] }
export interface GitHooksConfig { preCommit?: GitHooksPreCommit; prePush?: GitHooksPrePush }
export interface HooksConfig { commitCleanupPass?: boolean; pushVerification?: boolean; pushVerificationTimeoutMs?: number }
export interface ConfigDefaults { hooks: { commitCleanupPass: true; pushVerification: true }; gitHooks: GitHooksConfig }

// Adds each absent default key to `config` in place, returns the dotted keys added in a fixed order.
export function applyAbsentDefaults(config: Record<string, unknown>, defaults: ConfigDefaults): string[];
// Reads .ai-skills/config.json, applies the merge, writes only when a key was added and dryRun is false.
export async function fillConfigDefaults(repoRoot: string, defaults: ConfigDefaults, options: { dryRun: boolean }): Promise<{ added: string[] }>;
export function formatConfigFillLines(added: string[], prefix: string, dryRun: boolean): string[];
```

The dotted keys are `hooks.commitCleanupPass`, `hooks.pushVerification`, `gitHooks.preCommit`, and `gitHooks.prePush`. A `gitHooks` object is created only when there is an entry to put in it, so a repo with nothing detected never gets an empty `gitHooks: {}` (AC-2). `pushVerificationTimeoutMs` is never written.

`scripts/ai-skills/lib/detect-git-hooks.ts` owns detection: `detectGitHooks(repoRoot): Promise<GitHooksConfig>` and `buildConfigDefaults(repoRoot): Promise<ConfigDefaults>`, which pairs the two `true` booleans with the detected entries. It reuses `detectPackageManager` from `scripts/ai-skills/lib/propose-commands.ts`, exported for this, so the lockfile order stays in one place.

`PrismOnDiskConfig` in `onboarding-config.ts` and `OnboardingConfig` in `onboarding-types.ts` each gain optional `hooks` and `gitHooks` fields typed from `config-defaults.ts`. These are shared types, and the approved intent calls for the change. `ORDERED_TOP_LEVEL_KEYS` gains `hooks` then `gitHooks` after `documentation`, so both become known keys with a stable position and an explicit carry-over, like `commands`. `WriteOnboardingConfigOptions` gains `defaults?: ConfigDefaults`. When set, `writeOnboardingConfig` runs `applyAbsentDefaults` on the assembled config after the carry-over. When unset, nothing is filled, so existing callers and their byte-level tests are unchanged.

### Detection table

A JavaScript tool counts as declared when the repo-root `package.json` names its package in `dependencies` or `devDependencies`. A config file alone doesn't count, because the package runner can only run an installed local binary. A `package.json` that doesn't parse declares nothing. The first match in each slot wins.

Runner prefix, from the lockfile order `detectPackageManager` already uses: pnpm `pnpm exec`, yarn `yarn`, bun `bun run`, npm `npx --no --`. The npm and bun forms must never download a missing package. Confirm both spellings against each tool's own docs while building, because these forms come from memory, not from a source read. The JavaScript glob family is `**/*.js`, `**/*.jsx`, `**/*.mjs`, `**/*.cjs`, `**/*.ts`, `**/*.tsx`, `**/*.mts`, and `**/*.cts`. The hooks read globs as git `:(glob)` pathspecs, where a leading `**/` also matches the repo root and braces don't expand, so each extension is its own entry.

Every entry's `globs` ends with the same fixed excludes, `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, `!.ai-skills/**`, `!REVIEW.md`, and `!AGENTS.md`. A positive glob such as `**/*.json` or `**/*.mjs` also matches what PRISM writes in those directories, such as the tab-indented `.ai-skills/config.json`, the hook runtime's `.mjs` files, and the rendered skills, and a consumer's formatter or linter would then fail commits and pushes on files the consumer doesn't own. The list doesn't follow `hosts`, because `hosts` can change after the entry is written and an exclude for a directory that isn't there matches nothing. `REVIEW.md` is excluded because PRISM owns all of it. `AGENTS.md` is excluded because every update rewrites its generated block, and the cost is that the consumer's own text in that file skips the formatter. Dropping `**/*.md` from Prettier's globs was rejected, because it would also drop every Markdown file the consumer owns.

| Slot | Tool | Declared by | Entry |
| --- | --- | --- | --- |
| preCommit | Prettier | `prettier` | `<run> prettier --stdin-filepath {path}`, fix `<run> prettier --write {files}`, globs: JS family plus `**/*.json`, `**/*.css`, `**/*.scss`, `**/*.md`, `**/*.yaml`, `**/*.yml`, then `!**/pnpm-lock.yaml`, `!**/package-lock.json`, and `!**/npm-shrinkwrap.json` before the fixed excludes, because the package manager writes those in its own style |
| preCommit | Biome | `@biomejs/biome` | `<run> biome format --stdin-file-path={path}`, fix `<run> biome format --write {files}`, globs: JS family plus `**/*.json`, `**/*.jsonc` |
| prePush | ESLint | `eslint` | `<run> eslint {files}`, globs: JS family |
| prePush | Biome | `@biomejs/biome` | `<run> biome lint {files}`, globs: JS family |
| prePush | Ruff | `ruff.toml`, `.ruff.toml`, or a `[tool.ruff` line in `pyproject.toml` | `<ruff> check {files}`, globs `**/*.py`, `**/*.pyi`, where `<ruff>` is `uv run ruff` with `uv.lock`, `poetry run ruff` with `poetry.lock`, else `ruff` |

AC-7's smoke run is where a formatter's stdin behavior gets checked, including what it prints for a path its ignore file names. Whether Prettier and Biome echo an ignored file unchanged in stdin mode is unverified.

### Exclude globs in the git hooks

`pre-commit.mjs` (`listCandidatePaths`) and `pre-push.mjs` (`runPrePush`) each build their pathspecs from `globs` in one `map`. Both change the same way: a glob starting with `!` becomes `:(exclude,glob)<glob without the !>`, and any other glob stays `:(glob)<glob>`, so `--all`, the staged diff, and the push diff all honor the excludes. Before that, each hook's existing skip check also skips when no glob in the list is positive, with a notice naming the key, such as `pre-commit: skipped (gitHooks.preCommit.globs has no positive glob)`. Git reads a pathspec list holding only excludes as if it also held the whole tree, so without the check a list of excludes alone would check every file. `git-hooks-pre-commit.test.ts` and `git-hooks-pre-push.test.ts` each cover an excluded path that a positive glob also matches, and the all-excludes skip.

Both pathspec forms are magic, and `plan/commit.mjs` runs `git --literal-pathspecs commit`, which sets `GIT_LITERAL_PATHSPECS=1` in the environment git hands the hook. Under that variable a `:(glob)` pathspec is read as a literal path and matches nothing, so the hook would check no files and pass every commit. Each hook's `runGit` therefore puts `--no-literal-pathspecs` before its other arguments. The flag sets the variable back to `0` for that git call only. `env` still passes through as it is, because a `git commit <paths>` points the hook at a temporary index through `GIT_INDEX_FILE`. `git-hooks-pre-commit.test.ts` covers a commit run with `GIT_LITERAL_PATHSPECS=1` that stages an unformatted file and fails, and `git-hooks-pre-push.test.ts` covers the same variable on a push that carries a file that fails the lint.

### Writing the merge into an existing file

`fillConfigDefaults` parses the file, runs `applyAbsentDefaults` on the parsed object, and returns at once when nothing was added, so a complete config is never written (AC-6). Otherwise it re-serializes with the indent read from the file (`/^([ \t]+)"/m`, tab when none) and the file's own final newline, then writes through a temp file and a rename, the way `writeOnboardingConfig` does. JSON parsing keeps key order, so existing keys stay where they were, and a new top-level `hooks` or `gitHooks` lands at the end.

This follows the `paths.json` merge in `ensureConsumerPathDefinitions` (`scripts/ai-skills/utils.ts`), which re-serializes the same way. The cost is the same too: a hand-formatted file loses inline arrays and inline objects on the one run that adds keys. Splicing the new keys into the text was rejected. It would need a position-tracking JSON scanner to handle a partial `hooks` block, all to save a formatting change that happens once per install.

### Call sites

- **`init.ts`.** `runInit` adds `buildConfigDefaults(root)` to its `Promise.all` and passes the result as `options.defaults`. `init` refuses an existing config, so every default is written, and `InitResult` carries the defaults so `runInitCli` prints them. The line shape copies the `commands` lines: `prism init: hooks.commitCleanupPass = true`, and `prism init: gitHooks.preCommit = <command>`.
- **`onboard.ts`.** `readOnboardAnswers` reads `hooks` and `gitHooks` with the same field-naming checks as `commands`. `runOnboardWriteConfig` passes `defaults: await buildConfigDefaults(consumerRepoRoot)`. Its JSON output stays `{ path }`.
- **`detect.ts`.** `DetectReport` gains `gitHooks: GitHooksConfig`, `{}` when nothing is detected.
- **`update.ts`.** `runUpdate` calls `fillConfigDefaults(consumerRepoRoot, await buildConfigDefaults(consumerRepoRoot), { dryRun })` after `assertSourceIsPlausible`, so a run that refuses its source writes nothing. `RunUpdateSummary` gains `configFill: { added: string[] }`. The fill is not a `FileOutcome`, because it edits a consumer-owned file outside the content root and has its own report lines. `reportSummary` prints `formatConfigFillLines(added, "prism:update", dryRun)`. The fill runs whatever `hosts` holds, as `init` writes the keys whatever the hosts are.
- **`adopt.ts`.** Adopt reaches the fill through `runUpdate`, and its `reportSummary` prints the same lines with the `prism:adopt` prefix.

### On top of PRISM-630 part 2

PRISM-630 part 2 changes `update.ts`, `adopt.ts`, and `doctor.ts`, and the build waits for it to merge. It adds `replacements` and `edits` to `RunUpdateSummary`, writes an install record from `runUpdate` and `runAdopt`, and has adopt read the update result as a `RunUpdateSummary`. `configFill` sits beside those fields. The fill is not entered in the install record: the record's `json-keys` edit holds string values only, and widening it is a change to PRISM-630's contract and to eject. After eject, the added keys stay in `.ai-skills/config.json`, which eject keeps as the consumer's file. Nothing reads them once the runtime is gone.

`doctor.ts` is not touched. Its message about unset `gitHooks` commands stays true for a repo where detection found nothing.

### Docs, skill, and schema

These read the approved outcome and requirements 1 to 15, and import nothing, so they can be built beside the code.

- `.prism/architect/_toolkit/hook-runtime.md` (the git gates section) and `.prism/rules/verification-commands.md` with its curated seed twin: init writes the booleans, adopt and update add an absent one, `false` turns a gate off and no PRISM command overwrites it, and an absent key still reads as off at runtime.
- `.prism/architect/_toolkit/git-hooks.md` (configuration and the skip rule): init, onboarding, adopt, and update write `gitHooks` from detection, and an entry with an empty `command` turns a hook off and is never refilled. Deleting an entry gets it refilled by the next update. A glob starting with `!` excludes the files it matches, a list with no positive glob skips, and detected entries carry the fixed excludes.
- `.prism/architect/_toolkit/consumer-sync-flow.md` and its curated seed twin: what `init` writes, and the fill adopt and update run.
- `.prism/architect/_toolkit/onboarding.md` (workflow step 5) and `.prism/architect/onboarding.md` (the init-bootstrapped seeding rule): `gitHooks` travels in the answers file, and `init`'s `gitHooks` entries are shown for confirmation like its `commands`.
- `.ai-skills/skills/prism-onboard/shared.md`: question 9 proposes from `prism detect`'s `gitHooks`, and a declined hook is written as `{ "command": "" }`, because an absent entry is refilled. The write step lists `hooks` and `gitHooks` among the answers carried from the existing config, and the hand-merge sentence names `retroEvidence` alone.
- `.ai-skills/config.schema.json`: the `hooks` and `gitHooks` descriptions stop saying the block is set by hand and that absence is the shipped state, and both `globs` descriptions name the `!` exclude form.
- `docs/`: the `hooks.*` rows in `parameterization.md`, the gates row in `troubleshooting.md`, the git gates paragraph in `ai-skills/compatibility.md`, what `init`, `adopt`, and `onboard write-config` write in `adopt-prism.md`, the config edit in `what-prism-writes.md`, and the `gitHooks` paragraph in `adopting-into-existing-repos.md`.
- `CHANGELOG.md` entry.
- `pnpm prism:build` regenerates the `.claude/`, `.codex/`, and `.cursor/` copies and the mirrored seed `git-hooks.md`, which are committed with the edit that caused them.

### Order for parallel work

1. `config-defaults.ts` and its test. This is the shared seam. The exclude and `--no-literal-pathspecs` changes in `pre-commit.mjs` and `pre-push.mjs`, with their tests, docs, skill, schema, PRISM's config, and the CHANGELOG import nothing and run beside it.
2. `detect-git-hooks.ts` with the `propose-commands.ts` export, and in parallel the `onboarding-config.ts` and `onboarding-types.ts` changes. Each imports only `config-defaults.ts`.
3. `init.ts`, `onboard.ts` with `detect.ts`, and `update.ts` with `adopt.ts`. Each imports `detect-git-hooks.ts`, and no two share a file.

Existing adopt and update tests whose fixture config lacks these keys will now see `.ai-skills/config.json` rewritten on the first run. A test that asserts that file's bytes, or the whole tree, after an update needs its expectation updated, and that task carries `behavior change:`.

## Affected systems

```text
scripts/ai-skills/lib/config-defaults.ts
scripts/ai-skills/lib/detect-git-hooks.ts
scripts/ai-skills/lib/propose-commands.ts
scripts/ai-skills/lib/onboarding-config.ts
scripts/ai-skills/lib/onboarding-types.ts
scripts/ai-skills/onboard.ts
scripts/ai-skills/detect.ts
scripts/ai-skills/init.ts
scripts/ai-skills/update.ts
scripts/ai-skills/adopt.ts
scripts/ai-skills/hooks/git-hooks/pre-commit.mjs
scripts/ai-skills/hooks/git-hooks/pre-push.mjs
scripts/ai-skills/hooks/git-gates.mjs
scripts/ai-skills/git-gates.test.ts
scripts/ai-skills/git-hooks-pre-commit.test.ts
scripts/ai-skills/config-defaults.test.ts
scripts/ai-skills/detect-git-hooks.test.ts
scripts/ai-skills/propose-commands.test.ts
scripts/ai-skills/onboarding-config.test.ts
scripts/ai-skills/onboard.test.ts
scripts/ai-skills/detect.test.ts
scripts/ai-skills/init.test.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/adopt.test.ts
scripts/ai-skills/eject.test.ts
scripts/ai-skills/git-hooks-pre-push.test.ts
scripts/ai-skills/__fixtures__/detect-git-hooks/**
.ai-skills/config.json
.ai-skills/config.schema.json
.ai-skills/skills/prism-onboard/shared.md
.claude/skills/prism-onboard/SKILL.md
.cursor/skills/prism-onboard/SKILL.md
.claude/agents/prism-onboard.md
.codex/agents/prism-onboard.toml
.prism/architect/_toolkit/hook-runtime.md
.prism/architect/_toolkit/git-hooks.md
.prism/architect/_toolkit/consumer-sync-flow.md
.prism/architect/_toolkit/onboarding.md
.prism/architect/onboarding.md
.prism/rules/verification-commands.md
.claude/architect/_toolkit/*.md
.codex/architect/_toolkit/*.md
.cursor/architect/_toolkit/*.md
.claude/architect/onboarding.md
.codex/architect/onboarding.md
.cursor/architect/onboarding.md
.claude/rules/verification-commands.md
.codex/rules/verification-commands.md
.cursor/rules/verification-commands.mdc
templates/install/.prism/architect/_toolkit/git-hooks.md
templates/install/.prism/architect/_toolkit/consumer-sync-flow.md
templates/install/.prism/rules/verification-commands.md
docs/parameterization.md
docs/troubleshooting.md
docs/ai-skills/compatibility.md
docs/adopt-prism.md
docs/what-prism-writes.md
docs/adopting-into-existing-repos.md
CHANGELOG.md
```
