---
title: Populate commands and let Atlas finish in a consumer repo
ticket: PRISM-490
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-01
---

> Closed: 2026-12-01

## Tasks

Part 1 of 2: T1-T8
Part 2 of 2: T9-T17

Part 1 is commands: the proposal, `init` and `detect`, the config writer with the stack-name mapping, the doctor warning, and true verification-commands and rule-generation text. Part 2 is the Atlas consumer path: `prism onboard`, the skill rewrite, the architect docs, the user doc, and the packed-consumer test. Each part ends in a build task (T8, T17) that owns the generated copies, and that task commits only the listed paths `git status -s` shows changed, because `plan/commit.mjs` rejects an unchanged path.

New test cases are added beside the existing ones rather than by editing a pre-existing test line, because the commit gate denies a removed test line no task lists with `behavior change:`. T10 is the one task that edits an existing test line.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-490/plan.md`):

Group 1: T1, T4 (`_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
Group 2: T2 (`_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`, `onboarding.md`).
Group 3: T5 (`_toolkit/spec-editing.md`, `guides/writing-a-rule.md`).
T3 waits on T1 and T2, T6 on T3, T7 on T2, and T8 on T1-T7.

Part 2 bundle groups (from `bundles.mjs --base 6b94e702`, after part 1 merged):

