---
title: First-contact messages in a consumer install point the right way
ticket: PRISM-606
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-01
approved_via: chat
size: small
---

## Problem

A consumer's first commands after `npm i @huntermcgrew/prism` print messages that send them the wrong way, and a no-op `prism update` leaves the tree dirty. Issue #606 lists five items and blocks 1.0. Each was reproduced on 2026-12-01 from a tarball packed at origin/main d7e585ad, installed into a fresh git repo, and run through `init`, `adopt`, and `update`. Root causes are `verified` by reading the sources named below.

1. **The missing-config error doesn't name `prism init`.** `npx prism adopt` with no `.ai-skills/config.json` printed `Missing .ai-skills/config.json at <path>. The build needs it to derive the token map.` and exited 1. `runAdopt` (`scripts/ai-skills/adopt.ts`) already throws a message naming `npx @huntermcgrew/prism init`, but the CLI never reaches it. `runAdoptCli` first calls `resolvePrismSource` (`scripts/ai-skills/update.ts`), which calls `loadConfig` (`scripts/ai-skills/lib/tokens.ts`), and `loadConfig` throws the build-flavored message. `prism update` reaches the same call through `runUpdateCli` and printed the same line. `prism doctor` reaches it through `resolvePrismSourceOrFinding`, then prints a second missing-config line from `validateConsumerConfigAgainstSchema` (`scripts/ai-skills/lib/config-schema-validate.ts`), which doesn't name `init` either. `.prism/architect/_toolkit/consumer-sync-flow.md` says adopt tells the consumer to run `init`, which is true of `runAdopt` and false of the CLI.
2. **The AGENTS.md warning links a file consumers don't have.** With no `AGENTS.md`, adopt printed `See docs/adopting-into-existing-repos.md to add an AGENTS.md by hand.` `docs/` is not in `package.json` `files`, so the path exists only in a PRISM checkout.
3. **The same warning leaves out `--seed-agents-md`.** With default hosts, adopt registered `.codex/hooks.json` and wrote no `AGENTS.md`, so Codex gets the hooks and none of the always-on rules, and the warning never names the flag that fixes it.
4. **A no-op `prism update` dirties the tree.** After `adopt` and a commit, `prism update` reported `136 no-op` and still changed `.prism/.sync-manifest.json`. Two fields moved. `generatedAt` is a fresh timestamp on every run (`rewriteConsumerManifest` in `update.ts`). `sourceCommit` moved too, because `resolveSourceCommit` (`scripts/ai-skills/build.ts`) runs `git rev-parse HEAD` inside `node_modules/@huntermcgrew/prism`, which git resolves to the consumer's own repo. So an npm install records the consumer's HEAD, and every consumer commit changes it again. Open issue #610 says the field reads `unknown` and wants the bundle to stamp it. That is true outside a git repo. Inside one, the field records the consumer's HEAD, which #610 doesn't mention.
5. **The consumer `install-layout.md` undercounts the `.gitignore` lines.** `templates/install/.prism/architect/_toolkit/install-layout.md` says PRISM writes "the two hook state-file globs". The repro's `.gitignore` got four lines, matching `HOOK_STATE_GITIGNORE_LINES` in `update.ts`: each of the two state-file globs and its `.tmp` sibling.

Four more first-contact messages in the same code path send consumers the wrong way, found while reproducing items 2 and 3:

6. **The existing-AGENTS.md notice names a maintainer command.** With an `AGENTS.md` present, adopt printed `run pnpm prism:build to inject PRISM's generated Tier-1 rules block into it`. A consumer has no `pnpm prism:build`. Their fix is to add the begin and end marker lines, then run `prism update`, which fills a marker pair it finds (`refreshConsumerAgentsMdBlock` in `update.ts`) and never adds one.
7. **`--seed-agents-md` prints a contradiction and leaves the block empty.** `adopt --seed-agents-md` printed the "no AGENTS.md found … add an AGENTS.md by hand" notice, because `runAdopt` collects notices before it seeds. It then printed `seeded a minimal AGENTS.md — run pnpm prism:build to fill its Tier-1 rules block`. `runAdopt` writes the seeded file after its own sync, so the sync's block refresh never sees it and the block ships empty. The seeded body (`renderSeededAgentsMd` in `scripts/ai-skills/agents-md-block.ts`) says `Run pnpm prism:build to fill it` and points at the same `docs/` path.
8. **A second adopt names a maintainer command.** `assertConsumerIsEstablished` in `adopt.ts` tells a repo that already has a baseline to `run pnpm prism:update`. The consumer command is `prism update`. Found by prism-architect.
9. **The guide the warning will link tells consumers `pnpm prism:build` too.** `docs/adopting-into-existing-repos.md` names it twice for consumers: in "When you already have an AGENTS.md", and in "When you don't have an AGENTS.md", which also says the next build fills the seeded block.

