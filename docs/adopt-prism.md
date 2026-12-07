---
title: "Adopt PRISM into your repo"
description: "How to adopt PRISM into a consumer repo — via npx (recommended), or via a local checkout for air-gapped environments and contributors."
category: "getting-started"
audience: "developer-user"
last_updated: "2026-12-07"
---

# Adopt PRISM into your repo

`prism adopt` seeds `.prism/` and projects the full persona roster into your repo. `prism update` keeps it current. This guide covers the recommended path — running PRISM directly from npm — and the checkout-based alternatives for air-gapped environments, customization, and contributors.

Adopting into a repo that already has its own AI tooling — an existing `AGENTS.md`, `.claude/skills/`, or `.cursor/rules`? See [docs/adopting-into-existing-repos.md](./adopting-into-existing-repos.md) for exactly what adopt touches vs. skips, and how to resolve the `.bak` files a later `update` can produce.

## Before you adopt: `prism init`

`prism adopt` requires a config file — `.ai-skills/config.json` — to know which project it's seeding. If this is your first time bringing PRISM into this repo, run `init` first:

```bash
cd your-repo
npx @huntermcgrew/prism init
```

`init` asks for your project name, ticket prefix, ticket system (`linear` or `github-issues`), and GitHub owner/repo, then writes the config. It detects your tech stack automatically. In CI or scripts, pass the same values as flags (`--project`, `--ticket-prefix`, etc.) instead of answering prompts.

`init` also fills `commands` in the config, the checks the verify stage and the push gate run, from your `package.json` scripts. Each slot takes the first script it finds: `typecheck` from `typecheck`, `type-check`, or `check-types`, `test` from `test`, `lint` from `lint`, `format` from `format:check`, `format-check`, or `prettier:check`, and `build` from `build`. The package manager comes from your lockfile (`pnpm`, then `yarn`, then `bun`, else `npm`), so a slot reads like `pnpm run test`. It leaves the slot empty when the script it finds is npm's placeholder `test` script, or a `lint` or format script that passes `--fix` or `--write`, because the push gate must never rewrite your files. A plain `format` script never fills `format` for the same reason. `init` prints each command it wrote, or a line saying it found none. Edit them under `commands` in `.ai-skills/config.json`, and Atlas asks you to confirm them later. A repo with no `package.json` gets none, and `prism doctor` warns until one is set.

`init` also writes `commands.patterns` as `node .claude/hooks/patterns/ratchet.mjs`, the full scan of the [pattern ratchet](./pattern-ratchet.md), and prints it after the other `commands` lines. It isn't proposed from a script, so every repo gets it. It checks nothing until your team writes a registry, which is why `prism doctor` doesn't count it as a set slot. Set it to `""` to turn the scan off.

`init` also switches on the git gates and the git hooks, so they run with no hand edit. It writes `hooks.commitCleanupPass` and `hooks.pushVerification` as `true`: the first agent commit on each HEAD is held once until the cleanup pass has been read, and an agent's push runs `commands.lint` and `commands.format` first. It writes `gitHooks.preCommit` when your `package.json` declares Prettier or Biome, and `gitHooks.prePush` when it declares ESLint or Biome, or the repo configures Ruff, each run through the package runner your lockfile names. A repo that declares neither gets no `gitHooks` entry, never a guessed command, and `init` prints a line saying where to set one. Set a `hooks` key to `false`, or a `gitHooks` entry's `command` to `""`, to turn that one off. See [Parameterization](./parameterization.md) for every key.

Once the config is written, run `adopt` below. After that, open Claude Code and run Atlas for the richer, AI-assisted onboarding (confirming your commands, per-team rules, stack-specific guidance, and writing the config `update` renders into your persona roster). Atlas does this through `prism detect` and `prism onboard`, so it works from npm with no PRISM checkout.

## Recommended: npx

Run PRISM directly from npm — no clone, no global install, no PATH setup.

```bash
cd your-repo
npx @huntermcgrew/prism adopt
```

