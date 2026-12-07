---
title: Stop agents copying bad patterns with a pattern ratchet
ticket: https://github.com/HunterMcGrew/PRISM/issues/649
stage: spec
status: draft
---

> Closed: 2026-12-07

## Requirements

1. Each repo has at most one pattern registry, `.prism/patterns.json`. An entry holds an `id`, a detector (`regex`, optional `flags`, `globs`, optional `lintRule`), a `replacement`, an `exemplar` path, and a `reason`. A malformed entry fails validation with a message naming its `id` and the field that is wrong or missing. (Proposed outcome: registry)
2. A committed baseline, `.prism/patterns-baseline.json`, holds one count per entry. The full scan fails when an entry's count rises above its baseline, and when a baseline is looser than the actual count. The update command lowers counts, adds new entries at their current count, drops retired ones, and never raises an existing count. (Proposed outcome: baseline; open question 1)
3. Every ratchet failure names the entry's replacement, exemplar, and reason, so the agent that hit it can fix the code without asking. (Proposed outcome: baseline)
4. The commit gate counts each entry in each changed file at HEAD and in the would-be tree, and denies a commit that raises any entry's count in any file. Its cost grows with the number of changed files, not with the size of the repo. (Proposed outcome: Q20 ruling; constraints)
5. A repo with no registry gets exactly the commit gate it has today, and gate tests cover a repo with a registry and one without. (Regression surface: commit gate)
6. When a commit lowers a count, the gate lets it through silently, with a stderr line at most, and never writes a file. The full scan's looser-baseline failure in verify and CI is what tells the agent to run the update command and commit the smaller baseline. (Open question 1)
7. `.ai-skills/config.schema.json` documents an optional `commands.patterns` slot, and every existing `.ai-skills/config.json` in PRISM and in consumer fixtures still validates. The verify stage runs the slot the way it runs every set slot. (Proposed outcome: Q20 ruling; regression surface: config schema)
8. PRISM's registry holds at least one real entry drawn from a correction its reviews repeat. Each entry's exemplar exists and has zero matches of its own pattern. `pnpm prism:check`, and so CI, runs the full scan. (Proposed outcome: PRISM runs it on itself)
9. `prism adopt` and `prism update` give a consumer the ratchet engine with the hook runtime, the gate check, and a `commands.patterns` slot. No install writes an empty registry or baseline. (Proposed outcome: adopt; lazy-artifacts rule)
10. At the retro, a review finding that repeats across tickets becomes a proposed registry entry. A finding no regex and glob can express stays on the lower rungs of the fix ladder, and the proposal says why. (Proposed outcome: retro)
11. Zoe's audit reports each entry's count beside its baseline. It flags a missing exemplar and an exemplar that matches its own pattern, and it names an entry at zero matches as a keep-or-retire call for the person. (Proposed outcome: Zoe)
12. Ren proposes registry entries for repeated patterns. A burn-down pass opens cleanup PRs that each cover one entry and lower that entry's baseline, with the ratchet passing. (Proposed outcome: Ren)
13. A registry regex that backtracks catastrophically cannot hold the commit gate past its time budget, and a test with such a regex proves it. The full scan reports a timed-out entry as a failure. (Security surface: regexes)
14. The engine reads only files git tracks inside the repo root. It rejects a glob or an `exemplar` that is absolute or has a `..` segment, and an `exemplar` git doesn't track. It skips a symlink, which git stores as a mode `120000` entry, so it never follows one. (Security surface: file globs)
15. 1.0 counts regex detectors only. A `lintRule` is recorded on the entry for the repo's own linter and never run by PRISM. (Open question 2)
16. No new package is added, and the engine is a zero-dependency `.mjs` module with a `.d.mts` sidecar like the rest of the hook runtime. (Constraints)
17. No always-on rule grows. The always-on set stays at or under 5,000 words after every child merges. (Constraints; regression surface: always-on budget)
18. `prism-retro` and `prism-audit` keep their existing report sections, verdicts, and record shapes. The ratchet only adds to them. (Regression surface: retro and audit output)

## Options considered

