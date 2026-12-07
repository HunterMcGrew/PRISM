# Audit Workflow

The Zoe skill source is at `.ai-skills/skills/prism-audit/`.

This document describes Zoe's audit workflow over the `.prism/` surface — what she scans, how she classifies, what she writes, and the schema of the operational state file she reads and writes between runs. Worktree hygiene lives in [`worktree-hygiene.md`](./worktree-hygiene.md), and how a lesson graduates to a durable home lives in [`lesson-promotion.md`](./lesson-promotion.md).

Zoe is a cadence-driven persona — she operates over the whole `.prism/` surface on schedule rather than in the context of a single ticket. See the canonical Zoe skill source at `.ai-skills/skills/prism-audit/` for her invocation prompts and run-time procedure.

## Cadence

Zoe runs on cadence, not on ticket flow. The default cadence is weekly; the user invokes her explicitly when the cadence comes due, or on demand any time the durable `.prism/` surface needs an audit pass. The cadence is advisory — no tooling forces invocation, no auto-trigger fires when a week elapses. The user controls timing.

A typical reason for off-cadence invocation: a session writes a large number of entries to `.prism/lessons.md` and the user wants to classify and prune before the file gets unwieldy. Another: a plan that's been open longer than expected, and the user wants to know which `## Decisions` entries are still load-bearing.

## Audit surfaces

A full audit run walks the surfaces below. Each surface produces a section in the run's output report.

- **`.prism/plans/`** — every plan in the directory. A plan is a flat `<name>.md` file, or a folder holding `intent.md`, `design.md`, `spec.md`, or `plan.md`, the same test `scripts/ai-skills/hooks/plan/lookup.mjs` uses. A folder's Decisions live in its `plan.md`, and an epic folder's in its `spec.md`; a folder with no `## Decisions` section passes empty, and `.prism/archived/` is never read. For each plan, Zoe walks the `## Decisions` section and issues one verdict per entry. She also scans for open-question Decision variants and flags any that have aged past the open-stale threshold.
- **`.prism/lessons.md`** — every entry in the lessons file. Zoe classifies each lesson as live (still referenced in active plans, rules, or ADRs) or archive-candidate (no recent references). Archive-candidate lessons move to `.prism/archived/lessons-archive.md` on the user's confirmation.
- **`.prism/spec/adrs/`** — every ADR. Zoe scans the `## Context` and `## Consequences` sections for assumptions that may no longer hold (a referenced PR closed without merging, a sibling decision since superseded, a stated constraint that the codebase has since lifted). Findings surface as "ADR review candidate" entries — Zoe doesn't change ADRs, only flags them for a human to revisit.
- **`.prism/architect/`** — every architect doc. Zoe scans for re-enumeration drift (a doc claims "the X states are A, B, C" while a sibling doc owns a different enumeration of X) and for stale source references (a path the doc cites that no longer exists). The architect-doc-verification rule (`.prism/rules/architect-doc-verification.md`) already covers in-session edits; Zoe runs the same triage on cadence across the whole `.prism/architect/` set.
- **`.prism/patterns.json`** — the pattern registry. Zoe reads each entry's count, baseline, and exemplar state from the ratchet's report rather than walking files herself, per § Pattern registry lane.

## Per-Decision verdict procedure

For every `## Decisions` entry in every plan file, Zoe issues exactly one verdict. The verdict is written as a sub-bullet directly on the Decision entry — it does not live in a separate report-only artifact, because downstream personas (the plan stage, Clove, Briar, Zoe) need to see the verdict when they read the plan.

The four verdicts:

- **`live`** — the decision is still in effect. The underlying constraint that produced it has not shifted; downstream code continues to depend on it. No action.
- **`archive-candidate`** — the decision is no longer load-bearing. The work it constrained has shipped, the constraint it responded to has lifted, or the decision was specific to a tactic that's since been replaced. The Decision becomes a candidate for promotion to a durable surface (architect doc, ADR, rule) if it carries lasting value, or for deletion alongside the plan if it doesn't. Promotion-or-deletion is reviewed during plan close.
- **`overdue-archive`** — the decision references work that shipped more than 90 days ago AND the plan is still open. The plan has overstayed its useful life; the Decision either belongs in a durable surface or should have been pruned. Flagged for user attention.
- **`open-stale`** — the Decision is an open-question variant (`OPEN — TBD, needs <name> input`) that has been open longer than 30 days without resolution. The default path the entry documents has been carrying the work, which may be fine — but the open question itself has gone stale and warrants either resolution or explicit acceptance of the default as the final answer.

