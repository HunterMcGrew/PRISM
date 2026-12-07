---
title: Ship the pattern ratchet to adopting repos
ticket: https://github.com/HunterMcGrew/PRISM/issues/656
stage: spec
status: draft
epic: epic-prism-649
child: A3
---

## Requirements

1. The config fill adds `commands.patterns` set to `node .claude/hooks/patterns/ratchet.mjs` when the key is absent, through `applyAbsentDefaults` in `scripts/ai-skills/lib/config-defaults.ts`, so `prism init`, `prism onboard write-config`, `prism adopt`, and every `prism update` write it, whether or not the repo has a registry. A present value is kept whatever it holds, `""` included, and a `commands` value that is not a plain object is left alone. `prism adopt` and `prism update` print one fill line under their own prefix when they add it, and their `--dry-run` only lists it. `prism init` prints Requirement 2's line, and `prism onboard write-config` prints only its JSON path, as it does now. (A3 row: `commands.patterns` from `prism init` and the config fill; epic Requirement 9; epic Decision: each consumer gets `commands.patterns` through the config fill)
2. `prism init` prints `prism init: commands.patterns = node .claude/hooks/patterns/ratchet.mjs` beside its other `commands` and `hooks` lines. (A3 row; issue starting criterion 1)
3. Given a fixture repo with no PRISM, after `prism init` and `prism adopt`: the consumer holds `.claude/hooks/patterns/ratchet.mjs` and a `.claude/hooks/commit-gate/checks.mjs` that carries the ratchet check, its config holds `commands.patterns`, and neither `.prism/patterns.json` nor `.prism/patterns-baseline.json` exists. (Issue starting criteria 1 and 3; epic Requirement 9; `.prism/rules/lazy-artifacts.md`)
4. In that adopted fixture, with no registry, the configured `commands.patterns` command exits 0. After the team commits a first registry entry and the baseline `ratchet.mjs --update` writes, the delivered `.claude/hooks/commit-gate.mjs` denies a commit that adds a copy of the entry's pattern to a file its globs cover, and the deny names the entry's replacement and exemplar. (Issue starting criterion 2; issue done-when)
5. `docs/pattern-ratchet.md` is a new user page that shows a team how to add its first registry entry, run `--update` and commit the baseline for a pattern it can't clean up yet, read a commit-gate deny and a full-scan failure, add the full scan to its CI, retire an entry, and change a detector. It also covers what the retro and Zoe do with the registry, that PRISM never writes an empty registry, and that a team that runs `prism eject` removes `commands.patterns` from its config, because eject deletes the `ratchet.mjs` the slot runs. (A3 row: `docs/pattern-ratchet.md`; issue: "the docs show a team how to add its first registry entry and commit a baseline")
6. The adopt pages (`docs/adopt-prism.md`, `docs/adopting-into-existing-repos.md`), `docs/what-prism-writes.md`, `docs/troubleshooting.md`, `docs/personas.md` (Zoe and Iris), `docs/workflow.md` (verify and retro), and `docs/parameterization.md` (the `commands.*` row) each describe their part of the ratchet and link `docs/pattern-ratchet.md`. (A3 row: the adopt, what-PRISM-writes, troubleshooting, personas, and workflow pages; issue done-when: "the adopt docs cover the flow"; fit review round 1 for the config reference)
7. The config-fill section of `.prism/architect/_toolkit/consumer-sync-flow.md`, and of its curated seed copy, names `commands.patterns` among the defaults, and every claim is checked against the source. (A3 row: `consumer-sync-flow.md`; `.prism/rules/architect-doc-verification.md`)
8. `.prism/rules/verification-commands.md` gains a `patterns` row in its command map for PRISM's own `pnpm run prism:patterns`, and its curated seed copy gains a `patterns` row in its slot table for the consumer default. (Epic Decision: A3 owns the `commands.patterns` row)
9. `docs/ai-skills/iris.md` says that a registry proposal's class is logged resolved by the follow-up that lands the entry, not when the person approves. (A5's retro, Action Items)
10. `CHANGELOG.md` gains the epic's section under `## [Unreleased]`, covering the registry, the ratchet command, the commit-gate check, the `commands.patterns` slot and how a consumer gets it, the retro's registry rung, and Zoe's registry lane. (A3 row: the epic's `CHANGELOG.md` section)
11. The `load: always` rule total doesn't change, no package is added, and nothing writes a registry or baseline into a consumer. (Epic Requirements 9, 16, and 17)
12. Every text A3 writes under a glob of PRISM's registry (`.prism/patterns.json`) writes `load-bearing` only in backticks or right after a double quote. A commit that removes a bare copy runs `ratchet.mjs --update` and commits the lower baseline with it. (Epic Decision: write the phrase quoted once A4 merges)
13. `prism onboard write-config` keeps the on-disk `commands.patterns` value, `""` and a custom command included, when its answers carry a `commands` block with no `patterns` key, so the fill never turns an opted-out slot back on. Answers that hold `patterns` still set it. (Requirement 1's "a present value is kept"; fit review round 1)
14. `prism doctor`'s "the verify stage will check nothing" warning ignores `commands.patterns` when it looks for a set slot, so a config whose only slot is the filled `commands.patterns` still warns. (Epic Requirement 9's passing row that checks nothing; fit review round 1)

