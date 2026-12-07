# Plan Authoring

What goes inside a plan file and who is allowed to put it there: the canonical
template set, the per-section ownership table, and the acceptance-criteria
format every persona grades against.

It does not cover the plan lifecycle — when a plan is created, updated, or
closed — which lives in [`.prism/rules/branch-plan.md`](../../rules/branch-plan.md).
It does not cover which persona runs when; that is
[`ticket-workflows.md`](./ticket-workflows.md).

---

## Shared Templates

All templates live in `.prism/templates/`. They are the **single source of truth** — skills reference them, never duplicate content.

| Template                 | Purpose                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| `bug-report.md`          | Canonical bug report structure (severity, environment, repro steps, expected/actual)         |
| `ticket-types.md`        | Defines bug/feature/improvement types, required fields, and typical workflows                |
| `pr-description.md`      | PR description skeleton consistent with `.github/pull_request_template.md`                   |
| `acceptance-criteria.md` | AC format — Gherkin for behavioral, plain checklist for non-behavioral, adjustment mechanism |


---

## Plan Section Ownership

Each plan section has designated readers and writers. This prevents conflicts and ensures the right skill updates the right section. See ADR-0014.

| Plan Section                                  | Written by                                                             | Read by                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------- |
| `## Goal`                                     | The plan stage, Nora                                                   | All                                         |
| `## User Stories`                             | No current writer (legacy flat plans only)                             | The plan stage, Clove, Eli                  |
| `### Story Map` (under `## User Stories`, epic plans) | No current writer (legacy flat plans only)                     | The plan stage, Nora                        |
| `## Decisions` (on a folder plan, scope changes, open questions, proposals, and bug root causes confirmed mid-ticket only; a routine implementation choice is a commit) | The plan stage, the session (a mid-ticket bug root cause, from the builder's report, and a proposal it filed or held, per `branch-plan.md` § Proposal Decision variant), `prism-retro` (verdicts on a folder plan) | All                                         |
| `## Implementation Tasks`                     | The plan stage                                                         | Clove                                       |
| `## Acceptance Criteria`                      | The intent stage (generates), the plan stage (generates, for an epic child), Briar (validates/updates), Nora (bug AC) | Clove, Briar                                |
| `## Acceptance Criteria` → the ticket tracker | The intent stage (on a yes), Clove (on change), Briar (on change), Nora (on demand), never on a DX ticket | —                                           |
| AC Sync Log                                   | All AC-touching skills (append-only)                                   | All — check last row for current sync state |
| `## Design`                                   | Pixel (on explicit request — mode 2 only)                              | The plan stage, Clove                       |
| `## History` (flat plans only)                | All (append-only)                                                      | All                                         |
| `## Debugged Issues`                          | Clove (creates and marks fixed; any implementer may write it)          | Clove, Briar                                |
| `## Verification`                             | `prism-verify`                                                         | Briar, Iris                                 |
| `## Review`                                   | `prism-review` (one record line per round), the session (the architect's merge ruling after the last record line) | Clove, Iris                                 |
| `Retro:` under `## PR Readiness`              | `prism-retro` (folder plans)                                           | Clove                                       |
| `> Closed:` after the frontmatter             | `prism-retro` (folder plans, in `plan.md` or an epic's `spec.md`)      | Zoe                                         |
| `## Review Issues`                            | Briar (creates), Clove (marks fixed)                                   | Clove                                       |
| `## Cleanup Items`                            | Briar                                                                  | Clove                                       |
| `## PR Readiness`                             | Briar                                                                  | Clove                                       |


---

## Acceptance Criteria Format

See `.prism/templates/acceptance-criteria.md` for the full reference.

Every criterion carries a **stable ID** (`AC-1`, `AC-2`…) and a falsifiable **Evidence sub-bullet** tagged `Evidence (<machine|human>, <kind>)`, naming who grades it and the kind of proof — the gradeability bar. A `human` line takes `capture` only, because a person grades an artifact and never the code. This turns the AC into a grading instrument: the review's intent-conformance pass, `.prism/review/intent-scope.md`, walks criteria by ID and grades each against its Evidence. The bar's authoring rules (the proof kinds and what each one's Evidence line names, falsifiable-not-merely-runnable, positive controls on absence-evidence, behavioral evidence for behavioral criteria, the two-verifier standard) live in the template; the grade semantics (met, unmet, ungradeable) live in that pass file. On tracker sync, the ID prefix and Evidence sub-bullets are stripped — the tracker AC stays stakeholder-facing.

**Behavioral criteria** use Gherkin `Given / When / Then`:

```
- [ ] Given [precondition], When [action], Then [outcome]
```

**Non-behavioral criteria** use a plain checklist:

```
- [ ] [Constraint or quality requirement]
```

**AC Adjustments:** agents propose changes with status `proposed`. `prism-architect` accepts or rejects each before the affected behavior is built, and the session records his ruling with a quote from him. One that changes what the criterion promises at the intent level, or that he escalates, goes to the person. Agents never silently modify AC.