- **Chosen: a stack-agnostic registry of regex and glob detectors, counted by one engine against a committed baseline, run in the commit gate on changed files and as a full scan in verify and CI.** This is the intent's chosen approach.
- **Rejected: lint rules alone, such as ESLint bulk suppressions.** That ties the feature to one language and one linter, and PRISM adopts into repos of any stack (intent Approach). A `lintRule` stays an optional field the repo's own linter enforces.
- **Rejected: more prose rules and lessons.** That is what fails today (intent Problem). The always-on set has 7 words of room in any case.
- **Rejected: YAML for the registry.** The hook runtime has no `node_modules`, and PRISM reads no YAML anywhere in it (`plan/frontmatter.mjs` reads `key: value` lines by hand), so YAML would need a new parser package.
- **Rejected: a JSON Schema file checked by a schema library, or by PRISM's own validator.** A library would be a new package. PRISM's validator, `scripts/ai-skills/lib/config-schema-validate.ts`, is hand-written TypeScript in the CLI, and the runtime ships no TypeScript (`hook-runtime.md`, and the Contracts section of `plan-chain-scripts.md`). Porting it into the runtime for one file would leave two copies of a shared helper to keep in step. The engine checks its own shape by hand, as `plan/stop-paths.mjs` does for `stopPaths`.
- **Reused: `compileMatcher` in `scripts/ai-skills/hooks/lib/match.mjs` for globs.** It is the one glob dialect the architect routes, stop paths, and `reviewIgnore` use (the Globs section of `plan-chain-scripts.md`), so a registry glob reads the same as every other glob in PRISM.
- **Reused: the commit gate's would-be tree (`buildWouldBeIndex` in `commit-gate/tree.mjs`) and its named check objects in `commit-gate/checks.mjs`.** The size check already reads the would-be tree through an imported runtime module (`plan/size.mjs`), and the ratchet check follows that pattern.
- **Reused: the verify stage's generic `commands` handling.** `prism-verify` runs every set `commands` key as a check (`.ai-skills/skills/prism-verify/shared.md`), so a `commands.patterns` slot needs no verify skill change.
- **Reused: the retro's review-miss fix ladder.** Step 2 of `prism-retro` already proposes "a hook or lint rule, then an architect-doc rule, then a `REVIEW.md` or pass-file line, then a written reason" for each open class from `review/reconcile.mjs --classes`. A registry entry becomes its first rung, so no second mechanism is built.
- **Reused: `fillConfigDefaults` in `scripts/ai-skills/lib/config-defaults.ts`.** It already adds absent keys on adopt and every update without touching present ones (the config fill section of `consumer-sync-flow.md`), which is how a consumer gets the `commands.patterns` slot.
- **Rejected: a gate that sums an entry's count across the changed files.** It would pass a commit that moves a copy into a new file while deleting one elsewhere. Hunter's Q20 ruling says per file, and ESLint's bulk suppressions also count per file and per rule.
- **Rejected: the gate rewriting the baseline when a count falls.** A hook that edits files during a commit changes what the agent staged without the agent seeing it (open question 1).

## Design

**Registry, `.prism/patterns.json`.** JSON, `{ "schemaVersion": 1, "entries": [ ... ] }`. Each entry is `{ "id", "regex", "flags"?, "globs", "lintRule"?, "replacement", "exemplar", "reason" }`. `id` is kebab-case and unique. `regex` is a JavaScript regular expression source. `flags` allows only flags that don't change how matches are counted, and A1 fixes that list. `globs` is a non-empty array in the `compileMatcher` dialect. `exemplar` is a repo-relative path git tracks, with no `..` segment. A1 may add optional fields and may not rename these, because A4 to A7 build against them. The file sits beside `lessons.md`, outside every copied area, so the build doesn't mirror it into a platform directory or the install seed, and `classifyPath` leaves it `unknown`, so `prism update` never writes it (`install-layout.md`). It is created with its first entry, per `.prism/rules/lazy-artifacts.md`.

**Baseline, `.prism/patterns-baseline.json`.** `{ "schemaVersion": 1, "counts": { "<id>": <n> } }`, with keys sorted so two branches that touch different entries merge cleanly. Only the update command writes it.

