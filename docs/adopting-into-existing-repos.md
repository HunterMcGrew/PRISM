---
title: "Adopting PRISM into an existing repo"
description: "How PRISM coexists with a repo that already has its own AI tooling — what adopt touches, what it skips, and how to resolve .bak files after an update."
category: "getting-started"
audience: "developer-user"
last_updated: "2026-12-07"
---

# Adopting PRISM into an existing repo

If your repo already has its own AI tooling — a hand-written `AGENTS.md`, an existing `.claude/skills/` directory from another toolkit, `.cursor/rules`, a `.claude/settings.json` with hooks you rely on — you can still run `prism adopt`. PRISM is built to seed alongside existing setup, not replace it. This guide covers exactly what adopt touches, what it leaves alone, and what to do with the `.bak` files that show up if a later `prism update` finds a file you've since edited.

For the general adopt/update/eject walkthrough, see [docs/adopt-prism.md](./adopt-prism.md). This guide is the coexistence-specific companion — read it before adopting into a repo that isn't greenfield.

## The short version

`prism adopt` keeps what's already there, and it records what it changes so `prism eject` can undo it. Under `.prism/` it never overwrites a file you own, such as a flat architect doc. A file you already have at a path PRISM owns, such as one under `.prism/rules/`, is copied to `.bak` before PRISM's version replaces it, unless the two already match. In your platform directories it writes PRISM's own files beside yours, and when one of your files sits at a name PRISM writes, such as a `.claude/rules/` file or `.codex/codex-config.toml`, adopt copies it to a `.bak` file first, so your bytes survive.

Adopt also edits a few files you share with PRISM, changing only its own part of each: it merges hook registrations into `.claude/settings.json` and `.codex/hooks.json`, appends lines to `.gitignore` and `.gitattributes`, adds the keys it needs to `.ai-skills/definitions/paths.json` and keeps yours, sets `project_doc_max_bytes` in `.codex/config.toml` when Codex is a host, and refills the block between PRISM's marker lines in `AGENTS.md`. [What PRISM writes](./what-prism-writes.md) lists every path.

