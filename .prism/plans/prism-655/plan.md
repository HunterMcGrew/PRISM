---
title: Zoe's pattern registry lane in the audit
ticket: https://github.com/HunterMcGrew/PRISM/issues/655
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2

### T1: Add the pattern registry lane to prism-audit

- files: .ai-skills/skills/prism-audit/shared.md, .ai-skills/skills/prism-audit/frontmatter.yml, .claude/skills/prism-audit/SKILL.md, .cursor/skills/prism-audit/SKILL.md, .claude/agents/prism-audit.md, .codex/agents/prism-audit.toml
- proof: write the copies with `pnpm exec tsx scripts/ai-skills/build.ts`; in .ai-skills/skills/prism-audit/shared.md, grep -c prints at least 1 for each of `patterns/ratchet.mjs --report --json`, `keep-or-retire`, `Pattern registry`, `matches-own-pattern`, the Gates clause's literal `` a `patterns`-only run ``, and `architect drift.*patterns` (the mode list names the new mode), and still prints at least 1 for each existing mode (`plans only`, `lessons only`, `ADR review`, `architect drift`, `worktrees`) and report section (`Summary`, `Plans`, `Lessons`, `ADRs flagged`, `Architect docs flagged`, `Worktrees`, `Deferred`); in .ai-skills/skills/prism-audit/frontmatter.yml, `tr -s '\n ' '  ' < .ai-skills/skills/prism-audit/frontmatter.yml | grep -ci 'pattern registry'` prints 1 (joined, because the folded description may wrap the phrase) and `grep -c '^argument-hint:.*patterns'` prints 1; `grep -c '"matches-own-pattern"' scripts/ai-skills/hooks/patterns/ratchet.mjs` and `grep -c 'patterns/ratchet.mjs' scripts/ai-skills/update.ts`, and `grep -c '^## Commands' .prism/architect/_toolkit/pattern-ratchet.md` each print at least 1; then `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` and `pnpm exec tsx scripts/ai-skills/build.ts --check` exit 0
- proof fails on main: yes
- depends on: none