**Engine, `scripts/ai-skills/hooks/patterns/ratchet.mjs`.** It carries the `@prism-hook-runtime` marker and is listed in `HOOK_RUNTIME_FILES` in `scripts/ai-skills/update.ts`, so a consumer receives it at `.claude/hooks/patterns/ratchet.mjs`. It exports the validator and the per-file counter the commit gate imports, and runs as a command:

- `ratchet.mjs` (the full scan) counts every git-tracked file each entry's globs match and compares totals to the baseline. It fails on a rise, a looser baseline, a missing exemplar, an exemplar that matches its own pattern, or a timed-out entry. With no registry it prints one line and exits 0.
- `ratchet.mjs --update` rewrites the baseline as Requirement 2 describes.
- `ratchet.mjs --report --json` prints each entry's count, baseline, and exemplar state, and exits 0 whatever it finds. Zoe reads this.
- Exit codes follow the plan-chain convention: 0 passes, 1 when a condition fails, 2 on a usage error or a malformed registry or baseline.

The registry and baseline files are never scanned. Each entry runs under a time budget that A1 sets, by a mechanism A1 chooses and proves with a catastrophic-regex test, because a plain in-process `RegExp` can't be interrupted.

**Commit gate.** A2 adds a ratchet check to `commit-gate/checks.mjs`. It runs on every branch of a repo with `.prism/architect/manifest.json`, not only on folder-plan branches, because a copied pattern is not a plan question. In order:

- It validates the would-be tree's registry and denies a commit that would land a malformed one, naming the entry and field.
- It counts with HEAD's registry, so a commit can't change the rules it is judged by. A registry at HEAD that doesn't parse lets the commit through with a stderr line, because denying would also block the commit that fixes it, and the full scan in CI still fails.
- It guards a loosened registry. A commit that removes an entry, or changes an existing entry's `regex`, `flags`, or `globs`, needs a named task that lists `.prism/patterns.json` on a folder-plan branch, read through `findNamedTasks` and checked the way `checkStops` in the same file checks a contract path. On a branch with no folder plan, such a commit carries only the registry and the baseline. Otherwise one commit could weaken an entry and add the copies it no longer catches. The guard lives in the ratchet check, not as a default in `plan/stop-paths.mjs`, which I2's B5 edits.
- For each changed file an entry's globs match, it compares the count at HEAD with the count in the would-be tree. `readChangedPaths` passes `--no-renames`, so A2 adds a rename-aware diff for this check alone. A file git reads as a rename is compared with its source. A rename edited heavily enough that git reads it as a delete and an add starts at 0, like any new file, and its deny names "commit the pure rename first" as the remedy. Any rise denies the commit, naming each file and entry, the counts, the replacement, the exemplar, and the reason.
- It denies a baseline edit that raises an existing entry's count, unless the same commit adds that entry or changes its detector. Otherwise a hand-edited baseline could hide a rise that skipped the gate.
- A fall passes silently, with a stderr line at most. The gate has no verified channel that carries a note without granting permission, and it never sends an allow decision, because on Claude Code an allow skips the person's permission prompt (the Worktree union section of `hook-runtime.md`). The full scan's looser-baseline failure in verify and CI is the note.
- Running past its time budget lets the commit through with a stderr line naming the entry, matching the gate's fail-open rule for its own errors (the Commit gate section of `hook-runtime.md`). A2 sets that budget well inside the 18-second child deadline, because the union runs the check in both the main checkout's copy and the worktree's.

**Verify and CI.** `commands.patterns` is an optional string slot in `.ai-skills/config.schema.json`. PRISM sets it to `pnpm run prism:patterns` and appends that script to `prism:check`, which `.github/workflows/prism-check.yml` already runs, so the workflow file doesn't change. A consumer gets `node .claude/hooks/patterns/ratchet.mjs` from `prism init` and the config fill. With no registry, that slot is a passing row that checks nothing, so the scan starts the moment a team adds its first entry, with no second config step.

**Proposers.** The retro (A5), Zoe (A6), and Ren (A7) never edit the registry or baseline unasked. Each proposes an entry or a retirement in its report, a person approves it, and the approved entry lands with `ratchet.mjs --update` to set its count. That matches the 2026-12-06 trust model: Hunter approves proposals, and the check does the rest.

