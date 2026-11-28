---
load: always
---

# Follow-up Scope

Work found after a ticket is underway rarely earns its own ticket. Pick the vehicle first, and when a new ticket is warranted, give it a scope sharp enough to act on.

**Why:** a ticket per small correction inflates counts and adds a branch, a backlog entry, and a review cycle the work doesn't earn, while a vague follow-up ("clean up X someday") is dead weight nobody can finish.

## Choosing the vehicle: fold-in, follow-up PR, or new ticket

| Situation | Action |
| --- | --- |
| **Pre-merge**, same scope as the active ticket | Fold into the active PR |
| **Post-merge**, small and same scope | A follow-up PR off `${DEFAULT_BRANCH}`, no new ticket |
| **Scope splits**: other personas, other systems, or too big for the original | New ticket |

Same scope or split turns on file overlap, the same thread of thought, a size one focused PR can carry, and the same owning persona. Default to fold-in or a follow-up PR, and recommend a new ticket only when at least two of those point to a split.

## Follow-up PR conventions

- **Branch:** `<username>/${TICKET_PREFIX_LOWERCASE}-NNNN-followup-<short-slug>`, per [`git-conventions.md`](./git-conventions.md) § Branch Naming.
- **PR body opener:** "Follow-up to ${TICKET_PREFIX}-NNNN. No new ticket per `.prism/rules/followup-scope.md`."

## Scope-fit gate

A new follow-up ticket addresses one fix or feature, cites the decision or review comment that produced it, has a done condition a cold reader can check, and names the kind of work it is (implementation, debugging, design, docs). Nora asks the user to narrow a scope that fails any of these before filing it.

## Spec content never rides an unrelated ticket

A canonical rule, a skill body under `.ai-skills/skills/**`, `REVIEW.md`, or a `.prism/review/*.md` pass file never changes on a ticket whose plan never names it, outside its bookkeeping sections, unless a `## Decisions` entry names the path and the reason. `pnpm prism:spec-scope-lint` enforces it in `pnpm prism:check`, and its source holds the bookkeeping list.
