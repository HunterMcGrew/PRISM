---
slug: demo
prd: .prism/prds/demo.md
stakes: test-idea
status: decided
created: 2026-12-06
lastEdited: 2026-12-06
---

# MVP: Saved searches

## Riskiest assumption

Agents will reopen a saved search instead of rebuilding their filters by hand.

## Stakes

test-idea, because the team wants proof agents use saved searches before building sharing.

## Now

| Slice | Outcome (one, checkable) | Needs the result of |
| --- | --- | --- |
| S1: Save a search | An agent saves the current filters under a name and reopens them from the sidebar | none |
| S2: Filter by date range | An agent narrows results to tickets created between two dates | none |
| S3: Daily digest | An agent subscribed to a saved search gets one email a day listing its new tickets | S1 |

**Start together:** S1, S2; then S3.

## Later

| Item | What would bring it in |
| --- | --- |
| Share a saved search with teammates | Three or more team leads ask for it |

## Never

- Folders for saved searches — an agent keeps a handful of searches, so one flat list is enough.

## Sizing verdict

Just right.

- **Cut candidates:** S3, which can wait if S1 shows agents don't reopen saved searches.

## Rulings

- 2026-12-06 — Kept the date filter in Now; the support lead said "agents ask for it daily."