**House rules.** New architect content goes in one new topic doc, `.prism/architect/_toolkit/pattern-ratchet.md`, routed from `scripts/ai-skills/hooks/patterns/**`, `.prism/patterns.json`, and `.prism/patterns-baseline.json` (the route-add section of `.prism/architect/guides/writing-an-architect-doc.md`). The gate's part goes in the Commit gate section of `hook-runtime.md`, the config fill's part in `consumer-sync-flow.md`, the audit lane in `audit-workflow.md`, and the retro rung in `lesson-promotion.md`, each the doc that already owns its subject (the "Where new content goes" section of the same guide). Every new doc claim is checked against the source (`.prism/rules/architect-doc-verification.md`). Skill edits follow `.prism/architect/guides/writing-a-skill.md` and stay under the 120 loaded-line cap in `scripts/ai-skills/skill-loaded-lines.test.ts`.

## Affected systems

```text
scripts/ai-skills/hooks/patterns/**
scripts/ai-skills/pattern-ratchet*.test.ts
scripts/ai-skills/__fixtures__/pattern-ratchet/**
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
.prism/architect/_toolkit/pattern-ratchet.md
.claude/architect/_toolkit/pattern-ratchet.md
.codex/architect/_toolkit/pattern-ratchet.md
.cursor/architect/_toolkit/pattern-ratchet.md
templates/install/.prism/architect/_toolkit/pattern-ratchet.md
.prism/architect/manifest.json
.claude/architect/manifest.json
.codex/architect/manifest.json
.cursor/architect/manifest.json
templates/install/.prism/architect/manifest.stub.json
.prism/architect/_toolkit/manifest.base.json
.claude/architect/_toolkit/manifest.base.json
.codex/architect/_toolkit/manifest.base.json
.cursor/architect/_toolkit/manifest.base.json
templates/install/.prism/architect/_toolkit/manifest.base.json
.ai-skills/definitions/seed-curation.json
scripts/ai-skills/hooks/commit-gate.*
scripts/ai-skills/hooks/commit-gate/**
scripts/ai-skills/commit-gate*.test.ts
.ai-skills/config.schema.json
scripts/ai-skills/config-*.test.ts
.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
scripts/ai-skills/lib/config-defaults.ts
scripts/ai-skills/init.ts
scripts/ai-skills/init.test.ts
scripts/ai-skills/adopt.test.ts
.prism/architect/_toolkit/consumer-sync-flow.md
.claude/architect/_toolkit/consumer-sync-flow.md
.codex/architect/_toolkit/consumer-sync-flow.md
.cursor/architect/_toolkit/consumer-sync-flow.md
templates/install/.prism/architect/_toolkit/consumer-sync-flow.md
docs/pattern-ratchet.md
docs/adopt-prism.md
docs/adopting-into-existing-repos.md
docs/what-prism-writes.md
docs/troubleshooting.md
docs/personas.md
docs/workflow.md
CHANGELOG.md
.prism/patterns.json
.prism/patterns-baseline.json
.ai-skills/config.json
package.json
.ai-skills/skills/prism-retro/**
.claude/skills/prism-retro/**
.cursor/skills/prism-retro/**
.claude/agents/prism-retro.md
.codex/agents/prism-retro.toml
.prism/templates/retro-report.md
.claude/templates/retro-report.md
.codex/templates/retro-report.md
.cursor/templates/retro-report.md
templates/install/.prism/templates/retro-report.md
.prism/architect/_toolkit/lesson-promotion.md
.claude/architect/_toolkit/lesson-promotion.md
.codex/architect/_toolkit/lesson-promotion.md
.cursor/architect/_toolkit/lesson-promotion.md
templates/install/.prism/architect/_toolkit/lesson-promotion.md
scripts/ai-skills/skill-loaded-lines.test.ts
.ai-skills/skills/prism-audit/**
.claude/skills/prism-audit/**
.cursor/skills/prism-audit/**
.claude/agents/prism-audit.md
.codex/agents/prism-audit.toml
.prism/architect/_toolkit/audit-workflow.md
.claude/architect/_toolkit/audit-workflow.md
.codex/architect/_toolkit/audit-workflow.md
.cursor/architect/_toolkit/audit-workflow.md
templates/install/.prism/architect/_toolkit/audit-workflow.md
.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.ai-skills/skills/prism-refactor-scout/**
.claude/skills/prism-refactor-scout/**
.cursor/skills/prism-refactor-scout/**
.claude/agents/prism-refactor-scout.md
.codex/agents/prism-refactor-scout.toml
.prism/architect/_toolkit/refactor-workflow.md
.claude/architect/_toolkit/refactor-workflow.md
.codex/architect/_toolkit/refactor-workflow.md
.cursor/architect/_toolkit/refactor-workflow.md
templates/install/.prism/architect/_toolkit/refactor-workflow.md
scripts/ai-skills/__fixtures__/refactor-scout/**
scripts/ai-skills/refactor-scout-fixture.test.ts
```

