---
title: prism onboard refuses to run outside a git repo
ticket: PRISM-623
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-05
size: small
---

## Problem

`prism onboard` writes files into a consumer repo with no check that the repo is under git. `prism adopt`, `prism update`, and `prism eject` call `assertInsideGitRepo` (`scripts/ai-skills/lib/consumer-root.ts`) before any write, and `prism doctor` reports it as a finding. `runOnboardCli` (`scripts/ai-skills/onboard.ts`) resolves the consumer root and goes straight to the action, so `write-config`, `generate-rules`, and `state mark` write `.ai-skills/config.json`, `.prism/rules/`, `.prism/review/stack/`, and `.ai-skills/registry/onboarding-state.json` into a directory git can't diff or revert. Root cause `verified` by reading `onboard.ts` on origin/main a82d85ec: it imports only `resolveConsumerRoot` from `consumer-root.ts`, and no code path in the file runs a git command.

This is item 2 of GitHub issue #623. Items 1 (`writeOnboardingConfig` dropping `rules.optIn` and `ticketSystem.projectId`) and 3 (framework names such as `__proto__`) are out of scope and stay on #623.

Who it hurts: a consumer, or Atlas, running `prism onboard` with a wrong `--consumer` path or from outside the repo. The writes land with no version control under them, which is the case the helper's own comment says it exists to stop.

## Proposed outcome

- Every `prism onboard` subcommand (`write-config`, `generate-rules`, `state`, `state mark`) run against a directory that is not inside a git work tree exits 1, prints the same message `prism adopt` and `prism update` print, and writes nothing.
- Inside a git repo, including a subdirectory of one or a worktree, every subcommand behaves as it does today.
- Tests pin both cases.

## Approach

Chosen: Call `assertInsideGitRepo(consumerRepoRoot)` in `runOnboardCli`, right after `resolveConsumerRoot` and before the action dispatch, inside the existing try/catch, which already prints the error and returns 1. Reusing the helper makes the message identical to adopt's and update's by construction. In `scripts/ai-skills/onboard.test.ts`, `git init` the `withConsumer` temp repo so the existing CLI tests still run inside a repo, and add one test that runs each subcommand against a non-git directory.
Rejected: Calling the helper inside each exported core (`runOnboardWriteConfig`, `runOnboardGenerateRules`, `runOnboardState`, `runOnboardStateMark`), the way `runAdopt` and `runEject` carry it so programmatic callers inherit it. Those cores have no product caller besides `runOnboardCli`, since `onboard.ts`'s header says the skill calls the CLI because `lib/` is bundled into `dist/cli.js`. Four call sites instead of one would buy nothing today and would force `git init` into every unit-test fixture that calls a core directly.
Unknown: none — the helper, its message, and its callers were read on origin/main, and the pack test (`scripts/ai-skills/pack-onboard.test.ts`) already runs `prism onboard` inside a `git init` repo, so the end-to-end path is covered by an existing fixture.

Defaults taken without a person to ask, each open to change at approval:

- **Read-only `state` checks too.** `prism onboard state` writes nothing, but the ruling and the done condition say every subcommand, and one check before dispatch is simpler than a per-action list.
- **Git check before the usage check.** Argument parsing (`parseArgs`, unknown flags, a missing flag value) still errors first, because it runs before the root resolves. An unknown or malformed action outside a git repo now reports the git reason instead of the usage text, since the check sits before dispatch. Inside a repo the usage text is unchanged.
- **No doc change.** `.prism/architect/_toolkit/consumer-sync-flow.md` describes `prism onboard` without listing which commands check for git, so no sentence becomes false. The prism-onboard skill body is not touched.
- **Ticket ID.** The tracker is GitHub issues, and this plan uses `PRISM-623` for issue #623 under `ticketPrefix: PRISM`, as sibling plans do.

## Regression surface

- **`onboard.test.ts` fixtures.** `withConsumer` makes a plain temp directory with no git. Every test that goes through `runOnboardCli` would start exiting 1, so the fixture gains a `git init`. Tests that call the exported cores directly are unaffected, since the check lives only in the CLI. A missed fixture shows up as a failing test, not a silent pass.
- **Atlas in a consumer repo.** Atlas runs `prism onboard` after `prism adopt`, which already refuses a non-git repo, so a consumer that reached onboarding is inside git. `--consumer` pointing at a subdirectory or a worktree passes, because `git rev-parse --is-inside-work-tree` prints `true` there.
- **Dogfood mode in PRISM itself.** PRISM's checkout is a git repo, so `dogfood-self` onboarding is unaffected.
- **Usage output.** Outside a git repo, a bad action prints the git reason in place of the usage text. Covered by the second default above.

## Security surface

none — the change adds one `git rev-parse --is-inside-work-tree` call through the existing helper, which runs `execFileSync` with no shell on the already-resolved consumer path. It adds no input, flag, endpoint, secret, or network call, and it only narrows where onboard writes.

## Design

not needed — no UI. The change is one guard in a CLI entry point and its tests.

## Acceptance criteria

- [ ] **AC-1** Given a directory that is not inside a git repository, When each of `prism onboard write-config`, `generate-rules`, `state`, and `state mark` runs against it, Then each exits 1, prints that the directory is not inside a git repository, and writes no file. (REQ-1)
  - Evidence (machine): a new test in `scripts/ai-skills/onboard.test.ts` makes a temp directory with no `.git` under `os.tmpdir()`, runs `runOnboardCli` for each of the four subcommands with `--consumer` set to it (and a valid `--answers` file where needed) → each returns 1, stderr contains `is not inside a git repository`, and the directory holds no `.ai-skills/` or `.prism/` afterward · UNMET looks like: exit 0 with `.ai-skills/config.json` written, as on origin/main. Control: the existing CLI test that runs `state`, `write-config`, `generate-rules`, and `state mark` in sequence, now in a `git init` repo, still returns 0 for each and writes the config.
- [ ] **AC-2** Given the same non-git directory, When `prism onboard` refuses it, Then the message is the one `prism adopt` and `prism update` print for that directory. (REQ-1)
  - Evidence (machine): the AC-1 test captures the message `assertInsideGitRepo(<dir>)` throws and asserts the onboard stderr equals it · UNMET looks like: a different or onboard-specific wording, or stderr that holds the usage text instead.
- [ ] **AC-3** The full check passes. (REQ-2)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: any step fails, such as an `onboard.test.ts` test whose fixture was not git-initialized.

## Open questions

none — the defaults under Approach cover the judgment calls, and none blocks the build.

<!--
Size: small. The product change is one import and one call in scripts/ai-skills/onboard.ts: one area, a handful of added product lines, no new product file, and no stop path. The test changes are tests, so size.mjs counts none of them.

REQ-1 is every onboard subcommand refusing a non-git directory with adopt's message, and REQ-2 the full check.

Out of scope, staying on #623: item 1 (writeOnboardingConfig keeping rules.optIn and ticketSystem.projectId) and item 3 (rejecting an unknown framework name by name).
-->
