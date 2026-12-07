---
load: paths
paths:
  - ".prism/plans/**"
---

# Plan Rule

## Purpose

Keep a **living plan** per ticket or epic holding its context, decisions, and constraints, so needed code isn't undone because its reason was forgotten.

Plans are scoped to **tickets or epics**, not branches, so several branches and PRs can share one. Plans live on `main` and stay after close as the durable record, because plans are never deleted.

---

# Plan File Location

Plan files live in `.prism/plans/`, named for the ticket or epic identifier in lowercase:

- Ticket ${TICKET_PREFIX}-1448 → `.prism/plans/${TICKET_PREFIX_LOWERCASE}-1448.md`
- Epic ${TICKET_PREFIX}-1524 → `.prism/plans/epic-${TICKET_PREFIX_LOWERCASE}-1524.md`
- Epic with no parent ticket → `.prism/plans/epic-<descriptive-name>.md` (fallback; prefer creating a parent ticket)

---

# Plan Lookup

When looking for an existing plan:

1. Extract a ticket ID from the current context: branch name (`${TICKET_PREFIX_LOWERCASE}-NNNN` pattern), PR title, user input, or task description.
2. Look for `.prism/plans/<ticket-id>/` holding a chain file (`intent.md`, `design.md`, `spec.md`, or `plan.md`), then `.prism/plans/<ticket-id>.md`.
3. If not found, look for `.prism/plans/epic-<ticket-id>/` the same way, then `.prism/plans/epic-<ticket-id>.md`.
4. If not found, scan all plan files for a matching `## Ticket` field, and each plan folder's chain files for a matching `ticket:` frontmatter line.
5. If still not found:
   - **implement / architect / self-review**: ask the user which ticket this work is for, then create a new plan, because these skills write findings into it.
   - **Review of a PR by number** (`prism-review <pr>`): note "no plan found" and proceed without one, because the PR may be someone else's branch, and write nothing.

A folder resolves to its latest-stage file (`plan.md`, else `spec.md`, `design.md`, `intent.md`), and `.prism/archived/` never resolves as a live plan. `.prism/references/plan-lookup.md` holds the same steps as a checklist.

---

# Required Workflow

## 1. Find or Create the Plan

Run the lookup above before any implementation work. A plan that exists is the **source of truth for intent and constraints**; with none, create one from the template below.

## 2. Use the Plan as Context

Before changing anything, read the goal, the `## Decisions` (each an implicit do-not-undo), the `## Acceptance Criteria`, and any `open` debugged or review issue.

## 3. Preserve Intentional Logic

Before removing or simplifying logic, check `## Decisions`. Logic a Decision documents stays unless its constraint changed, and removing it means updating the Decision to say why.

## 4. Update the Plan After Meaningful Changes

Update the plan after new behavior, a fix, review feedback, or a discovered constraint, not after formatting or renames.

### History entries: cap at 3 sentences

A flat-plan `## History` entry names the branch and runs at most 3 sentences, because every session re-reads it and long entries break the timeline. A change with a story goes in `## Decisions` with the sub-bullets below, and the History line points at it: `YYYY-MM-DD [branch]: <one-sentence change>; see Decision: <title>`. A plan folder writes no History line.

---

## 5. Keep the Plan Clean and Concise

Plan entries are short, factual bullets, so the plan stays easy to scan.

### Depth on Verified Fixes and Non-Trivial Decisions

Verified fixes and non-trivial decisions are the exception: they use sub-bullets for root cause, alternatives considered, chosen approach, and implementation guidance.

**Why:** a bare conclusion scans well, but the persona acting on it loses the reasoning, so it picks between plausible readings, and the reviewer checks against the same gap.

**How to apply:** write one tight sub-bullet per part, not a paragraph. Routine tactics keep the one-line shape.

---

## 6. One Plan Per Ticket

Never keep a duplicate or versioned copy of a plan, because a split record leaves neither half trustworthy.

---

# Before Closing

Run the close on the ticket's **final PR branch**, before it merges, so the close rides the final PR rather than a PR of its own. AC items conditioned on merge are verified as holding-at-merge.

The close runs in two phases, **reflect** then **close**:

0. **Reflect.** At ticket grain, check the plan's AC against the merged diff, its CI, and its review; on a flat plan at epic grain, run the Iris charter retro and record `> Retro: <path>` or `> Retro: declined — <reason>`. Its findings include any `## Promotion cautions`, a Decision the execution record refuted.
1. **Promote lasting decisions.** Add each `## Decisions` entry that describes how the system works going forward to the doc that owns its subject. Apply `.prism/references/triple-gated-adr-criterion.md` before writing `→ promoted to ADR-NNNN`, and read `.prism/architect/guides/writing-an-architect-doc.md` § Where new content goes before any `→ promoted to` verdict, because a plan edit does not load that guide. A Decision a retro refuted is promoted as corrected or demoted to a lesson, never unchanged.
2. **Mark the plan closed.** Add `> Closed: YYYY-MM-DD` under the plan's title, and on a flat plan the `> Retro:` line and a close entry in `## History`. A folder plan's `plan.md` has no title, so `prism-retro` writes `> Closed:` directly after the frontmatter, or after an epic's `spec.md` frontmatter at full grain. The file stays in `.prism/plans/`, and only Zoe may later move it out as an archive action, because audits and retros walk the live tree, not git history.

**Every plan records a retro verdict line.** On a flat plan it is declinable but never silent, because PRISM cannot force a retro but can make a skip visible. A folder plan's close step always runs, because a run without the person has nobody to decline it: `prism-retro` runs `retro-trigger.mjs`, then writes and commits the Decision verdicts, the `Retro:` line under `## PR Readiness`, and `> Closed:`. The report runs only on a trigger (a review line that is not a bare `clean`, a challenge round of 3 or more, or an amended task), and otherwise `Retro:` reads `Retro: none — no trigger`. An epic folder always gets the full report.

