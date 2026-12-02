---
title: Populate commands and let Atlas finish in a consumer repo
ticket: PRISM-490
stage: spec
status: draft
---

## Requirements

1. A new function, `proposeCommands(repoRoot)`, reads `<repoRoot>/package.json` and the lockfiles beside it and returns a partial map of `typecheck`, `test`, `lint`, `format`, and `build` to `<pm> run <script>` strings. It returns an empty map when `package.json` is missing, doesn't parse, or has no `scripts` object. (REQ-1, AC-1)
2. The package manager is `pnpm` when `pnpm-lock.yaml` exists, else `yarn` for `yarn.lock`, else `bun` for `bun.lockb` or `bun.lock`, else `npm`, checked in that order. (REQ-1, AC-1)
3. Each slot fills from the first of its names whose script is a non-empty string: `typecheck` from `typecheck`, `type-check`, or `check-types`; `test` from `test`; `lint` from `lint`; `format` from `format:check`, `format-check`, or `prettier:check`; `build` from `build`. A plain `format` script never fills `format`. (REQ-1, AC-1, AC-2)
4. A `test` script whose body contains `no test specified` is not proposed, and a `lint` script whose body contains `--fix` is not proposed. Neither falls through to another name. (REQ-1, AC-2)
5. Every proposed value is built from the fixed name list, never from a key read out of the file, so each value matches `^(npm|pnpm|yarn|bun) run [a-z:-]+$`. (REQ-1, AC-3)
6. `runInit` passes the proposal to the config writer, so `.ai-skills/config.json` holds `commands` with every proposed slot, and holds no `commands` key when the proposal is empty. `runInit` returns the written commands beside the path. (REQ-1, AC-1)
7. `runInitCli` prints one line per written command naming its slot and value, or one line saying none was proposed and that `commands` in `.ai-skills/config.json` is where to set them. Interactive and non-interactive runs both write without a prompt. (REQ-1)
8. `runDetect`'s report carries `commands`, the `proposeCommands` result for the same root, as an empty object when nothing is proposed. (REQ-2, AC-4)
9. `PrismOnDiskConfig` has an optional `commands: Record<string, string>`, and `"commands"` sits in `ORDERED_TOP_LEVEL_KEYS` between `"techStack"` and `"rules"`. The writer renders its keys as `typecheck`, `test`, `lint`, `format`, `build`, then any other key in sorted order, so two writes of one input give identical bytes. (REQ-3, AC-5)
10. `OnboardingConfig` has an optional `commands`, and `toOnDiskConfig` copies it when present. When the input has none and the file on disk holds a `commands` object, the write keeps that object. (REQ-3, AC-5)
11. `validateOnDiskConfig` throws `OnboardingConfigValidationError` whose field names `commands` when `commands` is not a plain object or any of its values is not a string. Empty strings stay valid. The check runs on the merged config, kept block included, before the write. (REQ-3, AC-5)
12. `toOnDiskConfig` maps detector names to schema values: `next` to `nextjs` and `sveltekit` to `svelte`. Every other detector name passes through unchanged, and the result is still deduplicated and sorted. (REQ-4, AC-6)
13. The `techStack` enum in `.ai-skills/config.schema.json` and `TECH_STACK_ENUM` in `onboarding-config.ts` gain the same names, so they stay identical: `elixir`, `express`, `fastify`, `nestjs`, `laravel`, `symfony`, `django`, `flask`, `fastapi`, `actix-web`, `axum`, `rocket`, `warp`, `rails`, `sinatra`, `phoenix`, and `spring`. No existing value is removed. (REQ-4, AC-6)
14. Every name the detector can emit, other than `unknown`, passes `toOnDiskConfig` then `validateOnDiskConfig` without a throw, and `runInit` on a repo depending on `next` and `react` writes `nextjs` and `react` in `techStack`. (REQ-4, AC-6)
15. `runDoctor` adds a `warning` finding with check `config` when `.ai-skills/config.json` parses as an object and no key of its `commands` holds a non-empty trimmed string. The message names `commands` and says the verify stage will check nothing. It adds none when the config is absent or doesn't parse, and none when the push-gate warning (`hooks.pushVerification is on but commands.lint and commands.format are both unset`) is already in the findings. `healthy` stays true, and `formatDoctorReport` no longer prints "No issues found." for that report. (REQ-5, AC-7)
16. `templates/install/.prism/rules/verification-commands.md` and `.prism/rules/verification-commands.md` both say commands live in `.ai-skills/config.json#commands`, proposed by `prism init` and confirmed by Atlas. Neither says Winston or Atlas writes or regenerates the rule file, neither calls `{{commands.*}}` a substituted token, the stub doesn't tell teams to edit the file, and no step or example in the stub's format or lint slot rewrites files. The pointers that send a reader to `verification-commands.md` for the commands, in `.ai-skills/skills/prism-implement/shared.md`, `.prism/review/regressions.md`, and `.prism/rules/code-standards.md`, name `.ai-skills/config.json#commands` instead. (REQ-6, AC-8)
17. A `prism onboard` subcommand dispatched from `cli.ts` and listed in its `USAGE` runs `write-config --answers <file>`, `generate-rules --answers <file> [--force]`, `state`, and `state mark <step>...` against the root `resolveConsumerRoot` resolves, in a repo with no `scripts/ai-skills/`. (REQ-7, AC-9, AC-11)
18. `onboard generate-rules` takes the stack from the answers file and never runs detection. It runs each `RULE_GENERATORS` entry in its own try/catch, reports a throwing generator as a skipped entry carrying the error, keeps running the rest, and exits 1 after printing when any generator threw. (REQ-7, AC-9)
19. `onboard state mark <step>` creates the state with `initialState` when none exists, marks each named step complete, and saves. `onboard state` prints the state and its next incomplete step. An unknown step name exits 1 listing the known steps. (REQ-7, AC-9)
20. The `prism-onboard` skill names `prism detect` and `prism onboard` for every step that today calls a TypeScript function, asks the person to confirm or correct each commands slot, and writes the config before generating rules. It names none of `runRuleGenerators`, `writeOnboardingConfig`, `markStepComplete`, `saveState`, `loadState`, or `initialState`. (REQ-7, AC-10)
21. A packed tarball run through `init`, `adopt`, `onboard write-config`, `onboard generate-rules`, and `onboard state mark` on a repo depending on `next`, with `commands.test` confirmed at the commands question, ends with no doctor error, `commands.test` in the config, `.prism/review/stack/correctness.md` on disk, and the marked step complete. (REQ-1, REQ-4, REQ-7, AC-11)
22. `rule-generation.md`, `onboarding.md`, `consumer-sync-flow.md`, and `install-layout.md` under `.prism/architect/_toolkit/`, `.prism/architect/onboarding.md`, and `docs/adopt-prism.md` describe the commands proposal, the write-before-generate order, and `prism onboard`. The sentence saying neither writer sets `commands` is gone, install-layout's list of consumer commands names `onboard`, and `docs/adopt-prism.md` mentions `commands.`. (REQ-8, AC-12)
23. `pnpm prism:check` exits 0, with the generated skill copies current and `prism-onboard` at or under 120 loaded lines. (REQ-9, AC-13)

