# Refactor Workflow

The ledger Ren (`prism-refactor-scout`) keeps under `.prism/refactor/`: the shape of each file in it, the registry and burn-down proposals its reports carry, and why the ledger works the way it does. How a run proceeds lives in the skill source at `.ai-skills/skills/prism-refactor-scout/`. Zoe's cadence audit of `.prism/` is [`audit-workflow.md`](./audit-workflow.md), the doc this one is modeled on.

A manifest route sends `.prism/refactor/**` here, so on a host with the write gate a run reads this doc before its first write to the ledger. A new install's `manifest.json` carries the route, and an existing install adds it by hand, because `prism update` never rewrites that file.

## Layout

- `.prism/refactor/candidates/<concept>.md`: one file per concept, whatever its status.
- `.prism/refactor/index.json`: a cache rebuilt from the candidate files.
- `.prism/refactor/reports/<YYYY-MM-DD>.md`: one report per run. A later run on the same date writes `<YYYY-MM-DD>-2.md`, then `-3`, so each run keeps its record.

The folder and each file in it are created by the first run that writes there, per `.prism/rules/lazy-artifacts.md`. With `reviewIgnore` unset in `.ai-skills/config.json`, the review raises no finding on a report, which records one run. A repo that sets its own `reviewIgnore` adds `.prism/refactor/reports/**` to it by hand, because a set list replaces the defaults and `prism update` never changes it. Candidate files and the index stay reviewable, because they make claims about the code that can be wrong.

Ren's state lives in this folder rather than a `.prism/<persona>-state.json` file, because the index only makes sense beside the candidates it is rebuilt from.

## Candidate file

`<concept>` is a kebab-case name for what the code decides, such as `is-external-link`. The key is the meaning and not the text, because near-twins written differently, an origin comparison in one file and a protocol regex in another, are the copies a text matcher misses and the ones that drift into separate bugs.

```markdown
---
concept: is-external-link
status: open
copies: 3
first_seen: 2026-12-06
---

## Meaning

Whether a link leaves the current site.

## Copies

- `src/links/nav-link.mjs` `isExternalNavHref`: compares origins.
- `src/cards/card-link.mjs` `cardLinkIsExternal`: a protocol regex and a host check.
- `src/footer/footer-links.mjs` `isOffsiteFooterLink`: `startsWith` and a hostname check.

## Why one shared piece

Three surfaces answer one question three ways, so a fix to one leaves two wrong. Opened at 3 copies of similar code.
```

The frontmatter holds one unquoted `key: value` line per field, so a person can edit it by hand and a check can match a whole line.

- **`status`** is `open`, `declined`, or `promoted`. A run leaves any other value untouched and names the file under the report's Unknown status.
- **`copies`** is the number of copies under `## Copies` at the last scanned commit. A copy whose file or symbol is gone is dropped.
- **`first_seen`** is the date the candidate opened.
- **`declined_at`, `declined_copies`, and `decline_reason`** appear once the candidate is declined.
- **`promoted_to`** appears once it is promoted, and holds the intent's path.

`## Why one shared piece` names the shared state or the drift risk, and which threshold opened the candidate. The thresholds are the Duplication bullet in `.prism/review/architecture.md`, read at run time, so the review and Ren can't disagree about what counts.

## Status

- **`open`.** A candidate that falls below its threshold stays `open` and is reported as below threshold.
- **`declined`.** A person declines by setting `status: declined` and a `decline_reason` in the file, or by asking Ren during a run. Ren writes `declined_at` and `declined_copies`, today's date and the current count, or fills whichever is missing after a hand edit. A run never changes a declined status or its reason, because the decline is a person's ruling. It reports a declined candidate only when `copies` rises above `declined_copies`, with both counts. Reopening is the person setting `status: open`.
- **`promoted`.** Once an intent under `.prism/plans/` cites the candidate's path, the run sets `status: promoted` and `promoted_to`. Ren's handoff passes that path to `prism-architect` and then `prism-intent`, so it lands in the intent with no change to either. A tracker ticket for an unpicked candidate would hold the `open` state in a second place that drifts from this one.

## index.json

```json
{
  "schemaVersion": 1,
  "last_scanned_sha": "<40-character sha>",
  "last_scanned_at": "<ISO 8601>",
  "files": { "src/links/nav-link.mjs": ["is-external-link"] }
}
```

- **`schemaVersion`** is an integer. A value above 1 stops the run, as Zoe's state file does, because an older skill can't read a newer shape safely.
- **`last_scanned_sha`** is the commit the run scanned. It is written only after the candidate files and the report, so a run that fails partway leaves the old sha, and the next run rereads the files it missed.
- **`last_scanned_at`** is when that write happened.
- **`files`** maps each path to the concepts whose candidates list it, in every status.

The index is a cache. Each run rebuilds `files` from the candidate files, and when the two disagree the candidates win, so losing the index costs one full scan and nothing else. A script that maintains it was rejected: it would need its own delivery and tests for a file only Ren reads, and the candidate files already hold everything it derives.

