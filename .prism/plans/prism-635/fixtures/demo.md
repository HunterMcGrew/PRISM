---
slug: demo
title: "Saved searches"
mode: greenfield
stakes: reviewed
status: finalized
created: 2026-12-06
lastEdited: 2026-12-06
linearInitiativeId: null
---

# PRD: Saved searches

## Problem statement

Support agents rebuild the same five or six filter combinations on the ticket search page every morning, which costs each agent about ten minutes a day. Search usage doubled this quarter, so the cost now shows up in first-response times.

## Target users

Support agents who triage the shared queue, and team leads who watch it.

## Success metrics

- Median time from opening search to the first ticket opened drops by half within 90 days.
- At least 60 percent of active agents keep one saved search or more by day 90.

## Scope

- **in scope:** saving the current filters under a name, filtering by a date range, and a daily email digest of new results for a saved search.
- **out of scope:** sharing a saved search with teammates.
- **won't this time:** folders for saved searches.

## User journeys

1. An agent sets filters, saves them as "Unassigned billing", and reopens them from the sidebar the next morning.
2. A team lead filters tickets created in the last seven days.
3. An agent subscribes to a saved search and gets one email each morning listing tickets that are new since the last one.

## Requirements

- **Functional:** a saved search stores its name and every active filter; the date filter takes a start and an end date; the digest sends at most one email per saved search per day.
- **Non-functional:** reopening a saved search returns results as fast as the same search entered by hand.

## Constraints

The search page and its filter panel are one shared component, so every change to the filters lands in the same files.

## Open questions

None.

## Stakeholders

Support operations lead (owner), two support agents (testers).

## Decision log

`.prism/prds/demo.decision-log.md`
