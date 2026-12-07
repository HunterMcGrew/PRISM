---
title: "Pattern ratchet"
description: "Hold a known bad pattern at or below a recorded count, so it can shrink and never spread: the registry, the baseline, the commit-gate check, and the full scan."
category: "workflow"
audience: "developer-user"
last_updated: "2026-12-07"
---

# Pattern ratchet

## Overview

The pattern ratchet lets you name a bad pattern in your code, record how many copies exist today, and stop that number from going up. Old copies can stay while you clean them up. A new copy fails the scan, and an agent's commit that adds one is denied before it lands, with a message that says what to write instead.

It exists because a rule written in prose stops working once the code around an agent shows the old pattern. An agent copies what it sees, so a counted pattern is held by a check, not by a rule someone has to remember.

Two files in your repo drive it, and both are yours:

- **`.prism/patterns.json`**, the registry: what to count, where, and what to do instead.
- **`.prism/patterns-baseline.json`**, the baseline: the accepted count for each entry.

The ratchet itself is a script PRISM delivers to `.claude/hooks/patterns/ratchet.mjs` on every `prism adopt` and `prism update`. The full spec for its formats, counting rules, and exit codes is [`.prism/architect/_toolkit/pattern-ratchet.md`](../.prism/architect/_toolkit/pattern-ratchet.md). This page walks you through using it.

## Prerequisites

- PRISM adopted or updated, so `.claude/hooks/patterns/ratchet.mjs` exists. It reaches every install, whatever `hosts` your config lists.
- Node.js 20.10 or later, the same version the `prism` CLI needs.
- For the commit-gate check, a Claude Code or Codex host with PRISM's hooks registered. Cursor gets the script but no commit gate, so there only the full scan catches a new copy.

## PRISM never writes a registry for you

Neither file exists until your team writes it. `prism init`, `prism adopt`, and `prism update` never create either one, and neither do any of the personas. An empty registry would be a file every audit scans past with nothing in it, so the registry starts with your first entry and the baseline starts with your first `--update`.

Until then everything stays quiet. With no registry, the scan prints one line and exits 0:

```text
ratchet: no registry at .prism/patterns.json, so there is nothing to check.
```

The commit gate passes every commit after one quick read, with no counting.

What PRISM does write is the command that runs the scan. `prism init`, `prism onboard write-config`, `prism adopt`, and every `prism update` add this key to `.ai-skills/config.json` when it is absent:

```json
{
  "commands": {
    "patterns": "node .claude/hooks/patterns/ratchet.mjs"
  }
}
```

The verify stage runs every `commands` slot that holds a value, so it runs the full scan on every plan-folder ticket. A value you set is kept, so `""` turns the scan off for good. Deleting the key doesn't, because the next `prism update` adds it back. `prism doctor`'s warning about a verify stage that checks nothing ignores this slot, because it checks nothing until you write a registry.

## How to Use

### Step 1 — Add your first registry entry

Pick a pattern your team keeps fixing in review, and a file that already shows the right way. Write `.prism/patterns.json`:

```json
{
  "schemaVersion": 1,
  "entries": [
    {
      "id": "no-legacy-fetch",
      "regex": "legacyFetch\\(",
      "globs": ["src/**/*.ts", "src/*.ts"],
      "replacement": "Call apiClient.get instead.",
      "exemplar": "src/api/orders.ts",
      "reason": "legacyFetch skips the token refresh, so a long session fails its first call after the token expires."
    }
  ]
}
```