## Design

### Part 1: commands

**Proposal.** `scripts/ai-skills/lib/propose-commands.ts` exports `proposeCommands(repoRoot): Promise<ProposedCommands>`, where `ProposedCommands` is `Partial<Record<"typecheck" | "test" | "lint" | "format" | "build", string>>`. The slot table is a constant of literal name lists, and the function only ever writes a literal from that table into a value, which is what keeps a script named `lint; touch pwned` out of every command (intent's Security surface). It reads with `fs` only and adds no dependency. The `format` and `lint` rules exist because the push gate runs both and must never rewrite files (`hook-runtime.md`, Git gates).

**`init` and `detect`.** `runInit` calls `proposeCommands(consumerRepoRoot)` beside `detectStack` and sets `config.commands` only when the map has a key. Its return type widens to `WriteOnboardingConfigResult & { commands: ProposedCommands }`, which `runInitCli` reads to print. `DetectReport` gains `commands: ProposedCommands`, computed in the same `Promise.all`.

**Config writer.** `writeOnboardingConfig` reads the existing file once into a parsed object, then takes both the unknown fields and the existing `commands` from it. When `onDisk.commands` is undefined and the parsed `commands` is a plain object, it copies that object in. Validation runs on the merged shape before the tmp-file write, so a write still never touches disk on a validation failure. Moving `commands` into `ORDERED_TOP_LEVEL_KEYS` takes it off the keep-unknown path, and the keep-on-absent rule is what stops a reconfigure, or Atlas's `write-config` with no commands answer, from deleting it. A config whose existing block holds a non-string value now fails every write, naming the slot, so the person fixes it once.

**Stack names.** A constant map in `onboarding-config.ts`, `{ next: "nextjs", sveltekit: "svelte" }`, is applied as `toOnDiskConfig` collects names. Only the writer maps. `OnboardingConfig.techStack` keeps detector names, because the framework-guidelines generator keys on them (`next-guidelines.md` comes from `next`). The detector emits `sveltekit` for `@sveltejs/kit` and `nestjs` for `@nestjs/core` (`JS_FRAMEWORK_MAP` in `lib/stack-detect.ts`). The detector's full output is the languages `typescript`, `javascript`, `php`, `python`, `go`, `rust`, `ruby`, `elixir`, `java`, and `unknown`, and the frameworks `react`, `next`, `vue`, `nuxt`, `svelte`, `sveltekit`, `express`, `fastify`, `nestjs`, `wordpress`, `laravel`, `symfony`, `django`, `flask`, `fastapi`, `actix-web`, `axum`, `rocket`, `warp`, `rails`, `sinatra`, `phoenix`, and `spring`. Requirement 13's added names are that list minus what the schema already holds and the two mapped names. `adopt`, `update`, and `doctor` validate against the schema file itself (`lib/config-schema-validate.ts` reads its `enum`), so both enums change together. `docs/parameterization.md` lists the enum's values under Tech-stack flags, so that list gains the same names in this part.

**Doctor.** The push-gate warning text moves into a module constant that `describeGitGates` uses, and the new check compares against it, so the skip can't drift from the message. The new finding reuses check id `config`, so the exported `DoctorFinding` union doesn't widen (architect verdict in the intent). It runs after `checkGitHooks` in `runDoctor`, reading the config through `readConsumerConfigSafely`.

**Verification-commands files.** The stub is a `curated` seed twin and `rules/**` is PRISM-owned in a consumer, so `prism update` replaces it (`install-layout.md`, Curated seed twins and Ownership sections). It becomes a description of the five `commands` slots with check-mode examples per stack, pointing the team at `.ai-skills/config.json`, and its verification order calls the format step a check that changes nothing. The canonical copy keeps PRISM's own command table, renames the token column to the config key (`commands.typecheck`), and replaces the Atlas-regenerates sentence and the Format section's Atlas sentence with the `init`-proposes, Atlas-confirms path. Token substitution only rewrites `${UPPER}` names (`token-substitution.md`), so `{{commands.*}}` was never a token. Both files' Git gates sections name `commands.lint` and `commands.format` without braces. `pnpm prism:build` rewrites the `.claude/`, `.codex/`, and `.cursor/` copies of the canonical.

### Part 2: Atlas in a consumer repo

**Subcommand.** `scripts/ai-skills/onboard.ts` exports `runOnboard` functions per action that take a resolved root and return a result object, as `runDetect` does, and `runOnboardCli(argv)` that parses argv and prints JSON. It ends with `isDirectCliEntry("onboard")`, because an `import.meta.url` guard runs every bundled `main()` on any `prism` call (`npm-packaging.md`, Bundle-safe entry detection). `cli.ts` adds `case "onboard"`, passing `process.argv.slice(3)`, and a `USAGE` line. Importing `lib/onboarding-state.ts` puts it in the bundle. No file needs adding to `package.json` `files` or `RUNTIME_READ_PATHS`, because the subcommand reads nothing packaged at run time.

**Answers file.** One JSON object, read by `write-config` and `generate-rules`:

```json
{
	"project": "Acme",
	"ticketPrefix": "ACME",
	"githubOwner": "acme",
	"githubRepo": "app",
	"linearTeam": "",
	"productDomain": "One or two sentences.",
	"existingStandards": [],
	"techStack": { "languages": [], "frameworks": [] },
	"documentation": { "location": "docs/", "audience": "developer-user", "keepsDevDocs": false, "format": "flat-markdown-guides" },
	"commands": { "test": "pnpm run test" },
	"org": "Acme",
	"defaultBranch": "main",
	"slackChannel": "",
	"linearWorkspace": ""
}
```

The first eight keys are `OnboardingConfig`, with `techStack` in the shape `prism detect` prints under `stack`. `documentation` and `commands` are optional. The last four are `WriteOnboardingConfigOptions`, optional, and the skill seeds them from the existing config, because leaving `org` or `defaultBranch` out resets them to `project` and `main`. `onboard` checks the required keys' types and the `techStack` arrays, and exits 1 naming the first bad field. Everything else is checked by the writer's validator, the same one every config write runs.

**Actions.**

- `write-config` calls `writeOnboardingConfig` and prints `{ "path": ... }`.
- `generate-rules` loops over `RULE_GENERATORS` itself, because `runRuleGenerators` lets one throw stop the rest and a consumer can't call the entries one at a time. `runRuleGenerators` stays as it is for its other callers. It prints `{ "entries": [{ "generator", "path", "written", "reason" }] }`, where a throwing generator gets one entry with `path: null`, `written: false`, and `reason: "error: <message>"`. The exported run function takes an optional generator list, defaulting to `RULE_GENERATORS`, which is the seam AC-9's throwing stub uses. `--force` passes through as `{ force: true }`. The skip reason stays the generators' own string (`rule-generation.md`, Skip-if-exists posture).
- `state` prints `{ "state": <OnboardingState or null>, "next": <step or null> }` from `loadState` and `nextIncompleteStep`.
- `state mark <step>...` loads the state, or builds one with `initialState(mode)` when none exists, with `mode` from `--mode`, defaulting to `first-install`. It applies `markStepComplete` per step and calls `saveState`. An existing state keeps its mode.

Writes land only under the resolved root: `.ai-skills/`, `.ai-skills/registry/`, `.prism/rules/`, and `.prism/review/stack/` (intent's Security surface).

**Skill.** `.ai-skills/skills/prism-onboard/shared.md` keeps its layout and voice (`writing-a-skill.md`). Changes:

- The install-context table shrinks to the invocation prefix (`npx @huntermcgrew/prism` in a consumer, `pnpm exec tsx scripts/ai-skills/cli.ts` in the toolkit), plus the two steps that differ by nature: regenerate (`prism update` or `pnpm prism:build`) and seed-and-sync. Detect, write-config, generate-rules, and state use the same subcommands in both contexts.
- Resume reads `prism onboard state` and its `next` field, and each answered question ends with `prism onboard state mark <step>`, whose step names `state` prints.
- A commands question after documentation shows `prism detect`'s `commands` and any block already in the config, and asks the person to confirm or correct each slot. `format` has to be a check-mode command and `lint` must not fix, because the push gate runs both. Retro evidence then pre-fills `testCommand` from the confirmed `commands.test`. The commands and retro-evidence sets both ride the `documentation-setup` step, as retro evidence does today.
- Confirm, generate, write becomes confirm, then write the answers file beside the state file and run `onboard write-config`, then hand-merge `retroEvidence` and `gitHooks`, then `onboard generate-rules`, then the acceptance-criteria offer, regenerate, and architect routes. The config reaching disk first is what lets `review-stack` see `commands` (architect verdict in the intent). The try/catch fallback paragraph goes, since the subcommand does that now.
- The six function names leave the body. The skill stays within the 120 loaded lines `skill-loaded-lines.ts` measures.

**Docs.** Each edit is checked against the source it describes (`.prism/rules/architect-doc-verification.md`).

- `rule-generation.md`: the commands paragraph says `prism init` proposes `commands` from `package.json` scripts, onboarding writes the config before the generators, and `prism onboard generate-rules` runs each generator in its own try/catch.
- `_toolkit/onboarding.md`: the Workflow order writes the config before rule generation and names the subcommands.
- `.prism/architect/onboarding.md`: the init-bootstrapped step set and seeding rule list `commands` as an `init`-written field shown for confirmation, the step order changes, the install-context paragraph names the shared subcommands, and `saveState` and `runRuleGenerators` mentions become the subcommands.
- `consumer-sync-flow.md`, canonical and its `curated` twin under `templates/install/`: the `init` item says it proposes and prints commands, and the Atlas item says it runs through `prism detect` and `prism onboard`. `prism onboard` is a consumer command, so the twin carries the same sentences (`install-layout.md`, Curated seed twins: canonical first, then twin).
- `install-layout.md`: the Test 2 command list adds `onboard`. Its twin has no such list and is unchanged.
- `docs/adopt-prism.md`: the `init` section names the commands it proposes, the Atlas paragraph names `prism onboard`, and a `prism onboard` section sits beside `prism detect`.
- `pnpm prism:build` rewrites the platform copies of each architect doc and of the skill.

**Overlap with PRISM-606.** PRISM-606 changes the sentence in both `consumer-sync-flow.md` copies that says adopt writes `AGENTS.md` last, and the `.gitignore` sentence in the twin `install-layout.md`. This ticket edits the First-contact list items in both `consumer-sync-flow.md` copies and the Test 2 list in canonical `install-layout.md`, and leaves the twin `install-layout.md` alone. The shared files are `.prism/architect/_toolkit/consumer-sync-flow.md`, its `templates/install/` twin, and their `.claude/`, `.codex/`, and `.cursor/` copies, in different paragraphs, so whichever merges second takes a clean merge.

### Stack and tests

Part 1 holds requirements 1 to 16 and `docs/parameterization.md`. Part 2 holds 17 to 22 and depends on part 1's writer. No file is on a stop path: `package.json` is unchanged, and the default contract list is empty (`plan-chain-scripts.md`, Stop paths).

New tests: `scripts/ai-skills/propose-commands.test.ts` for requirements 1 to 5, `scripts/ai-skills/onboard.test.ts` for 17 to 19, and `scripts/ai-skills/pack-onboard.test.ts` for 21, which reuses the `npm pack` and `buildBundle` setup of `pack-adopt-doctor.test.ts`. Existing tests that pin changed output (`init.test.ts`, `doctor.test.ts`'s "No issues found." line, `onboarding-config.test.ts`, `pack-adopt-doctor.test.ts`, `cli.test.ts`, `cli-bundle.test.ts`, `detect.test.ts`) gain cases. A removed or edited line in any of them needs a task carrying `behavior change:`, because the commit gate denies it otherwise. `atlas-dogfood.test.ts` gains a case that writes the config before generating rules.

## Affected systems

```text
scripts/ai-skills/lib/propose-commands.ts
scripts/ai-skills/propose-commands.test.ts
scripts/ai-skills/init.ts
scripts/ai-skills/init.test.ts
scripts/ai-skills/detect.ts
scripts/ai-skills/detect.test.ts
scripts/ai-skills/lib/onboarding-config.ts
scripts/ai-skills/lib/onboarding-types.ts
scripts/ai-skills/onboarding-config.test.ts
.ai-skills/config.schema.json
scripts/ai-skills/doctor.ts
scripts/ai-skills/doctor.test.ts
scripts/ai-skills/pack-adopt-doctor.test.ts
.prism/rules/verification-commands.md
.claude/rules/verification-commands.md
.codex/rules/verification-commands.md
.cursor/rules/verification-commands.mdc
templates/install/.prism/rules/verification-commands.md
.ai-skills/skills/prism-implement/shared.md
.claude/skills/prism-implement/SKILL.md
.cursor/skills/prism-implement/SKILL.md
.claude/agents/prism-implement.md
.codex/agents/prism-implement.toml
.prism/review/regressions.md
.claude/review/regressions.md
.codex/review/regressions.md
.cursor/review/regressions.md
templates/install/.prism/review/regressions.md
.prism/rules/code-standards.md
.claude/rules/code-standards.md
.codex/rules/code-standards.md
.cursor/rules/code-standards.mdc
templates/install/.prism/rules/code-standards.md
docs/parameterization.md
scripts/ai-skills/onboard.ts
scripts/ai-skills/onboard.test.ts
scripts/ai-skills/cli.ts
scripts/ai-skills/cli.test.ts
scripts/ai-skills/cli-bundle.test.ts
scripts/ai-skills/pack-onboard.test.ts
scripts/ai-skills/atlas-dogfood.test.ts
.ai-skills/skills/prism-onboard/shared.md
.claude/skills/prism-onboard/SKILL.md
.cursor/skills/prism-onboard/SKILL.md
.claude/agents/prism-onboard.md
.codex/agents/prism-onboard.toml
.prism/architect/_toolkit/rule-generation.md
.claude/architect/_toolkit/rule-generation.md
.codex/architect/_toolkit/rule-generation.md
.cursor/architect/_toolkit/rule-generation.md
.prism/architect/_toolkit/onboarding.md
.claude/architect/_toolkit/onboarding.md
.codex/architect/_toolkit/onboarding.md
.cursor/architect/_toolkit/onboarding.md
.prism/architect/onboarding.md
.claude/architect/onboarding.md
.codex/architect/onboarding.md
.cursor/architect/onboarding.md
.prism/architect/_toolkit/consumer-sync-flow.md
.claude/architect/_toolkit/consumer-sync-flow.md
.codex/architect/_toolkit/consumer-sync-flow.md
.cursor/architect/_toolkit/consumer-sync-flow.md
templates/install/.prism/architect/_toolkit/consumer-sync-flow.md
.prism/architect/_toolkit/install-layout.md
.claude/architect/_toolkit/install-layout.md
.codex/architect/_toolkit/install-layout.md
.cursor/architect/_toolkit/install-layout.md
docs/adopt-prism.md
```
