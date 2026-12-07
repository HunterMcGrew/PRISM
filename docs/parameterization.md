---
title: "Parameterization"
description: "How team-specific values in .ai-skills/config.json flow into the installed skills, rules, and templates, with the full config field reference."
category: "getting-started"
audience: "developer-user"
last_updated: "2026-12-07"
---

# Parameterization

How team-specific values flow through PRISM into the consumer's installed skills, rules, and templates.

## Two layers: tokens and runtime config

PRISM uses both:

- **Generation-time tokens** — `${TICKET_PREFIX}`, `${ORG}`, `${PROJECT}`, etc. appear in canonical sources (`.ai-skills/skills/<id>/shared.md`, `templates/install/AGENTS.md.tmpl`, etc.) and are substituted to literal values when the platform copies are written (ADR-0030). The consumer's canonical `.prism/` tree keeps the token literals; the platform directories (`.claude/`, `.codex/`, `.cursor/`) have substituted values.
- **Runtime config (`.ai-skills/config.json`)** — the consumer's repo carries this file with their team's values. Skills branch on `techStack` flags at chat time when behavior depends on the stack. The config is also the source of truth that drives token substitution.

Single source of truth: `.ai-skills/config.json`. Tokens are derived from it.

## Config schema

Lives at [`.ai-skills/config.schema.json`](../.ai-skills/config.schema.json) as JSON Schema. Atlas writes this during onboarding (Phase 2). Manual edits work too.

```json
{
  "org": "Acme",
  "project": "KTC",
  "ticketPrefix": "KTC",
  "ticketSystem": {
    "kind": "linear",
    "workspace": "acme",
    "projectId": "abc-def-123",
    "teamKey": "KTC"
  },
  "github": { "owner": "acme", "repo": "ktc-frontend" },
  "defaultBranch": "main",
  "techStack": ["nextjs", "react", "typescript", "tailwind"],
  "hosts": ["claude"],
  "rules": {
    "universal": "all"
  },
  "slackChannel": "#ktc-dev"
}
```

### Field reference