Who it hurts: every npm consumer on their first run, Hunter's own repos first. Each message either fails to name the command that fixes the problem or names one the consumer can't run, and the dirty tree after a no-op update makes a healthy install look changed.

## Proposed outcome

- **Missing config names the fix.** `prism adopt`, `prism update`, and `prism doctor` run with no `.ai-skills/config.json` print a message that names `npx @huntermcgrew/prism init`. Neither missing-config message mentions the token map.
- **The AGENTS.md notices name what a consumer can run.** With no `AGENTS.md`, adopt's notice names `--seed-agents-md` and links the guide by absolute GitHub URL. With an `AGENTS.md`, it says to add the marker lines and run `prism update`, and links the guide's section on that case. A second adopt points at `prism update`. No adopt output and no seeded `AGENTS.md` names `pnpm prism:build`, `pnpm prism:update`, or a relative `docs/` path.
- **`adopt --seed-agents-md` finishes the job in one run.** Adopt writes the seeded `AGENTS.md` before its sync, so the same run fills the block with the always-on rules. The "no AGENTS.md found" notice doesn't print when the flag writes the file. The summary line and the seeded body say adopt filled the block and `prism update` keeps it current.
- **A no-op update leaves the tree clean.** `prism update` leaves `.prism/.sync-manifest.json` byte-for-byte as it was when the recorded `prismVersion` and every file hash are unchanged, so `git status` stays clean whether or not the consumer committed in between. Any change to a file hash or the version still rewrites it, with a fresh `generatedAt` and `sourceCommit`.
- **The docs match the code.** The consumer `install-layout.md` says PRISM writes only the hook state-file lines that `hook-runtime.md` lists, with no count. Both copies of `consumer-sync-flow.md` say adopt writes the seeded `AGENTS.md` before the sync. `docs/adopting-into-existing-repos.md` tells consumers to run `prism update` where it says `pnpm prism:build`, and says adopt fills a seeded block.
- **Tests pin it.** Tests cover the missing-config message on the CLI's path and on the validator's, every AGENTS.md notice, the seeded body, the filled block after a seeded adopt, the second-adopt message, and the no-op update.

## Approach

Chosen: Change `loadConfig`'s missing-file message, and the one in `config-schema-validate.ts`, to name `npx @huntermcgrew/prism init`. In `adopt.ts`, write the seeded `AGENTS.md` before `runUpdate` and collect the notices after the seed, then rewrite the notices, the summary line, the second-adopt message, and the seeded body. Make `rewriteConsumerManifest` compare the new manifest's `prismVersion` and `files` with the previous manifest's by value and skip the write when both match. Fix the consumer `install-layout.md` sentence, both copies of `consumer-sync-flow.md`, and two lines of the guide. Add tests beside the existing ones in `adopt.test.ts`, `agents-md-block.test.ts`, `cli.test.ts`, `tokens.test.ts`, and `update.test.ts`.
Rejected: Making `resolvePrismSource` treat an absent config as "no `prismSource` set", so adopt reaches its existing check. It fixes adopt only. `prism update` and doctor would still fail next at `validateConsumerConfigAgainstSchema`, whose message doesn't name `init`, so that string changes either way. Changing the two shared messages fixes every entry point and touches nothing else.
Unknown: Whether any consumer tooling reads the manifest's `generatedAt` as "time of the last update". Nothing in PRISM does: a search of `scripts/ai-skills/` found that `doctor.ts` and `eject.ts` read only the files map and the version. Whether `https://github.com/HunterMcGrew/PRISM/blob/main/docs/adopting-into-existing-repos.md` keeps its path and anchors after 1.0, since `main` can move away from the installed version.

prism-architect's verdicts, given on 2026-12-01 at the intent stage:

