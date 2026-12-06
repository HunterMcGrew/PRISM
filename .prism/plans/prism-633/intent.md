---
title: Ship the git hooks and git gates switched on
ticket: PRISM-633
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: standard
---

## Problem

Every PRISM install delivers the git hooks and the agent-side git gates, and none of them runs, because nothing writes the config keys they read (checked against source on `origin/main` at `11368c60`).

- `.githooks/pre-commit` and `pre-push` skip with a notice when `gitHooks.preCommit` or `gitHooks.prePush` in `.ai-skills/config.json` has no `command` or no `globs` (`scripts/ai-skills/hooks/git-hooks/pre-commit.mjs` and `pre-push.mjs`).
- `git-gates.mjs` treats a config with no `hooks` object as off, and fires the cleanup-pass hold and push verification only on `hooks.commitCleanupPass === true` and `hooks.pushVerification === true`.
- No writer produces either block. `init.ts` builds its config with no `gitHooks` or `hooks`. `toOnDiskConfig` in `lib/onboarding-config.ts` has no slot for them, so `prism onboard write-config` drops them. `adopt.ts` only checks that the config exists, and `update.ts` only points `core.hooksPath` at the shims. The onboarding skill proposes `gitHooks` in prose (question 9) and asks the agent to merge it by hand after `write-config`. Nothing proposes `hooks`.
- PRISM's own config sets `hooks` but has no `gitHooks` block.
- No code detects a formatter or linter today. `proposeCommands` maps `package.json` script names (such as `format:check`) to `commands.*`, which is a different contract from the stdin formatter and `{files}` linter the git hooks take.

So a team that installs PRISM for its format and lint floor gets none of it unless someone reads the docs and edits the config by hand. Hunter's ruling: these hooks ship on, the onboarder and adopt install them, `prism update` fills them on installs that already adopted, and this is in 1.0. PreCompact is already on for Claude hosts and is out of scope.

## Proposed outcome

A repo that goes through `prism init`, `prism adopt`, or `prism onboard write-config` ends with the git hooks and the git gates switched on, with no hand edit.

- `prism init` writes `hooks.commitCleanupPass: true` and `hooks.pushVerification: true`, and writes `gitHooks.preCommit` and `gitHooks.prePush` from the formatter and linter the repo declares.
- `prism onboard write-config` keeps both blocks through `toOnDiskConfig`. Atlas proposes `gitHooks` from the same detection, the person confirms or corrects it, and the skill no longer asks the agent to merge the block by hand.
- `prism adopt` on an existing config adds each of those keys only when it is absent, never overwrites a value that is there (a `false` included), and prints one line per key it added.
- `prism update` applies the same fill on every run, so an install that adopted before this ships gets the hooks switched on at its next update. A config that already holds every key is left byte for byte.
- A repo with no detected formatter gets no `gitHooks.preCommit`, and one with no detected linter gets no `gitHooks.prePush`. The `hooks` booleans are written either way.
- PRISM's own `.ai-skills/config.json` carries a `gitHooks` block.
- The docs that say the gates are off until set describe the new default and how to turn a gate off.

## Approach

Chosen: one shared default builder in the config layer (detected `gitHooks` plus the two `hooks` booleans), called by `init`, by `write-config` when the answers omit a block, and by `adopt` and `update` through one shared merge that fills only absent keys; `toOnDiskConfig` gains `gitHooks` and `hooks` slots; detection is a small table of known tools read from the repo's declared dependencies and config files, with each command run through the package runner the lockfile names.
Rejected: flipping the runtime defaults so a missing key means on. It turns the gates on in every existing install at the next `prism update` with no line in the consumer's config to show why, and the git hooks still could not run, because a formatter command cannot be defaulted without detection.
Unknown: whether `prism adopt` and `prism update` can add keys to the config without disturbing the key order and formatting a person chose (neither writes the config today); and whether a `prePush` command with no `{files}` placeholder runs as written, which decides PRISM's own block (open question 1).