The one thing to know going in: **if your repo already has an `AGENTS.md`, PRISM's constitution content — the cross-cutting rules every Codex-based agent needs — does not get seeded into it.** Adopt never edits your existing `AGENTS.md` outside PRISM's begin and end marker lines, so the generated rules block lands there only once you add those lines. See [When you already have an AGENTS.md](#when-you-already-have-an-agentsmd) below for what to do about it.

## What adopt touches vs. skips

`prism adopt` seeds `.prism/` from PRISM's install surface, then runs the first sync, which projects the persona roster and PRISM's rule and doc copies into `.claude/`, `.agents/skills/`, `.codex/`, and `.cursor/`, delivers the hook runtime, and merges PRISM's hook registrations. The table shows what happens to a path you already have. One exception applies on a later `prism update` in a repo adopted before the install record existed, never on adopt: a file in a directory PRISM manages, at a path PRISM reserves for copies of your own `.prism/` files, such as `.claude/architect/notes.md` with no `.prism/architect/notes.md` behind it, is copied to `.bak` and then removed. With an install record, update leaves such a file in place.

| Path | If it already exists | If it doesn't |
|---|---|---|
| `.prism/` files you own (flat `architect/*.md`, `architect/manifest.json`, `custom/**`, `plans/**`, `review/stack/**`, `lessons.md`) | Skipped | Written from the install seed where the seed has one |
| `.prism/` files PRISM owns (rules, templates, references, `review/`, the `_toolkit/` docs and ADRs, `SPEC.md`) | Left as is when it matches PRISM's, otherwise copied to `.bak` and replaced | Written from the install seed |
| `AGENTS.md` | Left alone, except the block between PRISM's marker lines once you add them | Not created by `prism adopt` unless you pass `--seed-agents-md` (see note below) |
| `CLAUDE.md` | Left alone entirely | Not created by `prism adopt` (see note below) |
| `REVIEW.md` | Left alone, with a warning, when its first line lacks PRISM's `<!-- prism:review` marker. Replaced in place, with no `.bak`, when it carries it | Written |
| `.claude/settings.json`, `.codex/hooks.json` | Your permissions, env vars, and your own hooks survive — PRISM merges only its own hook registrations in | Written holding only PRISM's registrations |
| `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.claude/agents/`, `.codex/agents/` | Your own skills and agents are untouched; PRISM adds its `prism-*` entries and `tdd` alongside them. A skill or agent of yours at one of those names is left alone, and PRISM's of that name is not installed. On an install with no record, one carrying PRISM's marker or header line is rewritten | PRISM's roster written |
| Content copies in `.claude/`, `.codex/`, and `.cursor/` (`rules/`, `architect/`, `spec/`, `templates/`, `references/`, `review/`) | Your own files stay; PRISM adds its copies beside them (`.mdc` rules in Cursor), and a file of yours at one of those names is copied to `.bak` first | Created with PRISM's copies |
| `.claude/hooks/` | A file at a name the hook runtime uses is copied to `.bak` first, unless it carries PRISM's marker line | The hook runtime written |
| `.githooks/pre-commit`, `.githooks/pre-push` | Left alone, with a warning, when it lacks PRISM's marker line | PRISM's shims written, when `hosts` includes `claude` or `codex` |
| `.codex/codex-config.toml` | When it differs from PRISM's, copied to `.bak`, then replaced | Written by PRISM |
| `.ai-skills/config.json` | Adopt adds only the `hooks`, `gitHooks`, and `commands.patterns` keys that are absent. A key you set stays, `false`, `{ "command": "" }`, and `""` included, and eject leaves the added keys in place. `commands.patterns` runs the [pattern ratchet](./pattern-ratchet.md)'s full scan, and adopt writes no registry for it to read, so it passes until your team writes one | Not created: adopt stops and asks you to run `prism init` first |
| `.ai-skills/definitions/paths.json` | Merged: PRISM adds the keys it needs and keeps yours. A key you set to another path keeps your value. A file that doesn't parse, or a key PRISM can't read, is copied to `.bak` first | Written from PRISM's copy |
| `.gitignore`, `.gitattributes` | PRISM's lines appended unless already there; nothing else changes | Created holding only PRISM's lines |
| `.codex/config.toml` | `project_doc_max_bytes` set or raised when Codex is a host; every other key stays | Created only when Codex is a host and `AGENTS.md` is over Codex's 32 KiB default |

**Why `AGENTS.md` and `CLAUDE.md` aren't in the seed step:** the seed pass (`seedConsumerContentRoot` in `scripts/ai-skills/adopt.ts`) only ever writes into `.prism/`. Neither file is part of PRISM's current install seed, so on a fresh repo `prism adopt` doesn't create either — you'd still need to hand-write or generate them yourself (or run Atlas, PRISM's onboarding persona, which does populate rule content for a truly greenfield repo). What adopt guarantees is narrower and more important for coexistence: **if either file already exists, PRISM will never overwrite or append to it during `adopt` or `update`.** The one edit it makes is refilling the block between PRISM's marker lines in an `AGENTS.md` that carries them.

> [!NOTE]
> `.claude/settings.json` ships from PRISM's install surface (`templates/install/.claude/settings.json`) carrying the architect-context hook's `PreToolUse`, `PostToolUse`, `PostCompact`, `PreCompact`, and `SessionStart` registrations, plus the git gates' `PreToolUse` registration, the commit gate's, the secrets gate's own `PreToolUse` registration, the approval guard's `PreToolUse` and `UserPromptSubmit` registrations, and the brief gate's `PreToolUse` registration. The architect-context `PreToolUse` registration is the write gate: a write, a delete, or any other call touching a path your manifest routes is held until you read the route's doc. `PRISM_HOOK_DENY_DISABLE=1` turns that deny off, along with every other deny except the secrets gate's and the approval guard's, and `PRISM_HOOK_DISABLE=1` stops every hook but those two from running, with nothing unregistered. The brief and commit gates read both. If the file doesn't exist yet, adopt writes that seed. If it already exists, adopt merges PRISM's registration into it rather than replacing it: your permissions and env vars are untouched, and within each hook event your own entries are kept alongside PRISM's. Only PRISM's own prior entries are replaced on a later update. A hook counts as PRISM's only when its whole command is PRISM's call to one of its entry points under `.claude/hooks/`, so a wrapper of yours that runs the same script stays yours.

## Why a pre-existing AGENTS.md matters most for Codex

If you're only using Claude Code, a missing `AGENTS.md` is a minor gap — Claude reads `CLAUDE.md` and the generated `.claude/skills/` directly. Codex-based agents are different: **Codex auto-loads only `AGENTS.md`.** To make sure Codex sessions see PRISM's Tier-1 rules (the cross-cutting rules with no `paths:` scoping — the ones every session needs regardless of what it's touching), PRISM's build inlines their full bodies into a generated block inside `AGENTS.md`.

That inlining step (`refreshConsumerAgentsMdBlock`, which `prism adopt` and `prism update` run) only ever fills the block between PRISM's marker lines in an `AGENTS.md` that's already there — if the file is absent, or has no marker lines, it creates nothing. So on a repo that had its own `AGENTS.md` before adopting PRISM, that file keeps whatever it already said, and the PRISM rules block is simply never added. Functionally, this means: **a pre-existing `AGENTS.md` means PRISM's constitution content is not seeded for Codex agents on that repo**, until you add it yourself.

Codex also reads only the first 32 KiB of `AGENTS.md` unless `project_doc_max_bytes` is raised. An `AGENTS.md` that `prism adopt --seed-agents-md` wrote, with the generated block adopt fills, measured 32,092 bytes on 2026-12-02 for a project named `Acme`, just under that 32,768-byte window. PRISM puts routing and the behavioral-norm rules first, so they sit inside that window whenever the content above the generated block is small. A long preamble in your own `AGENTS.md` pushes them past it. When Codex is among your hosts and `AGENTS.md` is over the limit in force (32 KiB until your config sets one), or a `.codex/config.toml` already exists, `prism update` raises the limit in that file, and leaves it alone with a warning when its limit line isn't at the top level. `prism doctor` warns when `AGENTS.md` is bigger than the limit in force, and says so when the routing and norms are among what gets cut.

### When you already have an AGENTS.md

You have two options:

1. **Leave it as-is.** If your existing `AGENTS.md` already covers what your Codex agents need, there's nothing to do. PRISM's rules still apply to Claude Code sessions (which read `.prism/rules/` directly through the generated skills), just not to Codex sessions reading only `AGENTS.md`.
2. **Add PRISM's generated block.** Add PRISM's begin and end marker lines, exactly as below, where you want the block in your `AGENTS.md`, then run `prism update`. It fills the block between the markers with the Tier-1 rule bodies, and every later `prism update` keeps it current. The sync never *creates* an `AGENTS.md`, but it always updates a block that's already present in one.

   ```markdown
   <!-- BEGIN GENERATED TIER-1 RULE BODIES — managed by scripts/ai-skills/build.ts; do not edit -->
   <!-- END GENERATED TIER-1 RULE BODIES -->
   ```

### When you don't have an AGENTS.md: the opt-in auto-seed

If `AGENTS.md` is absent, you can skip the hand-authoring step above entirely by passing `--seed-agents-md` to adopt:

```bash
prism adopt --seed-agents-md
```

**What the flag does.** When `AGENTS.md` doesn't exist at your repo root, adopt writes a minimal one — a heading, a provenance comment (see below), and the same begin/end markers from option 2 above. Adopt writes the file before its own sync, so the same run fills the block between the markers with the full Tier-1 rule bodies. Every `prism update` after that keeps it current, the same as any other `AGENTS.md` that already carries the markers.

**The no-overwrite guarantee still holds.** The flag only ever writes when `AGENTS.md` is absent. If a file already exists — hand-written, seeded by something else, whatever — adopt never overwrites it, with or without `--seed-agents-md` on the command line, and changes nothing in it outside PRISM's marker lines. This is opt-in, not automatic: without the flag, adopt behaves exactly as described above (it prints the absent-`AGENTS.md` warning and creates nothing).

**Provenance and reversibility.** A seeded file carries an HTML-comment marker (`<!-- prism:seeded-agents-md ... -->`) recording that `prism adopt --seed-agents-md` created it. `prism eject` reads that marker to decide what to do with the file:

- **Marker present** — the file is PRISM's, so `eject` removes it and reports that it did.
- **Marker absent** — either you wrote the file yourself, or you deleted the marker line on purpose. Either way, `eject` treats it as yours and preserves it.

That second case is the deliberate escape hatch: if you want to keep a seeded `AGENTS.md` after ejecting PRISM, delete the marker comment line before you run `prism eject`. Once the marker's gone, the file is yours as far as PRISM is concerned.

## Skill-prefix rules and how consumer-owned skills coexist

Every skill PRISM generates uses the `prism-` prefix — `prism-implement`, `prism-plan`, and so on — except `tdd`, which keeps its bare name. This is the whole coexistence mechanism for skills: PRISM only ever writes the skills it ships, and only deletes one under its own names that carries its generated-file marker. A skill you or another toolkit already installed under any other name — an org-specific prefix like `acme-code-review`, or a fully custom name — is invisible to PRISM's sync. It's never read, never overwritten, never deleted.

If you're adopting PRISM alongside skills from another toolkit that also uses hyphenated names, the only collision risk is a skill actually named `prism-<something>` that you authored yourself. PRISM's cleanup pass only deletes a `prism-*` directory if it also carries PRISM's managed-file marker, so a hand-authored `prism-*` skill without that marker is left alone. One at the name of a skill PRISM ships, such as `prism-review`, is left alone, and every adopt and update prints a line saying PRISM's `prism-review` is not installed for that host. Rename yours to get PRISM's. On an install with no record, as one adopted with 1.0.0 or earlier, a skill directory that carries `.ai-skill-generated` or an agent file with PRISM's header line still counts as PRISM's and is rewritten.

**Your own skill naming convention.** Two safe options:

- Use your organization's name or a project-specific prefix (`acme-<role>`, `<team>-<role>`).
- Use a `custom-<role>` prefix — PRISM's own docs use this pattern for examples.

Either way, avoid `prism-` entirely for anything you author by hand.

## How the always-loaded skill-routing table interacts with existing skills

One of PRISM's always-loaded rules, `.prism/rules/skill-routing.md`, maps phrases like "fix this" or "review pr" to a specific PRISM persona. This table is loaded into every conversation once PRISM is adopted, which means it's actively steering intent-detection alongside whatever routing your existing tooling already does.

If your existing setup has its own routing conventions — a different skill that also wants to own "review this PR," for instance — the two systems don't automatically defer to each other. PRISM's routing table has no awareness of skills outside its own roster. The practical effect: if you invoke a persona by name ("Clove, fix this"), routing is unambiguous. If you rely on the generic phrase-matching instead, you may see both your existing skill and a PRISM persona respond to the same trigger phrase, depending on how the agent resolves the ambiguity.

**To add your own routing entries**, extend the table in `.prism/rules/skill-routing.md` directly — it's a Tier-1 rule under `.prism/rules/`, which is PRISM-owned (see the ownership table below), so hand-edits here follow the same `.bak`-on-divergence path as any other PRISM-owned file on your next `prism update`. If you want routing entries that are guaranteed to survive updates untouched, put them in a consumer-owned location instead — `.prism/architect/<topic>.md` (flat files directly under `architect/`, not `architect/_toolkit/`) is a safe place to document your own skill's triggers, since PRISM's sync never touches that path.

## Existing git hooks (husky, lefthook)

Git runs hooks from one directory: the `core.hooksPath` value when one is set, and `.git/hooks` otherwise. PRISM's `pre-commit` and `pre-push` hooks live in `.githooks/`, so they run only while `core.hooksPath` points there.

- **A hooks path that is not PRISM's is left alone.** If `core.hooksPath` is set at the system, global, local, or worktree scope to anything but `.githooks` (husky sets it to its own directory), `prism update` and `prism hooks install` change nothing and say so, and `prism doctor` reports it. Your hooks keep running, and PRISM's don't until you compose them below.
- **Hooks in `.git/hooks` are left alone too.** With no `core.hooksPath` set, git runs whatever is in `.git/hooks`, and setting the value would stop it. So when `.git/hooks` holds any file that isn't a `.sample`, `prism update` and `prism hooks install` change nothing and name the files, and `prism doctor` reports it.
- **PRISM never edits a `.githooks` file it did not write.** A `.githooks/pre-commit` or `.githooks/pre-push` without PRISM's marker line is yours, and `prism update` leaves it as it is with a warning.

To run PRISM's hooks from your own, call them from the hook git runs. `pre-push` takes the remote name as its first argument and reads the pushed refs on stdin, so forward both:

```sh
node .claude/hooks/git-hooks/pre-commit.mjs || exit 1
```

```sh
node .claude/hooks/git-hooks/pre-push.mjs "$@" || exit 1
```

Both read the `gitHooks` block in `.ai-skills/config.json` (see [Parameterization](./parameterization.md)) and skip with a notice when it is absent. `prism init`, `prism adopt`, and `prism update` write the block from the formatter and linter your `package.json` already declares, such as Prettier and ESLint, and leave out an entry for a tool you don't have. A key that is already there is never changed. If you call PRISM's hooks from your own and yours already format and lint, set each entry's `command` to `""` so PRISM's hooks skip instead of running the same tools a second time. Deleting the entry doesn't work, because the next update writes it back.

Every detected entry ends its `globs` with excludes for the files PRISM writes, such as `!.claude/**`, `!.prism/**`, `!REVIEW.md`, and `!AGENTS.md`, because your formatter would otherwise fail a commit over PRISM's tab-indented JSON or its generated Markdown. A glob that starts with `!` is an exclude in any entry you write yourself, too. Excluding `AGENTS.md` means your own text in that file skips the formatter as well.

A fresh clone needs the installer run once. Add this line to your repo's own setup step, such as a `prepare` script in `package.json`. It exits 0 on every outcome, including leaving another hooks setup alone and the installer file being absent (it is, if `hosts` later drops both `claude` and `codex`), so it cannot break that step:

```sh
node -e "import('./.claude/hooks/git-hooks/install.mjs').then((m) => m.runInstallCli(), () => {})"
```

In `package.json`, the inner double quotes are escaped:

```json
"prepare": "node -e \"import('./.claude/hooks/git-hooks/install.mjs').then((m) => m.runInstallCli(), () => {})\""
```

A plain `node .claude/hooks/git-hooks/install.mjs` does the same while the file is there, but exits 1 once it's gone, which would fail every install that runs `prepare`.

For CI, `--all` checks every tracked file that matches `gitHooks.preCommit.globs` from disk and exits 1 if the formatter would change any of them:

```sh
node .claude/hooks/git-hooks/pre-commit.mjs --all
```

## The `.bak` conflict-resolution workflow

A `.bak` appears wherever PRISM replaces or removes a file of yours: a PRISM-owned `.prism/` file you edited (see the ownership split below), a file of yours at a name PRISM writes in a platform directory's `rules/`, `architect/`, or other copied areas or in `.claude/hooks/`, a `codex-config.toml` that wasn't PRISM's, a `paths.json` PRISM couldn't read, and a file you changed that `prism eject` removes. They never apply to `AGENTS.md`, `CLAUDE.md`, or a `.githooks/` hook without PRISM's marker, because PRISM never replaces those.

One exception: a skill or agent of yours at the path of one PRISM ships gets no `.bak`, because PRISM leaves it alone, apart from the marked case on an install with no record above. The paths are `prism-*` and `tdd` under `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.claude/agents/`, and `.codex/agents/`. PRISM leaves yours in place, records nothing about it, and `prism eject` leaves it too. An install adopted before PRISM left these alone had its file overwritten with no `.bak`, and that file can't be recovered from PRISM.

### What counts as PRISM-owned

`scripts/ai-skills/ownership.ts` decides this with a glob match, not a guess:

- **PRISM-owned** (subject to `.bak` backup on divergence): `architect/_toolkit/**`, `architect/guides/**`, `spec/adrs/_toolkit/**`, `rules/**`, `templates/**`, `references/**`, `review/**`, `spec/**`, `SPEC.md`.
- **Consumer-owned** (never touched by sync, never backed up): flat `architect/*.md` files, flat `spec/adrs/*.md` files, `architect/manifest.json`, `custom/**`, `plans/**`, `review/stack/**`, `lessons.md`.

The flat-file carve-out matters: `.prism/architect/my-feature.md` is yours — PRISM only manages the `_toolkit/` and `guides/` subdirectories inside `architect/`. Same idea for `spec/adrs/` — your own ADRs at the top level are untouched; only `spec/adrs/_toolkit/` is PRISM's.

### When a `.bak` appears

Each `prism update` (and the sync pass inside `prism adopt`) compares three things for every PRISM-owned file: the incoming PRISM content, what's currently in your repo, and the hash PRISM recorded the last time it wrote that file. A `.bak` gets created specifically when your copy has diverged from what PRISM last wrote — meaning you (or someone) edited a PRISM-owned file directly.

When that happens:

1. Your edited version is copied to `<file>.bak` before the incoming PRISM version overwrites the original path.
2. If `<file>.bak` already exists from an earlier divergence and its content differs from your latest edit, the new copy goes to `<file>.bak.1`, then `.bak.2`, and so on — PRISM never clobbers an earlier snapshot to make room for a new one.
3. The command's output lists every `.bak` path it wrote, so you don't have to go looking for them.

### Resolving a `.bak`

A `.bak` file means: "you customized this file, and the update just replaced it with PRISM's current version." Your options:

- **Keep PRISM's version.** Do nothing further — the live file is already PRISM's latest. Delete the `.bak` once you've confirmed you don't need your edits. PRISM never restores a `.bak` over a live file, and its copy pass leaves a `.bak` out of the platform directories. One an earlier version already copied into `.claude/`, `.codex/`, or `.cursor/` stays there until you delete it.
- **Keep your version.** Copy the `.bak` content back over the live file. On the *next* `prism update`, your restored edits will look diverged again (since they don't match PRISM's incoming content) and will get backed up again before being overwritten — this repeats on every future sync unless you either stop editing that specific file, or move your customization to a consumer-owned location instead (see below).
- **Merge the two.** Diff the `.bak` against the live file and hand-merge whatever from your edit you want to keep into PRISM's new version.

**Should you commit the `.bak`?** No — treat it the same as any other local scratch artifact. `.bak` files are diagnostic output for you to review and resolve, not something the team needs preserved in git history; the original edit is already in your git history from whenever you made it. Delete the `.bak` once you've decided what to do with its content.

**The durable fix, if you keep hitting this on the same file:** if you find yourself repeatedly restoring the same customization to a PRISM-owned rule or template, that's usually a sign the customization belongs in a consumer-owned path instead — `.prism/architect/<topic>.md`, `.prism/custom/**`, or a note in `.prism/plans/` — rather than as a permanent hand-edit to a file PRISM regenerates on every sync.

> [!TIP]
> Run `prism update --dry-run` (or `prism doctor`) before a real update to see which files have diverged and would get a `.bak`, without writing anything. `prism doctor` also pairs each diverged file with any `.bak` siblings already on disk, so you can see backlog from prior updates in one report.

## Taking PRISM back out

`prism eject` reverses what adopt did, using the install record adopt wrote, `.prism/.install-record.json`. It takes PRISM's hook entries, lines, and keys back out of the shared files above and leaves yours, moves back the `.bak` of each `.prism/` file, platform copy, hook runtime file, and `paths.json` adopt replaced, removes the files adopt created, and puts `core.hooksPath` back. On an install adopted before PRISM recorded `.prism/` backups, eject removes PRISM's copy of such a file and your bytes stay at `<file>.bak`, which eject does not name, so move that file back by hand. Most of what you changed after adopt is kept and listed in its output, or copied to `.bak` before removal, and a file that still carries PRISM's marker, such as a skill, goes whole. A repo adopted before the record existed gets a marker-based eject instead, which lists what it can't attribute rather than deleting it. See [Ejecting PRISM](./adopt-prism.md#ejecting-prism) for the full rules.

## Related Pages

- [docs/adopt-prism.md](./adopt-prism.md) — the full adopt/update/eject walkthrough, including `--dry-run`, `prism doctor`, and ejecting PRISM entirely
- [docs/getting-started.md](./getting-started.md) — the zero-to-installed quick start for a fresh repo
- [docs/pattern-ratchet.md](./pattern-ratchet.md) — holding a known bad pattern at its current count, once your team writes its first registry entry
- `.prism/rules/skill-routing.md` — the always-loaded routing table this guide's routing section describes
- `.prism/architect/_toolkit/git-hooks.md` — how the git hooks, the installer, and the push gate fit together
- `.prism/architect/_toolkit/documentation.md` — the doc conventions this page follows