---

## Decision verdict gate

Before the close, every `## Decisions` entry carries a verdict as its last sub-bullet:

- `→ promoted to .prism/architect/<file>.md`
- `→ promoted to ADR-NNNN`
- `→ no promotion needed (<one-line reason>)`, with the reason required

**Why:** without a verdict, a decision gets promoted in someone's head, the plan closes, and the architect docs silently miss the update.

**How to apply:** on a folder plan, `prism-retro` writes every verdict after the final review; on a flat plan the plan stage runs this gate during close. A missing verdict or `> Retro:` line is not a reviewer finding, because the review reads the plan as its yardstick and raises no finding on its prose, per `REVIEW.md`.

---

# Plan File Template

A legacy flat plan uses this structure; a folder plan uses the templates in `.prism/templates/`.

---

# Plan: <ticket-id>

## Ticket

<Ticket URL or reference — optional>

## Goal

One sentence. What this ticket or epic achieves.

## Design

Optional. Written by Pixel (`prism-design`) in mode 2 only.

## Implementation Tasks

Added by the plan stage under a heading per persona, which owns its tasks, meeting the detail bar in `.prism/rules/implementation-task-detail.md`. To cross a lane, skip it, absorb it with a `## Decisions` entry naming the scope shift, or route to the owner. A silent cross-lane edit is the failure.

### Clove (implementation)

1. <one concrete unit of work>

## Decisions

- <what was decided and why — one line each; each bullet is an implicit do-not-undo>

Before recording a rejected alternative, rethink it; if the rejection stands, record it with a one-line reason.

### Open-question Decision variant

A decision awaiting input is recorded so work continues on a default path while the question stays visible, because an unrecorded one blocks work or gets silently absorbed. Zoe flags an `OPEN` entry older than 30 days as `open-stale`.

```markdown
- **OPEN — TBD, needs <name> input.** <Description of the open question>. **Default path (used until resolved):** <Description of the path work follows in the meantime>.
```

When it resolves, replace the entry with a normal Decision.

### Proposal Decision variant

Out-of-scope work filed as a proposal per `followup-scope.md` is recorded here, because the PR body's list is built from it and a resumed session has no other record of what it filed. The session writes it. On an epic, the child's `plan.md` holds it, and the epic's `spec.md` only for a proposal found before any child plan exists. The entry blocks no task and never opens with `OPEN`, so Zoe gives it an ordinary verdict, not `open-stale`.

````markdown
- **PROPOSAL — <title>.** <issue link>. <One line on what was found and why it is out of scope>.
- **PROPOSAL — <title>, not filed.** <No reachable tracker, or no `proposal` label>.

  ```markdown
  ---
  title: <title>
  stage: intent
  status: draft
  ---

  ## Problem

  <the rest of the draft intent, per `.prism/templates/intent.md`>
  ```
````

Indent every line of the not-filed draft intent under its bullet, headings included. The plan scripts see only a fence at column 0, so an indented fence alone still lets a column-0 `## Problem` end the `## Decisions` section.

## Sessions

Flat plans only. Append-only, one line per skill session, per `session-orientation.md`:

- YYYY-MM-DD [<branch>] open: Intent — <one line>; Bounds — <one line>; Approach — <one line> · close: <scope held | drifted — why>

## History

Flat plans only. Append-only, one line per meaningful change, oldest first, naming the branch.

- 2026-03-10 [${GITHUB_OWNER}/${TICKET_PREFIX_LOWERCASE}-1443-link-types]: Moved `isLinkObject` from interfaces to type-guards to resolve circular dep.

## Debugged Issues

Any implementer adds an entry when a bug's root cause is confirmed. A non-trivial CI or build failure fixed inline earns one too, because an unrecorded fix starves the retro and the next debugging session.

### <short issue title>

- **Status:** `open` | `fixed`
- **Severity:** Critical / High / Medium / Low
- **Confidence:** `High` | `Medium` | `Low`
- **Environment / File:** where it was observed, `<file>:<line>`
- **Root cause:** `[Confirmed]` | `[Deduced]` | `[Hypothesized]` — one sentence
- **Steps to Reproduce / Expected / Actual:** steps, then one sentence each
- **Refuted hypotheses / Missing evidence:** (optional) what was ruled out, and gaps the diagnosis still rests on
- **Recommended fix / Suggested tests:** minimal description; what to cover, or `"no correct seam — architecture prevents lockdown"`
- **Ticket:** `synced` | `not synced` | `N/A`

## Review Issues

Written by `prism-review`.

### <short issue title>

- **Severity:** `critical` | `major` | `minor`
- **Status:** `open` | `fixed` | `deferred`
- **File:** `<file>:<line>`
- **Problem:** one sentence
- **Suggested fix:** minimal description

## Acceptance Criteria

Added by the plan stage, in the format of `.prism/templates/acceptance-criteria.md`, with `### Behavioral`, `### Non-behavioral`, `### AC Adjustments`, and `### AC Sync Log` (Date, Agent, Action, Plan, Ticket).

## Cleanup Items

- <file>:<line> — <what to clean up>

## PR Readiness

A checklist `prism-review` rewrites on every run: no critical or major issues; types correct, with no `any` or unsafe `as`; no debug artifacts; tests for new logic and edge cases; no `open` debugged issue; build passing, with its last run date; PR description current; lasting decisions promoted. It ends **Last updated:** YYYY-MM-DD.