- **Missing-config fix.** Change the two shared messages, `loadConfig` and `validateConsumerConfigAgainstSchema`, rather than reroute `resolvePrismSource`, because the validator's message has to change either way. `loadConfig` is also called by `build.ts` and `migrate-skill.ts`, which run in a repo that always has a config. `runAdopt`'s own check stays, because a programmatic `runAdopt` caller still reaches it.
- **Fold-ins.** The existing-AGENTS.md notice, the `--seed-agents-md` messages and body, and the `pnpm prism:update` string in `assertConsumerIsEstablished` belong to this ticket: same file, same defect, first contact.
- **Seed before the sync.** Write the seeded `AGENTS.md` before `runUpdate` rather than reword "run X to fill it". `refreshConsumerAgentsMdBlock` fills any `AGENTS.md` with the marker pair whatever `hosts` holds, so adopt's own sync fills the block, and the Codex `project_doc_max_bytes` sizing then measures the filled file, which is more correct.
- **Link target.** Absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` with a section anchor, the form `.prism/architect/_toolkit/npm-packaging.md` sets for shipped links.
- **No-op update.** Compare `prismVersion` and the `files` map by value, not serialized text. `--dry-run` goes through `previewVersionDelta` and writes nothing, so it needs no change. What `sourceCommit` records stays with #610, and skipping the rewrite keeps the value from the first adopt until #610 lands. That is acceptable for 1.0.
- **`.gitignore` sentence: twin only, with no count.** The twin's sentence is consumer-specific. Canonical `install-layout.md` describes PRISM's own repo, where `.agents/` is "ignored but populated", so it has no matching sentence and gets none. The fact already lives in `hook-runtime.md`'s State file paragraph, so the twin points there.
- **Guide.** Fix both `pnpm prism:build` lines, the second to match the seed reorder.
- **Size.** `small` holds. The reorder plus the comparison could approach the 100-line limit, so the session checks `size.mjs` after the build, and goes on as standard if it reads over.

Decisions recorded with their default:

- **Shared file with PRISM-490.** PRISM-490's draft intent edits `.prism/architect/_toolkit/consumer-sync-flow.md` to describe the commands path and the `onboard` subcommand. This ticket changes one other sentence there, the one saying adopt writes `AGENTS.md` "last", and the same sentence in its seed twin, `templates/install/.prism/architect/_toolkit/consumer-sync-flow.md`. That sentence becomes false the moment the reorder lands, so it ships with the code. The edits sit in different paragraphs, so whichever merges second takes a clean merge. Neither ticket touches `doctor.ts`, `init.ts`, or `docs/adopt-prism.md` from the other's list. This ticket changes doctor's output only through the two shared messages, so doctor prints two missing-config lines that both name `init`, and PRISM-490 owns any dedupe.
- **`sourceCommit` comment on #610.** A comment on #610 saying an npm install inside a git repo records the consumer's HEAD, and that it stays fixed from the first adopt until #610 lands, goes on the tracker only on a yes from Hunter.
- **Test edits.** `adopt.test.ts` asserts the old `docs/adopting-into-existing-repos.md` text in the no-AGENTS.md notice, so the fix changes a test line older than the branch. The small `plan.md` carries a `behavior change:` line naming that assertion, as the commit gate requires.

## Regression surface

- **Every missing-config message.** `loadConfig` is shared by `prism adopt`, `prism update`, `prism doctor`, PRISM's own `build.ts`, and `migrate-skill.ts`. Only the text changes. `scripts/ai-skills/tokens.test.ts` matches on the `Missing .ai-skills/config.json` prefix and the path, which both stay.
- **The sync manifest.** A skipped write must not skip a real change. A changed file hash, a file added or removed, or a new `prismVersion` must still rewrite the manifest, or the next update compares against stale hashes and backs up a file it owns as `.bak`. AC-7's control catches that. `adopt` has no previous manifest, so it always writes one.
- **Adopt order.** The seeded `AGENTS.md` now exists when `runUpdate` runs, so the sync's block refresh and the Codex `project_doc_max_bytes` step see it. `--dry-run` writes no seed, so a dry run's preview still sees no `AGENTS.md`, as it does today. An `AGENTS.md` that already existed is still never written by the seed. The existing `--seed-agents-md` tests in `adopt.test.ts` check the markers, which a filled block keeps.
- **The seeded AGENTS.md.** `eject` finds a seeded file by `AGENTS_MD_SEEDED_MARKER` alone, and `update` fills only between the begin and end markers, so changing the prose above them changes neither. `agents-md-block.test.ts` and `eject.test.ts` build the file from `renderSeededAgentsMd()`, so they follow the new text. A consumer's already-seeded file keeps its old prose, because adopt writes only an absent file.
- **Curated twins.** `templates/install/.prism/architect/_toolkit/install-layout.md` and `consumer-sync-flow.md` are `curated`, so no gate compares them to canonical. Review reads each twin sentence against its canonical one.
- **Spec scope.** `pnpm prism:spec-scope-lint` fails a change to a spec file the plan doesn't name, so `plan.md` names the twin `install-layout.md` and both `consumer-sync-flow.md` copies.

## Security surface

none — the change rewrites message strings, the prose of a seeded markdown file, and doc sentences, moves an existing write earlier in adopt, and narrows when a consumer-owned manifest is rewritten. It adds no input, command, endpoint, secret, or network call. The new URL is a public GitHub page printed as text, and nothing fetches it.

## Design

not needed — no UI. The change is CLI message text, the order of two steps in adopt, one write condition, doc sentences, and tests.

## Acceptance criteria

- [ ] **AC-1** Given a git repo with PRISM installed and no config file, When the consumer runs `prism adopt` or `prism update`, Then the error names `npx @huntermcgrew/prism init` and does not mention the token map. (REQ-1)
  - Evidence (machine): a new test in `scripts/ai-skills/cli.test.ts` calls `resolvePrismSource([], <repo with no config>)`, the first call `runAdoptCli` and `runUpdateCli` make → it throws a message containing `npx @huntermcgrew/prism init` and not `token map` · UNMET looks like: `The build needs it to derive the token map.`, which origin/main throws. Control: the existing self-location test in the same file writes a config first and still resolves with no throw.
  - Evidence (human): in a fresh repo with the packed tarball installed, run `npx prism adopt` and `npx prism update` before `init` → each prints one line naming `npx @huntermcgrew/prism init` · UNMET looks like: either command prints the token-map line.
- [ ] **AC-2** Given no config file, When `prism doctor` runs, Then every `config` error line it prints names `npx @huntermcgrew/prism init`. (REQ-1)
  - Evidence (machine): a test calls `validateConsumerConfigAgainstSchema` on a repo with no config → the thrown message contains `npx @huntermcgrew/prism init` · UNMET looks like: `Missing .ai-skills/config.json at <path>.` with nothing after it, as on origin/main. With AC-1's test, this covers both lines doctor prints.
- [ ] **AC-3** Given a repo with no `AGENTS.md`, When `prism adopt` runs without `--seed-agents-md`, Then the notice names `--seed-agents-md` and links the guide at `https://github.com/HunterMcGrew/PRISM/blob/main/docs/adopting-into-existing-repos.md`. (REQ-2)
  - Evidence (machine): the `adopt.test.ts` test that asserts `no AGENTS.md found at repo root` also asserts the notice contains `--seed-agents-md` and that URL, and that removing every match of the URL leaves no `docs/adopting-into-existing-repos.md` in the notice · UNMET looks like: `See docs/adopting-into-existing-repos.md` as on origin/main, or no `--seed-agents-md`.