## Children

Each child is a standard ticket with its own GitHub issue under #649. Its plan folder is `.prism/plans/prism-<issue>/`, named for that issue, and its spec's `child:` line is the ID in the first column. A child can't share the epic's number, because `extractTicketId` reads one ticket ID from a branch name, so a `prism-649-*` branch resolves to this folder.

| ID | Issue | Delivers | Group | Depends on |
| --- | --- | --- | --- | --- |
| A1 | #651 | The registry and baseline format, the validator, the engine with its full scan, `--update`, and `--report --json`, the per-entry time limit, the `HOOK_RUNTIME_FILES` line, `pattern-ratchet.md` with its routes and seed entry, and tests | 1 | none |
| A2 | #652 | The commit gate's ratchet check, the `commands.patterns` slot in the config schema, the Commit gate section of `hook-runtime.md`, the gate's part of `pattern-ratchet.md`, and gate tests with and without a registry | 2 | A1 |
| A4 | #653 | PRISM's `.prism/patterns.json` with at least one real entry, its baseline, the `prism:patterns` script inside `prism:check`, and PRISM's `commands.patterns` | 2 | A1 |
| A5 | #654 | The retro's fix ladder with a registry entry as its first rung, the proposal shape in the retro report, and the rung in `lesson-promotion.md` | 2 | A1 |
| A6 | #655 | Zoe's registry lane in `prism-audit` and `audit-workflow.md`, read from `--report --json`, and Zoe's roster row in `skills-ecosystem.md` | 2 | A1 |
| A3 | #656 | `commands.patterns` from `prism init` and the config fill, `consumer-sync-flow.md`, `docs/pattern-ratchet.md` and the adopt, what-PRISM-writes, troubleshooting, personas, and workflow pages, and the epic's `CHANGELOG.md` section | 3 | A1, A2, A5, A6 |
| A7 | #657 | Ren's registry proposals and the burn-down pass in `prism-refactor-scout` and `refactor-workflow.md`, plus its lines in `docs/pattern-ratchet.md` and `CHANGELOG.md` | 3 | A1, A4, and #641 merged |

## Merge order

A1, then A2, A4, A5, and A6 in parallel, then A3 and A7.

- A1 goes first because every other child reads its formats or runs its engine.
- Group 2's children own disjoint files. Only A2 may change `scripts/ai-skills/hooks/patterns/**` and `pattern-ratchet.md` in that group. An engine change that A4, A5, or A6 needs goes through the workflow rule's Scope changes route and waits for A2 to merge.
- A3 follows A5 and A6 because its user docs and changelog section describe their lanes. It no longer waits on the F1 follow-up to #630, which merged as #665.
- A7 waits for #641, which adds the skill it edits, and for A4, so the burn-down has a live registry to work on.
- A3 and A7 both write `docs/pattern-ratchet.md` and `CHANGELOG.md`, so they run one at a time. Whichever is ready first goes first, and the other starts after it merges and adds to what it wrote.