## Options considered

- **Chosen: fill `commands.patterns` from a constant inside `applyAbsentDefaults`.** The value is the same in every repo, so nothing needs detecting, and the one merge every config writer already calls (init, onboard write-config, adopt, update) reaches it with no new call site. `buildConfigDefaults` in `lib/detect-git-hooks.ts` and its callers don't change.
- **Rejected: a `commands` member on `ConfigDefaults`, set in `buildConfigDefaults`.** It reads more uniformly beside `hooks`, but it edits `lib/detect-git-hooks.ts`, which the epic's Affected systems don't cover, and every test that builds a `ConfigDefaults` literal, for a value nothing detects.
- **Rejected: adding `patterns` to `proposeCommands`.** That proposes slots from `package.json` scripts, runs only in `init`, and an adopted repo that predates the slot would never get it.
- **Rejected: writing the slot only once the repo has a registry.** Nothing runs at the moment a team writes its first entry (epic Decision on the config fill).
- **Reused: A1's delivery and A2's check.** `patterns/ratchet.mjs` is already in `HOOK_RUNTIME_FILES` (`pattern-ratchet-delivery.test.ts` proves an update delivers it), and A2's `RATCHET_CHECK` lives in `commit-gate/checks.mjs`, which the runtime already delivers. So "adopt wires the gate" needs no adopt or CLI code. A3 proves it end to end instead.
- **Rejected: editing `scripts/ai-skills/adopt.ts`, `cli.ts`, or `templates/install/`, as the issue's likely paths suggest.** The delivery and the config fill already run inside adopt's `runUpdate`, and the lazy-artifacts rule keeps any registry file out of the seed.
- **Rejected: writing a CI step into a consumer's workflow files.** PRISM ships no consumer CI file and owns none there. The page shows the step, and a team that already runs its verify commands in CI gets the scan through `commands.patterns`.
- **Searched: the docs name no ratchet yet.** `git grep -n ratchet docs` matches nothing, and none of the six pages above, `iris.md`, `verification-commands.md`, or `consumer-sync-flow.md` holds a bare copy of the banned phrase, so A3 expects no baseline change.

## Design