## Regression surface

- **Every agent commit and push in a fresh install changes.** The cleanup-pass hold denies the first commit per HEAD once, and push verification runs `commands.lint` and `commands.format` before each push (up to twice the 120 s budget). A wrong detected command fails commits or pushes: the pre-commit hook skips on exit 127, but a package-runner miss such as `pnpm exec prettier` exits 1 and fails the commit (the Configuration section of `git-hooks.md`, and the skip rule). Noticed through init and adopt fixture tests plus a smoke run in a scratch repo.
- **`prism onboard write-config` in reconfigure mode** could reset a person's `false` or custom `gitHooks` command if the answers file does not carry the existing blocks forward. The skill's carry-over list and a write-config test cover it.
- **`prism adopt` and `prism update` touching the config.** Neither writes the config today, so a bad merge could drop keys or reformat the file. Because update runs on every sync, this reaches every existing install, and its first run after this ships turns the gates on there. Noticed through adopt and update tests that round-trip a config with extra keys. `prism update --dry-run` writes nothing, so its preview has to report the keys it would add without writing them.
- **`toOnDiskConfig` output** is compared in existing onboarding tests. Adding slots changes the output only when a block is present.
- **Overlap with PRISM-630.** Part 1 reshaped `adopt.ts` and merged. Part 2 (eject reversal and doctor) is unmerged and touches `doctor.ts`, which prints the `gitHooks`-unset message. Building after part 2 merges avoids conflicts in both files.

## Security surface

The git hooks and the push gate run shell commands read from `.ai-skills/config.json`. This change writes those commands for the first time, so what it writes is fixed strings from PRISM's own detection table, with nothing taken from the repo's files except the choice of tool and package runner. File paths reach the commands only through the existing `{path}` and `{files}` fill, which this ticket does not change. No new input, endpoint, secret, or auth path.

## Design

not needed — CLI and config work with no UI.

## Acceptance criteria

- [ ] **AC-1** Given a repo whose `package.json` declares Prettier and ESLint, When `prism init` runs, Then the written config holds `gitHooks.preCommit` (a stdin formatter command with `{path}`, globs, and a `fix` command), `gitHooks.prePush` (a lint command with `{files}` and globs), and `hooks.commitCleanupPass` and `hooks.pushVerification` set to true
  - Evidence (machine): an `init` test on that fixture reads the written config → all four keys present with those shapes · UNMET looks like: a key missing, or a command without its placeholder
- [ ] **AC-2** Given a repo that declares no formatter and no linter, When `prism init` runs, Then the config holds both `hooks` booleans as true and no `gitHooks.preCommit` or `gitHooks.prePush`
  - Evidence (machine): an `init` test on a bare fixture → `hooks` present and no `gitHooks` entries, with AC-1's fixture yielding both entries as the positive control · UNMET looks like: a `gitHooks` entry with an empty or guessed command
- [ ] **AC-3** Given a repo that declares only one of the two tools, When `prism init` runs, Then only the matching `gitHooks` entry is written
  - Evidence (machine): `init` tests on a formatter-only and a linter-only fixture → exactly one entry each · UNMET looks like: both entries or neither
- [ ] **AC-4** Given answers that carry `gitHooks` and `hooks`, When `prism onboard write-config` runs, Then the written config holds both blocks unchanged; and given answers with no `hooks` block for a new config, Then the `hooks` booleans are written as true
  - Evidence (machine): `toOnDiskConfig` and write-config tests for both cases → blocks round-trip, defaults fill · UNMET looks like: either block dropped from the output
- [ ] **AC-5** Given an existing config with `hooks.pushVerification: false` and a custom `gitHooks.prePush`, When `prism adopt` runs, Then both values are unchanged and only absent keys are added, each named in one printed line
  - Evidence (machine): an adopt test on that fixture compares the config before and after → set values identical, absent keys added, every other key kept · UNMET looks like: a set value changed, a key dropped, or an added key not printed