- [ ] **AC-4** Given a repo with an `AGENTS.md`, When `prism adopt` runs, Then the notice says to add the marker lines and run `prism update`, links the guide by absolute URL, and names no `pnpm prism:build`. (REQ-2)
  - Evidence (machine): the `adopt.test.ts` test that asserts `existing AGENTS.md left untouched` also asserts the notice contains `prism update` and the absolute guide URL and does not contain `pnpm prism:build` · UNMET looks like: `run pnpm prism:build to inject`, as on origin/main.
- [ ] **AC-5** Given a repo with no `AGENTS.md` and an always-on rule in the install seed, When `prism adopt --seed-agents-md` runs, Then the seeded `AGENTS.md` holds that rule's body between its markers, no "no AGENTS.md found" notice prints, and neither the summary line nor the seeded file names `pnpm prism:build` or a relative `docs/` path. (REQ-2)
  - Evidence (machine): an `adopt.test.ts` test seeds a rule with `load: always` and runs `runAdopt` with `seedAgentsMd: true` → the text between `AGENTS_MD_BLOCK_BEGIN` and `AGENTS_MD_BLOCK_END` contains that rule's body, and `rootFileNotices` holds no entry containing `no AGENTS.md found`. A test in `agents-md-block.test.ts` → `renderSeededAgentsMd()` contains `prism update`, no `pnpm prism:build`, and no `docs/adopting-into-existing-repos.md` outside the absolute URL. The summary line is checked in the human run under AC-1 · UNMET looks like: an empty block, as on origin/main, the notice listed beside a seeded file, or `pnpm prism:build` in the body or summary. Control: the existing test without the flag still finds the "no AGENTS.md found" notice.