**Depends on A2, A5, and A6 merging first.** This spec is written against their open PRs: A2 #689 at `0c6df4c0`, A5 #685 at `7ad3f60c`, and A6 #686 at `6f02f169`. A3's build starts only after all three merge and `origin/main` is merged into the branch, because the pages describe A2's gate and `commands.patterns` schema slot, A5's retro rung, and A6's audit lane, and A6's `crossref-lint.ts` change is what lets a page name `.prism/patterns.json` before a consumer has one. The builder re-reads the merged `pattern-ratchet.md`, `lesson-promotion.md`, and `audit-workflow.md` and describes what they say, not this spec's summary. A3 and A7 (#657) both write `docs/pattern-ratchet.md` and `CHANGELOG.md`, so whichever starts second waits for the other's merge. I2's B3 shares `docs/what-prism-writes.md`, and B4 and B5 share `docs/workflow.md`, under the same rule (epic Merge order).

**The config fill.** `FillableConfig` gains `commands?: unknown`. A new exported constant, `PATTERNS_COMMAND = "node .claude/hooks/patterns/ratchet.mjs"`, is the default. `applyAbsentDefaults` runs after the `hooks` and `gitHooks` steps: it reads or creates the `commands` block through `readOrCreateBlock`, sets `patterns` when it is `undefined`, and pushes `commands.patterns` last onto the returned list, so the fixed order is hooks, then gitHooks, then commands. A value that is not a plain object makes `readOrCreateBlock` return `null`, and the key is skipped. The runtime path holds in every install, because the runtime files reach `.claude/hooks/` whatever `hosts` holds (`hook-runtime.md`, Hook runtime section). Node takes the forward-slash path on Windows too.

- `writeOnboardingConfig` sorts `patterns` after `build` as an extra slot (`ORDERED_COMMAND_SLOTS` in `lib/onboarding-config.ts`), so the written order needs no change.
- `writeOnboardingConfig` carries over the on-disk `commands.patterns` (Requirement 13). Today, when the answers carry a `commands` block, it replaces the on-disk block whole, and the carry-over just before `applyAbsentDefaults` runs only when the answers carry none. The new step runs after that one: when the answers' block and the on-disk block are both plain objects (`isPlainObject` in the same file), the answers hold no `patterns` key, and the on-disk block does, the on-disk value is copied in as it is. `validateOnDiskConfig` then judges it as it judges every slot. A test in `onboarding-config.test.ts` writes over an on-disk `patterns` of `""` and of a custom command with answers that omit the key and expect each kept, and with answers that set it and expect the answer.
- `validateOnDiskConfig` already accepts any string slot, and A2's schema adds `commands.properties.patterns`.
- `init.ts` prints the new line from the written config. Its "no commands proposed from package.json" line stays, because it reports on `package.json`, and the patterns line follows it.
- A3 changes no `fillConfigDefaults` wiring in `update.ts`, so `RunUpdateSummary.configFill` and the adopt and update fill lines report the new key with no code change there.

**The doctor warning.** `checkCommandsConfigured` in `scripts/ai-skills/doctor.ts` builds its list of set slots from every value in `config.commands`. It now skips the `patterns` key when it builds that list, and its message stays as it is (Requirement 14). A test in `doctor.test.ts`, beside "runDoctor warns when no commands slot is set", writes a config whose only slot is `commands.patterns` with `hooks.pushVerification` false and expects the one warning, and a config that also sets `commands.test` expects none. In a repo with push verification on, the push-gate warning still fires first and suppresses this one, as it does now.

**End-to-end proof.** One new test file, `scripts/ai-skills/pattern-ratchet-adopt.test.ts`, builds a git fixture the way `adopt.test.ts` does, runs `runInit` and `runAdopt`, and checks Requirement 3. It then runs the `commands.patterns` string from the written config in the fixture root and expects exit 0. Next it commits a one-entry registry, runs the delivered `ratchet.mjs --update`, and commits the baseline. Finally it pipes a Claude `PreToolUse` payload for a commit that adds a copy into the delivered `.claude/hooks/commit-gate.mjs`, and expects a deny naming the entry's replacement and exemplar, as A2's `commit-gate-ratchet-cli.test.ts` drives the gate. The fixture branch has no plan, so the ratchet check runs and the plan checks skip. The unit tests for the fill go in `config-defaults.test.ts`, and the init print in `init.test.ts`.

