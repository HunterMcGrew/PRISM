---
title: Ren feeds the registry and burns down the baseline
ticket: https://github.com/HunterMcGrew/PRISM/issues/657
stage: spec
status: draft
epic: epic-prism-649
child: A7
---

## Requirements

1. Ren's run report gains a `## Registry proposals` section. For each candidate the run read that meets its Duplication threshold, the section holds either one entry proposal or one line saying why there is none. (A7 row: Ren's registry proposals; issue #657 starting criterion 1; epic Requirement 12)
2. An entry proposal holds the fields an entry needs: `id`, `regex`, optional `flags`, `globs`, `replacement`, `exemplar`, and `reason`. It also holds the matches the regex finds at S, per file, and a line confirming the exemplar has zero matches. Every copy under the candidate's `## Copies` is among the matches. (Issue #657 criterion 1: a detector, a replacement, and an exemplar; epic Requirement 1)
3. Ren proposes an entry only when both hold: a regex matches every copy and no file at S that is not a copy, and an exemplar exists. The exemplar is a tracked file at S that answers the same question the agreed way, such as the shared piece a promoted candidate became or a helper other callers already use, and it has zero matches. Otherwise the line names which test failed, so a person can see why the candidate stays the only record. (Intent outcome: a finding no detector can express says why; epic Requirement 10's stance)
4. Ren makes no proposal for a candidate whose concept name is already an `id` in `.prism/patterns.json`. (Avoids one proposal per run for the same entry)
5. Ren gains a burn-down pass, invoked as `burn-down [<entry-id>]`. It runs the engine at `.claude/hooks/patterns/ratchet.mjs`, or at `scripts/ai-skills/hooks/patterns/ratchet.mjs` when the first is absent, with `--report --json`. With no registry it says so and writes no proposal. It lists each entry whose count is above 0, and skips, with the reason, an entry that timed out, whose exemplar is not `ok`, whose count differs from its baseline, or that already has a burn-down in flight. The engine counts the working tree, not S, so the pass takes its per-file counts from the working tree too: `git grep -o -P` over the entry's globs, with `-i` for the entry's `i` flag, counting output lines per file. `-c` counts matching lines, not matches, and reads 60 against the engine's 62 for `load-bearing-metaphor`, where two lines hold two copies each. The `## Burn-down` section names the HEAD commit it counted beside S. (A7 row: the burn-down pass; issue #657 criterion 2; epic Requirement 12)
6. The pass proposes one entry: the one named, or else the one whose copies sit in the fewest files. The proposal goes into the report's `## Burn-down` section and names the entry, its count and baseline, each file holding a match with its count, the entry's `replacement` and `reason`, and the PR shape: one PR for this one entry, which runs `ratchet.mjs --update` after the branch's last merge of the default branch. When the fix would take the PR past the small size, the proposal splits the files into batches, and each batch is its own PR, run one after another. (Intent outcome: one entry per PR, each lowering that entry's baseline; epic Decision on Ren's burn-down)
7. Only one burn-down per entry is in flight at a time. After the fetch, Ren runs `git grep` on each `refs/remotes/origin/*` ref for an `intent.md` under `.prism/plans/` holding the line `burn-down: <id>`. The entry is in flight when a matching folder on that ref has no `plan.md`, or a `plan.md` with no `> Closed:` line. A grep of the checkout alone misses every burn-down intent on a branch that hasn't merged. (Epic Decision: two PRs that shrink the same entry leave main red)
8. Ren still changes no source, registry, or baseline, commits nothing, and files no ticket. A person approves a proposal, and it reaches the code through `prism-intent` and the normal flow. (Epic Design, Proposers; the skill's existing Boundaries)
9. `.prism/architect/_toolkit/refactor-workflow.md` documents both report sections, the entry and burn-down proposal shapes, the in-flight test, and the cadence. The skill's `description` and `argument-hint` name the burn-down pass. Ren's row in `closing-messages.md`, the one table of close routes, gains the burn-down route. His roster row in `skills-ecosystem.md` and his entry in `docs/personas.md` gain a burn-down clause. (A7 row: `refactor-workflow.md`; fit review round 1)
10. The skill's loaded lines grow by no more than the new behavior needs, and the skill never cites `pattern-ratchet.md` by path. Ren loads at most 175 lines. `refactor-workflow.md` is charged in full (92 of his 142 lines at 322561c3), so every line it gains counts. `OVER_CAP_ALLOWLIST` in `scripts/ai-skills/skill-loaded-lines.test.ts` records the new measured total as `max`, and its reason widens to name the registry-proposal and burn-down shapes beside the ledger shapes. (Epic House rules: skill edits stay within the loaded-line test)
11. The refactor-scout fixture gains steps, graded by exit codes like its others: one where a planted pattern with three copies and an exemplar yields an entry proposal, and one where a planted registry and baseline yield a burn-down proposal naming the entry and its files. The burn-down step copies the engine into the planted tree with every module it imports, keeping their relative paths. At 322561c3 those are `../commit-gate/tree.mjs` and `../lib/match.mjs`, which import only Node built-ins; the builder reads the import list again after merging `origin/main`. `refactor-scout-fixture.test.ts` keeps the planted tree behaving as planted. (Issue #657 criteria 1 and 2)
12. `docs/pattern-ratchet.md` gains Ren's part: how entries get proposed, how a burn-down runs, and its cadence. `CHANGELOG.md` gains A7's lines under the epic's section. (A7 row: its lines in `docs/pattern-ratchet.md` and `CHANGELOG.md`; issue #657 done-when: the docs describe the cadence)
13. The first burn-down lands on `load-bearing-metaphor`. Every bare copy inside the entry's globs is rewritten, the full scan counts 0, and `.prism/patterns-baseline.json` records 0 through `ratchet.mjs --update` run after the branch's last merge of `origin/main`. The ratchet passes in CI on that PR's head. (Issue #657 done-when: a cleanup PR that lowers one entry's baseline with the ratchet passing; the person kept this cleanup in 1.0)
14. Each rewrite says what breaks or what depends on the thing, per `.prism/rules/writing-voice.md` (Plain language over jargon). None swaps in a synonym such as "critical", "key", "crucial", "essential", or "vital". A coined term holding the word gets one replacement, used in every file that names it. (Entry `replacement`; writing-voice)
15. ADR-0055's two quotations of the Phase D PRD stay quotations, in the form the regex reads as one, and no ADR's decision changes meaning. (Intent Unknown: false positives; A4's measured false-positive note)
16. No always-on rule grows. `measureAlwaysOnRules` in `scripts/ai-skills/rule-budget.ts` reports the same or a lower total after the cleanup, and no rewrite adds a line to a skill or a `load: skill` rule. (Intent constraint; epic Requirement 17)
17. `pnpm prism:check` passes at each PR head, with the build's mirrors regenerated. (Epic Requirements 8 and 12)

## Options considered

- **Chosen: Ren proposes, a person approves, and the normal flow builds.** This matches the trust model in the intent and the epic's Proposers paragraph. Ren's Boundaries already say a candidate is a claim for a person to weigh.
- **Rejected: Ren writes the entry or the cleanup itself.** That breaks the skill's "changes no source, commits nothing" boundary, which the fixture's step 7 checks, and the epic Design says proposers never edit the registry or baseline unasked.
- **Chosen: a burn-down PR is a small ticket whose intent is the approved proposal.** This confirms the epic Decision's default. A doc-only cleanup reads `small` to `size.mjs`, which counts no `.md`, no `.prism/` path, and no `.ai-skill-generated` directory as product code (`plan-chain-scripts.md`, Size). A code cleanup past 100 added lines goes on as a standard ticket through the Outgrowing path, and the batching in Requirement 6 keeps that rare.
- **Replaced for the first pass only: the `load-bearing-metaphor` cleanup rides A7, not a separate small ticket.** The person kept it in 1.0, and the issue's done-when asks A7 itself to show a cleanup PR that lowers a baseline. Later burn-downs follow the default.
- **Rejected: an engine flag that lists matching files, such as `--report --files`.** The full scan lists files only on a rise or a looser baseline, and `--report --json` gives totals. A flag would be an engine change, which the epic's Merge order gives to A1 and A2, so it would need a scope change for something `git grep -P` gives close enough. Ren lists files with `git grep -o -P` on the working tree, the tree the engine counts, and checks that the per-file sum equals the engine's count. `git grep` reads one line at a time and has no twin for the `m`, `s`, and `u` flags, so an entry that relies on them can disagree. On a mismatch the proposal says so and uses the engine's count, which is the one the baseline records.
- **Rejected: proposing an entry for every candidate at threshold.** Ren keys a concept by meaning, and near-twins are written differently (the fixture's three link checks share no text). A regex that misses a copy, or an entry with no exemplar, would ban a pattern without showing the fix, which is what the registry exists to show.
- **Rejected: keeping proposals in the candidate files.** The ledger's frontmatter rules are strict (`refactor-workflow.md`, Candidate file), and the report already records each run. Requirement 4 stops repeats without a new field.
- **Rejected for the in-flight test: the open-plan grep Ren already runs for `promoted`** (`grep -rlF ... .prism/plans --include=intent.md`). It reads the checkout, and a burn-down intent lives on its own branch until it merges, so Requirement 7 greps the fetched `origin/*` refs instead. The `promoted` test is unchanged.
- **Reused: the fixture recipe in `scripts/ai-skills/__fixtures__/refactor-scout/expected.md`.** New steps commit their planted files after step 1, as step 4 does, so step 1's two-candidate check doesn't change.

## Design

**Report sections.** `refactor-workflow.md`, Report, gains two headings after the existing ones. `## Registry proposals` holds one block per proposal, the entry as JSON in the registry's shape with the measured matches under it, or one line per candidate that got none. `## Burn-down` appears only on a `burn-down` run and holds the one proposal from Requirement 6, plus one line per skipped entry with its reason. A run with nothing to say under a heading writes `none`, so a check can match the heading.

**Where the detail lives.** The shapes go in `refactor-workflow.md`, the doc the skill already cites. That doc links `pattern-ratchet.md` for the entry format. The loaded-line counter follows a cited doc's links only under `.prism/references/`, `.prism/skills/`, and `.ai-skills/skills/` (`scripts/ai-skills/lib/skill-loaded-lines.ts`), so a link from an architect doc costs nothing, while a backticked path to `pattern-ratchet.md` in the skill would charge its full length. The skill gains a short `## Registry proposals` step and a `## Burn-down` step. Ren loads 142 lines at 322561c3 (measured with `measureSkillLoad`), 92 of them from `refactor-workflow.md`, which is charged in full. The ceiling is 175: the plan proves the measured total sits under it, and the allowlist's `max` moves to that total.

**Burn-down proposal, as a person reads it.** Entry id, count and baseline, files with counts, the replacement and reason copied from the registry, the batch cut when there is one, and the ticket shape: a `size: small` intent whose outcome is "`<id>` drops from N to M", which carries a `burn-down: <id>` line for the in-flight test. The PR runs `ratchet.mjs --update` after its last merge of the default branch and commits the baseline. Ren's close offers `prism-intent` with the proposal for a burn-down pick. For an entry-proposal pick it offers `prism-architect` and then `prism-intent`, the route a candidate takes, because a registry entry is reviewed as code. Both routes go into his row in `closing-messages.md`, and his roster row in `skills-ecosystem.md` and his `docs/personas.md` entry each gain one clause naming the burn-down pass. A6 (PR #686) rewrites Zoe's row in `skills-ecosystem.md`, so part 1 edits that file after A6 merges.

**Cadence.** Ren stays explicit-invocation only. A scan run's close names any entry with a count above 0 and no burn-down in flight and offers `burn-down`. A team that wants a steady pace runs one burn-down each time a scan runs, and a zero-count entry stays in the registry until Zoe's keep-or-retire call, because it still stops new copies.

**Inventory of bare copies.** Measured at 322561c3 with the engine's own `countFiles` over every tracked file: 62 copies in 36 source files, equal to the baseline. Generated mirrors repeat these and are not listed. A recount at `origin/main` 9ac61296, after A5, I2's B1, and I2's B4 merged, found the same per-file counts and the same baseline of 62. The plan stage re-measures after the branch merges `origin/main`, because B5 may still fix its copy first. A6's diff (PR #686) changes none of the copies.

| Area | File | Copies |
| --- | --- | --- |
| skills | `.ai-skills/skills/prism-architect/shared.md` | 1 |
| skills | `.ai-skills/skills/prism-handoff/shared.md` | 1 |
| spec | `.prism/SPEC.md` | 2 |
| architect | `.prism/architect/_toolkit/architecture-doc-shape.md` | 3 |
| architect | `.prism/architect/_toolkit/audit-workflow.md` | 3 |
| architect | `.prism/architect/_toolkit/business-layer.md` | 1 |
| architect | `.prism/architect/_toolkit/install-layout.md` | 2 |
| architect | `.prism/architect/_toolkit/onboarding.md` | 1 |
| architect | `.prism/architect/_toolkit/output-guards.md` | 1 |
| architect | `.prism/architect/_toolkit/spec-editing.md` | 1 |
| architect | `.prism/architect/onboarding.md` | 1 |
| references | `.prism/references/triple-gated-adr-criterion.md` | 1 |
| rules | `.prism/rules/accessibility.md` (`load: paths`) | 2 |
| rules | `.prism/rules/design-governance.md` (`load: paths`) | 1 |
| rules | `.prism/rules/pr-description.md` (`load: skill`) | 1 |
| docs | `docs/ai-skills/parker.md` | 1 |
| ADRs | `0016-explain-the-why.md` | 3 |
| ADRs | `0020-pr-body-reflects-current-scope.md` | 1 |
| ADRs | `0037-cadence-driven-personas.md` | 1 |
| ADRs | `0041-theo-architect-doc-walker.md` | 5 |
| ADRs | `0042-ren-refactor-scout.md` | 2 |
| ADRs | `0043-parker-prd-persona.md` | 2 |
| ADRs | `0045-skill-content-disclosure-model.md` | 3 |
| ADRs | `0050-conductor-growth-loop-and-convergence-governor.md` | 2 |
| ADRs | `0052-conductor-greenfield-decompose-and-ratification-gate.md` | 1 |
| ADRs | `0055-conductor-partitions-run-control-by-epic-subtree.md` | 3 (2 are quotations) |
| ADRs | `0057-prism-update-merge-model.md` | 1 |
| ADRs | `0058-single-audience-retires-paired-dev-docs.md` | 1 |
| ADRs | `0061-sol-merge-authority.md` | 1 |
| ADRs | `0062-consumer-skill-distribution-via-prism-update.md` | 1 |
| ADRs | `0063-npm-publish-packaging-invariants.md` | 1 |
| ADRs | `0064-consumer-internal-boundary.md` | 5 |
| ADRs | `0067-runtime-ratifies-verdicts.md` | 3 |
| ADRs | `0068-retro-charter-and-two-grain-cadence.md` | 1 |
| ADRs | `0073-stakes-levels-name-their-behavior.md` | 1 |
| ADRs | `README.md` | 1 |

ADR paths are under `.prism/spec/adrs/_toolkit/`. Outside the globs, root `CONTEXT.md` holds 2 bare copies (lines 110 and 180). The records under `.prism/prds/`, `.prism/qa/`, `.prism/research/`, and `.prism/retros/`, and 4 code comments under `scripts/ai-skills/`, hold more, and A7 leaves them alone, because records describe past work and A4 kept them out of the globs on purpose.

**How a rewrite reads.** "The asymmetry is `load-bearing`" becomes the consequence it stands for, such as "Removing the asymmetry breaks X", or "Y depends on it". Three coined terms get one plain name each, used in every file that names them, and each rename stays inside one part: "`load-bearing` alternatives" in `architecture-doc-shape.md` (three copies, part 2), the "`load-bearing` citation" lane in ADR-0064 and the ADR README, beside "illustrative example" (part 3), and "`load-bearing-ambiguity` detection" in ADR-0067 (part 3). The builder picks the plain names, and the review checks that each is used everywhere the old term was.

**Decisions the plan carries.** The plan stage copies each one into `plan.md` under `## Decisions`.

- **Scope change: the first burn-down rides A7.** The A7 row names the skill, `refactor-workflow.md`, and the docs. The cleanup adds the 36 source files above, their mirrors, `CONTEXT.md`, and the baseline, none of which the epic's Affected systems list except `.prism/patterns-baseline.json`. The person kept the cleanup in 1.0, and the issue's done-when asks for a cleanup PR from A7. `prism-architect` found it follows from the approved outcome, so it is a Decision and not an intent-level change. Listed here and in the PR body so the person can still veto it.
- **Ship as a stack of three PRs, approved by `prism-architect` at fit review round 1.** Part 1 is the skill, `refactor-workflow.md`, Ren's rows in `closing-messages.md` and `skills-ecosystem.md`, his `docs/personas.md` entry, the fixture, the allowlist line, and the docs. Part 2 is the cleanup outside the ADRs (16 source files, plus `CONTEXT.md`). Part 3 is the 20 ADR files. Each part is well past the user's 10-file mark once mirrors count, and each part has value alone: part 1 gives teams the pass, and each cleanup part lowers the baseline by its own count. Parts 2 and 3 each run `--update` and commit the baseline, so they merge one after the other, never side by side, in that order.
  - Winston's verdict: the cut is approved in the proposed order. Part 3 earns its own PR because its review checks Requirement 15 (quotations stay quotations, no ADR's decision changes meaning), a different lens from part 2's. Each coined-term rename stays inside one part. The two-part fallback is dropped.
  - The plan copies this cut and the verdict into `## Decisions`, and the PR body lists them so the person can veto the cut.
- **`CONTEXT.md`: rewrite both copies, don't grow the globs.** Agreed by `prism-architect` at fit review round 1. Line 110 restates `.prism/SPEC.md`'s Tier 5 line, and line 180 restates `audit-workflow.md`'s `archive-candidate` line, and part 2 rewrites both of those. A6's diff leaves that `archive-candidate` line as "no longer load-bearing", so part 2 rewrites it on top of A6's merged text, and line 180 takes the same wording. Left alone, the glossary would disagree with the docs it summarizes. Adding `CONTEXT.md` to the entry's globs would change the detector, which needs a person's approval, a named task listing `.prism/patterns.json`, and the epic's loosening guard to pass, for one file nobody has added a copy to. The fallback, if the person wants the glob, is a separate proposal after A7 merges.
- **ADR-0055's quotations move the quote mark to the word.** Line 11's second copy and line 46 quote the Phase D PRD's phrase "the most `load-bearing` Phase D design decision". Each becomes: the PRD calls the partition key its most "load-bearing" Phase D design decision, with the straight double quote right before the word, which the entry's lookbehind reads as a quotation. Only the PRD's own word stays inside the quotes, so nothing is misquoted. Line 11's first copy is ordinary use and gets rewritten like any other. Rewording the quotation itself was rejected, because it would misquote the source.
- **The baseline is written once per cleanup PR, after its last merge of `origin/main`.** Any PR that merges in between and changes a copy under the globs would leave the baseline wrong for main. The builder runs `git merge origin/main`, then `node scripts/ai-skills/hooks/patterns/ratchet.mjs --update`, then commits `.prism/patterns-baseline.json`. After A2 lands, the commit gate allows the lower count, since only a raise is denied.
- **No always-on rule holds a copy.** `accessibility.md` and `design-governance.md` load on paths, and `pr-description.md` loads per skill. So the cleanup can't grow the always-on set, which sits near its 5,000-word ceiling. The plan still records the `measureAlwaysOnRules` total before and after as proof. A rewrite keeps each sentence on its own line, so no skill's loaded-line count changes, except Ren's in part 1.
- **A7 builds after A2 (#652, PR #689), A3 (#656), A6 (#655, PR #686), and I2's B5 (#663).** A5 (PR #685), I2's B1 (PR #680), and I2's B4 (PR #687) have merged, and the recount above found they changed no copy. A3 creates `docs/pattern-ratchet.md` and the epic's `CHANGELOG.md` section, and A7 adds to both. A6 edits `audit-workflow.md` (3 copies) and `skills-ecosystem.md`, and B5 edits the `prism-architect` skill (1 copy) and `CHANGELOG.md`. A2 brings the gate that judges baseline edits, and edits `commit-gate/tree.mjs`, which the engine imports. The epic's shared-file rule applies: the child that starts second waits for the other's merge. Part 1 waits for A3 and A6, because it adds to the two files A3 creates and edits `skills-ecosystem.md`. The cleanup parts wait for all four.
- **The inventory above is a snapshot.** A sibling that fixes its own copies first lowers the baseline in its own PR. The plan stage re-counts after merging `origin/main`, and the cleanup tasks cover what is left.

## Affected systems

```text
.*/skills/prism-refactor-scout/**
.claude/agents/prism-refactor-scout.md
.codex/agents/prism-refactor-scout.toml
.*/architect/_toolkit/refactor-workflow.md
templates/install/.prism/architect/_toolkit/refactor-workflow.md
.*/architect/_toolkit/closing-messages.md
templates/install/.prism/architect/_toolkit/closing-messages.md
.*/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
docs/personas.md
scripts/ai-skills/__fixtures__/refactor-scout/**
scripts/ai-skills/refactor-scout-fixture.test.ts
scripts/ai-skills/skill-loaded-lines.test.ts
docs/pattern-ratchet.md
CHANGELOG.md
.prism/patterns-baseline.json
.*/skills/prism-architect/**
.claude/agents/prism-architect.md
.codex/agents/prism-architect.toml
.*/skills/prism-handoff/**
.*/SPEC.md
templates/install/.prism/SPEC.md.tmpl
.*/architect/_toolkit/architecture-doc-shape.md
templates/install/.prism/architect/_toolkit/architecture-doc-shape.md
.*/architect/_toolkit/audit-workflow.md
templates/install/.prism/architect/_toolkit/audit-workflow.md
.*/architect/_toolkit/business-layer.md
templates/install/.prism/architect/_toolkit/business-layer.md
.*/architect/_toolkit/install-layout.md
templates/install/.prism/architect/_toolkit/install-layout.md
.*/architect/_toolkit/onboarding.md
.*/architect/_toolkit/output-guards.md
.*/architect/_toolkit/spec-editing.md
templates/install/.prism/architect/_toolkit/spec-editing.md
.*/architect/onboarding.md
.*/references/triple-gated-adr-criterion.md
templates/install/.prism/references/triple-gated-adr-criterion.md
.*/rules/accessibility.md*
templates/install/.prism/rules/accessibility.md
.*/rules/design-governance.md*
templates/install/.prism/rules/design-governance.md
.prism/rules/pr-description.md
templates/install/.prism/rules/pr-description.md
docs/ai-skills/parker.md
.*/spec/adrs/_toolkit/0016-explain-the-why.md
.*/spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md
.*/spec/adrs/_toolkit/0037-cadence-driven-personas.md
.*/spec/adrs/_toolkit/0041-theo-architect-doc-walker.md
.*/spec/adrs/_toolkit/0042-ren-refactor-scout.md
.*/spec/adrs/_toolkit/0043-parker-prd-persona.md
.*/spec/adrs/_toolkit/0045-skill-content-disclosure-model.md
.*/spec/adrs/_toolkit/0050-conductor-growth-loop-and-convergence-governor.md
.*/spec/adrs/_toolkit/0052-conductor-greenfield-decompose-and-ratification-gate.md
.*/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md
.*/spec/adrs/_toolkit/0057-prism-update-merge-model.md
.*/spec/adrs/_toolkit/0058-single-audience-retires-paired-dev-docs.md
.*/spec/adrs/_toolkit/0061-sol-merge-authority.md
.*/spec/adrs/_toolkit/0062-consumer-skill-distribution-via-prism-update.md
.*/spec/adrs/_toolkit/0063-npm-publish-packaging-invariants.md
.*/spec/adrs/_toolkit/0064-consumer-internal-boundary.md
.*/spec/adrs/_toolkit/0067-runtime-ratifies-verdicts.md
.*/spec/adrs/_toolkit/0068-retro-charter-and-two-grain-cadence.md
.*/spec/adrs/_toolkit/0073-stakes-levels-name-their-behavior.md
.*/spec/adrs/_toolkit/README.md
templates/install/.prism/spec/adrs/_toolkit/README.md
CONTEXT.md
```

## Fit review

round 1: proceed with changes
  - Decisions (first burn-down rides A7): a Decision that follows from the approved outcome, not intent-level; the epic's small-ticket default was the spec's to confirm or replace, and the person kept the cleanup in 1.0. Keep the entry listed for veto
  - Decisions (`CONTEXT.md`): agreed, rewrite both and leave the globs alone; line 180's rewrite matches the wording `audit-workflow.md` holds after A6 merges
  - Decisions (stack): three-part cut approved in the proposed order, and the two-part fallback is dropped; part 3's separate lens is Requirement 15, and each coined-term rename stays inside one part. Add ADR-0067's `load-bearing-ambiguity` to the Design's coined terms (part 3)
  - Requirement 7: an intent on an unmerged branch is not in the checkout, so the open-plan grep misses every burn-down in flight elsewhere; after the fetch, `git grep` each `origin/*` ref for an `intent.md` naming `burn-down: <id>` whose folder has no `plan.md` or a `plan.md` with no `> Closed:`
  - Requirement 5 and Options (engine flag): `ratchet.mjs` counts the working tree, not S, so take the per-file counts with `git grep -c -P` on the working tree too, mapping the entry's flags, and name HEAD beside S under `## Burn-down`. Name the engine path (`.claude/hooks/patterns/ratchet.mjs`, else `scripts/ai-skills/hooks/patterns/ratchet.mjs`); the fixture copies it with the modules it imports
  - Affected systems and Design (Ren's close): add Ren's burn-down route to his row in `closing-messages.md`, which is the one table of close routes, and the burn-down clause to his row in `skills-ecosystem.md` and his entry in `docs/personas.md`, after A6 and A3 merge; list the three paths and the install template in part 1
  - Design (Where the detail lives) and Requirement 10: `refactor-workflow.md` is a leaf charged in full (92 of Ren's 142 lines), so every line it gains counts; set a ceiling the plan proves, 175 recommended, and widen the allowlist reason to name the registry and burn-down shapes
  - Decisions (ADR-0055): agreed; the PRD's ASSUMPTION-3 line holds the phrase, so a quote around the one word stays accurate
round 2: proceed
  - Every round 1 sub-bullet is answered. Requirement 5's `git grep -o -P` is right: at 6737c3e4 it reads 62, equal to the engine and baseline, where `-c` reads 60
  - For the plan, Decisions (build order): A6 (PR #686) merged at 198398ee after this revision, with the same 3 copies in `audit-workflow.md` and the baseline still 62, so the plan's copy records A6 as merged, part 1 waits only on A3, and the cleanup parts wait on A2, A3, and B5
  - For the plan, Requirement 9: `closing-messages.md` also names Ren's close route in its cadence-persona prose (the "Ren hands a candidate" line), so that line gains the burn-down route beside his table row
  - For the plan, Options (engine flag): `refactor-workflow.md` names two more causes of a per-file mismatch beside the `m`, `s`, and `u` flags: `git grep -o` prints nothing for a zero-width match, and a git pathspec `**/` matches zero directories where `compileMatcher` needs one
