---
title: Ship the pattern ratchet to adopting repos
ticket: https://github.com/HunterMcGrew/PRISM/issues/656
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-07
---

> Closed: 2026-12-07

## Tasks

Group 1: T1, T4
Group 2: T6

### T1: Fill `commands.patterns` through `applyAbsentDefaults`

- files: scripts/ai-skills/lib/config-defaults.ts, scripts/ai-skills/config-defaults.test.ts, scripts/ai-skills/adopt.test.ts, scripts/ai-skills/update.test.ts, scripts/ai-skills/eject.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/config-defaults.test.ts scripts/ai-skills/adopt.test.ts scripts/ai-skills/update.test.ts scripts/ai-skills/eject.test.ts` exits 0, with new `config-defaults.test.ts` cases for an absent key (filled, listed last), a present `""` and a custom command (kept), and a `commands` value that is not a plain object (left alone, key not listed)
- proof fails on main: yes
- depends on: none
- behavior change: the asserted list of filled keys gains `commands.patterns` last, in `config-defaults.test.ts` (the empty-config list and each `added` deep-equal where the fill runs), `adopt.test.ts` and `update.test.ts` (`configFill.added` and the printed fill lines), and `eject.test.ts` (both cases of the parametrized "adopt then eject returns ${label} to its pre-adopt tree" test drop `commands.patterns` before comparing with the committed config, as they drop `hooks` and `gitHooks`), because every config writer now adds the slot; the fixtures of "a config that already holds every key is not written" (`config-defaults.test.ts`), "runAdopt leaves a config that already holds every default key byte-for-byte alone" (`adopt.test.ts`) and "runUpdate leaves a config that already holds every default key byte-for-byte alone, off switches included" (`update.test.ts`) gain `"commands": { "patterns": "" }`, so each still holds every default key

In the three byte-for-byte tests, keep the `added` assert at `[]` and the bytes assert equal, since the `""` fixture is what proves a present off switch is kept; in both `eject.test.ts` cases, before deleting, assert `config.commands.patterns` equals the filled command and the committed config has no `patterns`, then delete `commands` whole only when `patterns` was its only key, otherwise just `patterns`.
Run only T1's proof: with T1 alone built, `init.test.ts` (2 cases) and `onboard.test.ts` (1) fail until T2 and T3 land, which is expected and not a `needs-replan`.

### T2: Keep an on-disk `commands.patterns` that the write-config answers omit

- files: scripts/ai-skills/lib/onboarding-config.ts, scripts/ai-skills/onboarding-config.test.ts, scripts/ai-skills/onboard.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/onboarding-config.test.ts scripts/ai-skills/onboard.test.ts` exits 0, with new cases: on-disk `patterns` of `""` and of `make ratchet`, answers carrying `commands` without `patterns`, each kept byte for byte; answers that set `patterns` write the answer
- proof fails on main: yes
- depends on: T1
- behavior change: `onboard.test.ts` (the `written.commands` deep-equal near line 105) and the `{ defaults: DEFAULTS }` cases in `onboarding-config.test.ts` gain `patterns: "node .claude/hooks/patterns/ratchet.mjs"`, because write-config runs the fill

The new carry-over runs after the existing whole-block carry-over and before `applyAbsentDefaults`, and only when both blocks are plain objects; every other omitted slot is still dropped, and the existing "replaces the whole on-disk commands block" test keeps asserting that for a non-`patterns` slot.

### T3: Print the `commands.patterns` line from `prism init`