**Existing tests change.** `config-defaults.test.ts` asserts the full list of filled keys for an empty config. `adopt.test.ts` and `update.test.ts` deep-equal `configFill.added` and the printed fill lines (in `update.test.ts`, near lines 3810, 3855, 3906, and 3942). `onboard.test.ts` deep-equals the written `commands` (line 105), the `{ defaults: DEFAULTS }` cases in `onboarding-config.test.ts` read the written config, and the `init.test.ts` config assertions deep-equal `commands`. Each gains `commands.patterns` where the fill runs. Changing an asserted line removes a line from a test file, so the plan's task for it carries `behavior change:` and lists every test file that a grep for `configFill.added` and for written-config asserts finds.

**The pages.** Each follows `.prism/architect/_toolkit/documentation.md`: frontmatter with today's `last_updated`, the doc's own voice, and a cross-reference to the `.prism/` file that holds the spec rather than a restatement. `docs/pattern-ratchet.md` is the one narrative page. The other pages carry a sentence or a table row each and link it:

- `docs/adopt-prism.md`: `init` writes `commands.patterns`, and doctor's hook checks already cover the commit gate. The doctor "Verification commands" line, which says doctor warns when the config sets no `commands` slot, gains that the filled `commands.patterns` doesn't count as a set slot (Requirement 14), because every config the fill reaches holds it and the line as written would describe a warning that never fires.
- `docs/adopting-into-existing-repos.md`: adopt adds the slot and writes no registry.
- `docs/what-prism-writes.md`: rows for `.claude/hooks/patterns/ratchet.mjs`, the ratchet in the commit-gate row, the two registry files as the team's own, and the config key.
- `docs/troubleshooting.md`: a ratchet deny, the looser-baseline failure that names `--update`, and a timed-out entry.
- `docs/personas.md`: Iris's registry rung and Zoe's registry lane.
- `docs/workflow.md`: verify runs `commands.patterns`, and the retro proposes entries.
- `docs/parameterization.md`: the `commands.*` row says `prism init`, `prism adopt`, and every `prism update` add `commands.patterns` as `node .claude/hooks/patterns/ratchet.mjs` when it is absent, that `""` keeps it off, and links `docs/pattern-ratchet.md`.

`docs/pattern-ratchet.md` tells a team that runs `prism eject` to remove `commands.patterns` from its config, because eject removes the hook runtime files it delivered, `patterns/ratchet.mjs` among them, and leaves the config's keys in place, so the slot would run a deleted file (the Eject paragraph of `.prism/architect/_toolkit/hook-runtime.md`).

A consumer page names the consumer path `.claude/hooks/patterns/ratchet.mjs`, and only PRISM-facing text names `pnpm run prism:patterns`. Nothing here creates an always-on rule or adds to one.

**The rule rows.** `.prism/rules/verification-commands.md` is `load: paths` (its frontmatter), so its row costs nothing against the 5,000-word always-on ceiling. `measureAlwaysOnRules(".prism/rules")` reads 4,990 at `322561c3` and must read the same after A3. The canonical row is `| patterns | commands.patterns | pnpm run prism:patterns |`, and the Verification Order list stays as it is. The curated seed copy's Slots table gains a `patterns` row saying the full scan holds each registry entry at its baseline and that the config fill writes `node .claude/hooks/patterns/ratchet.mjs`, not `prism init` from a script. Both copies sit under the registry's `.prism/rules/**` glob, so neither writes the banned phrase bare. `pnpm prism:build` writes the canonical's platform copies, and the seed copy is edited by hand, because `seed-curation.json` lists it as `curated`.

**`consumer-sync-flow.md`.** The config-fill paragraph and its seed copy go from four keys to five, naming `commands.patterns` and its value, and add that a `commands` value that is not a plain object is left alone. The eject sentence stays true: the key stays in the config, and after eject nothing PRISM ships runs it. The seed copy is curated, so it gets the same edit by hand.