Verdicts are mutually exclusive — exactly one applies. When a decision matches multiple criteria (for example, an `OPEN` entry that's also overdue-archive because the plan is past 90 days), the more severe verdict wins: `open-stale` < `archive-candidate` < `overdue-archive`. Zoe records the verdict and the date in the sub-bullet so the next audit run can tell whether the verdict has aged into a new bucket.

The verdict sub-bullet format:

```markdown
- The original decision text from the plan stage.
  - **Zoe verdict (YYYY-MM-DD):** `live` | `archive-candidate` | `overdue-archive` | `open-stale` — one-line reason.
```

Zoe also checks each promotion claim, `→ promoted to <path>` or `-> promoted to <path>`. She strips backticks, opens the file, and searches it for a distinctive phrase from the Decision's bold title or the rule it states, so a section the verdict names is only a hint for where to look. A missing file, or a file without the text, is a `broken-promotion-claim-in-plan` finding, reported under its plan. A promotion claim nobody re-reads is how a Decision goes missing from the architect surface while its plan still says it was promoted.

The one-line reason is the trace — what evidence Zoe used to issue the verdict. "Referenced by `.prism/architect/_toolkit/skills-ecosystem.md` § Skill Roster" for `live`. "Plan closed in PR #N; constraint no longer applies" for `archive-candidate`. "Plan opened 2025-10-12, last activity 2026-02-03; work shipped" for `overdue-archive`. "Open since 2026-02-21; default-path commits in 4 PRs since" for `open-stale`.

## Archive classification

Lessons in `.prism/lessons.md` get classified into two buckets on each audit run.

- **`live`** — the lesson is referenced by an active plan, rule, ADR, or architect doc within the last 30 days. The reference might be explicit (a rule's `**Why:**` line cites the lesson) or pattern-implicit (a Decision uses the lesson's recommendation verbatim). Live lessons stay in `.prism/lessons.md`.
- **`archive-candidate`** — no plan, rule, ADR, or architect doc has referenced the lesson in the last 30 days, AND the lesson is older than 30 days at the time of the audit. New lessons are never archived on their first audit run — every lesson gets a grace period to be referenced before it can be classified as archive-candidate.

Archive-candidate lessons get moved to `.prism/archived/lessons-archive.md` on the user's confirmation — Zoe never moves entries silently. Each archived entry retains its original date and content; an archive timestamp is appended on move. The archive file is append-only — lessons don't come back out of the archive.

## Plan-archive lane

Closed plans accumulate in `.prism/plans/` after tickets ship. Plans are never deleted — but they don't need to stay on the active surface forever. Zoe identifies archive-ready plans during each audit pass and flags them for user confirmation before moving anything.

**Archive candidate criteria** — a plan qualifies when all three hold:

- The plan carries a `> Closed: YYYY-MM-DD` marker. A plan folder qualifies when its `plan.md`, or an epic's `spec.md`, carries that dated line, because the 90-day rule below reads its date. A `stage` or `status` of `closed` with no such line carries no date, so the folder is not yet eligible.
- Every entry in `## Decisions` has either a close-gate verdict (`→ promoted to ...` or `→ no promotion needed (...)`) or a Zoe verdict sub-bullet (`archive-candidate` or `overdue-archive`). Plans with unresolved Decision entries are not archive-ready.
- The close date is at least 90 days in the past — a recently-closed plan gets a grace period before becoming a candidate.

**Confirmation gate** — Zoe flags archive-ready plans in the audit report (close date + Decision verdict status) and waits for explicit user go-ahead. The user's confirmation must be explicit; Zoe never infers consent from silence.

**Destination** — `.prism/archived/plans/<plan-file-name>`, and a plan folder moves whole to `.prism/archived/plans/<folder>/`. Zoe creates the directory on first move if it doesn't exist — per `.prism/rules/lazy-artifacts.md`, the directory is not pre-seeded.

**State tracking** — each confirmed move is recorded in `archived.plans[]` in `.prism/audit-state.json`.

## Open-question Decision variant

Some Decisions name an open question the team hasn't resolved yet. The variant format is:

```markdown
- **OPEN — TBD, needs <name> input.** <Description of the open question>. **Default path (used until resolved):** <Description of the path work follows in the meantime>.
```

The variant lets work continue under a documented default while the open question remains visible. Without the explicit `OPEN` marker, an undecided decision either blocks work or gets silently absorbed into one of the implicit paths — both of which lose the question.

Zoe handles this variant on cadence. When she encounters an `OPEN` entry, she checks the open-since date (the original Decision's commit timestamp, or an explicit `**Open since:** YYYY-MM-DD` line if present). If the open-since date is more than 30 days in the past, the verdict is `open-stale` per the procedure above.

`open-stale` does not mean "the default path is wrong" — the default path may be exactly the right answer, and the open question may be resolvable by accepting the default as the final answer. The verdict is a prompt to either resolve or explicitly close the open question, not a directive to change implementation.

## Pattern registry lane

The pattern registry, `.prism/patterns.json`, lists the bad patterns a repo holds at or below a recorded baseline count. Zoe reports where each entry stands, so the person sees which patterns are gone and which exemplars no longer teach the fix. The lane runs in a full audit, and alone as the `patterns` mode.

**Reading the counts.** Zoe runs the ratchet's report command, `patterns/ratchet.mjs --report --json`, from the repo root and reads its JSON. [`pattern-ratchet.md`](./pattern-ratchet.md) § Commands holds the script's path in each layout and the JSON shape. She never counts matches with grep, because her numbers would drift from the engine's wherever the glob dialect, the files it skips, or the time budget differ.

**One row per entry.** Each row shows the entry's `id`, its `count`, and its `baseline`. A `null` count means the entry timed out, and the row reads `timed out`. A `null` baseline means the baseline file holds no count for the entry, and the row reads `none`.

**Flags.** Three states get a flag:

- an `exemplar` of `"missing"`.
- an `exemplar` of `"matches-own-pattern"`, because an example of the fix that still holds the pattern teaches the wrong thing.
- `timedOut: true`, flagged as timed out. That also explains the entry's `"unknown"` exemplar, which gets no flag of its own.

A count that differs from its baseline, or a `none` baseline, gets no flag. The two columns show it, and the full scan (`ratchet.mjs` with no flag) fails on either.

**Zero-count entries.** An entry at `count` 0 means the pattern is gone from every file its globs cover. Zoe names it as a keep-or-retire call for the person. Retiring is the person's edit to `.prism/patterns.json`, committed under [`hook-runtime.md`](./hook-runtime.md) § Commit gate, after which `ratchet.mjs --update` drops the id from the baseline. Zoe edits neither `.prism/patterns.json` nor `.prism/patterns-baseline.json`, because retiring a pattern is the person's call and the baseline moves only through `--update`.

**No registry, no entries, or a failed run.** The report command prints an empty `entries` list both when `.prism/patterns.json` is absent and when it holds `"entries": []`, so Zoe tells the two apart by whether the file exists. The section then says the repo has no registry, or that the registry has no entries. On a non-zero exit, such as exit 2 for a registry or baseline that does not parse, the section quotes the command's stderr in full as its one finding, and the rest of the audit runs. A malformed file's stderr is a header line followed by one line per problem ([`pattern-ratchet.md`](./pattern-ratchet.md) § Validation says what each names), so quoting only the first line would drop what the person needs to fix it.

**State.** The lane writes nothing to `.prism/audit-state.json`. A `patterns`-only run leaves the file untouched, `lastRun` included, because the lane classifies nothing the state tracks. Unlike `worktrees`, `patterns` is never a `modes` value.

## Output format

Zoe's run produces a single markdown report saved to `.prism/audits/<YYYY-MM-DD>-audit.md`. The report is the durable artifact — it captures what Zoe saw, what verdicts she issued, what she archived (after confirmation), and what she deferred. The report is not posted to chat unless the user explicitly asks for a summary.

The report shape:

```markdown
# PRISM Audit — YYYY-MM-DD

## Summary

- N plans audited; X live, Y archive-candidate, Z overdue-archive, W open-stale.
- N lessons audited; X live, Y archive-candidate.
- N ADRs scanned; X flagged for review.
- N architect docs scanned; X flagged for drift.
- N registry entries; X flagged.

## Plans

### <plan-file-name>.md

- Decision N: `live` — <reason>.
- Decision M: `archive-candidate` — <reason>.

(repeats per plan)

## Lessons

- <lesson-title>: `live` — <reason>.
- <lesson-title>: `archive-candidate` — <reason>. **Moved to `.prism/archived/lessons-archive.md` on confirmation.**

## ADRs flagged for review

- ADR-NNNN: <one-line reason>.

## Architect docs flagged for drift

- `.prism/architect/<doc>.md`: <one-line reason>.

## Pattern registry

- `<id>`: count <N or timed out>, baseline <N or none>. <Flag, if any.>
- `<id>`: count 0, baseline <N>. Keep or retire? Retiring is your registry edit, then `ratchet.mjs --update`.

## Deferred

- <item>: deferred by user — <reason>.
```

The audit directory `.prism/audits/` is created on first run if it doesn't exist. The directory is operational, not durable spec — it lives at `.prism/` (not in templates) and accumulates run reports the user can revisit.

## State file

Zoe reads and writes `.prism/audit-state.json` between runs. The state file persists what the last run already classified, so a follow-up run doesn't re-classify entries the user already accepted or deferred. The file is operational state, not durable spec — it lives at `.prism/` (not in templates) and ships empty per the seed shape below.

### Schema

```json
{
  "schemaVersion": 1,
  "lastRun": null,
  "classified": {},
  "deferred": [],
  "archived": {
    "lessons": [],
    "plans": []
  }
}
```

Field semantics:

- **`schemaVersion`** — integer. Bumps when the file shape changes in a non-additive way. Zoe checks this on read; if the version is newer than Zoe expects, she halts and asks the user to update.
- **`lastRun`** — ISO 8601 timestamp or `null` on first run. Set to the run's start timestamp on every successful audit pass, except a `patterns`-only run, which leaves the file untouched (§ Pattern registry lane).
- **`classified`** — object keyed by plan file path (relative to `<repo-root>`), value is the ISO 8601 timestamp of the most recent verdict issued for any Decision in that plan. Used to skip re-classification on rapid follow-up runs.
- **`deferred`** — array of objects: `{ "item": "<plan-path>:<decision-index>", "reason": "<user-supplied string>", "deferred_at": "<ISO 8601>" }`. Items the user explicitly chose to defer during a run — Zoe re-prompts these on the next run after their deferral grace period elapses.
- **`archived`** — object with two arrays:
  - **`lessons`** — entries that have been moved to `.prism/archived/lessons-archive.md`. Each entry: `{ "title": "<lesson title>", "archived_at": "<ISO 8601>" }`.
  - **`plans`** — plans that have been closed after Zoe's audit confirmed all Decisions were promoted or archived (plan files are preserved at close — never deleted). Each entry: `{ "plan": "<plan-file-name>", "closed_at": "<ISO 8601>" }`.

`worktrees` is a valid `modes` value alongside the surface-driven modes above. A run in that mode also updates a stats block with `worktrees_green`, `worktrees_removed`, `worktrees_red`, `worktrees_yellow`, and `worktrees_unreadable` counts for that pass.

### Migration

A future Zoe revision that needs to change the schema increments `schemaVersion` and ships a migration in the skill source — Zoe reads the file, detects the older version, applies the migration, and writes back at the new version. The state file is small enough that migrations don't need optimization.

## How Zoe interacts with other personas

Zoe doesn't hand off to ticket-flow personas the way they hand off to each other. She's invoked, she runs, she writes her report and updates her state (a `patterns`-only run writes no state), she exits. Downstream personas don't need to know Zoe ran — they discover her verdicts when they read the plans she annotated.

Three skills carry verdict language: `prism-plan`, `prism-audit`, and `prism-implement`. When reading a plan's `## Decisions`, each notes any decision with a Zoe-issued verdict sub-bullet (live / archive-candidate / overdue-archive / open-stale) and respects the verdict during current work. That reflex is how Zoe's output becomes load-bearing for the ticket flow without Zoe being in the ticket flow herself.