After this runs, open Claude Code in `your-repo` and the personas are available: "Mira, write the intent." "Winston, is this the right approach?" "Briar, review my changes."

**Steady state.** Once your repo is adopted, keep it current:

```bash
npx @huntermcgrew/prism update
```

`prism update` refreshes canonical content under `.prism/` and regenerates platform outputs. It's idempotent — running it twice in a row produces the same result. When your prior version differs from the one you're updating to, the run prints the delta (e.g. `PRISM 0.6.0 -> 0.7.0 — see CHANGELOG.md for what changed`) so you know what changed before you read the diff.

**Pinning vs. latest.** npm versions are immutable — a published version never changes after release. We recommend pinning to a specific version so your team adopts at a known point and updates intentionally:

```bash
npx @huntermcgrew/prism@1.0.0 adopt    # pinned — reproducible across machines
npx @huntermcgrew/prism@latest adopt   # always pulls the current release

npx @huntermcgrew/prism@1.1.0 update   # pinned — update to a known, reviewed version
npx @huntermcgrew/prism@latest update  # always pulls the current release
```

Pinning is especially useful for teams adopting PRISM in a CI context or across multiple machines. When you're ready to update, pin to the next version deliberately — read the CHANGELOG entries between your current version and the one you're pinning to first, since that's exactly the range the delta line points you at.

## Alternative install methods

These paths are for air-gapped environments, teams that want to customize PRISM's source directly, or contributors to PRISM itself. For everyone else, `npx @huntermcgrew/prism adopt` is the right starting point.

### Vendor PRISM inside your repo

Clone PRISM as a subdirectory of your consumer repo, then run `pnpm prism:adopt` from inside the clone. No global link, no PATH setup, and you control exactly which commit you're on.

```bash
# Clone PRISM into your repo (or use a submodule — both work)
cd your-repo
git clone https://github.com/HunterMcGrew/PRISM.git PRISM

# Install and adopt
cd PRISM
pnpm install
pnpm prism:adopt
```

`pnpm prism:adopt` detects that it's running from inside a PRISM checkout and automatically targets the enclosing repo — `your-repo` in this case. You don't pass any path arguments; the command figures it out.

**Steady state with a vendored checkout:**

```bash
cd your-repo/PRISM
git pull
pnpm install
pnpm prism:update
```

**Nesting depth and submodule support.** The vendored path works at any nesting depth — `your-repo/PRISM`, `your-repo/tools/PRISM`, and deeper all resolve correctly to the consumer repo root. PRISM as a git submodule works the same way.

### Global `prism` command

If you manage many consumer repos from one PRISM clone, you can install a global `prism` command so you can run `prism adopt` and `prism update` from any consumer directory without entering the PRISM clone each time.

```bash
cd /path/to/your/prism-clone
pnpm install
pnpm link --global
```

**`pnpm install` is what builds the binary.** The compiled `dist/cli.js` is not checked into the repo — a `prepare` script builds it during install. A fresh clone therefore has no `prism` binary until `pnpm install` has run, and `pnpm link --global` before that will link a bin that doesn't exist yet. Run the two commands in the order above.

Then from any consumer repo:

```bash
cd /path/to/your-repo
prism adopt
prism update
```

**PATH setup required.** `pnpm link --global` puts the binary into pnpm's global bin directory. If you've never used pnpm globals before, that directory may not be on your PATH. Run `pnpm setup` first to add it, then restart your shell. You'll know it worked when `which prism` returns a path inside pnpm's global dir.

When you pull a newer PRISM commit, run `pnpm install` in the clone again — this rebuilds `dist/cli.js` from the pulled source, and the global link picks up the change automatically, no re-link needed. Skipping the reinstall leaves the linked binary running the bundle from your last install.

**Installing PRISM as a git-URL dependency is not supported.** The three supported paths are npm/npx, a vendored checkout, and this global link. A git-URL install would depend on your package manager running PRISM's `prepare` script with devDependencies present, which pnpm 10 does not do reliably. Use `npx @huntermcgrew/prism` instead.