- files: scripts/ai-skills/init.ts, scripts/ai-skills/init.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/init.test.ts` exits 0, with a case that captures `runInitCli` output and finds `prism init: commands.patterns = node .claude/hooks/patterns/ratchet.mjs` exactly once, both with proposed commands and with none (where it follows the "no commands proposed from package.json" line)
- proof fails on main: yes
- depends on: T1, T2
- behavior change: `init.test.ts` written-config asserts gain `commands.patterns` (the five-script `parsed.commands` deep-equal), the "writes no commands key when nothing is proposed" case now expects a `commands` block holding only `patterns`, and the printed-lines case that expects no `commands.<slot>` line when none is proposed now expects only the `patterns` line, because init writes through the fill

Print from the written config, not from `result.commands`, which holds only what `proposeCommands` found; `result.commands` keeps its current meaning.

### T4: Doctor's "verify will check nothing" warning ignores `commands.patterns`

- files: scripts/ai-skills/doctor.ts, scripts/ai-skills/doctor.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/doctor.test.ts` exits 0, with two cases beside "runDoctor warns when no commands slot is set": a config whose only slot is `commands.patterns` with `hooks.pushVerification` false gets exactly one warning with the existing message, and one that also sets `commands.test` gets none
- proof fails on main: yes
- depends on: none

The message text stays byte for byte; only the list of set slots skips the `patterns` key.

### T5: Prove adopt delivers a working ratchet end to end