| Field | Type | Required | What it controls |
|---|---|---|---|
| `org` | string | yes | Display org name. Substituted as `${ORG}`. Used in PR descriptions, changelogs, references in personas' shared.md. |
| `project` | string | yes | Project display name. Substituted as `${PROJECT}`. Also derives `${PROJECT_LOWERCASE}` (lowercase form, used in file names such as QA checklist names). |
| `ticketPrefix` | string | yes | Ticket ID prefix (uppercase, no separator). Substituted as `${TICKET_PREFIX}`. Also derives `${TICKET_PREFIX_LOWERCASE}`. Pattern: `^[A-Z][A-Z0-9]+$`. |
| `ticketSystem.kind` | enum | yes | `"linear"` or `"github-issues"`. Drives `${TICKET_TRACKER}`; the Linear-specific fields below apply only when `kind` is `linear`. The object shape is the abstraction lever for future providers (e.g. Jira). |
| `ticketSystem.workspace` | string | linear | Linear workspace slug (the part before `.linear.app`). Substituted as `${LINEAR_WORKSPACE}`. |
| `ticketSystem.projectId` | string | optional | Linear project UUID, if scoped to a single project. |
| `ticketSystem.teamKey` | string | yes | Linear team key. Often matches `ticketPrefix`. Substituted as `${LINEAR_TEAM_KEY}`. |
| `github.owner` | string | yes | GitHub org/user. Substituted as `${GITHUB_OWNER}`. Used by `review/post.mjs` (inline review comments), Sage (changelog), Reese (QA), Lilac (standup). |
| `github.repo` | string | yes | GitHub repo name. Substituted as `${GITHUB_REPO}`. |
| `defaultBranch` | string | optional | Default branch name. Substituted as `${DEFAULT_BRANCH}`. Defaults to `main`. |
| `techStack` | string[] | optional | Validated against an enum (see schema). Drives onboarding's per-codebase rule generation — e.g. when `typescript` is present, Atlas generates a `code-standards-ts.md` for the team based on patterns in their actual code. |
| `hosts` | string[] | optional | Which AI coding hosts this repo runs — `claude`, `codex`, `cursor`. Absent means all of them, so an existing install needs no change. Gates every host-specific delivery — the hook registrations and git hook shims, the persona skill roster and agent definitions, and the platform content copies (rules, architect docs, templates) — writing them only for the hosts you list, and taking a dropped host's output back out on the next `prism update`. The hook runtime files under `.claude/hooks/` are the exception: they reach every install, because the skills name them and a Cursor user runs them from a terminal. |
| `commands.*` | string | optional | `prism init` proposes the slots from the repo's `package.json` scripts. The shell commands the verify stage runs from the repo root, one check per key with a non-empty value: `typecheck`, `lint`, `test`, `build`, and `format` are the usual keys. Any extra key you add, such as `e2e`, becomes one more verify check, run the same way. `prism init`, `prism onboard write-config`, `prism adopt`, and every `prism update` add `patterns` as `node .claude/hooks/patterns/ratchet.mjs`, the [pattern ratchet](./pattern-ratchet.md)'s full scan, when it is absent, and keep a value you set, so `""` keeps it off. An empty or absent key is recorded as not configured. |
| `ci.requiredCheck` | string | optional | The name of the CI check the PR stage waits for, as `gh pr checks` prints it. When absent, the watcher waits until the head has a check and none is pending, so a check that registers after the others settle can be missed. Setting this closes that gap. |
| `hooks.commitCleanupPass` | boolean | optional | Holds the first `git commit` on each HEAD until `.prism/references/cleanup-pass.md` has been read this session; the retry goes through. `prism init` writes it as `true`, and onboarding, `prism adopt`, and `prism update` add it as `true` when it is absent. Set it to `false` to turn the gate off; no PRISM command overwrites a value that is there, and a deleted key comes back at the next update. The runtime reads an absent key as off. Runs only where a host registers the hook runtime. |
| `hooks.pushVerification` | boolean | optional | Runs `commands.lint` and `commands.format` before every `git push`; a non-zero exit denies the push with the output tail. An unset command is skipped; a timeout allows the push and says so. When PRISM's git hooks are installed, the gate skips `lint` when `gitHooks.prePush.command`, trimmed, equals `commands.lint` and skips `format` when `gitHooks.preCommit.command` equals `commands.format`, because the git hook already ran the same command. Written as `true` and turned off with `false`, the same way as `hooks.commitCleanupPass`. |
| `hooks.pushVerificationTimeoutMs` | integer | optional | Per-command budget for `pushVerification`, 120000 by default. Keep it below 300000, half the 600 s hook timeout Claude Code and Codex default to (checked 2026-12-01), because `commands.lint` and `commands.format` each get the full budget in turn, so the script, not the host, decides the outcome. |
| `gitHooks.preCommit.command` | string | optional | A formatter that reads one file's content on stdin and prints the formatted content on stdout. `{path}` is replaced by the file's repo-relative path, so the formatter can pick its parser and config. The pre-commit git hook runs it on the staged copy of each matching file and refuses the commit when the output differs or the formatter cannot parse the file. `prism init`, onboarding, `prism adopt`, and `prism update` write the entry from the formatter the repo declares (Prettier or Biome in `package.json`) when it is absent, and a repo with none gets no entry. A hook with no `command` or no `globs` skips with a notice. Set `command` to `""` to turn the hook off, with no `globs` needed; deleting the entry doesn't work, because the next update writes it back. |
| `gitHooks.preCommit.globs` | string[] | optional | Git glob pathspecs naming the files to check. `**/` crosses directories, `*` does not, and braces are not expanded, so list each extension on its own entry. A glob that starts with `!` excludes the files it matches, and a list with nothing but excludes skips with a notice. A detected entry ends with excludes for the files PRISM writes: `!.claude/**`, `!.agents/**`, `!.cursor/**`, `!.codex/**`, `!.prism/**`, `!.ai-skills/**`, `!REVIEW.md`, and `!AGENTS.md`. |
| `gitHooks.preCommit.fix` | string | optional | The command the refusal message prints, with `{files}` replaced by the failing paths. |
| `gitHooks.prePush.command` | string | optional | Run once with `{files}` replaced by the pushed files that match `globs`, or with them appended when the token is absent. A non-zero exit refuses the push. Written from the linter the repo declares (ESLint or Biome in `package.json`, or Ruff) and turned off with `""`, the same way as `gitHooks.preCommit.command`. |
| `gitHooks.prePush.globs` | string[] | optional | Git glob pathspecs naming the files to lint. Same pathspec rules and excludes as `gitHooks.preCommit.globs`. |
| `stopPaths.dependency` | string[] | optional | Manifests and lockfiles where a plan always needs a person. When unset, a built-in list of common manifests and lockfiles applies (package.json, lockfiles, composer, pyproject, go.mod, Cargo, Gemfile). A list that is set replaces the default and does not add to it. Patterns use the manifest route syntax: `**` crosses directories, `*` stays within one segment, and a `**/` prefix does not match a file at the repo root, so list root files on their own. A `**/` between two segments also matches zero directories, so `api/**/schema.graphql` covers `api/schema.graphql`. Braces are not supported: a pattern with `{` is a config error, so list each alternative on its own. An unknown key under `stopPaths`, a non-string entry, or a list that is set but is not an array is a config error too. Matching ignores case, and a directory that holds a match also matches. |
| `stopPaths.contract` | string[] | optional | Shared-contract trees where a plan always needs a person. Defaults to empty. Same pattern rules as `stopPaths.dependency`. Every entry also joins the `riskPaths` set. |
| `riskPaths` | string[] | optional | Paths where a change gets stronger verify checks instead of a person's review. An unmarked task that lists a risk-path file has its new or changed test files enforced to catch, as if it were marked `proof fails on main: yes`, and a task marked `preserves behavior: yes` keeps `preserve`. On a plan with no tasks, a diff that changes one enforces every new or changed test file to catch, unless the plan carries the `preserves behavior: yes` line. `verify/catching.mjs` lists the risk-path files the diff adds, changes, renames, or deletes as `risk`, which never fails the check by itself, and while that list holds a file, verify records a `test` row that ran `commands.test`, or `n/a: blocked` when it is unset. The set is this list plus `stopPaths.contract`, and a file `testGlobs` matches never counts. When unset, the default covers `hooks/**`, `.githooks/**`, and `.husky/**`, and directories named `shared`, `common`, `utils`, or `util`, at the root and at any depth. The default's `hooks/**` patterns also match a React app's `src/hooks/`, through `**/hooks/**`, so new tests a task adds there are enforced to catch; mark a refactor's task `preserves behavior: yes` instead. A list that is set replaces the default, and `[]` turns it off. Same pattern rules and config errors as `stopPaths.dependency`, except that a directory above a pattern doesn't match. A match never sends a plan to a person. |
| `hookRuntimeDir` | string | optional | The repo-relative directory holding the hook runtime. Substituted as `${HOOK_RUNTIME_DIR}`. Defaults to `.claude/hooks`. Only a repo that runs the runtime from its source tree sets it, so a consumer never sets it. |
| `importAliases` | object | optional | Import specifier prefixes mapped to the repo-relative path prefix each stands for, as in `{ "@/": "src/" }`. The plan bundle check uses it to turn an aliased import into a dependency edge, and ignores a bare specifier that matches no key. |
| `secretPaths` | string[] | optional | Extra paths the secrets gate denies, beside its built-in patterns (`.env` files other than `.env.example`, `secrets/` folders, and `.pem` and `.key` files), which it always keeps. Patterns use the manifest route syntax and match the repo-relative path without regard to case, as in `["config/credentials/**"]`. A value that is not a list of strings keeps the built-ins alone and writes one stderr line. |
| `testGlobs` | string[] | optional | The test files the commit gate's weakened-test check reads. `plan/size.mjs` reads the same list, and a test file never counts toward a small ticket's product lines. A list that is set replaces the default, which covers common test names (`*.test.*`, `*.spec.*`, and files under `test/`, `tests/`, and `__tests__/`) at the repo root and at any depth. Braces are not supported, so list each alternative as its own pattern. An empty list matches no file, so it turns the check off, as an empty `stopPaths` list turns off the stop paths it replaces, and every test file counts as product lines toward a small ticket's limits. |
| `testFileCommand` | string | optional | The command `verify/catching.mjs` runs one test file through, in a shell, with the file's quoted path appended after one space, as in `node --import tsx --test`. It runs each new or changed test file on the base commit and at head, to show the test fails before the change and passes after it. It is its own key because `commands.test` runs the whole suite. Onboarding proposes it beside `commands.test`. Unset, or an empty string, no file runs: every `test` criterion records `weak`, or `fail` when its test fails at head, and the review grades it unmet, because a run at head alone can't show a test catches anything, and a verify run whose plan enforces a file (`proof fails on main: yes`, `preserves behavior: yes`, a task that lists a `riskPaths` file, or a plan with no tasks whose diff changes one) is `blocked`. A value that isn't a string is a config error. |
| `rules.universal` | enum | optional | `"all"` is the only value today. Universal rules always ship. |
| `rules.optIn` | string[] | optional | Names of opt-in rule files (without `.md`). Atlas proposes these based on `techStack` during onboarding; teams can edit. |
| `reviewIgnore` | string[] | optional | Paths the review never raises a finding on, which `review/record.mjs` and `review/post.mjs` both read through `review/ignore.mjs`. When unset, the default ignores PRISM's operational records, `REVIEW.md`, the hook runtime, and the PRISM-owned `.prism/` trees and their host copies, and keeps your own architect docs, ADRs, manifest, `.prism/custom/**`, and `.prism/review/stack/**` reviewable. A list that is set replaces the default and its keep list both, and an empty list reviews every path. Patterns use the manifest route syntax and case counts. A value that is not an array, a non-string entry, or a pattern holding `{` is an error. |
| `modelTiers` | object | optional | Optional model selection. Only `overrides.briar` is read, by the session's `prism-review` dispatch. See § Model overrides below. |
| `slackChannel` | string | optional | Optional Slack channel for Lilac standup posting. Substituted as `${SLACK_CHANNEL}`. |

