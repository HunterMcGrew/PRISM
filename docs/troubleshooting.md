---
title: "Troubleshooting"
description: "Fixes for the most common prism adopt, update, eject, and build failures, and for an agent command a PRISM hook denied — start with prism doctor."
category: "getting-started"
audience: "developer-user"
last_updated: "2026-12-07"
---

# Troubleshooting

Start here whenever `prism adopt`, `prism update`, `prism eject`, or a build step doesn't do what you expected.

> [!TIP]
> Run `npx @huntermcgrew/prism doctor` first, before anything else on this page. It's read-only — it never writes a file — and it runs every check in one pass, so most of the failures below show up in its findings before you'd otherwise notice them. See [Check install health with `prism doctor`](./adopt-prism.md#check-install-health-with-prism-doctor) for what it checks.

## `prism adopt` refuses to run

**Symptom:** `adopt` exits with an error instead of writing anything, mentioning a sync record already exists.

**Cause:** `prism adopt` is a first-contact command. If `.prism/` already has a `.sync-manifest.json` — meaning `adopt` (or a prior `update`) has already run successfully in this repo — a second `adopt` refuses to proceed rather than risk re-seeding on top of an established install.

**Resolution:** you almost certainly want `prism update`, not `adopt`, at this point — `update` is the steady-state command for pulling in PRISM's latest content into a repo that's already adopted. To start over, run `prism eject --yes` first, then `adopt`. Eject reads the sync manifest to know which `.prism/` files are PRISM's, so deleting `.sync-manifest.json` by hand lets adopt run again but leaves eject nothing to work from.

## `update` produced `.bak` files

**Symptom:** after running `prism update`, you see one or more `<file>.bak` (or `.bak.1`, `.bak.2`, …) files under `.prism/` or in a platform directory such as `.claude/rules/`.

**Cause:** this is expected, not an error. A `.bak` appears when a PRISM-owned file has diverged from what PRISM last wrote — meaning you or someone on your team edited it directly. Rather than silently overwriting your edit, PRISM copies your version to `.bak` first, then writes its current content to the original path. Your edit isn't lost; it's sitting right next to the new file.

**Resolution:** decide what to do with each `.bak` — keep PRISM's new version (delete the `.bak`; PRISM never restores one over a live file or copies one into a platform directory), restore your version (copy the `.bak` content back over the live file — note this will diverge again on the next update), or hand-merge the two. If you find yourself repeatedly restoring the same edit to the same PRISM-owned file, that's a sign the customization belongs in a consumer-owned path instead (`.prism/architect/<topic>.md`, `.prism/custom/**`) rather than as a standing hand-edit to a file PRISM regenerates every sync.

For the full walkthrough — including how to preview which files would get a `.bak` before running a real update — see [docs/adopting-into-existing-repos.md § The `.bak` conflict-resolution workflow](./adopting-into-existing-repos.md#the-bak-conflict-resolution-workflow).

## `prism doctor` reports missing PRISM skill or agent files

**Symptom:** `doctor` exits non-zero with a `projected-roster` error naming paths such as `.claude/skills/prism-review/SKILL.md`.

**Cause:** something in your repo removed skills or agents that `adopt` and `update` projected. The usual cause is another skill generator that marks its own output with the same `.ai-skill-generated` file and prunes every marked directory it didn't write, PRISM's included.

**Resolution:** run `prism update`, which projects them again. If they keep disappearing, the other generator is pruning them on its own runs, so set it to skip `prism-*` names. On a repo with no install record that was last synced by a different PRISM version, `doctor` reports the same paths as a warning instead, because the newer roster can name a skill your install never had.

## `prism eject` left files in place

**Symptom:** after `prism eject --yes`, some PRISM files are still in your repo, and the output lists them under **Kept**, **Unattributed**, or **Refused install-record entries**.

**Cause:** eject removes only what it can show PRISM put there, and each list says why something stayed:

- **Kept** — PRISM changed it and you changed it again after adopt, such as a setting you edited or a file that no longer carries PRISM's marker, so eject left your version.
- **Unattributed** — the repo has no install record, because it was adopted before the record existed, and the file carries a PRISM signal another tool could write too, such as a `codex-config.toml` with the generated header.
- **Refused install-record entries** — the record names a path outside the ones adopt writes, through an absolute path, a `..` segment, or a symlink, so eject didn't touch it.

**Resolution:** review each listed path and delete what you recognize as PRISM's by hand. A `.bak` that eject names holds your copy of a file it removed. If the output says `No .sync-manifest.json found — nothing to eject.`, the sync manifest is gone, and eject needs it to know which `.prism/` files are PRISM's, so restore it from git first. [Ejecting PRISM](./adopt-prism.md#ejecting-prism) has the full rules.

## `npx` on a packed tarball exits 126

**Symptom:** running PRISM from a local tarball by its absolute path, such as `npx --yes /tmp/huntermcgrew-prism-<version>.tgz adopt`, fails with `Permission denied` and exit code 126.

**Cause:** npx treats the absolute tarball path as the command to run, so the shell tries to execute the `.tgz` file itself. On npm 12.2.3 a relative path such as `./huntermcgrew-prism-<version>.tgz` is read as a package and runs, so only the absolute form fails there. This is npm's behavior, not PRISM's, and it can change between npm versions.

**Resolution:** use the form `npx --package <tgz> prism <command>`, which names the tarball with `--package` and the command with PRISM's bin name, `prism`. It works with an absolute or a relative path:

```bash
npx --yes --package /tmp/huntermcgrew-prism-<version>.tgz prism adopt
```

PRISM's own test suite runs this form against a freshly packed tarball.

## Leftover-token build failure

**Symptom:** a build step fails with an error naming an unsubstituted `${TOKEN}`-style placeholder in generated output — or you notice a literal `${PROJECT}` or similar sitting in a skill file that should have been replaced with your project's actual name.

**Cause:** PRISM's skill content is written with tokens that get substituted from your `.ai-skills/config.json` at build/sync time. If a field the substitution step expects is missing, misnamed, or the wrong shape in your config, the token has nothing to substitute with and survives into the generated output — where a guard catches it and fails the build rather than shipping a broken skill.

**Resolution:**

1. Run `prism doctor` — it validates your `.ai-skills/config.json` against its schema and, if the config itself is invalid, names the offending field directly (for example, `/ticketSystem/kind: must be one of [...]`) rather than leaving you to trace the failure back from generated output.
2. If `doctor` reports the config as valid but you still see a leftover-token failure, check that every field the failing token depends on is actually populated — a structurally valid config can still be missing a value a specific token needs.
3. Both `prism adopt` and `prism update` also validate your config against the schema *before* writing anything — so a structurally invalid config is caught upfront as a hard refusal, not mid-write. Run either command with `--dry-run` first if you want to see this validation happen without risking a partial write.

## Atlas names a path or command your install doesn't have

**Symptom:** Atlas's onboarding session stalls or errors out naming `scripts/ai-skills/lib`, a `config.schema.json` it expects at your repo root, or a `pnpm prism:build` command that doesn't exist in your `package.json`.

**Cause:** these are toolkit-checkout paths — they exist in a cloned PRISM repo, not in an npm install, where PRISM's code lives inside `node_modules` and is reachable only through the `prism` CLI. Your install predates the fix that taught Atlas to branch its procedure on install context, so it's still running the toolkit-only script.

**Resolution:** run `npx @huntermcgrew/prism@latest update` to pull the fixed onboarding content into your repo, then run `npx @huntermcgrew/prism doctor` and check the reported version to confirm you're current before re-running Atlas.

## Pre-manifest install fallback

**Symptom:** you're working in a repo where `.prism/.sync-manifest.json` doesn't exist yet, but `.prism/` has some content in it (for example, if `.prism/` was hand-copied, or adopted with an older PRISM version before the manifest existed).

**Cause:** PRISM's update logic is built around comparing three states for every file — the incoming content, what's on disk, and the recorded hash from the manifest. With no manifest, there's no recorded hash to compare against, so PRISM treats the file the same way it would treat a first-time write: if a consumer file already exists at that path, it's left alone (or backed up before being overwritten, depending on the command); there's no "assume everything is safe to clobber" fallback.

**Resolution:** run `prism doctor` to confirm the current state (it will report the missing manifest as a finding), then run `prism update` — it handles the missing-manifest case as part of its normal first-sync path and will (re)write the manifest as part of that run. If you're unsure whether existing `.prism/` content is safe to sync over, run `update --dry-run` first to preview exactly what would be written, skipped, or backed up before committing to a real run.

## Windows notes

PRISM's CI runs a full check on both `ubuntu-latest` and `windows-latest` (see `.github/workflows/prism-check.yml`), and the repo carries a `.gitattributes` entry (`* text=auto eol=lf`) that normalizes line endings to LF on checkout — including on Windows, where git's default `core.autocrlf=true` would otherwise convert files to CRLF. This matters because PRISM's build does a byte-exact comparison between generated output and committed source; without the LF normalization, a Windows checkout could show phantom drift purely from line-ending differences that have nothing to do with actual content changes.

If you're adopting PRISM into a Windows-based repo and see unexpected file-drift findings from `prism doctor` or a `prism:check`-style build comparison, confirm your own repo's line-ending handling (`.gitattributes` or `core.autocrlf`) isn't fighting PRISM's LF normalization before assuming it's a real content divergence.

A dispatched stage on Windows needs Git Bash. Every dispatched stage's tool list names `Bash` and not `PowerShell`, and Claude Code offers the `Bash` tool on Windows only when Git Bash is installed. Without it, a stage such as verify or review is expected to load with no shell and report no error, because a tool the host lacks is dropped from the list without a warning. That prediction comes from a Linux probe and is untested on Windows. See [hook-runtime.md § Stage tools](../.prism/architect/_toolkit/hook-runtime.md#stage-tools).

## A PRISM hook denied an agent's command

On Claude Code and Codex, PRISM's agent hooks stop some agent actions before they run, and the deny message names what clears it. Cursor gets no agent-hook registration, so nothing denies there. Git hooks are separate: they run for anyone who commits once they are installed, and installing them needs `claude` or `codex` in `hosts`. On Codex, a hook fires only once you trust the project's `.codex/` layer and review each hook definition.

| Gate | What it stops | What clears it |
| --- | --- | --- |
| Write gate | An edit, delete, or command on a path a manifest route covers, before the route's docs are read | Run each `cat` the message names as its own command, or a `Read` with no offset or limit. A deny on a PowerShell command names a `Read` per doc instead, because a PowerShell command earns no read credit |
| Umbrella speed bump | A new heading in a doc on the manifest's `umbrellas` list. A fresh install lists the rule files there, so a new heading in a rule file stops too | Retry the same edit, after asking whether the section belongs in its own routed doc |
| Secrets gate | Reading a `.env` file other than `.env.example`, a `.pem` or `.key` file, or anything under a `secrets` folder | `node .claude/hooks/env-keys.mjs <file>` prints the key names without values, or read `.env.example` |
| Commit gate | A commit with `-a`, `--no-verify`, or no paths named, or more than one commit in a command; a push with `--no-verify`; a `.ai-skills/config.json` that doesn't parse, or a rejected `stopPaths` or `testGlobs` value. On a folder-plan branch, also a removed test line, a contract-path change, or a dependency change with no task allowing it. On a branch whose intent says `size: small`, also a commit that takes the branch past the small limits | Name the paths after `--`, or commit through `node .claude/hooks/plan/commit.mjs "<subject>" <paths>`. For the task checks, list the file under a task with `behavior change:` or `new dependency:`, or under any task for a contract path, and give the commit a `T<n>:` subject, because on a standard branch a subject that names no task gets no allowance. On a small branch, which has no tasks, a removed or edited test line is allowed by a `behavior change:` line in `plan.md`, after the template comment and above `## Verification`, written in its own command before the commit, or the ticket goes on as a standard one. For the size deny, or to go on as standard, set `size: standard` in `intent.md`, ask the person for a fresh `approve` of the intent, and commit the intent. Then `rm` the small `plan.md` and commit the deletion through `commit.mjs` as a `plan:` commit, so the ticket goes on as a standard one and the plan stage writes a full `plan.md`. Fix `.ai-skills/config.json` when the gate names an unparsable file or a rejected `stopPaths` or `testGlobs` value |
| Pattern ratchet (in the commit gate) | A commit that raises a pattern count in a file `.prism/patterns.json` covers, or that loosens or breaks the registry or baseline. It runs only once your team writes a registry | Write the entry's `replacement` instead, copying from its `exemplar`, both named in the deny. A loosening goes under a task that lists `.prism/patterns.json` on a branch whose plan has tasks, and in a commit of its own on any other branch. See [Reading a commit-gate deny](./pattern-ratchet.md#reading-a-commit-gate-deny) |
| Approve guard | An agent running the approval script, or editing a chain file's approval lines | The person says `approve` in chat, then the agent runs exactly `node .claude/hooks/plan/approve.mjs <file>`. Or the person runs it in a terminal and presses `y` |
| Brief gate | A subagent brief to a workflow stage over 15 non-blank lines, or with an override phrase | A short brief naming what the stage reads, the worktree, and the report shape, with longer detail moved into `plan.md`. On Codex it only logs |
| Cleanup-pass hold and push gate | The first commit on each HEAD is held once, and a push is denied when lint or format fails. Both are on in a new install, and in an existing one after its next `prism update`, through `hooks.commitCleanupPass` and `hooks.pushVerification` in `.ai-skills/config.json` | Read `.prism/references/cleanup-pass.md` and retry the commit, and fix what lint or format reports before pushing. To turn a gate off, set its key to `false`, because a deleted key comes back at the next update |
| Git hook failure | Not a deny from an agent hook. The configured `gitHooks.preCommit` command failed on a staged file, or the `gitHooks.prePush` command failed, so the commit or push stops. A command PRISM detected runs through the package runner, such as `pnpm exec prettier`, so in a clone that hasn't installed its packages it fails here rather than skipping, unless the package manager installs them first, as pnpm 12 does when online | Fix what the command printed, such as running the `fix` command the message shows, or install the packages, then commit or push again. Don't reach for `--no-verify` |
| Git hooks skipping | Not a deny. The pre-commit or pre-push hook prints a skip notice because `gitHooks` has no block, no `command`, or no `globs` in `.ai-skills/config.json`, or no glob that isn't a `!` exclude, or the tool isn't installed. PRISM writes the block only for a formatter or linter the repo declares, and `""` as a `command` is the off switch | Set `command` and `globs` under `gitHooks.preCommit` or `gitHooks.prePush`, or install the tool |
| Git hooks left alone | Not a deny. `prism doctor` reports another hooks setup, such as `core.hooksPath` set to `.husky`, so PRISM's git hooks are not active by design | Keep your setup, or remove the other hooks path and run `prism hooks install` |

Two environment switches turn gates off. `PRISM_HOOK_DENY_DISABLE=1` turns off every deny except the secrets gate's and the approve guard's, and `PRISM_HOOK_DISABLE=1` stops every hook except those two. The commit gate denies a command that sets either one, and the git hooks read neither. For the detail behind each gate, see [hook-runtime.md](../.prism/architect/_toolkit/hook-runtime.md).

## The pattern ratchet's full scan fails

`node .claude/hooks/patterns/ratchet.mjs`, which the verify stage runs through `commands.patterns`, exits 1 with one block per failing entry. Two failures surprise people most:

- **`<id>: 12 matches, below its baseline of 14; run ... --update to lower the baseline.`** Someone fixed copies, which is good, but the baseline now allows more than the code holds. Run `node .claude/hooks/patterns/ratchet.mjs --update` and commit the lower baseline.
- **`<id>: timed out after 10000 ms, so its count is unknown.`** The entry's regex ran past its time budget, often from heavy backtracking. Simplify the regex or narrow its globs, or raise the budget with `--timeout-ms`.

Every other failure line, and exit 2, is in [Reading a full-scan failure](./pattern-ratchet.md#reading-a-full-scan-failure). To turn the scan off, set `commands.patterns` to `""` in `.ai-skills/config.json`, because a deleted key comes back at the next update.

## Related pages

- [docs/what-prism-writes.md](./what-prism-writes.md) — the full inventory of paths PRISM can create or modify, and which are safe to hand-edit
- [docs/adopting-into-existing-repos.md](./adopting-into-existing-repos.md) — coexistence rules and the full `.bak` conflict-resolution workflow
- [docs/adopt-prism.md](./adopt-prism.md) — the full adopt/update/eject command reference, including `--dry-run`
- [docs/publishing-prism.md](./publishing-prism.md) — packing and smoke-testing a release tarball
- [docs/pattern-ratchet.md](./pattern-ratchet.md) — the registry, the baseline, and every ratchet failure and deny
- [SECURITY.md](../SECURITY.md) — the trust model and how to report a security issue