- [ ] **AC-6** Given a repo that already has a PRISM baseline, When `prism adopt` runs again, Then the refusal names `prism update` and not `pnpm prism:update`. (REQ-2)
  - Evidence (machine): an `adopt.test.ts` test runs `runAdopt` on a repo with a `.sync-manifest.json` → it throws a message containing `prism update` and not `pnpm prism:update` · UNMET looks like: `run pnpm prism:update for steady-state`, as on origin/main.
- [ ] **AC-7** Given a consumer that ran `prism adopt` and committed, When `prism update` runs with nothing new to apply, Then the sync manifest file is byte-for-byte unchanged, including when the consumer made another commit in between. (REQ-3)
  - Evidence (machine): a new test in `scripts/ai-skills/update.test.ts` runs `runUpdate` twice over the same source, the second time with a different `sourceCommit` in its version metadata → the manifest bytes after the second run equal the bytes after the first · UNMET looks like: a new `generatedAt` or `sourceCommit`. Control: the same test then changes one source file and runs again → the manifest is rewritten with the new hash.
  - Evidence (human): in the packed repro, `adopt`, commit, `prism update` → `git status -s` prints nothing · UNMET looks like: ` M .prism/.sync-manifest.json`, which origin/main prints.
- [ ] **AC-8** The consumer `install-layout.md` describes the `.gitignore` lines by pointing at `hook-runtime.md`, with no count, and both `consumer-sync-flow.md` copies say adopt writes the seeded `AGENTS.md` before the sync. (REQ-4)
  - Evidence (machine): `grep -c 'two hook state-file globs' templates/install/.prism/architect/_toolkit/install-layout.md` → 0, where origin/main gives 1. The rewritten sentence in that file links `hook-runtime.md`. `grep -c 'AGENTS.md. last' .prism/architect/_toolkit/consumer-sync-flow.md templates/install/.prism/architect/_toolkit/consumer-sync-flow.md` → 0 for each, where origin/main gives 1 for each · UNMET looks like: the old "two" sentence, or either flow doc still saying "last".
- [ ] **AC-9** `docs/adopting-into-existing-repos.md` tells consumers to run `prism update`, not `pnpm prism:build`, and says adopt fills a seeded block. (REQ-4)
  - Evidence (machine): `grep -c 'pnpm prism:build' docs/adopting-into-existing-repos.md` → 0, where origin/main gives 2, with `grep -c 'prism update' docs/adopting-into-existing-repos.md` at least 1 as the control that the file was read · UNMET looks like: either line still naming `pnpm prism:build`.
- [ ] **AC-10** The full check passes. (REQ-5)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: any step fails, such as a test, the seed drift check, or the spec-scope lint.

## Open questions

none — every judgment call is a Decision under Approach, and none blocks the build.

<!--
Size: small. The product changes are all under scripts/ai-skills: lib/tokens.ts, lib/config-schema-validate.ts, adopt.ts, agents-md-block.ts, and update.ts. That is one area, an estimated 50 to 90 added product lines, no new product file, and no stop path. The twin docs and the guide are docs, and the tests are tests, so size.mjs counts none of them.

REQ-1 is a missing-config message that names init, REQ-2 adopt output and a seeded AGENTS.md that name only what a consumer can run, with the block filled in one run, REQ-3 a no-op update that leaves the tree clean, REQ-4 docs that state what PRISM does, and REQ-5 the full check.

Out of scope, each its own issue: what sourceCommit records (#610), and doctor printing two missing-config lines for one cause, which is PRISM-490's file.
-->