## All tokens

| Token | Source | Example | Notes |
|---|---|---|---|
| `${ORG}` | `org` | `Acme` | |
| `${PROJECT}` | `project` | `KTC` | |
| `${PROJECT_LOWERCASE}` | derived from `project` | `ktc` | |
| `${TICKET_PREFIX}` | `ticketPrefix` | `KTC` | |
| `${TICKET_PREFIX_LOWERCASE}` | derived from `ticketPrefix` | `ktc` | |
| `${LINEAR_WORKSPACE}` | `ticketSystem.workspace` | `acme` | |
| `${LINEAR_TEAM_KEY}` | `ticketSystem.teamKey` | `KTC` | |
| `${TICKET_TRACKER}` | derived from `ticketSystem.kind` | `**Linear team:** KTC (prefix: KTC-####)` / `**Ticket tracker:** GitHub issues` | |
| `${GITHUB_OWNER}` | `github.owner` | `acme` | |
| `${GITHUB_OWNER_LOWERCASE}` | derived from `github.owner` | `acme` | |
| `${GITHUB_REPO}` | `github.repo` | `ktc-frontend` | |
| `${DEFAULT_BRANCH}` | `defaultBranch` | `main` | |
| `${HOOK_RUNTIME_DIR}` | `hookRuntimeDir` | `.claude/hooks` | Always present in the token map; defaults to `.claude/hooks` when `hookRuntimeDir` is absent from config. |
| `${SLACK_CHANNEL}` | `slackChannel` | `#ktc-dev` | Always present in the token map; defaults to `""` when `slackChannel` is absent from config. |