- [ ] **AC-6** Given an existing config that already holds every key, When `prism adopt` runs, Then the config file's bytes are unchanged
  - Evidence (machine): an adopt test hashes the file before and after → hashes equal · UNMET looks like: a rewrite with reordered keys or new whitespace
- [ ] **AC-12** Given an install that already adopted and whose config has no `gitHooks` or `hooks` block, When `prism update` runs, Then the absent keys are added under the same rule as adopt and each is named in one printed line; given a config with `hooks.pushVerification: false` and a custom `gitHooks.prePush`, Then both stay unchanged; given a config that holds every key, Then its bytes are unchanged; and with `--dry-run`, Then the keys are reported and the file is not written
  - Evidence (machine): update tests on those three fixtures plus a dry-run case compare the config before and after → keys added and printed; set values identical; hash equal on the full config and on the dry run · UNMET looks like: no key added, a set value changed, a rewrite of a complete config, or a dry run that writes
- [ ] **AC-7** Given a scratch repo after `prism init` and `prism adopt` with Prettier installed, When a person commits a badly formatted staged file, Then the commit fails and names the file; and When the file is formatted, Then the commit passes
  - Evidence (human): run the two commits in a scratch repo → the first fails listing the file, the second passes · UNMET looks like: `pre-commit: skipped (no gitHooks.preCommit ...)`
- [ ] **AC-8** Given a fresh install, When an agent runs its first `git commit` and then a `git push`, Then the cleanup-pass hold denies the commit once and push verification runs the lint command before the push
  - Evidence (human): in a scratch repo session, commit then push → one deny naming `cleanup-pass.md`, then lint output before the push · UNMET looks like: the commit and push go through with no hold and no lint
- [ ] **AC-9** PRISM's own `.ai-skills/config.json` carries a `gitHooks` block whose commands run against PRISM's tree
  - Evidence (machine): read the config → `gitHooks` present; run the pre-push module on a push that changes a matching file → it runs the command rather than printing the skip notice · UNMET looks like: no block, or the skip notice
- [ ] **AC-10** The onboarding skill no longer asks the agent to merge `gitHooks` by hand, and its reconfigure carry-over list includes `gitHooks` and `hooks`
  - Evidence (machine): search `.ai-skills/skills/prism-onboard/shared.md` for "merge `retroEvidence` and `gitHooks`" → no match, while a search for `retroEvidence` in the same file still matches · UNMET looks like: the hand-merge sentence still names `gitHooks`
- [ ] **AC-11** No doc still says the git gates or git hooks are off until a consumer sets them
  - Evidence (machine): `grep -rn "off until" .prism templates/install docs` → no hit about the git gates or `gitHooks`; the same grep on `origin/main` hits `verification-commands.md` as the positive control · UNMET looks like: `verification-commands.md` or `hook-runtime.md` still reading that both gates are off until set
- [ ] `pnpm prism:check` passes.

## Open questions

Each has a default so the spec can start. Hunter can overrule any of them at approval.

1. **What goes in PRISM's own `gitHooks` block?** Default: `prePush` runs `pnpm run prism:crossref-lint` on `**/*.md` and `**/*.ts` changes, and no `preCommit`, because PRISM has no formatter (the Format section of `verification-commands.md`). Adding Prettier would be a new dependency, which needs Hunter's yes.
2. **Which tools does detection cover?** Default: Prettier and Biome for `preCommit`; ESLint, Biome, and Ruff for `prePush`, matching the examples onboarding question 9 already names. Any other tool gets no entry, and the person adds it by hand.
3. **Sequencing.** Default: build after PRISM-630 part 2 merges, because part 2 changes `doctor.ts`, which this ticket may touch for the `gitHooks` message, and part 1 already reshaped `adopt.ts`.
