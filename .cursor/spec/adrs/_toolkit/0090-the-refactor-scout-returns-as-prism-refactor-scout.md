---
Number: 0090
Title: The Refactor Scout Returns as prism-refactor-scout
Status: accepted
Date: 2026-12-06
---

## Context

[ADR-0079](./0079-debugger-refactor-scout-and-doc-walker-are-retired.md) retired Ren with no replacement. Its own Negative consequence says there is no refactor ranking, so candidates surface only through review findings and the follow-up scope rule.

That leaves repeated logic caught one diff at a time. The Duplication bullet in `.prism/review/architecture.md` flags identical logic over shared state at 2 sites and similar code at 3 or more, but its reuse check searches the repo only for a helper the diff adds. A copy that landed in an earlier PR is outside every check, and the cadence personas, Zoe and Iris, walk `.prism/`, not source. In thrive, seven live bugs traced to one concept, whether a link is external, written ten near-identical ways.

The PRISM-641 intent (approved 2026-12-06) brings Ren back for that one job: find logic the codebase repeats, remember what was found and what a person declined, and hand a picked candidate to the normal flow. [ADR-0042](./0042-ren-refactor-scout.md)'s Ren did a wider job. He ranked shallow modules, pass-through layers, and dead code, grilled one pick through five passes, and wrote a refactor plan, which is now work the intent and spec stages own.

## Decision

`prism-refactor-scout` is a named-only cadence persona skill named Ren, modeled on `prism-audit`.

- **Rule of Three.** A run opens a candidate at the thresholds in the Duplication bullet, read at run time: 3 or more copies, or 2 when the copies are identical logic over shared state.
- **Concept-keyed ledger.** Each candidate is `.prism/refactor/candidates/<concept>.md`, keyed by what the code decides rather than by its text, so near-twins written differently group under one file. Its status is `open`, `declined`, or `promoted`. A run never changes a decline, and reports a declined candidate only when its copy count grows past the count at decline.
- **Incremental runs.** `.prism/refactor/index.json` is a cache rebuilt from the candidate files each run. Its `last_scanned_sha` is the `origin/<defaultBranch>` tip the run read, written last, so the next run reads only the files changed since. A missing index, or a sha that names no commit or is not an ancestor of the tip, means a full scan, and the report says which.
- **A dated report** under `.prism/refactor/reports/`, which the review ignores. Candidate files and the index stay reviewable, because they make claims about the code that can be wrong.
- **Hands off, never acts.** A run writes only under `.prism/refactor/`, with no source edit, commit, ticket, or lesson. A picked candidate goes to `prism-architect` for a fit verdict, then to `prism-intent` with the candidate's path, and the run that finds an intent citing that path marks the candidate `promoted`.

This supersedes ADR-0079 for the refactor scout only. Theo stays retired, and Sasha's return stands as [ADR-0085](./0085-the-debugger-returns-as-prism-debug.md) decided it. It amends [ADR-0037](./0037-cadence-driven-personas.md): a cadence persona may keep its state in a folder of its own when that state is rebuilt from records kept beside it, and may work over the codebase rather than `.prism/`.

Alternatives that lost:

- **ADR-0042's ranking, grilling, and plan writing.** Rejected because they make a wider job than finding repeated logic, the plan they write belongs to `prism-intent` and the spec stage, and they keep no ledger, which is the gap this decision closes.
- **A duplication lane in `prism-audit`.** Rejected because Zoe's modes walk `.prism/` only, a source lane would need the same bare-invocation exclusion her worktrees lane has, and the intent names a separate persona.
- **A copy-paste detector package such as jscpd.** Rejected because it adds a dependency and matches text, so near-twins written differently, the thrive external-link case, don't group.
- **`.prism/ren-state.json`.** Rejected because the index only makes sense beside the candidates it is rebuilt from, so the ledger, the index, and the reports share one folder.

## Consequences

- Positive: a copy written in a separate PR is found across the whole codebase, and a person's decline is remembered rather than raised again each run.
- Positive: after the first run, a run's cost follows what changed on the default branch.
- Negative: concept grouping is model judgment. The fixture under `scripts/ai-skills/__fixtures__/refactor-scout/` samples whether two runs over one tree produce the same candidate set, but nothing measures that stability.
- Negative: the first run reads the whole tree, fanned out to read-only subagents by top-level directory, so its cost grows with the codebase.
- Negative: "changes no source" is prose. No hook stops a run from editing a file outside `.prism/refactor/`, committing, or filing a ticket.
- Negative: Ren commits nothing, so a ledger the person hasn't committed is invisible to a teammate's clone, whose first run has no index and scans in full.
- Neutral: "Ren" routes again, so the persona name ADR-0079 left with no skill has one. ADR-0042 and ADR-0085 stay as written.

## References

- [ADR-0079](./0079-debugger-refactor-scout-and-doc-walker-are-retired.md), the decision this partly supersedes
- [ADR-0037](./0037-cadence-driven-personas.md), the cadence axis this amends
- [ADR-0042](./0042-ren-refactor-scout.md), the earlier Ren
- [ADR-0084](./0084-persona-skills-carry-a-short-voice.md), the Voice block Ren carries
- `.ai-skills/skills/prism-refactor-scout/shared.md`
- `.prism/architect/_toolkit/refactor-workflow.md`, the ledger's file shapes
- `.prism/review/architecture.md`, the Duplication thresholds
- `.prism/plans/prism-641/spec.md`