### `--consumer` flag (checkout beside the repo)

Pass `--consumer <path>` to target a specific directory instead of the auto-detected enclosing repo. Useful when PRISM is checked out beside the consumer rather than inside it:

```bash
pnpm prism:adopt --consumer /path/to/your-repo
pnpm prism:update --consumer /path/to/your-repo
```

The explicit flag always takes priority over auto-detection. Both commands also accept `--prism-source <path>` if you have multiple PRISM checkouts and want to point at a specific one.

## First contact — prism adopt

`prism adopt` seeds `.prism/` and projects the full persona roster into `.claude/`, `.agents/skills/` (Codex's skills), `.codex/`, and `.cursor/`, for each host the `hosts` key in `.ai-skills/config.json` names, and for all three when the key is absent. It also merges `.ai-skills/definitions/paths.json`: an absent file is copied from PRISM's, and an existing one gains only the keys PRISM needs and keeps yours, including a key you set to another path. [What PRISM writes](./what-prism-writes.md) lists every path it touches.

A successful adopt ends by writing the install record, `.prism/.install-record.json`, which `prism eject` reads to put the repo back the way adopt found it. A dry run writes none.

`prism adopt` is a first-contact command. It refuses to run a second time once `.prism/` already has a sync record — that's the signal that the repo is already adopted, and `prism update` is the right command from that point on.

`prism adopt` and every `prism update` also add any of `hooks.commitCleanupPass`, `hooks.pushVerification`, `gitHooks.preCommit`, `gitHooks.prePush`, and `commands.patterns` that your config lacks, with the same values `init` writes, and print one line per key they add. So a repo adopted before these defaults existed gets them at its next update. A key that is there keeps its value, `false` and an empty `command` included, and a config with nothing to add is left byte for byte. Adding a key rewrites the file with its own indentation, which turns any inline arrays or objects into one entry per line on that one run. `--dry-run` prints the keys it would add and writes nothing.

Adopt delivers the pattern ratchet's script, `.claude/hooks/patterns/ratchet.mjs`, with the rest of the hook runtime, and the commit gate it registers already runs the ratchet's check, so `prism doctor`'s hook-registration check on the commit gate covers it. Adopt writes no registry: `.prism/patterns.json` and its baseline start when your team writes its first entry. See [Pattern ratchet](./pattern-ratchet.md).

## Preview a run with `--dry-run`

Both `adopt` and `update` accept `--dry-run`. It runs the full classification pass — every file still gets a `written` / `no-op` / `overwritten` / `backed-up` / `removed` decision — but nothing is written, overwritten, or removed:

```bash
npx @huntermcgrew/prism update --dry-run
npx @huntermcgrew/prism adopt --dry-run
```

The printed summary is the same shape a real run produces, prefixed with `(dry run)` so it's unambiguous in CI logs, and a dry-run `adopt` reports the same written and no-op counts a real one would. One preview can differ: the `project_doc_max_bytes` edit to `.codex/config.toml` is sized from the `AGENTS.md` as it was before the run's block refresh, so its previewed action can differ from a real run's. Useful before a first `adopt` on an unfamiliar repo, or before an `update` when you want to see how many files have diverged and would get a `.bak` before committing to the sync. See [docs/adopting-into-existing-repos.md § The `.bak` conflict-resolution workflow](./adopting-into-existing-repos.md#the-bak-conflict-resolution-workflow) for what a `.bak` means and how to resolve one.

`pnpm prism:adopt --dry-run` and `pnpm prism:update --dry-run` work the same way from a local checkout.

## Safety checks before any write

Before either command writes a single file, it runs two checks:

- **Config validation.** `.ai-skills/config.json` is validated against the schema — required fields, the `ticketPrefix` pattern, `ticketSystem.kind`, and `techStack` entries all have to be valid. A hand-edited config that fails validation is rejected with the specific field that's wrong, before any file is touched.
- **Git-repo check.** The target directory has to be inside a git repository. PRISM writes files that should be reviewable and revertable via `git diff` / `git checkout` — running adopt or update outside version control (a bad `--consumer` path, or a stray invocation) is refused with a clear message instead of silently writing ungoverned files.

Both checks apply whether or not `--dry-run` is set.

## Check install health with `prism doctor`

`prism doctor` runs every check below, including the config and git-repo checks `adopt`/`update` run, and prints every finding in one pass — instead of a bad config only surfacing later as an opaque leftover-token build failure.

```bash
npx @huntermcgrew/prism doctor
```

`doctor` never writes anything; it's a read-only report. It checks:

- **Config validity.** Same schema validation `adopt`/`update` run — the offending field is named directly.
- **Verification commands.** Warns when `.ai-skills/config.json` sets no `commands` slot, because the verify stage then checks nothing. The `commands.patterns` slot the config fill writes doesn't count as a set slot, because it checks nothing until your team writes a [pattern registry](./pattern-ratchet.md). The warning leaves `doctor` healthy. It is skipped when the config is missing or doesn't parse, and when the push-gate warning (`hooks.pushVerification` on with `commands.lint` and `commands.format` both unset) already fired, so one cause gets one warning.
- **Git repo.** Confirms the target is inside a git repository.
- **Sync state.** Reads `.prism/.sync-manifest.json` and reports how many recorded files are PRISM-owned vs. consumer-owned, which PRISM-owned files have diverged from their recorded base (paired with any `.bak` siblings already on disk), and which recorded files are missing entirely. A repo that hasn't run `adopt` yet reports no manifest as informational, not an error.
- **Seed delivery.** For an already-adopted repo, confirms `.prism/architect/manifest.json` and `.prism/SPEC.md` are actually on disk under those names rather than their seed names (`manifest.stub.json`, `SPEC.md.tmpl`). A repo that adopted before this check existed gets an error with the exact `mv` command to fix it; a repo that hasn't adopted yet is skipped, since it was never delivered a renamed file to be missing.
- **Rule load declarations.** Warns on each rule in `.prism/rules/` or the `.prism/custom/` overlay that has no valid `load:` declaration, labeling overlay rules `custom/<name>`.
- **Architect routes.** Warns on an architect doc no route names, a route that names a missing doc, and a routed doc that holds only headings. Errors on a catch-all route (one that matches every path), on a route written with a brace glob (such as `src/{a,b}/**`), and on a `manifest.json` or `_toolkit/manifest.base.json` that isn't valid JSON. The catch-all and brace-glob checks run on both manifests.
- **Hook registration.** Per host, whether the hook runtime is installed and registered. It flags a runtime with no registration, a registration pointing at a missing file, and a dropped host's registration still on disk. The runtime-with-no-registration check covers `hook.mjs` and the approval guard, secrets gate, commit gate, and brief gate on both hosts, and `git-gates.mjs` on Claude Code only.
- **Git hooks.** Whether PRISM's git hooks are installed in this clone, delivered but not installed, or left alone because another hooks setup is in force (reported as info). Its findings print under the `hook-registration` label.
- **Codex doc limit.** For adopted repos whose `hosts` includes `codex`: warns when `AGENTS.md` is larger than the `project_doc_max_bytes` Codex will read.
- **`REVIEW.md`.** For adopted repos only: reports whether the root rulebook is absent, current, behind PRISM's copy, or unmarked (your own, which `update` leaves alone).
- **Projected roster.** For adopted repos: an error, which fails `doctor`, when an active host is missing a PRISM skill or agent file that `adopt` and `update` project, naming each path. Another tool that marks its own output with `.ai-skill-generated` can remove them, and `prism update` puts them back. With an install record, only the files the record lists are expected. Without one, a repo last synced by a different PRISM version gets a warning naming both versions instead.
- **Host output.** Warns when a host dropped from `hosts` still has PRISM output on disk.
- **Version.** Compares the installed PRISM version against the latest published on npm. When the network is unavailable or the package hasn't been published yet, this check degrades to "unavailable" rather than failing the whole command.

Unlike `adopt`/`update`, `doctor` doesn't stop at the first problem — every check runs regardless of what the others found, so you see everything wrong in one pass. It exits `0` when healthy and non-zero with the findings list printed when it isn't, which makes it a natural fit for a CI health-check step.

If you adopted before the seed-delivery check above existed, expect `doctor` to flip red the first time you run it after updating — that's the check surfacing a gap this release closes, not a new problem with your repo. Run the `mv` it prints and re-run `doctor` to clear it.

`pnpm prism:doctor` runs the same command from a local checkout.

### `prism detect`

`prism detect` reports your detected tech stack, doc layout, proposed verification commands, and the git hook entries `prism init` would write, as JSON:

```bash
npx @huntermcgrew/prism detect
```

It's read-only — it writes no file — so it's safe to run as many times as you like. The output has four keys: `stack` (languages, frameworks, and the evidence paths that led to each), `docLayout` (the doc tool it found, and where your docs live), `commands` (the verification commands `prism init` would propose from your `package.json` scripts, an empty object when it would propose none), and `gitHooks` (the formatter and linter entries `prism init` would write, an empty object when it finds neither).

Atlas calls `detect` itself during onboarding to answer the same questions it would otherwise need you to answer by hand, so you'll rarely need to run this directly — it's here mainly for scripting a stack check outside of an Atlas session, or for sanity-checking what Atlas is about to see.

## Atlas's write steps: `prism onboard`

`prism onboard` runs the steps of an Atlas session that write to your repo: the config write, rule generation, and the resume state that lets an interrupted session pick up where it stopped. Atlas runs it for you, so you'll rarely type it, but each action prints JSON you can read when a session reports something unexpected.

```bash
npx @huntermcgrew/prism onboard write-config --answers .ai-skills/registry/onboarding-answers.json
npx @huntermcgrew/prism onboard generate-rules --answers .ai-skills/registry/onboarding-answers.json
npx @huntermcgrew/prism onboard state
npx @huntermcgrew/prism onboard state mark config-write
```

- **`onboard write-config --answers <file>`** writes `.ai-skills/config.json` from the answers file Atlas saves, checked against the config schema's rules first. A bad value is named and nothing is written. When the answers carry `commands`, they replace the whole block, so Atlas carries over any slot you added yourself. The one exception is `patterns`: when the answers leave it out, the value already in the config is kept, `""` or a custom command included, because the fill would otherwise write the default straight back. The answers carry `hooks` and `gitHooks` too, and a block they leave out keeps the one already in the config. Within a block they carry, a key or hook entry they leave out keeps its value too. Any of the five default keys (`hooks.commitCleanupPass`, `hooks.pushVerification`, `gitHooks.preCommit`, `gitHooks.prePush`, and `commands.patterns`) still absent after that is filled the way `init` writes it, so when you decline a hook, Atlas writes it as `{ "command": "" }` rather than leaving it out.
- **`onboard generate-rules --answers <file> [--force]`** writes the per-team rules under `.prism/rules/` and the review stack checks under `.prism/review/stack/`. It runs after the config write, because the correctness check is written only when `commands.typecheck` or `commands.test` is already set. A rule file that exists is skipped so your edits survive, unless you pass `--force`. A generator that fails is listed with its error while the others still write, and the command exits `1`.
- **`onboard state`** prints the onboarding state and the next step still to do, and **`onboard state mark <step>...`** marks steps done. An unknown step name exits `1` and lists the known ones. A state file that won't parse is reported, never overwritten.

## Install the git hooks with `prism hooks install`

`adopt` and `update` point git at PRISM's `pre-commit` and `pre-push` hooks by setting `core.hooksPath` to `.githooks` in your local git config. A fresh clone of an adopted repo doesn't carry local git config, so each clone needs that step once:

```bash
npx @huntermcgrew/prism hooks install
```

It leaves another hooks setup alone and tells you so: a `core.hooksPath` at any scope that isn't PRISM's (husky, lefthook, a team-wide path), or hooks already sitting in `.git/hooks`. It exits `0` either way. `prism doctor` reports whether this clone has the hooks installed. See [Adopting PRISM into an existing repo](./adopting-into-existing-repos.md#existing-git-hooks-husky-lefthook) for composing PRISM's hooks with your own, and for a setup-script line that installs them on every clone.

## Ejecting PRISM

`prism eject` takes PRISM back out of a repo. It exists for the case where a team evaluates PRISM and decides not to keep it, because adopting shouldn't read as lock-in.

```bash
npx @huntermcgrew/prism eject --yes
```

How much eject can put back depends on the install record, `.prism/.install-record.json`. A successful `adopt` writes it, listing every file adopt created, every file of yours it replaced (a `.prism/` file, a platform copy, a hook runtime file, `paths.json`) with the `.bak` that holds your copy, and every edit it made to a file you share with PRISM ([The install record](./what-prism-writes.md#the-install-record)). A repo adopted before the record existed has none, and `prism update` never adds one.

**What it removes either way:**

- Every PRISM-owned `.prism/` file the sync manifest lists, by the same `classifyPath` rule `prism update` uses. One you edited is copied to `.bak` first.
- Every PRISM skill and agent file (`prism-*`, plus `tdd`) under `.claude/`, `.agents/`, `.codex/`, and `.cursor/` that carries PRISM's `.ai-skill-generated` marker, or for a flat agent file, PRISM's generated header line. With an install record, the record must also list it as one adopt or update created, so a skill or agent of yours that carries the same marker stays.
- A root `REVIEW.md` whose first line carries PRISM's marker, and an `AGENTS.md` that still carries the `prism:seeded-agents-md` comment. Both go whole, with no `.bak`, so delete the marker line first to keep one.
- `.prism/.sync-manifest.json`, and then the install record last.

**With an install record**, the record decides every path outside `.prism/`:

- **It reverses each edit, and only PRISM's part of it.** PRISM's hook entries come out of `.claude/settings.json` and `.codex/hooks.json`. The lines it appended come out of `.gitignore`, `.gitattributes`, and `.git/info/exclude`, and the keys it added come out of `.ai-skills/definitions/paths.json`. `project_doc_max_bytes` in `.codex/config.toml` goes back to your value, or away if you had none, and the `AGENTS.md` block goes back to the text it held before adopt. Your own entries, lines, and keys stay. A file left equal to what it was before adopt gets its original bytes back, formatting included, and a file adopt created is deleted once nothing but PRISM's content is left in it.
- **It removes every other file adopt created**, such as the hook runtime under `.claude/hooks/`, the `.githooks/` shims, the platform copies, and `.codex/codex-config.toml`. One you changed since is copied to `.bak` first. Directories adopt created go once they are empty.
- **It puts back what the record lists as replaced.** A file of yours that adopt copied to `.bak` before writing its own gets that `.bak` moved back. A platform copy or `paths.json` comes back while PRISM's copy is still unchanged. A `.prism/` file comes back even when you edited PRISM's copy, which is copied to its own `.bak` first. A skill or agent of yours at a `prism-*` or `tdd` name was never written, so it stays as it is. An install adopted before PRISM recorded `.prism/` backups and left your skills and agents alone is not covered: your `.prism/` file stays at `<file>.bak` for you to move back by hand, and a skill or agent of yours at one of those names was overwritten with no `.bak`, so nothing holds your copy.
- **It restores `core.hooksPath`** to the local and worktree values from before adopt, while each still holds what adopt left.

An adopt followed by an eject leaves `git status --ignored` and `core.hooksPath` as they were before the adopt, apart from the `hooks`, `gitHooks`, and `commands.patterns` keys the fill added to `.ai-skills/config.json`, which `eject.test.ts` checks on a fixture repo with its own AI tooling. Delete `commands.patterns` yourself after an eject, because eject removes the `ratchet.mjs` it runs ([details](./pattern-ratchet.md#removing-commandspatterns-after-prism-eject)). That round trip does not hold for an install adopted before those two fixes, as above.

**Without an install record**, eject falls back to PRISM's markers and command patterns. It removes PRISM's hook entries, the `.gitignore` and `.gitattributes` lines PRISM adds, the hook runtime files and `.githooks/` shims that carry PRISM's marker, and the platform copies of files the sync manifest lists. Once `.githooks/` is gone, it unsets a local `core.hooksPath` of `.githooks`. What carries a PRISM signal but could be yours is listed under **Unattributed** and left in place: a `codex-config.toml` with the generated header, `paths.json`, a `project_doc_max_bytes` line, a platform `SPEC.md` that differs from `.prism/SPEC.md`, and a platform copy of a file you own, such as a flat architect doc, because that path may hold your own file. Delete what you recognize as PRISM's by hand. The `AGENTS.md` block stays too, with a note naming its marker lines.

**What it keeps and reports.** With an install record, under **Kept**, the report lists what PRISM changed and you changed again, so eject left it: a key or setting you edited, a `core.hooksPath` you set after adopt, a file that lost PRISM's marker (`REVIEW.md`, a seeded `AGENTS.md`, a hook runtime file, a `.githooks/` shim), a file of yours adopt replaced that changed since (its `.bak` still holds your original), and a file eject could not reach. With or without a record, content you wrote under `.prism/` stays: `plans/`, `lessons.md`, `custom/**`, `review/stack/**`, flat `architect/*.md`, and flat `spec/adrs/*.md`. The `hooks` and `gitHooks` keys `adopt` or `update` filled into `.ai-skills/config.json` stay as well, because the install record doesn't hold that fill. A consumer-owned file adopt seeded, such as `architect/manifest.json`, is removed while unchanged and kept once you edit it. A `prism-*` skill or agent without PRISM's marker is yours and stays. A `CLAUDE.md` gets a note to review it, since PRISM never writes one. A record entry that points outside the paths adopt writes, through an absolute path, a `..` segment, or a symlink, is listed under **Refused install-record entries** and left alone.

**The `.bak` guarantee.** A PRISM-owned `.prism/` file, or a file adopt created, that you changed since is copied to `.bak` before eject removes it, or to the next free `.bak.N` so an earlier snapshot is never overwritten, the same backup step `prism update` uses, and the output names each backup. A file that still carries PRISM's marker goes whole, with no copy: a skill or agent, a `REVIEW.md`, a seeded `AGENTS.md`, and, without an install record, a hook runtime file or `.githooks/` shim. Delete the marker first to keep an edited one. Apart from moving a replaced file's `.bak` back into place, eject leaves every backup where it is.

**`--yes` and `--dry-run`.** Like `adopt`/`update`, `eject` never writes without asking:

```bash
npx @huntermcgrew/prism eject             # preview — prints what would happen, changes nothing
npx @huntermcgrew/prism eject --dry-run   # same as above, explicit
npx @huntermcgrew/prism eject --yes       # performs the eject
```

Without `--yes`, eject computes the full report and prints it, but changes nothing. `--dry-run` is an explicit preview synonym and always wins: `eject --yes --dry-run` still previews only. The preview runs the same passes in the same order, so it reports what a real run would do.

**Re-adopting.** Because eject removes `.sync-manifest.json` and the install record, `prism adopt` runs cleanly again afterward.

`pnpm prism:eject` runs the same command from a local checkout.

## Help

```bash
npx @huntermcgrew/prism --help
```

Prints available subcommands and flags. `prism <command> --help` (or `-h`) prints that command's usage and writes nothing.

## What's running under the hood

Whether you run `npx @huntermcgrew/prism adopt`, `pnpm prism:adopt`, or `prism adopt` via a global link, the same underlying adopt script runs. The three invocation paths are dispatchers — the logic is identical. If you're debugging an unexpected result, `adopt.ts`, `update.ts`, and `doctor.ts` in the PRISM repository are the source of truth.