**Files shared with the I2 epic (#650).** This list matches the one in I2's spec. For any file both epics need, the child that starts second waits for the other's merge.

- `.ai-skills/config.schema.json` and `scripts/ai-skills/config-*.test.ts`: A2, then I2's B5.
- `scripts/ai-skills/update.ts` and `scripts/ai-skills/update.test.ts`: A1 (group 1 here), then I2's B3 (its group 2), which waits for A1's merge.
- `.ai-skills/config.json`: A4, and I2's B3 and B5. A4 and B3 could start together, so the coordinator starts them one after the other, and the second waits for the first's merge.
- `docs/what-prism-writes.md`: A3 and I2's B3. `docs/workflow.md`: A3, and I2's B4 and B5.
- `CHANGELOG.md` follows the same rule.
- No I2 child edits `hook-runtime.md`. B1 documents its script in `review-runtime.md`, which no I1 child lists.

After the last child merges, the npm package is published by hand, per `docs/publishing-prism.md`.

## Decisions

- **Open question 1 is settled on its default: the gate never edits files, and CI fails on a looser baseline.** A hook that rewrites the baseline during a commit changes what the agent staged without the agent seeing it. The gate passes a fall silently, so the looser-baseline failure is the only note.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commit gate (A fall is silent) and Commands (the full scan's looser-baseline failure names `--update`)
- **Two PRs that shrink the same entry can leave main red.** Each lowers the same baseline line to the same value, git merges them cleanly, and the second merge leaves the baseline one count looser than the code. The failure names `ratchet.mjs --update` as the fix. Downgrading the looser-baseline check to a warning was rejected, because a baseline that drifts loose lets a later rise in an ungated commit pass CI.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commands (the `--update` merge note now names two branches lowering one entry, and why a looser baseline fails rather than warns)
- **Open question 2 is settled on its default: `lintRule` is recorded and never run.** Running a linter from the gate would tie PRISM to that linter or need a new package.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Files (`lintRule` is checked to be a string and never run)
- **Open question 3 is settled on its default: JSON at `.prism/patterns.json`, with the baseline at `.prism/patterns-baseline.json`.** The hooks are plain Node and PRISM's config is already JSON. "Validates against a schema" is met by the engine's validator, because the runtime has no JSON Schema library and adding one is a new package.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Files and Validation (both paths, and the engine's own validator in place of a schema library)
- **The gate counts per changed file, comparing a file git reads as a rename with its source.** This follows Hunter's Q20 ruling and matches ESLint's per-file bulk suppressions. The cost is that moving a copy into another file is denied, and the remedy is to fix the moved copy. A heavily edited rename reads as a new file, and the remedy is to commit the pure rename first.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commit gate (counting each changed file, the rename bullet, and the pure-rename remedy)
- **The gate judges with HEAD's registry and checks the would-be one.** A commit can't loosen the rules it is judged by. A malformed registry can't land, and an existing malformed one doesn't block the commit that fixes it. A commit that removes an entry or changes its detector needs a named task listing `.prism/patterns.json`, or carries only the registry and baseline with no plan, so a loosened entry and the copies it stops catching can't land together.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commit gate (the judge is HEAD's registry, and the malformed-file and loosening denies)
- **The gate denies a raised baseline count unless the same commit adds the entry or changes its detector.** The per-file check already stops a rise in a gated commit. This check stops a hand edit from hiding a rise that came in through an ungated commit.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commit gate (the deny for a baseline count raised by hand)
- **A timed-out entry fails open in the gate and fails closed in the full scan.** The gate fails open on its own errors, so a bad regex can't block every agent commit, and CI then catches what the gate skipped.
  - → promoted to `.prism/architect/_toolkit/pattern-ratchet.md`, under Commit gate (Failing open) and Commands (the full scan fails an entry that times out)
- **A1 adds the engine to `HOOK_RUNTIME_FILES`.** A2's commit gate imports it, and a delivered gate that imports an undelivered module would crash at load in a consumer. Listing the module with the engine means no merge on main leaves that gap.
  - → promoted to `.prism/architect/_toolkit/hook-runtime.md`, under Hook runtime (the Delivery path paragraph lists the ratchet engine under `patterns/` with the runtime files)
- **No child edits a `load: always` rule.** The always-on set measures 4,993 of its 5,000 words at this branch's head (`measureAlwaysOnRules` in `scripts/ai-skills/rule-budget.ts`), and #641's routing line is expected to take it to about 4,998, a figure not yet measured. Agents learn the ratchet from the deny message, the skills, and the architect docs. A child spec that finds it must touch an always-on rule cuts at least as many words from that rule in the same commit, and `pnpm prism:build` fails otherwise.
  - → no promotion needed (a constraint on this epic's children; the always-on ceiling already lives in `writing-a-rule.md` and the build's word-budget check, and no child merge changed a `load: always` rule)
- **`prism-retro` loads 117 of its 120 lines, so A5 reshapes its existing step 2 instead of adding steps.** The 117 already counts `.prism/templates/retro-report.md`, so a line A5 adds to that template spends the same 3 lines of room. Proposal detail goes in `lesson-promotion.md`, which the skill doesn't tell a run to read. An `OVER_CAP_ALLOWLIST` entry is the fallback, with its reason.
  - → no promotion needed (a budget call for A5 alone; `skill-loaded-lines.test.ts` enforces the cap, and A5 kept the skill at 117 loaded lines)
- **A2 merges before I2's B5 edits the config schema.** B5 is in I2's last group and starts after A2's merge, and I2's spec says the same. Every other file both epics need follows one rule, the child that starts second waits for the other's merge, and `## Merge order` lists each shared file.
  - → no promotion needed (a merge-order call between two epics, and it held: A2 merged at `c20a8e80` before B5 at `ea5d9103`)
- **Each consumer gets `commands.patterns` through the config fill, whether or not it has a registry.** With no registry the slot is a passing row, and the scan starts with the team's first entry with no second config step. Writing the slot only when the first entry lands was rejected, because nothing runs at that moment to write it.
  - → promoted to `.prism/architect/_toolkit/consumer-sync-flow.md`, under The config fill (`commands.patterns` written as the delivered ratchet's full scan, kept whatever it holds)
- **Ren's burn-down runs each cleanup PR as a small ticket whose intent is the proposal the person approves.** That follows the trust model: one approval per PR, and the ratchet and CI do the rest. A7's spec confirms or replaces this default.
  - → promoted to `.prism/architect/_toolkit/refactor-workflow.md`, under Burn-down (one small intent per cleanup PR, holding the `burn-down: <id>` line)
- **Once A4 (#653) merges, write `load-bearing` inside A4's globs only in backticks or right after a double quote.** A4's ratchet entry fails a new bare copy of the phrase and reads those two forms as a quotation. A child that removes an existing copy inside those globs runs `ratchet.mjs --update` and lists `.prism/patterns-baseline.json` in its spec's Affected systems, so the baseline shrinks with the removal, and a second child that needs the baseline waits for the first one's merge. The known copies sit in files a child of either epic edits: 3 in A6's `audit-workflow.md`, 1 in `.prism/rules/pr-description.md`, which I2's B4 edits, and 1 in the `prism-architect` skill, which I2's B5 edits. Each count is for the source file, and the build repeats it in that file's generated copies. A3 owns the `commands.patterns` row in `.prism/rules/verification-commands.md`, and no other child edits that row, so A3's spec lists that file in its Affected systems. Children run in parallel, so without this rule two children editing the same baseline or row collide, and a new bare copy fails CI only after A4 lands.
  - → promoted to `.prism/patterns.json`, in the `load-bearing-metaphor` entry's replacement (the backtick and double-quote forms); the baseline-coordination half needs no home, because A7's burn-down took the baseline to 0

## Fit review

round 1: proceed with changes
  - Design, Commit gate section: guard registry loosening; a detector change or removed entry needs a named task listing .prism/patterns.json, or rides alone with no plan
  - Design, Commit gate section (fall bullet) and Requirement 6: the gate has no verified non-deny channel; it passes silently and the full scan's looser-baseline failure is the note
  - Design, Commit gate section (rename bullet): readChangedPaths uses --no-renames, so A2 adds its own rename-aware diff; the deny names "commit the pure rename first"
  - Decisions (prism-retro 117 lines): the 117 already counts retro-report.md, which A5 also edits
  - Decisions (I1 goes first): replace "I2's is still a draft" (approved at e5a02a5b); list each file shared with I2 as I2's spec does
  - Options considered (schema library): config-schema-validate.ts is hand-written, not a library; reword the rejection
  - Requirement 14: cover exemplar paths and skip symlink blobs
round 2: proceed

## Retro

Retro: `.prism/retros/prism-649/2026-12-07-prism-649.md`
