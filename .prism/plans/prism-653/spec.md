---
title: PRISM's own pattern registry, baseline, and CI scan
ticket: https://github.com/HunterMcGrew/PRISM/issues/653
stage: spec
status: draft
epic: epic-prism-649
child: A4
---

## Requirements

1. `.prism/patterns.json` exists and holds one real entry, `load-bearing-metaphor`, with the fields in the Design section. `node scripts/ai-skills/hooks/patterns/ratchet.mjs` reads it without a validation problem. (A4 row: `.prism/patterns.json` with at least one real entry; epic Requirement 8)
2. The entry comes from a correction PRISM's reviews repeat. It bans the `load-bearing` metaphor that `.prism/rules/writing-voice.md` names in its Plain language over jargon section, which the review's architecture pass checks under its Writing rules line (`.prism/review/architecture.md`). (Epic Requirement 8: drawn from a correction its reviews repeat)
3. The entry's exemplar, `.prism/rules/writing-voice.md`, is tracked by git and has zero matches of the entry's regex. The full scan passes its exemplar check, and `ratchet.mjs --report --json` reports the entry's `exemplar` as `"ok"`. (Epic Requirement 8: each exemplar exists and has zero matches of its own pattern)
4. `.prism/patterns-baseline.json` is written by `ratchet.mjs --update` and never by hand. It holds one count, for `load-bearing-metaphor`, equal to the count the full scan finds at the PR head. (A4 row: its baseline; epic Requirement 2)
5. `package.json` gains a `prism:patterns` script that runs `node scripts/ai-skills/hooks/patterns/ratchet.mjs`, and `prism:check` ends with `&& pnpm run prism:patterns`. `.github/workflows/prism-check.yml` already runs `pnpm prism:check`, so CI runs the scan with no workflow change. (A4 row: the `prism:patterns` script inside `prism:check`; epic Requirement 8)
6. `.ai-skills/config.json` sets `commands.patterns` to `pnpm run prism:patterns`, so the verify stage runs the scan as its own row. The config still validates against `.ai-skills/config.schema.json`. (A4 row: PRISM's `commands.patterns`; epic Requirement 7)
7. The entry catches what it is for and skips what it is not, proved by a scratch run that is not committed. Adding one unquoted `load-bearing` to a covered file makes `pnpm run prism:patterns` exit 1, naming the entry, its replacement, its exemplar, and the file. Adding it in backticks, or right after a double quote, leaves the scan at exit 0. (Intent Unknown: whether regex detectors are precise enough to avoid noisy false positives)
8. A4 changes no file inside the entry's globs, no rule, no skill, no `REVIEW.md` or pass file, and no engine file. Fixing an existing copy is the burn-down's work (A7). (Epic Requirement 17; `.prism/rules/followup-scope.md`, Spec content never rides an unrelated ticket)
9. `pnpm prism:check` passes at the PR head. (Epic Requirement 8)

## Options considered

- **Chosen: the `load-bearing` metaphor as the first entry.** The writing-voice port swept it once (`.prism/plans/writing-voice-port.md`, PR #455), and that plan located `.prism/architect/_toolkit/spec-editing.md:13` as a copy to fix. That line still holds it at b2c96283. `git log -S'load-bearing'` finds 176 commits that changed how many times it appears (measured, whole repo, mirrors and plans included). The always-on summary, `.prism/rules/writing-voice-summary.md`, tells every session to cut it, and 62 copies are still there for an agent to read and copy (measured, see Design).
- **Rejected: `\bseams?\b` as the first entry.** It matches 69 times in the same globs (measured), but "seam" is also a precise testing term. The `tdd` skill uses it that way ("Test only at agreed seams", and a `proof` that names the seam), and `.prism/rules/branch-plan.md` has "no correct seam" in its Debugged Issues template. A regex can't tell that use from the metaphor, so the first entry would start out noisy.
- **Rejected: the regex with no lookbehind, `\bload-bearing\b`.** `.prism/rules/writing-voice.md` quotes the word twice, and `writing-voice-summary.md` once, as the thing to cut. Those 3 quotations would count, and the exemplar would match its own pattern, which fails the full scan.
- **Rejected: globs over the host mirrors** (`.claude/`, `.codex/`, `.cursor/`, `templates/install/`). The build writes them from the canonical files, so each copy would count two to four times, and a fix to the canonical file only lands in the mirrors at the next build.
- **Rejected: globs over plans and other records** (`.prism/plans/**`, `.prism/prds/**`, `.prism/retros/**`, `.prism/qa/**`, `.prism/research/**`). They are records of past work, and they quote and discuss patterns by name, as this spec does. Counting them would make every spec that writes about an entry trip it.
- **Rejected: `AGENTS.md` in the globs.** The build writes a block into it from the rules (`scripts/ai-skills/agents-md-block.ts`), so it would count rule text twice. It has 0 matches today (measured).
- **Chosen: `.prism/spec/adrs/**` in the globs.** This is the open call from the brief, and the Decisions part of the Design section gives the reason.
- **Chosen: `.prism/rules/writing-voice.md` as the exemplar.** Its Plain language over jargon section is the replacement itself ("Say what breaks instead"). Because it holds the quoted mentions, the exemplar check also tests the lookbehind on every scan.
- **Reused: A1's engine (#651) as it stands.** A4 adds data and wiring only. It uses `ratchet.mjs` for the scan and `--update` for the baseline, and needs no engine change.
- **Reused: the verify stage's handling of `commands`.** `prism-verify` runs every `commands` key that has a value as its own check (`.ai-skills/skills/prism-verify/shared.md`), so `commands.patterns` needs no skill change. `config.schema.json` allows any extra string key under `commands` (`additionalProperties: {type: string}`), so the key validates before A2 documents it (verified).

## Design

**The entry.** One object in `entries`, shaped as A1's spec defines (`.prism/plans/prism-651/spec.md`, Requirement 1):

- `id`: `load-bearing-metaphor`. It is kebab-case, and it reads clearly in a deny message.
- `regex`: ``(?<!["`])\bload-bearing\b``. The JSON source escapes the double quote and both backslashes. The lookbehind skips a mention whose first letter comes right after a double quote or a backtick, which is how the rules quote the word as the thing to cut.
- `flags`: `i`, so `Load-bearing` at the start of a sentence counts. `i` is on A1's flag list.
- `globs`: `.prism/rules/**`, `.prism/architect/**`, `.prism/spec/adrs/**`, `.prism/references/**`, `.prism/templates/**`, `.prism/review/**`, `.prism/SPEC.md`, `.ai-skills/skills/**`, `REVIEW.md`, `docs/**`. These are the canonical sources an agent reads as spec and copies from. None holds `{`, `\`, `..`, or a leading `/`, so A1's validator accepts them. `.prism/SPEC.md` was added to the brief's list because it is the top-level spec document and holds 2 copies.
- `replacement`: tells the reader to say what breaks, or what depends on the thing, in plain words, as the Plain language over jargon section of `.prism/rules/writing-voice.md` shows. To name the word itself, put it in backticks or right after a double quote. The deny message carries this text, so it also gives the fix for a mention.
- `exemplar`: `.prism/rules/writing-voice.md`.
- `reason`: metaphor costs the reader and gives nothing back (`.prism/rules/writing-voice.md`), and agents copy it from the docs they read.
- No `lintRule`, because no linter checks prose here.

**Measured counts.** Measured at b2c96283 with GNU grep 3.12 (`grep -oiP`, the same regex) over `git ls-files` of the globs. The globs cover 327 tracked files.

| Set | Matches | Files |
| --- | --- | --- |
| The brief's globs (no ADRs, no `.prism/SPEC.md`) | 21 | 15 |
| `.prism/spec/adrs/**` | 39 | 20 of 86 |
| `.prism/SPEC.md` | 2 | 1 |
| All chosen globs, with the lookbehind | 62 | 36 |
| All chosen globs, without the lookbehind | 66 | 38 |
| The exemplar, with the lookbehind | 0 | 0 |

Grep counts ASCII `\b` and `i` the same way JavaScript does without the `u` flag, so the engine should find 62. The engine's count is the one the baseline records, and the PR reports both numbers if they differ.

**False-positive rate, measured by reading every match.** 2 of 62, about 3%. Both are in ADR-0055, which quotes a PRD's phrase "the most load-bearing Phase D design decision". The quote mark sits before "the", so the lookbehind doesn't skip it. Rewording a quotation would misquote its source. The other 60 are the metaphor the rule bans. 6 of those use it inside a coined term: "load-bearing citation" (twice in ADR-0064, once in the ADR README) and "load-bearing alternatives" (3 in `architecture-doc-shape.md`). Their fix is a rename across docs, not a one-word swap. They are true positives, but the costliest ones for the burn-down. The lookbehind has 1 false negative: ADR-0067 line 12 puts a real use in scare quotes, so it doesn't count. The other 3 matches it skips are the rules' own quotations, which is the intended exclusion.

**Wiring.** `package.json` gets `"prism:patterns": "node scripts/ai-skills/hooks/patterns/ratchet.mjs"`, and `prism:check` ends with `&& pnpm run prism:patterns`. Appending at the end keeps every existing check's order. `.ai-skills/config.json` gets `"patterns": "pnpm run prism:patterns"` under `commands`, after `build`. The npm package ships `.ai-skills/config.json` already, with PRISM-only values such as `pnpm run prism:check-types`, so one more value of the same kind adds no new exposure. A search of the non-test readers under `scripts/ai-skills/` found every one reading the consumer's config, not the packaged copy. `.prism/patterns.json` and the baseline sit outside the `files` allowlist, so they never publish, and outside every copied area, so the build never mirrors them (epic Design). The `package.json` change touches no dependency field, so the commit gate's dependency stop doesn't apply. Auto-approval still stops on `package.json`, and the exact line under Affected systems clears it, because the approved intent calls for `pnpm prism:check` to run the scan.

**Decisions the plan carries.** The plan stage copies each one into `plan.md` under `## Decisions`.

- **A4 builds only after A1 (#651) merges.** A4 can't write its baseline without `ratchet.mjs --update`, and `prism:patterns` would fail CI on a branch where the engine doesn't exist. If A1 merges with a renamed flag, export, or path, A4 follows the merged `.d.mts` sidecar and usage text, because A1's spec lets its builder rename these.
- **A4 and I2's B3 never build at the same time.** Both edit `.ai-skills/config.json`, and so does I2's B5 (the epic spec's Merge order, Files shared with the I2 epic). The coordinator starts them one after the other, and the second branch waits for the first's merge. A4's edit is one key under `commands`, so the later branch adds to it with no conflict.
- **A4 edits no rule, skill, or other text in the globs, and fixes no existing copy.** That includes `spec-editing.md:13`. `pnpm prism:spec-scope-lint` fails a canonical rule or skill change on a ticket whose plan doesn't name it. The always-on rules sit at 4,993 of their 5,000 words. Lowering the count is A7's burn-down, one entry per PR. The baseline records today's debt as it stands.
- **Text that names the entry quotes it.** After A4 merges, a bare `load-bearing` added under the globs fails CI, and fails the commit gate once A2 lands. So A1's and A2's `pattern-ratchet.md`, A3's `docs/pattern-ratchet.md` and changelog lines, A5's and A6's text, A7's skill and `refactor-workflow.md` text, and any I2 child's text in these globs write the word in backticks or right after a double quote, and the id as `` `load-bearing-metaphor` ``. The other direction fails too: a later child that rewrites or deletes an existing unquoted copy lowers the count, and the full scan fails on a looser baseline until that child runs `ratchet.mjs --update` and commits `.prism/patterns-baseline.json`, so its spec lists the baseline under Affected systems. Known overlaps today: A6 edits `.prism/architect/_toolkit/audit-workflow.md` (3 copies), and I2's spec lists `.prism/rules/pr-description.md` (1 copy) and the `prism-architect` skill (1 copy). A4 can't edit other specs, so the coordinator records both directions once as a Decision in `epic-prism-649/spec.md` and `epic-prism-650/spec.md`, which every child's spec stage reads, and adds the baseline path to the Affected systems of any in-flight child that touches a file holding a copy. A child brief is the wrong vehicle, because briefs are short, don't survive a handoff, and never reach a spec already written. A miss costs one CI round, because the failure prints the replacement and the fix.
- **ADRs are in the globs.** The writing-voice rule covers ADRs by name, and they hold 39 of the 62 copies, the largest pile an agent reads when it writes the next ADR. The ratchet only stops a rise, so no existing ADR has to change, and the burn-down may skip ADRs. The view that ADRs are frozen records nobody rewrites doesn't match the history: 31 commits changed files under `.prism/spec/adrs/` from 2026-09-07 to 2026-12-06 (measured). The cost: the 2 quotations in ADR-0055 count, and a new ADR quoting a source that uses the word must paraphrase it or put the quote mark right before the word. The entry also can't reach zero until the ADR copies go.
- **The baseline is written after the branch's last merge of `origin/main`.** A PR that merges in between and adds or removes a copy under the globs would leave the baseline wrong for main. A rise fails, and a fall fails as a looser baseline. The builder runs `git merge origin/main`, then `--update`, then commits, and CI on the PR head proves the count.
- **If the entry proves noisy, the text changes before the entry does.** The measured rate is 2 in 62. A deny on a mention or a quotation is fixed by putting the word in backticks or right after a double quote, which the replacement text says. If real denials keep landing on quotations or on precise uses, the next steps are narrowing the globs (dropping `.prism/spec/adrs/**` first, since it holds both quotations) and then retiring the entry. Each one is a registry change, so it takes a proposal the person approves and a commit the gate's loosening guard allows (epic Design, Commit gate). If the build itself measures more than one false positive in ten matches, the builder stops with `needs-replan` instead of shipping the entry.

## Affected systems

```text
.prism/patterns.json
.prism/patterns-baseline.json
package.json
.ai-skills/config.json
```

## Fit review

round 1: proceed with changes
  - Decisions section (Text that names the entry quotes it): cover the other direction; a child that removes an unquoted copy must run `ratchet.mjs --update` and list the baseline in its Affected systems; name A6's `audit-workflow.md` and I2's `pr-description.md` and `prism-architect` skill
  - Decisions section, same entry: the vehicle is a Decision in both epic specs plus the baseline path in in-flight children's Affected systems, not child briefs
round 2: proceed