Group 1: T9 (`_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
T10 and T12 wait on T9, T11, T14, and T15 on T10, T13 on T12, T16 on T12, and T17 on T9-T16.

### T1: Part 1 — propose commands from package.json scripts

- files: scripts/ai-skills/lib/propose-commands.ts, scripts/ai-skills/propose-commands.test.ts
- proof: f=scripts/ai-skills/propose-commands.test.ts; test -f $f && grep -q 'skips a script that writes files' $f && grep -q 'never puts an unknown script name in a command' $f && npx tsx --test $f
- proof fails on main: yes
- depends on: none

Every value is built from the literal slot table, never from a key read out of `package.json`, so AC-3's `lint; touch pwned` script can't reach a command; a `test` body containing `no test specified`, and a `lint` or `format` body containing `--fix` or `--write`, are skipped without falling through to another name.
Cover AC-2's control (a `format:check` script and a plain `lint` script yield both) and the missing, unparseable, and no-`scripts` `package.json` cases, each returning `{}`.

### T2: Part 1 — commands is a known config key, and init succeeds on every detected stack

- files: scripts/ai-skills/lib/onboarding-config.ts, scripts/ai-skills/lib/onboarding-types.ts, scripts/ai-skills/onboarding-config.test.ts, .ai-skills/config.schema.json
- proof: f=scripts/ai-skills/onboarding-config.test.ts; grep -q 'keeps the on-disk commands block' $f && grep -q 'every detector name passes validation' $f && grep -q 'writes commands in identical bytes' $f && grep -q 'rejects a non-string commands slot' $f && npx tsx --test $f
- proof fails on main: yes
- depends on: none

Map only in `toOnDiskConfig` (`next` to `nextjs`, `sveltekit` to `svelte`); `OnboardingConfig.techStack` keeps detector names because the framework-guidelines generator keys on `next`. The AC-6 control lists every detector name literally (`stack-detect.ts` exports none of its maps) and also validates each through `lib/config-schema-validate.ts`, because adopt and doctor read the schema enum, not `TECH_STACK_ENUM`.
Rewrite the schema's `commands` description to say `prism init` proposes the slots from `package.json` scripts and the verify stage and push gate run them; it names no Atlas step and no `{{commands.*}}` token, because neither holds until part 2.

### T3: Part 1 — init writes the proposal and detect reports it

- files: scripts/ai-skills/init.ts, scripts/ai-skills/init.test.ts, scripts/ai-skills/detect.ts, scripts/ai-skills/detect.test.ts
- proof: grep -q 'writes the proposed commands' scripts/ai-skills/init.test.ts && grep -q 'succeeds on a Next.js repo' scripts/ai-skills/init.test.ts && grep -q 'prints each written command' scripts/ai-skills/init.test.ts && grep -q 'reports the proposed commands' scripts/ai-skills/detect.test.ts && npx tsx --test scripts/ai-skills/init.test.ts && npx tsx --test scripts/ai-skills/detect.test.ts
- proof fails on main: yes
- depends on: T1, T2

Add new fixture helpers for the five-script `pnpm-lock.yaml` repo and the `next` plus `react` repo instead of editing `withTempConsumerRepo`; the existing no-scripts fixture is AC-1's control, so it must still produce no `commands` key.
`runInitCli` prints one line per written slot, or one line naming `commands` in `.ai-skills/config.json` when nothing was proposed.

### T4: Part 1 — doctor warns when no commands slot is set

- files: scripts/ai-skills/doctor.ts, scripts/ai-skills/doctor.test.ts
- proof: grep -q 'warns when no commands slot is set' scripts/ai-skills/doctor.test.ts && npx tsx --test scripts/ai-skills/doctor.test.ts
- proof fails on main: yes
- depends on: none

Push the new finding after `checkGitHooks`, so the schema-validation `config` error stays the first `config` finding that "runDoctor names the offending config field" finds; compare against the push-gate message through one module constant.
Cover AC-7's three cases: no slot set (one `[WARN]` naming `commands`, no "No issues found.", `healthy` true), `commands.test` set (no warning), and `hooks.pushVerification` on (only the push-gate warning).

### T5: Part 1 — both verification-commands files tell the truth

- files: .prism/rules/verification-commands.md, templates/install/.prism/rules/verification-commands.md
- proof: test "$(grep -c Winston templates/install/.prism/rules/verification-commands.md)" = 0 && test "$(grep -c 'regenerates this file' .prism/rules/verification-commands.md)" = 0 && test "$(grep -c auto-fixes templates/install/.prism/rules/verification-commands.md)" = 0 && grep -q 'prism init' .prism/rules/verification-commands.md && grep -q 'prism init' templates/install/.prism/rules/verification-commands.md && ! grep -n '{{commands' .prism/rules/verification-commands.md templates/install/.prism/rules/verification-commands.md && ! grep -nE -- '--write|--fix|gofmt -w' templates/install/.prism/rules/verification-commands.md && for c in 'pnpm run prism:check-types' 'pnpm run prism:test' 'pnpm run prism:crossref-lint' 'pnpm run prism:build' retroEvidence; do grep -q "$c" .prism/rules/verification-commands.md || exit 1; done && for c in pytest 'go test' retroEvidence 'hooks.pushVerification'; do grep -q "$c" templates/install/.prism/rules/verification-commands.md || exit 1; done
- proof fails on main: yes
- depends on: none

Say `prism init` proposes the slots and the person edits them in `.ai-skills/config.json`; leave out "confirmed by Atlas" until T16, because the skill asks for commands only in part 2. The stub is a curated twin, so it names no `pnpm prism:*` command or `scripts/ai-skills/` path (`install-layout.md`, Test 2).

### T6: Part 1 — rule-generation.md drops the claim that nothing writes commands

- files: .prism/architect/_toolkit/rule-generation.md
- proof: test "$(grep -c 'nor .prism init. writes .commands.' .prism/architect/_toolkit/rule-generation.md)" = 0 && grep -n 'prism init' .prism/architect/_toolkit/rule-generation.md | grep -q commands && grep -q 'writes that file after them' .prism/architect/_toolkit/rule-generation.md
- proof fails on main: yes
- depends on: T3

Replace only the "Neither `writeOnboardingConfig` nor `prism init` writes `commands`" sentence and the hand-set clause after it; "onboarding writes that file after them" stays, because the write order changes only in part 2 (T13).

### T7: Part 1 — parameterization doc lists the widened techStack enum

- files: docs/parameterization.md
- proof: for n in elixir express fastify nestjs laravel symfony django flask fastapi actix-web axum rocket warp rails sinatra phoenix spring; do sed -n '/^## Tech-stack flags/,/^## /p' docs/parameterization.md | grep -q "\`$n\`" || exit 1; done && for n in react vue angular svelte nextjs nuxt node typescript javascript php python ruby go rust java kotlin swift wordpress gutenberg tailwind graphql apollo rest prisma; do sed -n '/^## Tech-stack flags/,/^## /p' docs/parameterization.md | grep -q "\`$n\`" || exit 1; done && grep -n 'commands\.\*' docs/parameterization.md | grep 'prism init' | grep -q 'verify stage'
- proof fails on main: yes
- depends on: T2

The `commands.*` row gains that `prism init` proposes the slots from `package.json` scripts; set `last_updated` to the edit date.

### T8: Part 1 — regenerate part 1's platform copies

- files: .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc, .claude/architect/_toolkit/rule-generation.md, .codex/architect/_toolkit/rule-generation.md, .cursor/architect/_toolkit/rule-generation.md
- proof: pnpm prism:build && pnpm prism:check
- depends on: T1, T2, T3, T4, T5, T6, T7

Report any other changed path as `unlisted:` rather than committing it.

### T9: Part 2 — the prism onboard subcommand

- files: scripts/ai-skills/onboard.ts, scripts/ai-skills/onboard.test.ts
- proof: npx tsx --test scripts/ai-skills/onboard.test.ts
- proof fails on main: yes
- depends on: T2

End the file with `isDirectCliEntry("onboard")`, never an `import.meta.url` guard (`npm-packaging.md`); `generate-rules` loops `RULE_GENERATORS` itself with a per-generator try/catch and takes an optional generator list, which is AC-9's seam for the throwing stub.
Run every AC-9 case against a temp repo with no `scripts/ai-skills/` directory; `state` and `state mark` exit 1 naming the state file when it doesn't parse, and never overwrite it, because the skill asks before restarting state.

### T10: Part 2 — cli.ts dispatches onboard

- files: scripts/ai-skills/cli.ts, scripts/ai-skills/cli.test.ts, scripts/ai-skills/cli-bundle.test.ts
- proof: grep -q 'runOnboardCli is exported' scripts/ai-skills/cli.test.ts && grep -q 'onboard state' scripts/ai-skills/cli-bundle.test.ts && npx tsx --test scripts/ai-skills/cli.test.ts && npx tsx --test scripts/ai-skills/cli-bundle.test.ts
- proof fails on main: yes
- depends on: T9
- behavior change: `NO_SUBCOMMAND_OUTPUT` in `cli-bundle.test.ts` gains a marker from `prism onboard`'s own output, so the `--help` and bare-invocation tests also prove the bundled `onboard` main stays quiet

Add a bundle test that `prism onboard state` on an empty temp repo prints the `{ "state": null, "next": null }` JSON and nothing from another subcommand.

### T11: Part 2 — packed-consumer and write-order tests

- files: scripts/ai-skills/pack-onboard.test.ts, scripts/ai-skills/atlas-dogfood.test.ts
- proof: test -f scripts/ai-skills/pack-onboard.test.ts && grep -q 'writes the config before generating rules' scripts/ai-skills/atlas-dogfood.test.ts && npx tsx --test scripts/ai-skills/pack-onboard.test.ts && npx tsx --test scripts/ai-skills/atlas-dogfood.test.ts
- proof fails on main: yes
- depends on: T10

Copy `packRepo` and `choosePackFailureAction` rather than importing them, because importing `pack-adopt-doctor.test.ts` registers its tests a second time; run AC-11's control (no `test` script, no `correctness.md`) as a second consumer repo from the same tarball.
The atlas-dogfood case writes the config with `commands.test` through `writeOnboardingConfig` before `runRuleGenerators` and asserts `.prism/review/stack/correctness.md` exists.

### T12: Part 2 — prism-onboard runs the same commands in both install contexts

- files: .ai-skills/skills/prism-onboard/shared.md
- proof: f=.ai-skills/skills/prism-onboard/shared.md; ! grep -nE 'runRuleGenerators|writeOnboardingConfig|markStepComplete|saveState|loadState|initialState' $f && grep -q 'prism onboard' $f && grep -q 'onboard state mark' $f && grep -q 'check-mode' $f && grep -q 'pnpm prism:build' $f && grep -q 'npx @huntermcgrew/prism update' $f && grep -q 'pnpm prism:adopt' $f && grep -q 'npx @huntermcgrew/prism adopt' $f && test "$(grep -n 'onboard write-config' $f | head -1 | cut -d: -f1)" -lt "$(grep -n 'onboard generate-rules' $f | head -1 | cut -d: -f1)" && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- proof fails on main: yes
- depends on: T9

Drop `RULE_GENERATORS`, `nextIncompleteStep`, and `ONBOARDING_STEPS` from the body as well, and name the first `onboard write-config` before any `onboard generate-rules` mention, because the proof compares their first lines.
The commands question confirms each slot from `prism detect`'s `commands` and the block on disk, and the answers file carries every on-disk slot (`e2e` included), because a write with `commands` replaces the whole block; it says `format` is check-mode and `lint` doesn't fix, and rides `documentation-setup` with retro evidence.

### T13: Part 2 — architect docs describe the commands path, the write order, and prism onboard

- files: .prism/architect/_toolkit/rule-generation.md, .prism/architect/_toolkit/onboarding.md, .prism/architect/onboarding.md
- proof: test "$(grep -c 'writes that file after them' .prism/architect/_toolkit/rule-generation.md)" = 0 && grep -q 'onboard generate-rules' .prism/architect/_toolkit/rule-generation.md && grep -q 'prism onboard' .prism/architect/_toolkit/onboarding.md && grep -q 'prism onboard' .prism/architect/onboarding.md && ! grep -nE 'runRuleGenerators|saveState' .prism/architect/onboarding.md && test "$(grep -n 'Write config' .prism/architect/_toolkit/onboarding.md | head -1 | cut -d: -f1)" -lt "$(grep -n 'Run rule generators' .prism/architect/_toolkit/onboarding.md | head -1 | cut -d: -f1)"
- proof fails on main: yes
- depends on: T6, T12

Walk every changed claim against `onboard.ts`, `shared.md`, and `onboarding-config.ts` per `.prism/rules/architect-doc-verification.md`; the `.prism/architect/onboarding.md` seeding rule now lists `commands` as an `init`-written field shown for confirmation.
Keep the literal step phrases `Write config` and `Run rule generators` in `_toolkit/onboarding.md`, because the proof compares their line numbers.

### T14: Part 2 — consumer-sync-flow and install-layout name prism onboard

- files: .prism/architect/_toolkit/consumer-sync-flow.md, templates/install/.prism/architect/_toolkit/consumer-sync-flow.md, .prism/architect/_toolkit/install-layout.md
- proof: grep -q 'prism onboard' .prism/architect/_toolkit/consumer-sync-flow.md && grep -q 'prism onboard' templates/install/.prism/architect/_toolkit/consumer-sync-flow.md && line=$(grep 'is the authority for what a consumer can run' .prism/architect/_toolkit/install-layout.md) && for c in init adopt detect update doctor hooks eject onboard; do echo "$line" | grep -q "\`$c\`" || exit 1; done
- proof fails on main: yes
- depends on: T10

Edit only the First-contact list's `init` and Atlas items in both `consumer-sync-flow.md` copies, canonical first, because PRISM-606 rewrites the adopt-writes-`AGENTS.md`-last sentence in the same files.
Leave the twin `install-layout.md` alone; it has no consumer command list.

### T15: Part 2 — adopt-prism.md covers commands and prism onboard

- files: docs/adopt-prism.md
- proof: grep -q '^## .*prism onboard' docs/adopt-prism.md && grep -q 'onboard write-config' docs/adopt-prism.md && sed -n '/^## Before you adopt/,/^## Recommended/p' docs/adopt-prism.md | grep -q 'commands'
- proof fails on main: yes
- depends on: T10
- amended: docs/adopt-prism.md: part 1 (6b94e702) added the doctor bullet naming `commands.lint` and the `detect` output's `commands` key, so the old `grep -q 'commands\.'` guard passed on main; the proof now checks the `prism onboard` heading, the `onboard write-config` step, and `commands` in the `prism init` section, none of which 6b94e702 holds

Set `last_updated` to the edit date, and put the `prism onboard` section beside the `prism detect` one.

### T16: Part 2 — verification-commands says Atlas confirms the slots

- files: .prism/rules/verification-commands.md, templates/install/.prism/rules/verification-commands.md, .ai-skills/skills/prism-implement/shared.md, .prism/review/regressions.md, .prism/rules/code-standards.md
- proof: grep -n 'Atlas' .prism/rules/verification-commands.md | grep -q 'confirm' && grep -n 'Atlas' templates/install/.prism/rules/verification-commands.md | grep -q 'confirm' && test "$(grep -c Winston templates/install/.prism/rules/verification-commands.md)" = 0 && test "$(grep -c 'regenerates this file' .prism/rules/verification-commands.md)" = 0 && for f in .ai-skills/skills/prism-implement/shared.md .prism/review/regressions.md .prism/rules/code-standards.md; do grep -q 'config.json#commands' $f || exit 1; done
- proof fails on main: yes
- depends on: T5, T12
- amended: .ai-skills/skills/prism-implement/shared.md: part 1 review round 1 found its "Run fresh" step sends the builder to `verification-commands.md` for the commands, which live in `.ai-skills/config.json#commands`
- amended: .prism/review/regressions.md: part 1 review round 1 found its branch-against-default bullet names `verification-commands.md` as where each check's command is
- amended: .prism/rules/code-standards.md: part 1 review round 1 found it says build and test commands live in `verification-commands.md`

Add the Atlas-confirms half of AC-8's sentence to both verification-commands files, canonical first; the stub is a curated twin the build never rewrites.
In the three amended files, point at `.ai-skills/config.json#commands` for the commands and keep any other pointer to `verification-commands.md`; T17 regenerates their copies.

### T17: Part 2 — regenerate part 2's platform copies

- files: .claude/skills/prism-onboard/SKILL.md, .cursor/skills/prism-onboard/SKILL.md, .claude/agents/prism-onboard.md, .codex/agents/prism-onboard.toml, .claude/architect/_toolkit/rule-generation.md, .codex/architect/_toolkit/rule-generation.md, .cursor/architect/_toolkit/rule-generation.md, .claude/architect/_toolkit/onboarding.md, .codex/architect/_toolkit/onboarding.md, .cursor/architect/_toolkit/onboarding.md, .claude/architect/onboarding.md, .codex/architect/onboarding.md, .cursor/architect/onboarding.md, .claude/architect/_toolkit/consumer-sync-flow.md, .codex/architect/_toolkit/consumer-sync-flow.md, .cursor/architect/_toolkit/consumer-sync-flow.md, .claude/architect/_toolkit/install-layout.md, .codex/architect/_toolkit/install-layout.md, .cursor/architect/_toolkit/install-layout.md, .claude/rules/verification-commands.md, .codex/rules/verification-commands.md, .cursor/rules/verification-commands.mdc, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml, .claude/review/regressions.md, .codex/review/regressions.md, .cursor/review/regressions.md, templates/install/.prism/review/regressions.md, .claude/rules/code-standards.md, .codex/rules/code-standards.md, .cursor/rules/code-standards.mdc, templates/install/.prism/rules/code-standards.md
- proof: pnpm prism:build && pnpm prism:check
- depends on: T9, T10, T11, T12, T13, T14, T15, T16
- amended: .claude/skills/prism-implement/SKILL.md: T16 now edits `prism-implement/shared.md`, `.prism/review/regressions.md`, and `.prism/rules/code-standards.md`, so T17 regenerates their host and seed copies

Report any other changed path as `unlisted:` rather than committing it.

## Challenge

round 1: blocking 5
  - T11 (blocking): the proof exits 0 on the pre-change tree and cannot detect a missing new test (`tsx --test pack-onboard.test.ts atlas-dogfood.test.ts` exit 0, `pass 4`, because the runner skips the absent file); the task carries no `proof fails on main` and no gotcha line says why. Split into one command per file joined by `&&`, so a missing `pack-onboard.test.ts` fails.
  - T2 (blocking): carries `proof fails on main: yes`, but `tsx --test onboarding-config.test.ts` passes on the pre-change tree (`pass 16`, exit 0). Prefix the proof with a `grep -q '<new test title>' <test file> &&` so it fails until the new case exists.
  - T3 (blocking): same, `init.test.ts` plus `detect.test.ts` pass on the pre-change tree (`pass 8`, exit 0). Name the new test titles in a `grep -q` guard.
  - T4 (blocking): same, `doctor.test.ts` passes on the pre-change tree (`pass 107`, exit 0). Name the new test titles in a `grep -q` guard.
  - T10 (blocking): same, `cli.test.ts` plus `cli-bundle.test.ts` pass on the pre-change tree (`pass 9`, exit 0). Name the new test titles in a `grep -q` guard.
  - T1 (non-blocking): its proof fails on main (`Could not find 'scripts/ai-skills/propose-commands.test.ts'`, exit 1) but the task omits `proof fails on main: yes`; add it, as T9 does.
  - T1 (non-blocking): REQ 4 skips only a `lint` body containing `--fix`, so `biome check --write .` or `prettier --write .` as `lint` is proposed and the push gate would rewrite files. Also skip `--write` and ` -w` bodies in `lint` and `format`.
  - T2 (non-blocking): REQ 10 keeps the on-disk `commands` block only when the input has none, so an answers file carrying 3 of 5 slots erases a hand-added `e2e` slot. Merge per slot, or have T12's skill seed every on-disk slot.
  - T9 (non-blocking): the spec does not say what `onboard state` and `state mark` do on an unparseable state file, though the skill's Mode text depends on a refusal rather than an overwrite. Add one gotcha line: exit 1 naming the file.
  - T8, T17 (non-blocking): the proofs are aggregate (`pnpm prism:build && pnpm prism:check`), left unrun; narrow each to a single check such as `tsx scripts/ai-skills/build.ts --check`.
  - plan (non-blocking): `scripts/ai-skills/pack-adopt-doctor.test.ts` is in the spec's Affected systems but no task edits it; harmless, since that test asserts only `healthy`.

round 2: blocking 2
  - T7 (blocking): the proof cannot fail when the `commands.*` row's unchanged half is dropped, or when an existing enum value is removed from the Tech-stack list; it checks only that the row's line holds `prism init` and that the 17 new names appear. Add `grep -n 'commands\.\*' docs/parameterization.md | grep -q 'verify stage'` and a loop over the kept values (`react vue angular svelte nextjs nuxt node`, and so on) to the proof.
  - T5 (blocking): same class for the canonical command table, which T5 reworks by renaming its token column; the proof only checks that `{{commands` is gone and `prism init` is present, so dropping the command column (`pnpm run prism:check-types` and the rest) passes. Add a `grep -q 'pnpm run prism:check-types' .prism/rules/verification-commands.md` for the kept half.
  - T3 (non-blocking): REQ 7's `runInitCli` output (one line per written slot, or the none-proposed line) has no named test guard in the proof, so it can pass with the print missing; add a `grep -q '<title>'` for it.
  - T13 (non-blocking): the proof's order check keys on the literal phrases `Write config` and `Run rule generators` in `_toolkit/onboarding.md`; a gotcha naming that the builder keeps both phrases would stop a reword from failing it.
  - T8, T17 (non-blocking): aggregate proofs, left unrun; the Decision keeps them for AC-13.
  - plan (non-blocking): the spec's REQ 4 still says only `--fix`; the `--write` widening lives in the Decisions and T1, so the spec and T1 disagree until the spec is amended.

round 3: resolved 2
  - T12 (non-blocking): AC-10's commands question and the `state mark` hand-off have no proof guard; the proof passes with a single `prism onboard` mention and no commands question, because `commands` already appears in the current body. Add `grep -q 'onboard state mark' $f` and a phrase the task text commits to for the question, such as `check-mode`.
  - T1, T2 (non-blocking): AC-2, AC-3, and AC-5's identical-bytes and non-string-slot cases carry no title guard, so each proof passes once a test file exists, whatever it covers. Add a `grep -q '<title>'` per case, as T3 does.
  - T6 (non-blocking): the second conjunct, `grep -n 'prism init' ... | grep -q commands`, exits 0 on main because line 34 already holds both words, so only the count check can fail, and dropping the kept "onboarding writes that file after them" clause passes. Add a `grep -q 'writes that file after them'`.
  - T8, T17 (non-blocking): aggregate proofs, left unrun; the Decision keeps them for AC-13.
  - plan (non-blocking): `docs/adopt-prism.md`'s `init` and `detect` sections stay silent about `commands` until T15 in part 2; no false text, so it does not block part 1.

## Decisions

- **The two-part stack cut stands.** Part 1 (T1-T8) ships commands, and part 2 (T9-T17) ships the Atlas consumer path. `prism-architect` approved the cut at the intent stage on 2026-12-01: the change passes 10 files once generated copies count, part 1 is useful alone because verify works after `init`, and part 2 depends on part 1's writer. Each part's PR body lists this cut so Hunter can veto it. One PR was rejected because it mixes a lib change and a skill rewrite in one review.
  - → no promotion needed (the shape of this ticket's two PRs, and no lasting system behavior rides on it)
- **The intent's five OPEN entries take their default paths.** Hunter's session ruling on 2026-12-01 accepted every spec default: map `next` and `sveltekit` and add the other detector names to both enums; fill slots from the fixed script-name lists; pick the package manager by lockfile, `pnpm` first; `init` writes commands without a prompt; and non-JavaScript stacks get no proposal for 1.0, with Atlas asking and doctor's warning covering an empty block. Proposals for `pyproject.toml`, `Makefile`, `go.mod`, and `Cargo.toml` go to a follow-up issue.
  - → no promotion needed (the script-name lists and lockfile order live in `scripts/ai-skills/lib/propose-commands.ts`; non-JavaScript proposals are issue #607 and the backfill of older configs is #608)
- **rule-generation.md's false commands sentence is fixed in part 1.** Hunter's session ruling on 2026-12-01 moved the "Neither `writeOnboardingConfig` nor `prism init` writes `commands`" fix into part 1, so a merged part 1 leaves no false text once `init` writes commands. `.prism/architect/_toolkit/rule-generation.md` and its three platform copies therefore belong to a part-1 task and a part-2 task (T6 and T13, T8 and T17), and each part-2 task depends on its part-1 one. Leaving the fix in part 2 was rejected because part 1 would ship a doc that contradicts its own `init`.
  - → no promotion needed (a placement ruling for one fix, and the corrected text now lives in `.prism/architect/_toolkit/rule-generation.md`)
- **config.schema.json's false commands description is fixed in part 1.** Hunter's session ruling on 2026-12-01 folded the "Atlas populates this map ... as `{{commands.*}}` tokens" description into T2, since that file is already edited there and the false claim is REQ-6's defect. The new text names `prism init` as the proposer and no Atlas step, because Atlas asks for commands only after part 2.
  - → no promotion needed (a placement ruling for one fix, and the corrected description shipped in `.ai-skills/config.schema.json` with part 1)
- **Part-1 text claims only what part 1 ships.** Applying the same no-false-text rule, T5 rewrites both verification-commands files without the "confirmed by Atlas" half of AC-8's sentence, and T16 adds it in part 2 once the skill asks for commands. So both files and their copies belong to a part-1 task and a part-2 task, as with rule-generation.md. Writing the whole sentence in part 1 was rejected because it would be false until part 2 merges. Hunter can veto this split in the PR body. `docs/adopt-prism.md` was first left wholly in part 2 (T15); the Decision "docs/adopt-prism.md gets its part-1 fixes in part 1" supersedes that for its `detect` and `doctor` text.
  - → no promotion needed (a placement ruling across the stack's two parts, and the finished text lives in both verification-commands files)
- **docs/adopt-prism.md gets its part-1 fixes in part 1.** The session ruled on part 1 review round 1 (2026-12-01) that two lines go false once part 1 merges: the `prism detect` section says the output has two keys, `stack` and `docLayout`, but it now prints `commands` too, and the doctor check list lacks the new commands warning. A `T3 fix` commit corrects the detect text and a `T4 fix` commit adds the warning to the check list, though neither task lists the file, and T15 keeps the `prism onboard` content and the rest of the `commands` coverage. Leaving both to part 2 was rejected because part 1 would ship a user doc that contradicts its own `detect` and `doctor`.
  - → no promotion needed (a placement ruling for two lines of one user doc, now corrected in `docs/adopt-prism.md`)
- **Three files that point at verification-commands.md for commands join T16.** The session ruled on part 1 review round 1 (2026-12-01) that `.ai-skills/skills/prism-implement/shared.md`, `.prism/review/regressions.md`, and `.prism/rules/code-standards.md` send readers to `.prism/rules/verification-commands.md` for the commands, which live in `.ai-skills/config.json#commands` and which that file now only describes. T16 repoints each, and T17 regenerates their host and seed copies, because the plan's build task owns every generated copy. None of the three paths, nor their copies, was in the spec's Affected systems at first; `prism-spec` added them in 587233ba, so `auto-approve.mjs --check` passes again. Leaving them was rejected because a skill, a review pass, and a path-loaded rule would keep pointing at a file that no longer holds the commands.
  - → no promotion needed (a scope addition that T16 carried out, and the three files now point at `.ai-skills/config.json#commands`)
- **Two defects found while specifying stay out of scope.** Doctor's duplicate missing-config line is issue #620, and the stale framework names in `stack-detection.md` are issue #619, per Hunter's session ruling on 2026-12-01. Neither changes what this ticket's criteria grade.
  - → no promotion needed (tracked as issues #619 and #620, both open, and neither changes what this ticket grades)
- **A `lint` or `format` script that writes files is never proposed.** The spec's requirement 4 skips only a `lint` body containing `--fix`, but `prettier --write .` or `biome check --write .` as `lint` would let the push gate rewrite files, which the intent's Proposed outcome rules out for the same reason. T1 skips a `lint` or `format` body containing `--fix` or `--write`. A ` -w` match was rejected because `tsc -w` and other tools use it for watch mode, not writes. `spec.md` keeps its narrower wording, since the plan stage never edits the spec, and this entry is the record of the wider skip list.
  - → no promotion needed (the skip rule lives in `WRITES_FILES` and `isUnusable` in `scripts/ai-skills/lib/propose-commands.ts`; issue #621 tracks the writers it misses, such as `--apply` and an indirect `lint:fix`)
- **A write that carries `commands` replaces the whole block.** Round 1 noted that an answers file with three slots would drop a hand-added `e2e`. T12's skill carries every on-disk slot into the answers file instead of the writer merging per slot, because a per-slot merge would leave no way to remove a slot.
  - → promoted to `.ai-skills/skills/prism-onboard/shared.md`
- **Build tasks keep the full-check proof.** T8 and T17 run `pnpm prism:build && pnpm prism:check`, because the build task's job is the regenerated copies and AC-13's evidence is the full check; a narrower proof would leave AC-13 to the verify stage alone.
  - → no promotion needed (a proof choice for this plan's two build tasks)
- **pack-adopt-doctor.test.ts stays unedited.** The spec lists it in Affected systems, but it asserts only `healthy`, which the new doctor warning leaves true, and T11's new pack test carries the commands path.
  - → no promotion needed (a choice about which test files this ticket edits)
- **The init stack-name bug's failing test lands with its fix.** REQ-4 is one requirement of a feature ticket, so T2 and T3 write AC-6's test first and carry `proof fails on main: yes` rather than a separate failing-test task. A separate task was rejected because it would put `init.test.ts` and `onboarding-config.test.ts` in two more tasks for a test the next task makes pass.
  - → no promotion needed (a choice about how this ticket's tasks are cut)
- **The toolkit-context prefix carries `--consumer .`, ruled by the session on T12 (2026-12-01).** The spec gives the toolkit prefix as `pnpm exec tsx scripts/ai-skills/cli.ts <cmd>`. Run from inside a PRISM checkout without a flag, `resolveConsumerRoot` (`lib/consumer-root.ts`) targets the repo that encloses the checkout or refuses, so the bare form would not reach the checkout itself. `onboard.ts` and `detect.ts` both accept `--consumer`, so the skill passes `--consumer .`. This follows from the approved outcome that Atlas finishes in both install contexts. Listed in the PR body for Hunter's veto.
  - → promoted to `.prism/architect/onboarding.md`
- **docs/getting-started.md gets the new onboarding order, ruled by the session on part-2 review round 1 (2026-12-01).** Line 47 lists rule generation before the config write and never mentions confirming commands, which this ticket changed. It sits outside every task's files and the spec's Affected systems. It is a user doc, so no scope lint covers it, and leaving it would ship a false first-contact doc. The fix rides a review-fix commit as an unlisted file. Listed in the PR body for Hunter's veto.
  - → no promotion needed (a placement ruling for one user-doc fix, now in `docs/getting-started.md`)
- **docs/personas.md gets Atlas's new order, ruled by the session on part-2 review round 2 (2026-12-01).** Line 209 listed Atlas's activities in the old order (rules before the config write). It is a user doc outside every task's files and the spec's Affected systems, fixed in a review-fix commit as an unlisted file, on the same reasoning as the getting-started.md entry. Listed in the PR body for Hunter's veto.
  - → no promotion needed (a placement ruling for one user-doc fix, now in `docs/personas.md`)
- **OPEN — TBD, needs Hunter input.** AC-11's Given no longer matches its test. The F5 fix removed the fixture's `test` script so the config-write order is observable, and `commands.test` now comes from the answers file. **Default path (used until resolved):** propose the adjustment "Given a fresh consumer repo whose package.json depends on next, with commands.test confirmed at the commands question", and leave the approved AC-11 text unchanged until Hunter accepts. AC-1 already covers init proposing from the script.
  - → no promotion needed (still OPEN, waiting on Hunter's ruling on the AC-11 adjustment, so the entry stays as written to keep the question visible)

## Verification

verdict: done
base: 6b94e702
head: 07f62de7

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.TwAM2rjqJ6/typecheck.log |
| test | pass | /tmp/tmp.TwAM2rjqJ6/test.log |
| lint | pass | /tmp/tmp.TwAM2rjqJ6/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.TwAM2rjqJ6/build.log |
| spec | pass | /tmp/tmp.TwAM2rjqJ6/spec.log |

### Failures

- none

## Review

- review round 1 at 560570f6 (part 1 of 2): clean
- review round 2 at b6910eed (part 1 of 2): clean
- review round 1 at df0a43f3 (part 2 of 2): 0 critical, 3 major, 5 minor, 2 nit
- review round 2 at 781816ca (part 2 of 2): 0 critical, 1 major, 3 minor, 3 nit

## PR Readiness

Retro: .prism/retros/per-pr/prism-490.md