Each field is described under [Options](#options). Three things trip up a first entry:

- **`**/` needs at least one directory.** `src/**/*.ts` does not match `src/index.ts`, so list `src/*.ts` as well when you mean both. A glob that misses files counts too few from the start, with no error.
- **The exemplar has to be a file git tracks, and it can't match the entry's own regex.** An example of the fix that still holds the pattern teaches the wrong thing, so the scan fails it.
- **The regex is a JavaScript regular expression inside a JSON string,** so every backslash is doubled.

### Step 2 — Record the baseline with `--update` and commit it

Run the update from anywhere in the repo:

```bash
node .claude/hooks/patterns/ratchet.mjs --update
```

It counts every tracked file the entry's globs cover and writes `.prism/patterns-baseline.json` with today's count:

```text
ratchet: wrote .prism/patterns-baseline.json.
```

```json
{
  "schemaVersion": 1,
  "counts": {
    "no-legacy-fetch": 14
  }
}
```

That number is the point of the ratchet when you can't clean the pattern up yet. The 14 existing copies are accepted, and the 15th is not. Commit the registry and the baseline together. The commit gate judges with the registry already in your last commit, so the commit that adds the first entry is not checked against it.

> [!IMPORTANT]
> Copies of the pattern you add in the same commit as their entry are counted into its baseline, like every copy that came before. Land the entry first, then the work that might add copies.

From here, run `--update` whenever a count falls. It lowers a count that fell, adds a new entry at its current count, and drops an id the registry no longer holds. It never raises a count that rose: it keeps the old value, lists the new copies, and exits 1, because raising it would undo the ratchet. It writes the file only when the bytes change, sorted and tab-indented, so two branches that touch different entries merge cleanly.

### Step 3 — Run the full scan

```bash
node .claude/hooks/patterns/ratchet.mjs
```

It exits 0 when every count equals its baseline:

```text
ratchet: 1 pattern matches its baseline.
```

The scan reads the working tree, so an uncommitted edit to a tracked file counts and an untracked file never does. The verify stage runs this through `commands.patterns`, and you can run it yourself before a push.

## Reading a full-scan failure

A failing scan exits 1 and prints one block per failing entry. Each block ends with the entry's `replacement`, `exemplar`, and `reason`, so whoever hits it learns the fix. A rise or a fall also lists each file that holds a match.

| Failure line                                                                                           | What it means                                                         | What to do                                                                       |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `no-legacy-fetch: 16 matches, above its baseline of 14. Fix the new copies; the baseline never rises.` | Someone added copies.                                                 | Fix the copies in the listed files.                                              |
| `no-legacy-fetch: 12 matches, below its baseline of 14; run ... --update to lower the baseline.`       | Someone removed copies, and the baseline is now looser than the code. | Run `--update` and commit the lower baseline.                                    |
| `no-legacy-fetch: 14 matches and no baseline count; run ... --update to record it.`                    | The entry is new, or the baseline file is missing.                    | Run `--update` and commit the baseline.                                          |
| `baseline: no-legacy-fetch has a count of 14 but no registry entry; run ... --update to drop it.`      | The entry was removed from the registry.                              | Run `--update` and commit the baseline.                                          |
| `no-legacy-fetch: exemplar src/api/orders.ts is missing, untracked, binary, or not a regular file.`    | The exemplar moved or was never committed.                            | Point `exemplar` at a tracked file that shows the fix.                           |
| `no-legacy-fetch: exemplar src/api/orders.ts matches its own pattern 1 time.`                          | The example of the fix still holds the pattern.                       | Fix the exemplar, or pick another file.                                          |
| `no-legacy-fetch: timed out after 10000 ms, so its count is unknown.`                                  | The regex ran past its time budget, often from heavy backtracking.    | Simplify the regex or narrow the globs, or raise the budget with `--timeout-ms`. |

The `...` in the table stands for the script's path, which the real line spells out from the repo root, so you can copy the command as printed.

Exit 2 means the scan couldn't run at all: a usage error, a registry or baseline that doesn't validate, a registry or baseline reached through a symlink or not a regular file, or a directory outside a git repo. A file that doesn't validate prints a header line, then one line per problem, each naming the entry and the field at fault. Fix every line, not only the first.

## Reading a commit-gate deny

When an agent commits through Claude Code or Codex, the commit gate counts each changed file the registry covers, before and after the commit. A count that rises in any file is denied, and the deny reads like this:

```text
Commit gate (ratchet): The commit raises a pattern count the ratchet holds: src/api/users.ts: no-legacy-fetch 0 -> 1. Remove the new copies. no-legacy-fetch: Call apiClient.get instead. Exemplar: src/api/orders.ts. Why: legacyFetch skips the token refresh, so a long session fails its first call after the token expires.
```

Each rise reads `<path>: <id> <before> -> <after>`. The fix is the `replacement`, with the exemplar to copy from. A rename is compared with the file it came from, so moving a file that already holds copies passes. A file git can't pair with its source, because it was moved and heavily edited in one commit, counts as new, and the deny then adds: commit the pure rename first, then the edit.

The gate also denies three changes to the files themselves:

- **A registry or baseline that doesn't validate,** quoting each problem.
- **A loosening,** meaning a commit that removes an entry or changes its `regex`, `flags`, or `globs`. On a branch whose plan has tasks, the commit needs a task that lists `.prism/patterns.json`. On any other branch, the commit holds only the registry and the baseline, so the loosening is a commit of its own.
- **A baseline count raised by hand,** unless the same commit adds that entry or changes its `regex`, `flags`, or `globs`.

The gate is a check on agents, not a wall. A commit you make from your own terminal never reaches it, and neither does the commit that concludes a merge, cherry-pick, or revert. It has a 5-second budget, and when it can't finish, or hits its own error, it lets the commit through with one stderr line starting `commit gate: ratchet`. A commit that lowers a count passes silently. The full scan is what catches all of those, which is why it belongs in CI. The ordering and the budget are in [`.prism/architect/_toolkit/pattern-ratchet.md`](../.prism/architect/_toolkit/pattern-ratchet.md) § Commit gate.

## Adding the scan to CI

PRISM writes no CI file into your repo, so add the step yourself. In GitHub Actions:

```yaml
- uses: actions/checkout@v4
- uses: actions/setup-node@v4
  with:
    node-version: 20
- run: node .claude/hooks/patterns/ratchet.mjs
```

The script has no dependencies to install, and it lists files with `git ls-files`, so a shallow checkout is enough. With no registry it exits 0, so the step is safe to add before your first entry. If your CI already runs each `commands` slot from `.ai-skills/config.json`, it picks up `commands.patterns` with no change.

## Retiring an entry

When an entry's count reaches 0 and you want to stop watching it, or the pattern stops mattering:

1. Remove the entry from `.prism/patterns.json`.
2. Run `node .claude/hooks/patterns/ratchet.mjs --update`, which drops its id from the baseline.
3. Commit the two files. Removing an entry is a loosening, so on a branch whose plan has tasks they go under a task that lists the registry, and on any other branch in a commit of their own.

An entry at 0 costs little to keep, and keeping it stops the pattern coming back. Retiring is a call for a person, so Zoe names zero-count entries and leaves the choice to you.

## Changing a detector

Changing an entry's `regex`, `flags`, or `globs` is a loosening to the commit gate, whichever way the count moves, so the commit follows the same rule as retiring: under a task that lists the registry on a branch whose plan has tasks, and alone on any other branch.

- **When the new detector finds fewer matches,** commit the change and run `--update`, which lowers the count.
- **When it finds more,** `--update` can't help, because it never raises a count. Either raise the entry's count by hand to what the full scan reports, in the same commit as the detector change, which the gate allows, or retire the entry and add it back under a new `id`, which `--update` then records at its current count.

## What the retro and Zoe do with the registry

**Iris, the retro, proposes entries.** At plan close she looks at each open review-miss class, a kind of mistake review keeps catching. When the misses come from two or more different PRs and one regex over a set of globs can catch the mistake, her first proposed fix is a registry entry, written out as JSON. She never writes it into the registry or the baseline herself: you approve it, and it becomes a follow-up whose commit adds the entry, runs `--update`, and marks the class resolved. A repo with no registry gets one then, holding that first entry. The rules are in [`.prism/architect/_toolkit/lesson-promotion.md`](../.prism/architect/_toolkit/lesson-promotion.md) § Review-miss fix ladder.

**Zoe, the audit, reports where each entry stands.** A full audit includes a pattern registry section, and asking Zoe for her `patterns` mode runs that section alone. She reads the ratchet's own report (`ratchet.mjs --report --json`) rather than counting herself, and lists each entry's count beside its baseline. She flags an exemplar that is missing or matches its own pattern, and an entry that timed out, and names each zero-count entry as a keep-or-retire call. She never edits either file. The details are in [`.prism/architect/_toolkit/audit-workflow.md`](../.prism/architect/_toolkit/audit-workflow.md) § Pattern registry lane.

## What Ren does with the registry

Ren, the refactor scout (`prism-refactor-scout`), finds logic copied across files. He feeds the registry from that side and helps you shrink it. Like the retro and Zoe, he never writes the registry, the baseline, or any source file, makes no commit, and files no ticket. Everything he produces is a report under `.prism/refactor/`. The shapes are in [`.prism/architect/_toolkit/refactor-workflow.md`](../.prism/architect/_toolkit/refactor-workflow.md) § Registry proposals and § Burn-down.

### Registry proposals

Each scan's report has a `## Registry proposals` section. Every duplicate candidate the run read that meets its threshold gets either an entry proposal or one line saying why there is none.

- **A proposal** is the entry written out as JSON, with its `id` set to the candidate's concept name, so a later scan can tell the concept is already registered. Under it are the regex's matches per file, which cover every copy, and a line confirming the exemplar has zero matches.
- **Ren proposes only when one regex matches every copy and no other file, and an exemplar exists.** The exemplar is a tracked file that already does it the agreed way, such as the shared helper the copies should call, and never one of the copies. When either test fails, the line names it.
- **A candidate you declined gets a `declined` line,** because a proposal would override your call. A concept whose name is already an `id` in the committed registry gets a `registered` line instead of a second proposal.

To adopt a proposal, take it to `prism-architect` and then `prism-intent`. An entry changes what every agent's commit is checked against, so it is reviewed like code.

### Running a burn-down

`burn-down` asks Ren to plan the cleanup of one registry entry. Run "Ren, run the refactor scout: burn-down", optionally naming an entry id. He reads the ratchet's `--report --json` and proposes one entry above 0: the one you named, or else the one whose copies sit in the fewest files. He skips, with the reason, an entry that timed out, whose exemplar isn't `ok`, whose count differs from its baseline, or that another branch is already burning down.

The report's `## Burn-down` section names the entry, its count and baseline, each file with its count, and the entry's `replacement` and `reason`. Counts come from the working tree, so the section names the commit it counted. When Ren's per-file counts don't add up to the ratchet's total, the section says so and uses the ratchet's number, which is the one the baseline records.

It also gives the PR shape. Each burn-down is one PR for one entry, from a `size: small` intent whose outcome reads "`<id>` drops from N to M" and that holds the line `burn-down: <id>`. The PR runs `--update` after its last merge of the default branch and commits the lowered baseline. A cleanup too big for a small ticket splits its files into batches, one PR each, merged one after another.

That `burn-down: <id>` line is how Ren spots a cleanup in flight. He searches every pushed branch for an intent holding it whose plan isn't closed yet, and skips that entry. Two PRs that shrink the same entry would each write its baseline without the other's fixes.

### Cadence

Ren runs only when you invoke him. A scan's close names each entry above 0 with no burn-down in flight and offers `burn-down`, so a team that wants a steady pace runs one burn-down per scan. An entry that reaches 0 stays in the registry until Zoe's keep-or-retire call, because it still stops new copies from coming back.

## Removing `commands.patterns` after `prism eject`

`prism eject` removes the hook runtime files PRISM delivered, `.claude/hooks/patterns/ratchet.mjs` among them, but it leaves the keys the config fill added to `.ai-skills/config.json`. After an eject, delete `commands.patterns` from your config, and the CI step if you added one, so nothing that still reads your config runs a file that is gone. Eject's full order is in [`.prism/architect/_toolkit/consumer-sync-flow.md`](../.prism/architect/_toolkit/consumer-sync-flow.md).

## Options

### Registry entry fields

**`id`** (required)
The entry's name, in kebab-case and unique in the registry. The baseline keys its count by this id.

**`regex`** (required)
A JavaScript regular expression. Every match counts, and a zero-width match such as a lookahead counts each place it matches. It is rejected when it doesn't compile or when it matches the empty string.

**`flags`** (optional)
Any of `i`, `m`, `s`, and `u`, each at most once. The ratchet adds `g` itself.

**`globs`** (required)
A non-empty list of repo-relative globs, in the same dialect as the architect routes in `.prism/architect/manifest.json`. A glob can't be absolute, hold a `..` segment, a `{`, or a `\`, because braces never expand and paths are matched with forward slashes. The registry and the baseline are never counted, whatever the globs say.

**`replacement`** (required)
What to write instead, printed with every failure and deny.

**`exemplar`** (required)
A tracked file that already does it right. It follows the same path rules as a glob.

**`reason`** (required)
Why the pattern matters, printed with every failure and deny.

**`lintRule`** (optional)
The name of a lint rule that covers the same pattern, for your own reference. It is checked to be a string and never run.

The top level holds `schemaVersion: 1` and `entries`, and any other key at either level is rejected, so a typo such as `flag` for `flags` fails instead of being ignored.

### Command flags

| Command             | Exits 0 when                                                        | Exits 1 when                                                      |
| ------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| no flag (full scan) | every count equals its baseline                                     | any failure in [the table above](#reading-a-full-scan-failure)    |
| `--update`          | the baseline was written or already current, with nothing to report | a rise, a timeout, or an exemplar failure, after writing the rest |
| `--report --json`   | always                                                              | never                                                             |

**`--timeout-ms <n>`** sets the time budget for each entry, in milliseconds, in any mode. The default is 10,000. It counts the child process's startup too, so a very small budget can time out a healthy entry.

**`--report --json`** prints one line of JSON, `{ "schemaVersion": 1, "entries": [...] }`, with each entry's `id`, `count`, `baseline`, `exemplar` (`"ok"`, `"missing"`, `"matches-own-pattern"`, or `"unknown"`), and `timedOut`. `count` is `null` for an entry that timed out, and `baseline` is `null` when the baseline holds no count for it. It's the form to read from another tool.

### Config key

**`commands.patterns`** in `.ai-skills/config.json`
The full-scan command the verify stage runs. Default: `node .claude/hooks/patterns/ratchet.mjs`, added when the key is absent. Set it to `""` to turn the scan off. A custom command is kept as you wrote it.

## Tips & Gotchas

- **A count is per file, summed per entry.** The commit gate compares each changed file on its own, so moving a copy from one covered file to another in one commit still denies the file that gained it.
- **An uncommitted copy counts in the scan.** Run the scan on a clean tree when you want the committed state.
- **A registry that doesn't validate at your last commit switches the gate off** for that check, with one stderr line, so unrelated work isn't blocked. The full scan still exits 2 on it, which is one more reason to run the scan in CI.
