# Pattern Ratchet

The pattern ratchet holds a repo's count of each known bad pattern at or below a recorded baseline, so the count can fall and never rise. This doc covers the registry and baseline formats, the `patterns/ratchet.mjs` command and its exit codes, how it counts, its time budget, which files it reads, and the check the commit gate runs with it. How `prism update` delivers the module into a consumer's `.claude/hooks/`, and which commits reach the commit gate's checks, is [`hook-runtime.md`](./hook-runtime.md).

---

## Files

Both files live in `.prism/` at the repo root, and neither exists until someone writes it. A repo opts in by writing the registry, and `--update` creates the baseline. Each is read only as a regular file reached through no symlink, `.prism/` included, and every mode exits 2 on one that is not, because following a symlink could read a registry from outside the repo or let `--update` write a baseline there. A missing baseline is created in the `.prism/` the registry was read from, which that check already placed inside the repo.

**`patterns.json`** is the registry: what to count, where, and what to do instead.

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

An entry may also set `flags` and `lintRule`. `replacement`, `exemplar`, and `reason` are printed with every failure, so the agent that hits one learns the fix, a file that already does it right, and why it matters. `lintRule` is checked to be a string and never run, so PRISM never runs a linter.

**`patterns-baseline.json`** is the baseline, the accepted count per entry id: `{ "schemaVersion": 1, "counts": { "<id>": <n> } }`, where every count is a non-negative integer.

## Validation

The validator reports every problem rather than the first. Each names the entry by its `id`, or by its position such as `entries[2]` when the `id` itself is bad, and the field at fault. A registry is rejected for:

- text that is not a JSON object, a `schemaVersion` other than 1, or an unknown key at either level. A typo such as `flag` for `flags` would otherwise turn case-insensitive matching off without a word.
- an `id` that is not kebab-case or repeats an earlier one.
- a `regex` that does not compile, or that matches the empty string, which would count every position in a file. The check runs the regex on the empty string only, so a pattern such as `\b` passes and then counts large enough to notice at once.
- a `flags` value holding anything but `i`, `m`, `s`, and `u`, each at most once. The engine adds `g` itself, and `y` would change what a count means.
- `globs` that is not a non-empty list of non-empty strings.
- a glob or `exemplar` that is absolute, has a `..` segment, holds a `{`, or holds a `\`. Braces never expand in the glob dialect, and the path checks read forward slashes, so either would let a path match nothing or slip past a check ([`plan-chain-scripts.md`](./plan-chain-scripts.md) § Stop paths and § Tasks and subjects).
- a `replacement`, `exemplar`, or `reason` that is missing, blank, or not a string.

A baseline is rejected for text that is not a JSON object, a key other than `schemaVersion` and `counts`, a `schemaVersion` other than 1, or a count that is negative, fractional, or not a number, and the problem names the key at fault.

## Commands

Run it from anywhere inside the repo: `node .claude/hooks/patterns/ratchet.mjs` in a consumer, `node scripts/ai-skills/hooks/patterns/ratchet.mjs` in PRISM. It finds the root with `git rev-parse --show-toplevel`. Exit codes follow the plan-chain convention ([`plan-chain-scripts.md`](./plan-chain-scripts.md) § Invocation).

| Command | Exit 0 | Exit 1 |
| --- | --- | --- |
| no flag (full scan) | every total equals its baseline | a failure below |
| `--update` | the baseline was written or already current, with nothing to report | a rise, a timeout, or an exemplar failure, after writing the rest |
| `--report --json` | always | never |

Every mode exits 2 on a usage error, a malformed registry or baseline, a registry or baseline reached through a symlink or not a regular file (§ Files), a directory outside a git repo, or an unexpected error such as a count child that crashes. Exit 2 writes to stderr, and the rest to stdout. With no registry, every mode exits 0 and writes nothing: the scan and `--update` print one line, and the report prints an empty `entries` list.

`--timeout-ms <n>` sets the per-entry budget for any mode (§ Time budget). A usage error is an unknown or repeated flag, `--report` without `--json` or the reverse, `--report` with `--update`, or a `--timeout-ms` value that is missing or not a positive integer.

**Full scan.** An entry fails when its total rises above its baseline, falls below it (a looser baseline), or has no baseline count, when it times out, and when its exemplar is missing or matches its own regex. A baseline id the registry no longer holds fails too. Each failing entry prints what failed, with the counts involved, then its `replacement`, `exemplar`, and `reason`. A rise or a looser baseline also lists each file that holds a match, with its count, so the agent can find the copies. A looser baseline, a missing count, and a retired id name `--update` as the fix, with the script's path spelled from the repo root when the script sits inside the repo. A missing baseline file fails every entry as having no count.

**`--update`** rewrites the baseline from the scan's counts, within the ratchet's rules:

- A count that fell is lowered, a new entry is added at its count, and an id the registry no longer holds is dropped.
- A count that rose keeps its old value, because raising it would undo the ratchet.
- An entry that timed out keeps its old value. A new entry that timed out is left out, because writing 0 would set a baseline the code already exceeds.
- A missing or self-matching exemplar doesn't stop the write. The counts are right either way, and the scan keeps failing until the exemplar is fixed.

Each kept value, left-out entry, and exemplar failure is named, and the command exits 1. The file is written only when its bytes would change, with ids sorted, tab indent, and a final newline, so two branches that touch different entries change different lines and merge cleanly. Two branches that each lower the same entry to the same count also merge cleanly, because git sees one identical change, so the second merge can leave the baseline looser than the code and fail the full scan on the default branch until someone runs `--update`. A looser baseline still fails rather than warns, because a baseline that drifts loose would let a later rise in a commit the gate never judged pass the scan. A baseline someone formatted by hand is rewritten into that form on the next update that runs, even when no count changed. The keys are written by hand rather than through `JSON.stringify`, which puts an integer-like id such as `404` ahead of every other key. A malformed baseline is never overwritten: `--update` exits 2 first.

**`--report --json`** prints one line, `{ "schemaVersion": 1, "entries": [ { "id", "count", "baseline", "exemplar", "timedOut" } ] }`, and exits 0 whatever it finds, so another tool can read the state without treating a failure as a crash. `count` is `null` for an entry that timed out, and `baseline` is `null` when the baseline has no count for the entry. `exemplar` is `"ok"`, `"missing"`, `"matches-own-pattern"`, or `"unknown"`. A missing exemplar reads `"missing"` even when the entry timed out, because that check runs no regex, and a present exemplar on a timed-out entry reads `"unknown"`. A malformed registry or baseline still exits 2, because nothing can be reported from a file that does not parse.

## Counting

The regex is compiled with the entry's flags plus `g`, and a file's count is the number of matches `matchAll` finds in its UTF-8 text. A zero-width match counts, so a lookahead entry counts the places it matches. An entry's total is the sum over its files.

**Globs.** Globs go through `compileMatcher` in `lib/match.mjs`, the dialect the architect routes use ([`plan-chain-scripts.md`](./plan-chain-scripts.md) § Globs). `**/` needs at least one directory, so `src/**/*.ts` does not match `src/a.ts`, and an entry that should cover both lists `src/*.ts` as well. A glob that misses files under-counts from the first baseline, with no error. The dialect stays unchanged so a registry glob reads the same as a route, and the stop-path expansion that works around it is not applied here.

**Which files are read.** The full scan lists tracked files with `git ls-files -s -z` and reads their text from the working tree, so an uncommitted edit to a tracked file counts and an untracked file never does. It skips:

- a path whose index entry is a symlink (mode `120000`) or a submodule (mode `160000`). A path listed at several merge stages is counted once, and dropped when any stage is one of those.
- a path missing from the working tree, which counts 0.
- a path that is not a regular file on disk, or that is reached through a symlink at any segment, even when the index says it is a regular file. A symlink could lead outside the repo.
- a file whose first 8,000 bytes hold a NUL byte, which reads as binary.
- the registry and the baseline, whatever the globs say.

**Exemplar.** The exemplar is checked whether or not the entry's globs cover it. It reads as missing unless git tracks it as a regular file and it is a regular file on disk reached through no symlink, so an untracked or symlinked exemplar fails the scan. A binary exemplar, one whose first 8,000 bytes hold a NUL, reads as missing too, because a file the counter skips can't serve as an example of the fix. The count child reads the exemplar, so on an entry that timed out a binary exemplar reads `"unknown"`. A present exemplar is searched for its own regex, and any match fails the entry, because an example of the fix that still holds the pattern teaches the wrong thing.

## Time budget

Each entry's matching runs in its own child process, killed with `SIGKILL` at its budget, because a `RegExp` that backtracks catastrophically can't be interrupted inside the process that runs it. `spawnSync` keeps the counter synchronous, so a synchronous hook check can call it. The child is this same module, started with `process.execPath` on its own realpath and an argument the usage text leaves out, so a caller that imports the module starts the copy it imported. The child reads its job as JSON on stdin and prints counts as JSON, with the same 256 MB output limit `runGit` uses. The exemplar's binary and self-match checks run in the same child, under the same budget. Whether the exemplar exists is checked in the parent, with no regex. An entry with nothing to read starts no child.

Two other designs lost. A `worker_threads` worker ended with `terminate()` needs extra plumbing to wait on synchronously, and whether it stops a regex in the middle of backtracking was unproven. V8's linear-time regex engine needs a Node flag on every process that runs the engine, and accepts only part of the regex syntax.

The budget is 10 seconds per entry unless `--timeout-ms` sets another. It is a positive integer of milliseconds: `spawnSync` treats a timeout of 0 as no limit, so 0 is rejected. Clamping it to 1 would hide a caller's bug behind an instant timeout. The budget includes the child's Node startup, so a very small one can time out a healthy entry. A timed-out entry's partial counts are thrown away.

The budget bounds each entry, not the whole run, so a registry with several slow entries can take that many budgets. A caller that has to finish inside its own deadline divides its time across the entries it counts.

## Library

The module is also a library, so a hook check can validate and count a commit's trees without running the command. Its `.d.mts` sidecar in PRISM's tree is the contract.

- **`parseRegistry(text)` and `parseBaseline(text)`** return the parsed file, or `null` with the problems from § Validation. They touch no disk and run no git, so a caller can validate a blob.
- **`entryCoversPath(entry, path)`** is true when a glob matches and the path is not the registry or the baseline.
- **`countFiles(entries, files, { root, timeoutMs })`** counts each entry over the files its globs cover, under the time budget, and returns per-entry, per-file counts, with zero-count files left out, plus the ids that timed out. A file given with `text` is counted as given, so the caller drops symlinks and submodules first, though the NUL skip still applies. A file given without `text` is read from the working tree under `root` with the skips above, but `countFiles` runs no git, so the caller decides which paths count as tracked. A budget that is not a positive integer throws a `RangeError`, and a child that fails other than by timing out throws.

`REGISTRY_PATH`, `BASELINE_PATH`, and `DEFAULT_TIMEOUT_MS` are exported too, so a caller never respells them.

## Commit gate

The commit gate runs a ratchet check on an agent's commit, so a new copy of a known bad pattern is denied before it lands instead of at the next full scan. The check is `RATCHET_CHECK` in `commit-gate/checks.mjs`, and it calls this module as a library. It runs last, after the config, size, weakened-tests, and stops checks, on every branch. Which commits reach the checks at all is [`hook-runtime.md`](./hook-runtime.md) § Commit gate. While a merge, cherry-pick, or revert is in progress the gate runs only its flag denies, so the concluding commit is never counted and a rise there waits for the next full scan.

**Reading the files.** One `git cat-file --batch` call reads `patterns.json` and `patterns-baseline.json` at HEAD and in the would-be tree. When neither side holds a registry, the check passes after that one git call and starts no count child, so a repo that never opted in gets the gate it had before.

**The judge is HEAD's registry.** Counting uses the registry at HEAD, never the would-be one, so a commit can't change the rules it is judged by, and the guards below compare the would-be registry against it. A registry added in the commit judges nothing, because HEAD has none. A HEAD registry that doesn't validate skips the rest of the check with one stderr line naming its problems.

**Denies, in order.** The check stops at the first that applies.

1. **A malformed file.** When the commit changes the registry or the baseline, the would-be file goes through `parseRegistry` or `parseBaseline`, and a file that doesn't validate is denied. Each problem is quoted as `<entry> <field>: <message>`. A null entry or field is left out, so a file-level problem shows its message alone, and the entry isn't repeated when the message already starts with it. A file the commit doesn't change is never denied for it, so a registry already malformed at HEAD doesn't block unrelated work.
2. **A loosening.** A commit that removes an entry, or changes an existing entry's `regex`, `flags`, or `globs`, loosens the ratchet, and deleting the registry removes every entry. Entries match by `id`. An absent `flags` reads as `""`, and `globs` compare as a set, so reordering them is not a loosening. Any change to those three fields counts, because the gate compares the fields and doesn't work out which way the count would move. On a branch whose plan holds tasks, the commit needs a named task that lists the registry, the same question the stops check asks of a contract path. Anywhere else, including a branch with no plan and a small ticket, which has no tasks, the commit holds only the registry and the baseline, so the loosening is a commit of its own. The deny names the entries and offers only the path that branch allows.
3. **A baseline count raised by hand.** A commit that raises an existing count in the baseline is denied, naming each id with both counts, because a count only falls and `--update` never raises one. The raise passes when the would-be registry holds the entry and either HEAD's registry lacks it or its `regex`, `flags`, or `globs` changed, the fields the loosening guard compares. A count absent at HEAD is not an existing count. A baseline that is missing or doesn't validate at HEAD or in the would-be tree leaves nothing to compare, so this guard is skipped.
4. **A rise in a changed file.** Below.

**Counting each changed file.** The check runs `git diff --cached --raw --no-abbrev -M -z HEAD` against the would-be index. `-M` turns on rename detection, and `--no-abbrev` keeps the full blob SHAs, because `--raw` otherwise prints 7 characters, which can name more than one object in a large repo. It keeps each changed file that is a regular file in the would-be tree and that some HEAD entry covers at its would-be path. Every blob it needs, from both sides, comes from one more `git cat-file --batch` call, so a large commit costs one git process rather than one or two per file. Each covered entry is then counted with `countFiles` once over the HEAD texts it covers and once over the would-be texts, skipping a side that covers no file, and a count that rises in any file denies.

- A rename is compared with its source path at HEAD, so a pure rename of a file that holds copies passes. git pairs a rename with its source only when the two files are similar enough, so a moved file that is heavily edited in the same commit reads as an added file.
- An added file starts at 0. So does a file moved into an entry's globs from a path they don't cover, since the entry counts nothing at that HEAD path.
- A deleted file, and a would-be path that is a symlink or a submodule, are left out, so they never rise. A HEAD side that is a symlink or a submodule counts 0, and so does a binary file, through the NUL-byte skip in § Counting.
- The deny lists each rise as `<path>: <id> <head> -> <would-be>` and names each risen entry's `replacement`, `exemplar`, and `reason` once. When a rise is in a file new to the commit, the remedy adds: commit the pure rename first, then the edit.

**Budget.** One budget, `RATCHET_BUDGET_MS` (5,000 ms), bounds the whole check from its start: the file reads, the rename diff, the blob read, and the counting. In a worktree session the union runs the gate in the main checkout's copy and then in the worktree's, inside one 18-second deadline ([`hook-runtime.md`](./hook-runtime.md) § Worktree union), so a total that left out the git reads could outlast it.

- Each git call gets the time left, in whole milliseconds. A call that would get less than `RATCHET_MIN_SHARE_MS` (200 ms), or that Node kills at its timeout, ends the check with a pass and its stderr line.
- Each `countFiles` call, one per entry per side that covers a file, gets the larger of an even share of the time left over the calls still to make and `RATCHET_MIN_SHARE_MS`, capped at the time left. Time a fast child leaves unused passes to the next call. The floor keeps a commit that many entries cover counted: past twelve entries over a modified file, two calls each, the first even share falls under 200 ms.
- Once less than `RATCHET_MIN_SHARE_MS` is left, the remaining entries are marked timed out without a call, because `countFiles` throws on a budget that isn't a positive integer, and 200 ms leaves `node` room to start.
- An entry that times out on either side is dropped from the comparison, so a partial count never denies. The timed-out entries share one stderr line, and the rest are still judged.

**Failing open.** Each stderr line starts `commit gate: ratchet`. The line for an error inside the check, such as a failed git call or a count child that crashes, for a run out of budget, or for a HEAD registry that doesn't validate, ends `so the commit passes unchecked`. The line for the entries that timed out ends `so that entry is not judged`, or `so those entries are not judged`, and states no verdict for the commit, because the other entries are still judged. It is written before any rise is judged, so it can appear beside a deny for another entry's rise. The check catches every error itself, because one that reached the gate's entry point would land in a catch that skips the worktree copy's whole gate.

**A fall is silent.** A commit that lowers a count passes with no stderr line, no allow decision, and no file written. The worktree union carries only a deny back, and an allow would skip the person's permission prompt, so there is no channel that tells the agent without granting permission. The full scan's looser-baseline failure is the note that says to run `--update`.

**The new-entry gap.** A commit that adds an entry and new copies of its pattern together passes the gate, and nothing catches it later either: the entry lands with its `--update` count in the same change, and the baseline guard lets a count absent at HEAD through. Those copies are grandfathered into the new baseline like every copy that predates the entry. A gate fix would be beaten by landing the copies one commit earlier, so the gap is accepted.

**Detector changes that find more matches.** `--update` keeps a count that rose, so it can't raise an entry's baseline after its detector changes. There are two paths. The commit that changes the entry's `regex`, `flags`, or `globs` raises its count by hand to what the full scan reports, which the baseline guard allows. Or the entry is retired and re-added under a new id, which `--update` then adds at its current count. Both change the registry in a way the loosening guard reads as a loosening, and which commit the guard allows depends on the branch. On a branch whose plan holds tasks, the commit names a task that lists the registry. On any other branch, the commit holds only the registry and the baseline.
