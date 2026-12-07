---
title: Zoe's pattern registry lane in the audit
ticket: https://github.com/HunterMcGrew/PRISM/issues/655
stage: spec
status: draft
epic: epic-prism-649
child: A6
---

## Requirements

1. A full audit, and a new `patterns` mode that runs this lane alone, runs `node ${HOOK_RUNTIME_DIR}/patterns/ratchet.mjs --report --json` from the repo root and reads its JSON. The skill names the command through the `HOOK_RUNTIME_DIR` token, so PRISM's copy runs `scripts/ai-skills/hooks/patterns/ratchet.mjs` and a consumer's runs `.claude/hooks/patterns/ratchet.mjs`. (A6 row: read from `--report --json`; epic Requirement 11)
2. The report gains a `## Pattern registry` section after `## Architect docs flagged`, with one row per entry: its `id`, `count`, and `baseline`, with `null` written as `timed out` for a count and `none` for a baseline. (Epic Requirement 11: each entry's count beside its baseline)
3. The section flags an entry whose `exemplar` is `"missing"` and one whose `exemplar` is `"matches-own-pattern"`. It flags a timed-out entry (`timedOut: true`) as timed out, which is also why its exemplar reads `"unknown"`. (Epic Requirement 11: exemplar flags)
4. The section names each entry whose `count` is `0` as a keep-or-retire call for the person, and says that retiring is a person's registry change, after which `ratchet.mjs --update` drops the id from the baseline. Zoe edits neither `.prism/patterns.json` nor `.prism/patterns-baseline.json`. The lane writes nothing to `.prism/audit-state.json`, and a `patterns`-only run leaves that file untouched, `lastRun`, `modes`, and `stats` included, because it classifies nothing the state tracks. (Epic Requirement 11 and Design: Proposers)
5. When `.prism/patterns.json` is absent, the section says in one line that the repo has no registry. When it exists with an empty `entries` list, the line says the registry has no entries. The command prints an empty list in both cases, so Zoe tells them apart by whether the file exists. On any non-zero exit, such as exit 2 for a registry or baseline that does not parse, the section quotes the command's stderr in full as its one finding, and the rest of the audit runs. A malformed registry prints a header line and then one line per problem, so the first line alone would drop the entry and field at fault, and the registry's size bounds the length. (A1's spec Requirements 1 and 6: an empty `entries` list is valid, and exit 2 on a malformed file)
6. The Summary gains one line: the number of registry entries and how many are flagged. Every existing report section, verdict, and `.prism/audit-state.json` field keeps its current shape. (Epic Requirement 18)
7. `.prism/architect/_toolkit/audit-workflow.md` documents the lane: a new Pattern registry lane section, the registry added to the list of audit surfaces, and the new section and Summary line in the report shape under Output format. It cites `pattern-ratchet.md` for the command's location and JSON shape instead of restating them. Every new claim is checked against the source. (A6 row: `audit-workflow.md`; `.prism/rules/architect-doc-verification.md`)
8. Zoe's row in the Cadence-driven personas table of `.prism/architect/_toolkit/skills-ecosystem.md` names the registry lane, and the curated seed twin, `templates/install/.prism/architect/_toolkit/skills-ecosystem.md`, gets the same edit by hand in the same commit. (A6 row: Zoe's roster row)
9. The `prism-audit` description and `argument-hint` name the lane, the description stays under its 1,000-character cap, and the skill's loaded lines stay under 120 in `scripts/ai-skills/skill-loaded-lines.test.ts` with no allowlist entry. (`.prism/rules/skill-authoring.md`: Length and Description field shape)
10. No `load: always` rule changes. (Epic Requirement 17)

## Options considered

- **Chosen: read `ratchet.mjs --report --json` and turn its fields into report rows and flags.** A1 built that output for Zoe (epic Design: engine), so counting stays in one engine and Zoe adds only the reading.
- **Rejected: Zoe counts matches herself with grep.** Her counts would drift from the engine's whenever the glob dialect, symlink skipping, or the time budget differ, and the audit and CI would disagree on the same entry.
- **Rejected: running the full scan (`ratchet.mjs` with no flag) and parsing its failure text.** Its output is prose meant for an agent fixing code, and it exits 1 on findings Zoe only reports. `--report --json` exits 0 whatever it finds and has a fixed shape.
- **Rejected: checking that the baseline is trending down.** Issue #655's body asks for it, but its done-when and starting criteria don't, and the epic's Requirement 11 doesn't either. A trend needs earlier counts. Reading them from the last audit report would tie the lane to a report's prose format, and storing them would add a state field. The baseline file's git history already holds the trend, and the ratchet only lets a count fall, so the count-beside-baseline row shows where each entry stands.
- **Rejected: remembering a person's "keep" ruling on a zero-count entry in `.prism/audit-state.json`.** An entry at zero is the ratchet working, so one row each run costs little, and a new state field is more record shape for Requirement 6 to guard. Revisit if the rows become noise.
- **Rejected: a separate registry-audit skill.** The epic gives the lane to Zoe, and her full run already walks every `.prism/` surface on one cadence.
- **Reused: the worktrees lane's handling of a missing tool.** That lane reports itself unavailable instead of guessing, and this lane does the same on any non-zero exit by quoting stderr.
- **Reused: the `HOOK_RUNTIME_DIR` token,** which skill text uses for every hook-runtime command (`plan-chain-scripts.md`, Invocation section), so one skill source reads right in PRISM and in a consumer.

## Design

**Skill, `.ai-skills/skills/prism-audit/shared.md`.** Three edits, each in a section that already exists, so the body grows by about two lines from its current 61 loaded lines:

- Startup, Pick the mode: add `patterns` to the list, and count the lane in the full default.
- Other surfaces: one bullet for the pattern registry. It gives the command, the row fields, the three flags, the zero-count call, the no-registry and empty-registry lines, the stderr rule for a non-zero exit, and that Zoe edits neither registry file. The bullet sits beside the other read-only surfaces because the lane only reports, like ADRs and architect docs.
- Gates: the line that ends "set `lastRun`" gains a clause that a `patterns`-only run sets nothing, so the file is untouched. Without it a run that follows Gates writes `lastRun` and breaks Requirement 4.
- Report: add Pattern registry to the section list, after Architect docs flagged, and the entry and flag counts to Summary.

Gates needs no other change. The lane writes only into the report, which that section already lets Zoe write without asking.

**Field mapping.** This is the contract A6 builds against, from A1's spec Requirement 6:

| JSON | Row |
| --- | --- |
| `count: <n>` | the number |
| `count: null` | `timed out`, flagged |
| `baseline: <n>` | the number |
| `baseline: null` | `none` |
| `exemplar: "ok"` | no flag |
| `exemplar: "missing"` | flagged: missing exemplar |
| `exemplar: "matches-own-pattern"` | flagged: exemplar matches its own pattern |
| `exemplar: "unknown"` | no separate flag, because the timed-out flag explains it |
| `count: 0` | keep-or-retire call for the person |

A retire is the person's registry edit. Removing an entry is a registry change the commit gate's ratchet check guards (A2, #652), then `ratchet.mjs --update` drops the id. The report says that in one clause, so the person knows the next step. `audit-workflow.md` cites `hook-runtime.md`, Commit gate section, for the gate's rule rather than restating it, because A2 writes that rule there (epic Design: House rules).

A difference between count and baseline gets no flag of its own. The two columns show it, and the full scan in verify and CI fails on it already.

**Architect doc, `audit-workflow.md`.** It owns Zoe's lanes (epic Design: House rules), so the lane goes there and not in `pattern-ratchet.md`. The Audit surfaces section names its surfaces in a count ("four surfaces"), which this change would make wrong, so that sentence drops the number in favor of the list (`.prism/rules/writing-voice.md`, Count rules, not numbers). A new Pattern registry lane section holds the field mapping above in prose, the zero-count call and where a retire goes, the no-registry, empty-registry, and non-zero-exit behavior, and the never-edits rule. It also says the lane writes nothing to the state file and a `patterns`-only run leaves it untouched, because the State file section names `worktrees` as a `modes` value and a reader copying that sentence would otherwise add `patterns`. The Output format report shape gains `## Pattern registry` and the Summary line. The doc is mirrored into the seed, so it names no `pnpm prism:*` script and no PRISM ticket ID, and it cites `pattern-ratchet.md` for the command's path in each layout and the JSON shape (install-layout.md, The templates/install seed surface section).

**Roster row.** Zoe's row in `skills-ecosystem.md` adds the registry to what she walks and one clause on what she reports. The seed twin is `curated` in `seed-curation.json`, so the build skips it, and its row gets the same words by hand (install-layout.md, Curated seed twins section).

**Generated copies.** `pnpm prism:build` writes the skill's Claude and Cursor copies, its Claude and Codex agent files, and the platform and seed copies of `audit-workflow.md`, plus the platform copies of `skills-ecosystem.md`.

**Verification.** The skill is prose, so its proof is twofold. `pnpm prism:check` passes, which covers drift, the description cap, the seed guards, and the loaded-line count. Then a human walks the new bullet against `--report --json` run on a scratch repo whose registry holds one entry in each state: at zero, a missing exemplar, a self-matching exemplar, a timed-out regex, and no baseline count.

**Re-check once A1 (#651) merges.** A1 is unmerged, and A6 builds against its spec, not its code:

- the `--report --json` field names and the four `exemplar` values;
- `timedOut` and `count: null` on a timed-out entry, and `"unknown"` for its present exemplar;
- exit 0 with an empty `entries` list when there is no registry, and exit 2 on a malformed file;
- the module path `patterns/ratchet.mjs` under the hook runtime, and that `HOOK_RUNTIME_FILES` delivers it;
- the heading in `pattern-ratchet.md` that this lane's doc text cites.

**Re-check once A2 (#652) merges.** A2 runs beside A6 in Group 2. If A6 merges first, its citation of `hook-runtime.md`, Commit gate section, points at a section that doesn't yet hold the ratchet check. Confirm the text is there once A2 merges, and fix the citation in a follow-up if A2 put it elsewhere.

## Affected systems

```text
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
```

## Fit review

round 1: proceed with changes
  - Requirement 5 and Design, Field mapping section: an empty `entries` list does not mean there is no registry; A1 accepts `"entries": []`, so Zoe checks whether `.prism/patterns.json` exists and writes "no registry" only when it is absent, otherwise "the registry has no entries"
  - Options considered: issue #655 asks that the baseline is trending down, and the spec never weighs it; add it as an option and decide (recommend rejecting: the baseline file's git history holds the trend and the done-when doesn't require it)
  - Requirement 4 and Design, Architect doc section: say what a `patterns`-only run does to `.prism/audit-state.json`, which has a `modes` array and a `stats` block; recommend it leaves the file untouched, and the lane section says so
  - Design, Field mapping section (count 0) and the new Pattern registry lane section: say where a "retire" goes; removing an entry is a registry change A2's gate guards (a named task listing `.prism/patterns.json`, or a commit holding only the registry and baseline), then `--update` drops the id
round 2: proceed with changes
  - Requirement 4 and Design, Skill section: the skill's Gates section tells every run to set `lastRun`, and the Design says Gates needs no change, so a `patterns`-only run would still write it; add a clause to the Other surfaces bullet or the Gates `lastRun` line saying the lane writes nothing to `.prism/audit-state.json` and a `patterns`-only run leaves it untouched
  - Requirement 5: quoting only the first stderr line drops the problem on exit 2, because A1 prints a header line and then one indented line per entry, field, and message; quote the stderr in full, which the registry's size bounds
  - Design, Field mapping section (retire paragraph) and the Re-check once A1 merges list: "cites the gate's doc" names no doc; name `hook-runtime.md`, Commit gate section, or `pattern-ratchet.md`, and add a re-check once A2 (#652) merges that the cited text exists
round 3: proceed
  - Design, Skill section: the lead sentence says "Three edits" but the list holds four (Startup, Other surfaces, Gates, Report); a nit that doesn't block