**Which commit a run scans.** S is the tip of `origin/<defaultBranch>` after a fetch, and every file is read with `git show S:<path>`, never from the working tree. A feature branch's sha leaves the history once it squash-merges, which would force a full scan on the next run, and the working tree holds edits no commit holds. A run scans the whole tree when `index.json` is missing, has no `last_scanned_sha`, or records a sha that names no commit or is not an ancestor of S, and the report names which.

## Report

The header gives the scan mode and its reason, the range as <last 8>..<S 8> or a full scan as full at <S 8> (the first 8 characters of each sha), written as plain text with no backticks because a check matches the phrase literally, and the ref the run used, including when a failed fetch left it unrefreshed. The sections follow, each a heading:

- **Scanned:** the files read because they changed, or because a candidate that lists a changed file lists them. A full scan lists every file it read.
- **Searched:** the files an incremental run read after searching S for copies of a new concept in unchanged files.
- **New**, **Grown**, **Declined and grown**, **Below threshold**, **Promoted**, and **Unknown status**, which names each candidate whose `status` is none of the three.
- **Registry proposals:** each candidate the run read that meets its threshold, whatever its status, gets one entry proposal or one line naming why there is none (§ Registry proposals).
- **Burn-down**, on a `burn-down` run only (§ Burn-down).

A check reads each section from its heading to the next heading, so a section holds no heading of its own, and one with nothing under it reads `none`. A last line counts the candidates that did not change.

## Registry proposals

A proposal is an entry in the registry's shape, per [`pattern-ratchet.md`](./pattern-ratchet.md) § Files, written as JSON whose `id` is the candidate's `concept`, so a later run can tell the concept is registered. Under it go the regex's matches at S per file, which cover every copy under `## Copies`, and a line confirming the exemplar has zero matches. `## Copies` lists only files with at least one match at S, and nothing else, not even with a note.

Ren proposes only when a regex, tested with `git grep -P` at S over each glob written as `:(glob)<glob>` (§ Burn-down), matches every copy and no other file, and an exemplar exists: a tracked file at S that answers the same question the agreed way, such as the shared piece a promoted candidate became, and is never a copy. The exemplar is the file that defines and exports the shared function the copies should call; a file that only imports or calls it is never the exemplar. Otherwise the line names the test that failed, so a person sees why the candidate stays the only record. A declined candidate's line says `declined`, because a proposal would override the person's call, and a concept that is already an `id` in `git show S:.prism/patterns.json` gets a `registered` line instead of a second proposal. Ren never writes the registry: a person takes a proposal to `prism-architect`, then `prism-intent`, because an entry is reviewed as code.

## Burn-down

`burn-down [<entry-id>]` runs the engine, `.claude/hooks/patterns/ratchet.mjs` or else `scripts/ai-skills/hooks/patterns/ratchet.mjs`, with `--report --json`, and with no registry the section says so. It skips, with the reason, an entry that timed out, whose exemplar is not `ok`, whose count differs from its baseline, or that is in flight. Of the rest above 0 it proposes one: the one named, or else the one whose copies sit in the fewest files.

The proposal names the entry on one line with its count and baseline, each file with its count, the entry's `replacement` and `reason`, and the PR shape: one PR for this entry, from a `size: small` intent whose outcome is "`<id>` drops from N to M" and which holds the line `burn-down: <id>`. The PR runs `ratchet.mjs --update` after its last merge of the default branch and commits the baseline. A fix past the small size splits the files into batches, one PR each, merged one after another.

**Per-file counts.** The engine counts the working tree, not S, so the section names the HEAD commit it counted and S, each as its first 8 characters, even when they are equal. Each count is the output lines of `git grep -o -P` per file, with `-i` for the `i` flag, over each glob written as `:(glob)<glob>`, because a plain pathspec's `*` crosses `/` where `compileMatcher`'s stays in one directory. `-c` would count matching lines, not matches. When the sum differs from the engine's count, the proposal says so and uses the engine's, which is the one the baseline records. The causes: the `m`, `s`, and `u` flags, which line-at-a-time `git grep` has no twin for; a zero-width match, which `git grep -o` prints nothing for; and a `**/` in a glob, which matches zero directories in a pathspec where `compileMatcher` needs one.

**In flight.** After the fetch, Ren runs `git grep` on each `refs/remotes/origin/*` ref for an `intent.md` under `.prism/plans/` holding the line `burn-down: <id>`. The entry is in flight when that folder on the ref has no `plan.md`, or a `plan.md` with no `> Closed:` line. A grep of the checkout would miss a burn-down on a branch that hasn't merged, and two PRs that shrink one entry each write its baseline without the other's fixes.

**Cadence.** Ren runs only when invoked. A scan's close names each entry above 0 with no burn-down in flight and offers `burn-down`, so a team that wants a steady pace runs one burn-down per scan. An entry at 0 stays in the registry until Zoe's keep-or-retire call, because it still stops new copies.

## Sharing the ledger

Ren commits nothing. The person commits the candidate files and the index when the team should share the ledger. Until then a teammate's clone has no index and its first run scans the whole tree.