- files: scripts/ai-skills/pattern-ratchet-adopt.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/pattern-ratchet-adopt.test.ts` exits 0; it runs `runInit` then `runAdopt` on a git fixture with no PRISM, finds `.claude/hooks/patterns/ratchet.mjs`, a `.claude/hooks/commit-gate/checks.mjs` holding the ratchet check, `commands.patterns` in the config, and no `.prism/patterns.json` or `.prism/patterns-baseline.json`; runs the configured `commands.patterns` string in the fixture root (exit 0); commits a one-entry registry and the baseline `ratchet.mjs --update` writes; then pipes a Claude `PreToolUse` commit payload that adds a copy to a covered file into the delivered `.claude/hooks/commit-gate.mjs` and gets a deny naming the entry's replacement and exemplar
- proof fails on main: yes
- depends on: T1, T3

Drive the gate the way A2's `commit-gate-ratchet-cli.test.ts` does, on a fixture branch with no plan folder so the plan checks skip.
As a positive control, the same payload with the copy removed is not denied.

### T6: Add the `patterns` rows to the verification-commands rule and its seed copy

- files: .prism/rules/verification-commands.md, .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc, templates/install/.prism/rules/verification-commands.md
- proof: `pnpm exec tsx scripts/ai-skills/build.ts` then `pnpm exec tsx scripts/ai-skills/build.ts --check` exit 0; `grep -c '^| patterns | `commands.patterns` | `pnpm run prism:patterns` |$' .prism/rules/verification-commands.md` prints 1, and the typecheck, test, lint, format, and build rows and the Verification Order list match `origin/main` (`diff` of those lines is empty); the paragraph under the command map still says `prism init` proposes slots from `package.json` scripts, now adds that the config fill writes `commands.patterns`, and keeps `Nothing rewrites this file from the config` (`grep -c` prints 1); the seed copy's Slots table has a `patterns` row naming `node .claude/hooks/patterns/ratchet.mjs`, its `prism init` sentence under the intro names the config fill for `patterns`, its `prism doctor warns while no slot is set` sentence now says the filled `patterns` slot doesn't count (`grep -c 'warns while no slot is set'` prints 0; positive control: the same grep on `git show origin/main:templates/install/.prism/rules/verification-commands.md` prints 1), and `grep -c 'pnpm prism:' templates/install/.prism/rules/verification-commands.md` prints 0 (positive control: the same grep on the canonical prints at least 1); `measureAlwaysOnRules(".prism/rules")` from `scripts/ai-skills/rule-budget.ts` reads the same total as at `git merge-base HEAD origin/main`; `pnpm run prism:patterns` exits 0
- depends on: none

Edit the seed copy by hand, because `seed-curation.json` lists it as curated; the platform copies come from `build.ts`.
Both copies sit under the registry's `.prism/rules/**` glob, so `load-bearing` appears only in backticks or after a double quote.

### T7: Name `commands.patterns` in the consumer-sync-flow config fill

- files: .prism/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/consumer-sync-flow.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md
- proof: `pnpm exec tsx scripts/ai-skills/build.ts` then `pnpm exec tsx scripts/ai-skills/build.ts --check` exit 0; for the canonical and the seed copy (joined with `tr '\n' ' '`, since the seed is hard-wrapped): `commands.patterns` and `node .claude/hooks/patterns/ratchet.mjs` are each found, `four keys` is found 0 times (positive control: `git show origin/main:<path>` finds it at least once), the first-contact `init` sentence no longer reads `one line per slot it wrote, or one line saying none was proposed` (found 0 times; positive control: found once on `origin/main`) and says `init` also prints the `commands.patterns` line, and the unchanged cases still hold: `hooks.commitCleanupPass`, `hooks.pushVerification`, `gitHooks.preCommit`, `gitHooks.prePush`, and `` so `prism eject` keeps the added keys `` are each found; the three platform copies match the canonical byte for byte; every claim in the edited paragraph is walked against `config-defaults.ts` as T1 left it, per `.prism/rules/architect-doc-verification.md`, with the result in the commit body; `pnpm run prism:patterns` exits 0
- depends on: T1

The config-fill paragraph goes from four keys to five, names the value, and adds that a `commands` value that is not a plain object is left alone, keeping the eject sentence; the first-contact step's `init` sentence says it prints one line per proposed slot or one saying none was proposed, then the `commands.patterns` line, matching T3.
Edit the curated seed copy by hand with the same change, and no PRISM ticket ID or `pnpm prism:*` script in it.

### T8: Write `docs/pattern-ratchet.md`

- files: docs/pattern-ratchet.md
- proof: `pnpm prism:crossref-lint` exits 0; `pnpm run prism:patterns` exits 0; the page has the frontmatter `.prism/architect/_toolkit/documentation.md` names with `last_updated` set to the commit date, and one section each for the first registry entry, `--update` and committing the baseline, reading a commit-gate deny, reading a full-scan failure, adding the scan to CI, retiring an entry, changing a detector, what the retro and Zoe do with the registry, that PRISM never writes an empty registry, and removing `commands.patterns` after `prism eject`
- depends on: T1, T2, T3, T4

Re-read the merged `.prism/architect/_toolkit/pattern-ratchet.md`, `lesson-promotion.md`, `audit-workflow.md`, and `hook-runtime.md` and describe what they say, citing them rather than restating them; name only the consumer path `.claude/hooks/patterns/ratchet.mjs`, never `pnpm run prism:patterns`.
The page sits under the registry's `docs/**` glob, so write the banned phrase only in backticks or after a double quote; if a bare copy anywhere has to go, stop with `needs-replan`, because removing one needs `.prism/patterns-baseline.json` in a task.

### T9: Link the ratchet from the adopt, reference, and persona pages

- files: docs/adopt-prism.md, docs/adopting-into-existing-repos.md, docs/what-prism-writes.md, docs/troubleshooting.md, docs/personas.md, docs/workflow.md, docs/parameterization.md, docs/ai-skills/iris.md
- proof: `pnpm prism:crossref-lint` exits 0; `pnpm run prism:patterns` exits 0; `grep -l 'pattern-ratchet.md'` over the seven `docs/*.md` pages lists all seven; in `docs/adopt-prism.md`, `grep -c 'four default keys'` prints 0 (positive control: the same grep on `git show origin/main:docs/adopt-prism.md` prints 1), the `onboard write-config` bullet says an omitted `patterns` is kept and names five default keys, and it still holds `A bad value is named and nothing is written`, `a block they leave out keeps the one already in the config`, and `{ "command": "" }` (`grep -c` each at least 1); the doctor "Verification commands" line says the filled `commands.patterns` doesn't count as a set slot; `docs/parameterization.md`'s `commands.*` row names `node .claude/hooks/patterns/ratchet.mjs`, `""` to keep it off, and the three commands that add it, and still holds `typecheck`, `lint`, `test`, `build`, `format`, the sentence naming `e2e` as an extra key, and `An empty or absent key is recorded as not configured` (each checked with `grep` on that one row); `grep -c 'the follow-up that lands the entry' docs/ai-skills/iris.md` prints 1 and `grep -c 'logs it resolved only when a person approves' docs/ai-skills/iris.md` prints 0 (positive control: the second grep on `git show origin/main:docs/ai-skills/iris.md` prints 1)
- depends on: T8

Each page gets a sentence or a table row and a link, per spec.md's "The pages" list; the narrative stays in `docs/pattern-ratchet.md`.
Set `last_updated` on each page touched, and check each claim against the merged source, not the spec's summary.

### T10: Add the epic's `CHANGELOG.md` section

- files: CHANGELOG.md
- proof: `grep -n '^## \[Unreleased\]' CHANGELOG.md` comes before one new `###` section that names the registry, `ratchet.mjs`, the commit-gate check, `commands.patterns` with its value and `""` to keep it off, the retro's registry rung, and Zoe's registry lane, and links the page as `https://github.com/HunterMcGrew/PRISM/blob/main/docs/pattern-ratchet.md` (`grep -c` on that URL prints at least 1), with no relative link in the new section (`grep -c '](docs/'` over the section's lines prints 0, while the URL grep over the same lines prints at least 1, so the range is not empty); `pnpm prism:crossref-lint` exits 0
- depends on: T8

Lead with what changes on a consumer's next `prism update`; A7 adds Ren's lines to this section later, so leave no Ren placeholder.
Every link is an absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` URL, per `.prism/architect/_toolkit/npm-packaging.md`, because `CHANGELOG.md` ships in the npm tarball and `docs/` does not.

## Acceptance Criteria

Child A3 of the pattern ratchet epic (#649), from its `## Children` row A3 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** Given a config with no `commands.patterns`, When `prism init`, `prism onboard write-config`, `prism adopt`, or `prism update` writes it, Then it holds `commands.patterns` set to `node .claude/hooks/patterns/ratchet.mjs`; a present value, `""` included, is kept, and a `commands` value that is not an object is left alone. (REQ-1)
  - Evidence (machine, test): run `scripts/ai-skills/config-defaults.test.ts`, `scripts/ai-skills/adopt.test.ts`, `scripts/ai-skills/update.test.ts` (T1), `scripts/ai-skills/init.test.ts` (T3), and `scripts/ai-skills/onboard.test.ts` (T2) on the base commit and at head → the new and changed cases fail on base and every file passes at head · UNMET looks like: a missing key, an overwritten `""`, or a non-object `commands` rewritten.
- [ ] **AC-2** `prism adopt` and `prism update` print one fill line for `commands.patterns` when they add it, and `--dry-run` lists it and writes nothing. (REQ-1)
  - Evidence (machine, test): run `scripts/ai-skills/update.test.ts` and `scripts/ai-skills/adopt.test.ts` (T1) on the base commit and at head → the printed-fill-line and dry-run asserts naming `commands.patterns` fail on base and pass at head · UNMET looks like: no line, or a dry run that writes the key.
- [ ] **AC-3** `prism init` prints `prism init: commands.patterns = node .claude/hooks/patterns/ratchet.mjs` once, whether or not `package.json` proposed commands. (REQ-2)
  - Evidence (machine, test): run `scripts/ai-skills/init.test.ts` (T3) on the base commit and at head → its output cases fail on base and pass at head · UNMET looks like: the line missing, printed twice, or absent when nothing was proposed.
- [ ] **AC-4** Given a fixture repo with no PRISM, When `prism init` and `prism adopt` run, Then it holds the delivered `ratchet.mjs` and a commit gate with the ratchet check, its config holds `commands.patterns`, and no registry or baseline exists; the configured command exits 0, and after a first entry and baseline land, the delivered gate denies a commit adding a copy, naming the replacement and exemplar. (REQ-3, REQ-4)
  - Evidence (machine, test): run `scripts/ai-skills/pattern-ratchet-adopt.test.ts` (T5) on the base commit and at head → it fails on base and passes at head, including its positive control that the gate allows the payload with no copy · UNMET looks like: a missing file, a registry written by adopt, a nonzero exit from the slot, or no deny.
- [ ] **AC-5** Given answers to `prism onboard write-config` that carry `commands` without `patterns`, When the on-disk config holds `patterns` as `""` or a custom command, Then the written config keeps it; answers that set `patterns` write theirs. (REQ-13)
  - Evidence (machine, test): run `scripts/ai-skills/onboarding-config.test.ts` (T2) on the base commit and at head → the keep-on-omit cases fail on base and pass at head · UNMET looks like: the default written over `""` or the custom command.
- [ ] **AC-6** Given a config whose only set slot is `commands.patterns` and push verification off, When `prism doctor` runs, Then it still warns that the verify stage will check nothing, and a config that also sets `commands.test` gets no such warning. (REQ-14)
  - Evidence (machine, test): run `scripts/ai-skills/doctor.test.ts` (T4) on the base commit and at head → the patterns-only case fails on base and both cases pass at head · UNMET looks like: no warning in the first case or a warning in the second.
- [ ] **AC-7** `docs/pattern-ratchet.md` covers the first registry entry, the baseline, a gate deny, a full-scan failure, CI, retiring an entry, changing a detector, the retro and Zoe, no empty registry, and removing `commands.patterns` after `prism eject`; the adopt, adopting-into-existing-repos, what-PRISM-writes, troubleshooting, personas, workflow, and parameterization pages describe their part and link it, and `docs/adopt-prism.md`'s `onboard write-config` bullet names five default keys. (REQ-5, REQ-6)
  - Evidence (machine, log): T8's section check and T9's greps, then `pnpm prism:crossref-lint` → each section heading is found, `grep -l 'pattern-ratchet.md'` lists all seven pages, `grep -c 'four default keys' docs/adopt-prism.md` prints 0, and the lint exits 0; positive control: `git show origin/main:docs/adopt-prism.md | grep -c 'four default keys'` prints 1 · UNMET looks like: a missing section, a page without the link, `four default keys` still present, or a lint failure.
- [ ] **AC-8** The config-fill section of `consumer-sync-flow.md` and its seed copy name `commands.patterns` and its value among five defaults, say a `commands` value that is not a plain object is left alone, and keep the eject sentence. (REQ-7)
  - Evidence (machine, log): T7's greps over the canonical and the joined seed copy, then `pnpm exec tsx scripts/ai-skills/build.ts --check` → `commands.patterns`, `node .claude/hooks/patterns/ratchet.mjs`, and `` so `prism eject` keeps the added keys `` are each found, `four keys` is found 0 times, and the check exits 0; positive control: `git show origin/main:.prism/architect/_toolkit/consumer-sync-flow.md | grep -c 'four keys'` prints at least 1 · UNMET looks like: `four keys` left in any copy, a missing value, a dropped eject sentence, or a drift failure.
- [ ] **AC-9** `.prism/rules/verification-commands.md` has a `patterns` command-map row for `pnpm run prism:patterns`, and its seed copy a `patterns` Slots row for the consumer default. (REQ-8)
  - Evidence (machine, log): T6's greps → the canonical row grep prints 1, the seed copy has a `patterns` row naming `node .claude/hooks/patterns/ratchet.mjs`, and `grep -c 'pnpm prism:'` on the seed prints 0; positive control: the same `pnpm prism:` grep on the canonical prints at least 1 · UNMET looks like: no row, or a `pnpm prism:` script in the seed copy.
- [ ] **AC-10** `docs/ai-skills/iris.md` says a registry proposal's class is logged resolved by the follow-up that lands the entry. (REQ-9)
  - Evidence (machine, log): `grep -c 'the follow-up that lands the entry' docs/ai-skills/iris.md` prints 1 and `grep -c 'logs it resolved only when a person approves' docs/ai-skills/iris.md` prints 0; positive control: the second grep on `git show origin/main:docs/ai-skills/iris.md` prints 1 · UNMET looks like: the page still says every class is logged resolved when a person approves.
- [ ] **AC-11** `CHANGELOG.md` has the epic's section under `## [Unreleased]` covering the registry, the ratchet command, the gate check, `commands.patterns` and how a consumer gets it, the retro's rung, and Zoe's lane. (REQ-10)
  - Evidence (machine, log): T10's grep → the new `###` section's line number falls after `## [Unreleased]` and before the first released `## [` heading, and it names each listed item · UNMET looks like: a missing item or a section outside `[Unreleased]`.
- [ ] **AC-12** The always-on rule total is unchanged, no package is added, no install writes a registry or baseline, and no new bare copy of the banned phrase lands. (REQ-11, REQ-12)
  - Evidence (machine, measurement): `measureAlwaysOnRules(".prism/rules")` from `scripts/ai-skills/rule-budget.ts` at `git merge-base HEAD origin/main` and at head → the head total equals the base total · UNMET looks like: any difference.
  - Evidence (machine, log): `git diff --name-only origin/main...HEAD -- package.json pnpm-lock.yaml` prints nothing (positive control: the same range without the path filter lists the branch's files), AC-4's absence checks pass, and `pnpm run prism:patterns` exits 0 at the PR head · UNMET looks like: a dependency diff, a registry in the fixture, or a scan failure.
- [ ] **AC-13** `pnpm prism:check` passes at the PR head.
  - Evidence (machine, log): `pnpm prism:check` exits 0 locally at the head, and the `prism-check` CI job is green on the same sha · UNMET looks like: a nonzero exit or a red job.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->
round 1: blocking 2
  - T1 (blocking): the behavior-change line adds `commands.patterns` to every `added` deep-equal, but the "leaves a config that already holds every default key byte-for-byte alone" tests in scripts/ai-skills/adopt.test.ts and scripts/ai-skills/update.test.ts also assert the bytes, so a build either drops that assert or edits the fixture; name both tests and give each fixture a `commands.patterns` of `""`, keeping `added` empty and the bytes equal
  - T9 (blocking): the reworded `commands.*` row in docs/parameterization.md has a proof that only checks the new text, so dropping the row's existing keys and its not-configured sentence still passes; add greps that the row keeps them
  - plan (non-blocking): the AC Evidence tags are bare `machine` and `human`, and AC-7, AC-8, and AC-10 ask a person to read prose, which the acceptance-criteria template on main now rejects; retag with kinds
  - T4, T6 (non-blocking): the merge-main-and-check-schema step lives only in T1, so Group 1's T4 and T6 can build before A2 merges and beside T1's merge; make it a step before any bundle, and A6 has merged since the build-order Decision was written
  - plan (non-blocking): I2's B3 (#661) also edits docs/parameterization.md and docs/what-prism-writes.md, and B5 (#663) docs/parameterization.md and CHANGELOG.md; the build-order Decision names neither, so record which child goes first
  - T6 (non-blocking): the paragraph under the command map says `prism init` proposes every slot from `package.json` scripts, which `commands.patterns` breaks; fold a clause into T6
  - T6, T7 (non-blocking): `pnpm prism:build` chains the test suite and was not run; narrow to `build.ts` and `build.ts --check`, and give T7 a grep that the paragraph keeps its eject sentence and hooks keys
  - plan (non-blocking): .prism/architect/onboarding.md says `init` writes `commands` only when `package.json` fills a slot; outside Affected systems, so a follow-up PR or a prism-architect scope verdict
round 2: blocking 1
  - T1 (blocking): "a config that already holds every key is not written" in scripts/ai-skills/config-defaults.test.ts is the same byte-for-byte trap round 1 found in adopt.test.ts and update.test.ts: its hand-formatted fixture has no `commands`, so the fill adds `commands.patterns` and rewrites the file, and the behavior-change line lets a build set `added` to the new key and drop the bytes assert. A scratch copy with only the fill added fails it with 9 other cases in that file. Name it beside the other two, add `"commands": { "patterns": "" }` to its fixture, and keep `added` at `[]` and the bytes assert
  - T1 (non-blocking): with only T1 built, scripts/ai-skills/init.test.ts (2 cases) and scripts/ai-skills/onboard.test.ts (1) fail until T2 and T3 land, so say so in T1, or a builder that runs the wider suite returns `needs-replan` on unlisted files; scripts/ai-skills/eject.test.ts has two adopt-then-eject tests that fail, not one, and the note should cover both
  - T7 (non-blocking): the first-contact step of .prism/architect/_toolkit/consumer-sync-flow.md says `init` prints one line per slot it wrote or one line saying none was proposed, which T3 makes untrue; correct that sentence in the canonical and the seed copy in the same task, since a diverged architect-doc claim is Major at review
  - T6 (non-blocking): the seed copy's intro says `prism doctor` warns while no slot is set, which T4 makes untrue once every config holds the filled slot; correct it beside the `prism init` sentence
  - T10 (non-blocking): CHANGELOG.md ships in the npm tarball, and .prism/architect/_toolkit/npm-packaging.md requires its links to be absolute `https://github.com/HunterMcGrew/PRISM/blob/main/` URLs; no manifest route loads that doc for CHANGELOG.md and the proof passes a relative link, so name the absolute URL and grep for it
  - plan (non-blocking): the build-order Decision says A2 is open, but #689 merged as c20a8e80 on 2026-12-06 at 23:46 Central; the merge-before-Group-1 step still applies
round 3: resolved 1
  - T1 (non-blocking): on origin/main with only the fill added, scripts/ai-skills/config-defaults.test.ts fails 10 cases, and four of them assert more than `added`: the whole config in "a hooks or gitHooks value that is not a plain object is left alone" and "a symlink at the temp path is replaced, never written through", and the rewritten bytes in the tab-indented and two-space cases; the file carries `behavior change:`, so the gate allows either fix, and adding `commands` set to the same odd value in the first one doubles as the new not-a-plain-object case

## Decisions

- **Builds start only after A2 (#689) merges and `origin/main` is merged into the branch, as a session step before any bundle is dispatched.** The pages describe A2's gate and schema slot, A5's retro rung, and A6's audit lane, T5 drives A2's delivered check, and A6's `crossref-lint.ts` change lets a page name `.prism/patterns.json`. A2 (#689) merged as c20a8e80, A5 (#685) as c919da85, and A6 (#686) as 198398ee. The session runs `git fetch -q origin main && git merge origin/main` confirms `.ai-skills/config.schema.json` has `commands.properties.patterns`, and only then dispatches Group 1. A step inside T1 was rejected, because T4 and T6 share its group and could build before the merge.
  - → no promotion needed (build ordering for this child only; A2, A5, and A6 have merged)
- **`docs/parameterization.md`, `docs/what-prism-writes.md`, and `CHANGELOG.md` are shared with I2's B3 (#661) and B5 (#663).** B3 edits the first two and B5 the first and the last, so per the epic's merge-order rule the child that starts second waits for the other's merge and merges `origin/main` before its docs tasks. A3 expects to go first. Editing in parallel and resolving conflicts at merge was rejected, because two children rewording the same `commands.*` row would each pass review against a row the other changes.
  - → no promotion needed (the epic spec's `## Merge order` already holds the rule; this entry only records that A3 goes first)
- **`.prism/architect/onboarding.md` changes on this child, a scope change outside the epic's Affected systems, listed for the PR body.** Its init-bootstrapped seeding rule said `init` writes `commands` only when `package.json` scripts fill a slot, which the config fill makes false, and it didn't say `write-config` keeps an on-disk `commands.patterns` the answers omit (review round 1, Major). This PR causes the drift, so the fix lands before merge per `.prism/rules/followup-scope.md`. `prism-architect` gave `proceed with changes` (not intent-level). A post-merge follow-up was rejected because it would leave a known-wrong architect doc on main. `.ai-skills/skills/prism-onboard/shared.md` was checked and doesn't change.
  - → promoted to .prism/architect/onboarding.md
- **Review round 1's nit to name the `"patterns"` slot in a `PATTERNS_SLOT` constant is declined.** `prism-architect` declined it, because only `doctor.ts` compares the string and every other slot name is a literal, so one constant would stand alone.
  - → no promotion needed (a declined review nit; the literal in `doctor.ts` shows the outcome)
- **Scope changes the spec admitted, listed for the PR body:** `scripts/ai-skills/doctor.ts` and `scripts/ai-skills/doctor.test.ts` (the warning ignores the filled slot, REQ-14), `scripts/ai-skills/lib/onboarding-config.ts` and `scripts/ai-skills/onboarding-config.test.ts` (write-config keeps an omitted `patterns`, REQ-13), `scripts/ai-skills/onboard.test.ts` (its written-`commands` assert gains the slot), `docs/parameterization.md` (the config reference names the key), and `docs/ai-skills/iris.md` (the registry-resolve clause from A5's retro, REQ-9). Each is in spec.md's Affected systems and Decisions, admitted by fit review rounds 1 and 2.
  - → no promotion needed (a scope record for the PR body; the write-config keep is in `.prism/architect/onboarding.md`, and the doctor rule is pinned by `doctor.test.ts` and described in `docs/adopt-prism.md`)
- **`scripts/ai-skills/eject.test.ts` changes on this child, a scope change outside the epic's Affected systems, listed for the PR body beside the others above.** Its adopt-then-eject test deletes `hooks` and `gitHooks` from the written config and deep-equals the rest against the committed config, so the filled `commands.patterns` fails it whatever the fixture's `commands` holds. The change follows from the approved outcome, since the test exists to say eject keeps the keys the fill added. `prism-architect` gave a `proceed` (not intent-level), and the path was added to spec.md's Affected systems. Leaving the file out was rejected, because the build would then break a test no task may touch.
  - → no promotion needed (a test-only scope change; `consumer-sync-flow.md` already says eject keeps the keys the fill added)
- **One PR, not a stack.** The change spans about 37 files, but 11 are generated or curated mirrors of two docs and one rule, and the code tasks and the pages describe one behavior, a filled slot that the docs explain; a code-only first PR would ship a config key no page explains. `prism-architect` approved the one-PR cut, because neither a code-only nor a docs-only part has value on its own.
  - → no promotion needed (the stack cut for this PR only)

## Verification

verdict: done
base: 796aa24527e75dbdb5ca5be3e16415d591918e13
head: 421d0faa1d55bbb7535dcaf2f308296e2baeec53

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.aLsuanGdEe/typecheck.log |
| lint | pass | /tmp/tmp.aLsuanGdEe/lint.log |
| test | pass | /tmp/tmp.aLsuanGdEe/test.log |
| build | pass | /tmp/tmp.aLsuanGdEe/build.log |
| format | n/a: not configured | commands.format is empty |
| patterns | pass | /tmp/tmp.aLsuanGdEe/patterns.log |
| spec | pass | /tmp/tmp.aLsuanGdEe/spec.log |

### Failures

- none

## Review

- review round 1 at 97008a40: 0 critical, 1 major, 1 minor, 1 nit
- review round 2 at 39e10098: clean

## PR Readiness

Retro: .prism/retros/prism-649/prism-656.md