**`docs/ai-skills/iris.md`.** Line 15's "and logs it resolved only when a person approves" becomes a clause saying the fix is logged resolved once a person approves it, except a registry entry, whose resolve row the follow-up that lands the entry appends. This matches step 2 of `prism-retro` and the "How an approved entry lands" paragraph of `lesson-promotion.md` as A5 merged them.

**`CHANGELOG.md`.** One `###` section under `## [Unreleased]`, as the other epics' sections are, written for a consumer upgrading. It leads with what changes on their next `prism update`, the new `commands.patterns` key, and how to keep it off with `""`. A7 adds Ren's lines to the same section after.

**House rules.** Doc claims are checked against the merged source (`.prism/rules/architect-doc-verification.md`). Curated twins follow the curated-twins section of `.prism/architect/_toolkit/install-layout.md`: no `pnpm prism:*` script, no PRISM ticket ID, and no unshipped path in the seed copies. Commits follow `.prism/rules/git-conventions.md`.

## Affected systems

```text
scripts/ai-skills/lib/config-defaults.ts
scripts/ai-skills/lib/onboarding-config.ts
scripts/ai-skills/config-*.test.ts
scripts/ai-skills/onboarding-config.test.ts
scripts/ai-skills/onboard.test.ts
scripts/ai-skills/init.ts
scripts/ai-skills/init.test.ts
scripts/ai-skills/adopt.test.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/eject.test.ts
scripts/ai-skills/doctor.ts
scripts/ai-skills/doctor.test.ts
scripts/ai-skills/pattern-ratchet*.test.ts
.prism/architect/_toolkit/consumer-sync-flow.md
.claude/architect/_toolkit/consumer-sync-flow.md
.codex/architect/_toolkit/consumer-sync-flow.md
.cursor/architect/_toolkit/consumer-sync-flow.md
templates/install/.prism/architect/_toolkit/consumer-sync-flow.md
.prism/architect/onboarding.md
.claude/architect/onboarding.md
.codex/architect/onboarding.md
.cursor/architect/onboarding.md
.prism/rules/verification-commands.md
.claude/rules/verification-commands.md
.codex/rules/verification-commands.md
.cursor/rules/verification-commands.mdc
templates/install/.prism/rules/verification-commands.md
docs/pattern-ratchet.md
docs/adopt-prism.md
docs/adopting-into-existing-repos.md
docs/what-prism-writes.md
docs/troubleshooting.md
docs/personas.md
docs/workflow.md
docs/parameterization.md
docs/ai-skills/iris.md
CHANGELOG.md
.prism/patterns-baseline.json
```

## Decisions

- **`prism onboard write-config` keeps an on-disk `commands.patterns` its answers omit.** Omitting any other slot from the answers still removes it, as it does now. The fill would write an omitted `patterns` straight back as the default, so omission can't mean "remove", and reading it as "keep" is what stops a person's `""` or custom command from being reset on every write-config.
- **Doctor's "the verify stage will check nothing" warning ignores `commands.patterns`.** The warning exists to get a build or test check set, and the filled slot checks nothing until the team writes a registry. Counting it would silence the warning in every repo the fill reaches, including ones with no other check.
- **`docs/parameterization.md` names `commands.patterns`.** It is the config reference a person reads when an unfamiliar key appears in their config after a `prism update`, so the key and how to turn it off belong there and not only on the ratchet page. The file sits under the registry's `docs/**` glob, so Requirement 12 applies to it.
- **`docs/ai-skills/iris.md` changes on this child.** It is outside the epic's Affected systems, and fit review round 2 admits it as a scope change. The edit is Requirement 9, an action item from A5's retro: a one-clause doc fix saying a registry proposal is logged resolved by the follow-up that lands the entry. It sits on the Iris page beside the `docs/personas.md` Iris row this child already edits, and touches no code, so a separate ticket would cost a branch and a review for one clause.

## Fit review