Tokens use `${UPPER_SNAKE_CASE}`. The substitution layer (implemented in Phase 1.5d, lives in `scripts/ai-skills/lib/tokens.ts`) reads `config.json`, derives lowercase forms, and replaces token literals at build time — canonical files on disk stay tokenized, platform outputs receive substituted content.

Adding a new derived token: extend the substitution map in `scripts/ai-skills/lib/tokens.ts`. Update this doc and the schema description.

### How tokens propagate to consumer installs

Canonical sources at `.prism/` and `.ai-skills/skills/` stay tokenized — the `${TOKEN}` literals never get rewritten on disk. The build script reads `.ai-skills/config.json`, derives the token map, and substitutes during platform-output assembly. Consumer teams running `pnpm prism:build` against their own `config.json` get platform outputs that reflect their team's values; PRISM itself runs the same build against its dogfood `config.json` and produces platform outputs with `PROJECT=PRISM` substituted.

A literal guard runs as the last build step against platform outputs (`.claude/`, `.codex/`, `.cursor/`, `.generated/cursor-skills/`). The guard scans for origin-specific tokens — the originating project's name, its ticket prefix pattern, and its config-key namespace — and fails the build on any non-allowlisted hit. This catches unsubstituted literals leaking from the canonical source into platform outputs that should carry only the consuming team's values. The allowlist at `.ai-skills/definitions/literal-allowlist.json` exempts files where literal references are intentional — frozen incident citations in `lessons.md`, originating-incident ADRs, and their platform-copy mirrors.