Spell the command `node ${HOOK_RUNTIME_DIR}/patterns/ratchet.mjs --report --json` so the token renders per layout, and put the Gates clause on the existing "set `lastRun`" line so a `patterns`-only run writes nothing to `.prism/audit-state.json`.
The two A1 greps confirm the contract landed on main before the lane is built against it; on a miss, stop with `blocked` and name A1 (#651).

### T2: Document the lane in audit-workflow.md and Zoe's roster row

- files: .prism/architect/_toolkit/audit-workflow.md, .claude/architect/_toolkit/audit-workflow.md, .codex/architect/_toolkit/audit-workflow.md, .cursor/architect/_toolkit/audit-workflow.md, templates/install/.prism/architect/_toolkit/audit-workflow.md, .prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md
- proof: in .prism/architect/_toolkit/audit-workflow.md and its seed copy, grep -c prints at least 1 for each of `## Pattern registry lane`, `pattern-ratchet.md`, `Commit gate`, and `registry entries` (the new Summary line), `grep -c -x '## Pattern registry'` prints at least 1 (the report-shape section), and grep -c prints 0 for `four surfaces`, while each existing surface (`.prism/plans/`, `.prism/lessons.md`, `.prism/spec/adrs/`, `.prism/architect/`) and the Output format sections (`## Plans`, `## Lessons`, `## ADRs flagged for review`, `## Architect docs flagged for drift`, `## Deferred`) still print at least 1; in .prism/architect/_toolkit/skills-ecosystem.md and its seed twin, the `prism-audit` row holds `.prism/patterns.json` and still holds `audit-state.json`, `promotion claim`, and `Explicit invocation`; then `pnpm exec tsx scripts/ai-skills/build.ts --check`, `pnpm run prism:crossref-lint`, and `pnpm run prism:ship-closure` exit 0
- proof fails on main: yes
- depends on: T1

The seed copy of audit-workflow.md is mirrored by the build, so it names no `pnpm prism:*` script and no PRISM ticket ID; skills-ecosystem.md's seed twin is curated, so its row gets the same words by hand.
Cite `pattern-ratchet.md`, Commands section, for the command paths and JSON shape, and `hook-runtime.md`, Commit gate section, for what a retire commit needs; restate neither.

## Acceptance Criteria

Child A6 of the pattern ratchet epic (#649), from its `## Children` row A6 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. The skill is prose an agent follows, so each behavioral criterion's run evidence is a human walk of a `patterns` audit in a scratch repo, backed by machine checks on the skill text.

**Background:** a scratch git repo with PRISM installed holds a registry whose entries cover each state: one at zero matches, one with a missing exemplar, one whose exemplar matches its own regex, one with a catastrophic regex, and one with no baseline count.

- [ ] **AC-1** When the person runs Zoe's audit, in full or in `patterns` mode, Then the report holds a Pattern registry section after the architect-docs section with one row per entry showing its count beside its baseline, `timed out` for a timed-out count and `none` for a missing baseline. (REQ-1, REQ-2)
  - Evidence (human): run the audit in the Background repo and read the report → five rows with those values · UNMET looks like: no section, a missing entry, or a raw `null` in a row. Evidence (machine): T1's greps.
- [ ] **AC-2** When the audit runs, Then the report flags the missing exemplar, the exemplar that matches its own pattern, and the timed-out entry, and flags nothing on the healthy rows. (REQ-3)
  - Evidence (human): the same run → exactly three flags on those three entries · UNMET looks like: a flag missing, or a flag on the zero-count or no-baseline row.
- [ ] **AC-3** When the audit runs, Then the zero-count entry is named as a keep-or-retire call that says retiring is the person's registry change followed by `--update`, and afterward `.prism/patterns.json` and `.prism/patterns-baseline.json` are byte-identical to before, and a `patterns`-only run leaves `.prism/audit-state.json` byte-identical too. (REQ-4)
  - Evidence (human): hash the three files before and after a `patterns`-only run → equal hashes and the call present · UNMET looks like: a changed hash, a new `modes` value, or a moved `lastRun`.
- [ ] **AC-4** Given the registry file removed, When the audit runs, Then the section says the repo has no registry; given `"entries": []`, Then it says the registry has no entries; given a registry with an unknown key, Then the section quotes the command's full error, naming the entry and field, and every other report section is still written. (REQ-5)
  - Evidence (human): three runs, one per case → the three distinct texts and a complete report each time · UNMET looks like: the same line for both empty cases, only the error's header line, or an aborted audit.
- [ ] **AC-5** The report's Summary gains one line with the entry and flag counts, and every existing report section, verdict name, and `.prism/audit-state.json` field in the skill keeps its current wording. (REQ-6)
  - Evidence (machine): T1's greps for the existing modes and sections, and in shared.md `grep -c` prints at least 1 for each verdict (`live`, `archive-candidate`, `overdue-archive`, `open-stale`) and each state field (`lastRun`, `classified`, `deferred`, `archived`) · UNMET looks like: a token that printed at least 1 on main prints 0.
- [ ] **AC-6** `audit-workflow.md` documents the lane in its own section, lists the registry among the surfaces without a count, adds the section and Summary line to the report shape, and cites `pattern-ratchet.md` for the command and JSON shape, with every new claim matching the source. (REQ-7)
  - Evidence (machine): T2's greps, which fail on main. Evidence (human): the review's source-verification pass finds no diverged or missing claim.
- [ ] **AC-7** Zoe's roster row names the registry lane in both `skills-ecosystem.md` and its seed twin, and keeps what it said before. (REQ-8)
  - Evidence (machine): T2's row greps on both files · UNMET looks like: the twin missing the lane, or the row losing `audit-state.json`, its promotion-claim check, or its explicit-invocation note.
- [ ] **AC-8** The `prism-audit` description and argument hint name the lane, the description stays under 1,000 characters, and the skill stays under 120 loaded lines with no allowlist entry. (REQ-9)
  - Evidence (machine): `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` and `pnpm exec tsx scripts/ai-skills/build.ts --check` exit 0, and `grep -c prism-audit scripts/ai-skills/skill-loaded-lines.test.ts` prints 0 · UNMET looks like: a failing test, a cap error, or a new allowlist line.
- [ ] **AC-9** No `load: always` rule changes. (REQ-10)
  - Evidence (machine): `git diff --name-only origin/main` lists no `.prism/rules/` file.

## Challenge

round 1: blocking 2
  - T2 (blocking): the proof requires the `prism-audit` row to "still hold" `worktree`, but neither skills-ecosystem.md row holds it (`grep -i worktree` on the row prints 0 in both files), so AC-7's "keeps the worktrees lane" is false and the proof can pass only if the builder adds an unspecified worktrees clause; drop `worktree` from the proof and AC-7 to match spec requirement 8, or add a task line saying exactly what to write
  - T1 (blocking): AC-8 says the description and argument hint name the lane, but no proof greps `.ai-skills/skills/prism-audit/frontmatter.yml`, so every T1 check passes with frontmatter.yml untouched; add a grep for the lane in the description and in `argument-hint`
  - T2 (non-blocking): `grep -c '## Pattern registry'` is satisfied by the `## Pattern registry lane` heading alone, so the Output format section and the Summary line stay unproven; anchor it as `^## Pattern registry$` and grep the new Summary line's wording
  - T1 (non-blocking): the `patterns`-only probe matches any `patterns` token, such as `.prism/patterns.json`, so it cannot fail when the mode-list edit is dropped; grep the mode list's own wording
  - plan (non-blocking): AC-5's diff check, "no removed line naming a verdict, a section, or a state field", fails by construction, because the Gates line naming `lastRun` and the Report line naming the sections are edited in place; reword the evidence to a word-level diff or to no removed token
  - T1 (non-blocking): no task text says how to write the generated copies, and the proof's `build.ts --check` fails until they are written; name `pnpm exec tsx scripts/ai-skills/build.ts` and say not to use `pnpm prism:build`, which ends in the test run

round 2: resolved 2
  - T1 (non-blocking): the `patterns`-only probe is ambiguous about its literal (a builder could write "patterns-only", "`patterns` only", or "patterns mode"); say the exact string the Gates clause uses, such as `a `patterns`-only run`
  - T1 (non-blocking): the frontmatter description is a folded scalar, so a wrap can split "pattern registry" across two lines and `grep -ci 'pattern registry'` prints 0 on correct text; tell the builder to keep the phrase on one line or grep with `pattern.registry` over the joined text
  - T2 (non-blocking): T2 cites `pattern-ratchet.md`, Commands section, but nothing checks the file or that heading exists once A1 merges (the file is absent on this tree today); add a `grep -c '^## Commands'` on it to T1's A1 gate so a missing heading stops with `blocked`

## Decisions

- **The build starts after A1 (#651) merges and this branch merges `origin/main`.** A6 builds against A1's spec, and T1's proof checks that the engine and its `--report --json` shape are on the branch, so a build started early stops at `blocked` instead of documenting a command that isn't there.
  - → no promotion needed (an ordering gate for this child; A1 merged as #678 and the epic spec's Merge order holds the A1-first rule)
- **If A6 merges before A2 (#652), its citation of `hook-runtime.md`, Commit gate section, points at a section that doesn't yet describe the ratchet check.** Default: merge anyway, and once A2 merges, confirm the cited text exists and fix the citation in a follow-up PR if A2 put it elsewhere. Waiting for A2 was rejected because the lane's report works without that text and Group 2 is meant to run in parallel. A2's branch puts the retire rule in `pattern-ratchet.md`, Commit gate section, so the follow-up retargets the citation there once A2 merges.
  - → no promotion needed (a citation to retarget, not a rule for the system; it stays open until A2 (#652) merges, and the retro's second action item carries the follow-up)
- **Scope change: T2 adds `.prism/patterns.json` and `.prism/patterns-baseline.json` to `crossref-lint`'s lazy-target list in `scripts/ai-skills/crossref-lint.ts`, with a test.** T2's proof needs the roster row to name `.prism/patterns.json` as a code span and `pnpm run prism:crossref-lint` to exit 0, and the lint reads a code-span path to a missing file as a dangling reference; neither file exists until a team writes its first entry. A1 (#651) recorded this follow-up for whichever of A2 or A6 names the paths in full. Naming the files by basename was rejected because the row and the lane section are where a reader looks for the full path.
  - → no promotion needed (the lazy-target list is code beside its test, and no architect doc enumerates it, so a doc would only restate it)
- **Hunter ordered a confirming review round past the two-round cap: "Record and merge (Recommended)".** Round 2's Major was fixed in 4c29a0a9 after the last allowed round, so no review had read the fix and the merge bar failed. The architect checked both changed sentences against the `prism-audit` skill source first. A fresh review then read fed74304..6151b883, the fix, the plan and retro commits, and the merge of `origin/main`, and found nothing. `review/record.mjs` refuses a round past 2, so the round 3 line is written by hand, as on PR 680.
  - → no promotion needed (a one-time ruling on this PR; PRISM-683 adds the general rule for what review leaves open)

## Verification

verdict: done
base: d062af51
head: 4c29a0a9

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.hgtDbVRbVT/typecheck.log |
| test | pass | /tmp/tmp.hgtDbVRbVT/test.log |
| lint | pass | /tmp/tmp.hgtDbVRbVT/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.hgtDbVRbVT/build.log |
| spec | pass | /tmp/tmp.hgtDbVRbVT/spec.log |

### Failures

- none

## Review

- review round 1 at ced25ca6: 0 critical, 1 major, 0 minor, 0 nit
- review round 2 at fed74304: 0 critical, 1 major, 0 minor, 0 nit
- review round 3 at 6151b883: clean

## PR Readiness

Retro: .prism/retros/prism-649/prism-655.md