round 1: proceed with changes
  - Affected systems and Design (Existing tests change): add `scripts/ai-skills/update.test.ts`, `scripts/ai-skills/onboard.test.ts`, and `scripts/ai-skills/onboarding-config.test.ts`. `update.test.ts` deep-equals the fill list (`configFill.added` and the printed fill lines, near lines 3810, 3855, 3906, and 3942), `onboard.test.ts` deep-equals the written `commands` (line 105), and the `{ defaults: DEFAULTS }` cases in `onboarding-config.test.ts` read the written config, so each can gain `commands.patterns`. The behavior-change task lists every file a grep for `configFill.added` and written-config asserts finds.
  - Requirement 1 and Design (The config fill): `writeOnboardingConfig` replaces the on-disk `commands` block whole when the answers carry one (`scripts/ai-skills/lib/onboarding-config.ts`, the carry-over just before `applyAbsentDefaults`), so a `prism onboard write-config` whose answers omit `patterns` drops a person's `""` or custom value and the fill writes the default back. Carry the on-disk `patterns` value over when both blocks are plain objects and the answers hold no `patterns` key, add `scripts/ai-skills/lib/onboarding-config.ts` to Affected systems with a test in `onboarding-config.test.ts`, and add a Decision: omitting any other slot still removes it, but the fill restores an omitted `patterns`, so omission can only mean keep.
  - Requirement 1 (printing): only `prism adopt` and `prism update` print fill lines and take `--dry-run`. `prism init` prints Requirement 2's line, and `prism onboard write-config` prints only its JSON path. Scope the sentence to adopt and update.
  - Design (Known interaction), Affected systems, and Decisions: take scope question 1. Add `scripts/ai-skills/doctor.ts` and `scripts/ai-skills/doctor.test.ts`. `checkCommandsConfigured` skips the `patterns` key when it looks for a set slot, its message stays, and a test proves a config whose only slot is `commands.patterns`, with `hooks.pushVerification` false, still warns. Replace the paragraph with a Decision: the warning exists to get a build or test check set, and the filled slot checks nothing until the team writes a registry.
  - Requirement 6, Affected systems, and Decisions: take scope question 2. Add `docs/parameterization.md`. Its `commands.*` row says `prism init`, `prism adopt`, and every `prism update` add `commands.patterns` as `node .claude/hooks/patterns/ratchet.mjs` when absent, that `""` keeps it off, and links `docs/pattern-ratchet.md`. It sits under the registry's `docs/**` glob, so Requirement 12 applies. The Decision names it as the config reference a person reads when the key appears after an update.

round 2: proceed with changes
  - Design (The pages), `docs/adopt-prism.md` bullet: line 175 says doctor "Warns when `.ai-skills/config.json` sets no `commands` slot". After Requirement 14 it warns when no slot other than `commands.patterns` is set, and every config the fill reaches holds that slot, so the sentence would describe a warning that never fires as written. Add to the bullet that this doctor line says the filled `commands.patterns` doesn't count as a set slot.
  - Decisions: `docs/ai-skills/iris.md` (Requirement 9, from A5's retro action items) is outside the epic's Affected systems and has no Decisions entry. It fits: a one-clause doc fix on the Iris page beside the `docs/personas.md` Iris row this child already edits, with no code. Add a Decision naming the file and the reason, so the PR body lists it with the other scope changes.

round 3: proceed
  - Both round 2 fixes landed: the `docs/adopt-prism.md` bullet now covers doctor's "Verification commands" line, and the Decisions entry for `docs/ai-skills/iris.md` names the file and the reason.
  - For the plan's docs task, not a revision: `docs/adopt-prism.md` line 218 (`onboard write-config`) says answers that carry `commands` "replace the whole block" and that "the four default keys" are filled. After Requirement 13 and the fill, an omitted `patterns` is kept and there are five keys, so the docs task corrects that line too, under the adopt-prism bullet Requirement 6 already scopes.