## Tech-stack flags

`techStack` is a string array, validated against an enum in the schema. `prism init` fills it from stack detection, writing the detector's `next` as `nextjs` and `sveltekit` as `svelte`. Current values:

- Frontend frameworks: `react`, `vue`, `angular`, `svelte`, `nextjs`, `nuxt`, `node`
- Backend frameworks: `express`, `fastify`, `nestjs`, `laravel`, `symfony`, `django`, `flask`, `fastapi`, `actix-web`, `axum`, `rocket`, `warp`, `rails`, `sinatra`, `phoenix`, `spring`
- Languages: `typescript`, `javascript`, `php`, `python`, `ruby`, `go`, `rust`, `java`, `kotlin`, `swift`, `elixir`
- CMS / platforms: `wordpress`, `gutenberg`
- Styling: `tailwind`
- Data: `graphql`, `apollo`, `rest`, `prisma`

Why a string array (not booleans):

- Adding a new value (e.g. `"deno"`) doesn't churn every consumer's config file.
- Manifest matching becomes `if (techStack.includes("nextjs"))` — clean.
- The enum lives in the schema so additions are versioned.

To add a new tech-stack value: edit the enum in `.ai-skills/config.schema.json` and `TECH_STACK_ENUM` in `scripts/ai-skills/lib/onboarding-config.ts`, which the config writer checks, document it here, and update any rules/skills that should opt-in based on it.

## What's NOT a token

Some things look tokenizable but aren't:

- **Persona names** (Winston, Clove, Briar, etc.) — durable brand. Same across all teams. Eric survives only as a name that routes to `prism-review`.
- **Skill IDs** (`prism-plan`, `prism-implement`, etc.) — hardcoded `prism-` prefix. The plumbing.
- **File paths** in personas' instructions (e.g. `.prism/rules/writing-voice.md`) — same across all teams.

If you're tempted to tokenize one of these, write an ADR first. The fewer tokens, the easier the substitution layer is to reason about.

## Model overrides

The optional `modelTiers.overrides` object in `.ai-skills/config.json` pins a persona to a concrete model, keyed by lowercase persona name. Only the `briar` entry is read, as `modelTiers.overrides.briar`: when it is set, the session dispatches `prism-review` on that model, per the review row of the resume table in `.prism/rules/workflow.md`. A value for any other persona has no effect, and each other skill keeps the model its generated agent definition or frontmatter pins.

---

## Future: ticket-system providers

`ticketSystem.kind` is `"linear"` only today. The substitution and runtime layers branch on this value, so adding a new provider means:

1. Extend the enum in the schema (`linear | jira | github`).
2. Add the new provider's required fields under `ticketSystem` (e.g. `jira.baseUrl`, `jira.projectKey`).
3. Update Nora's skill (`.ai-skills/skills/prism-start-ticket/`) to dispatch on `kind`.
4. Update ADR-0009 to reference the new provider.

Until a real second provider lands, the abstraction is structural-only — the schema and substitution layer accept the shape; the implementation is Linear-only.
