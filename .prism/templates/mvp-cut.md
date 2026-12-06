---
slug: <kebab-case, the PRD's slug, or the initiative's or priority's name when there is no PRD>
prd: <.prism/prds/<slug>.md, or null when the cut reads a strategy section>
stakes: test-idea | mandate | hobby
status: draft | decided
created: <ISO 8601>
lastEdited: <ISO 8601>
---

<!--
The MVP cut for one initiative, written by prism-mvp-cut to .prism/prds/<slug>-mvp.md beside the PRD. The file is created only once the cut has content. status stays draft until the person rules on every cut, and only their ruling sets decided.
-->

# MVP: <initiative title>

## Riskiest assumption

<The one belief that, if false, makes the rest of the initiative worthless. The MVP is the smallest build that tests it.>

## Stakes

<test-idea, mandate, or hobby, and the one-line reason it was set that way.>

## Now

| Slice | Outcome (one, checkable) | Needs the result of |
| --- | --- | --- |
| S1: <name> | <what is observably true when it ships> | none |
| S2: <name> | <outcome> | S1, or none |

**Start together:** <groups of now slices with no dependency between them, such as S1, S3, S4; then S2.>

## Later

| Item | What would bring it in |
| --- | --- |
| <requirement> | <a signal, a number, or a customer ask> |

## Never

- <requirement> — <why it stays out, so the argument doesn't reopen>

## Sizing verdict

<Too large, just right, or too small.>

- **Cut candidates:** <each with the reason it is safe to drop, or what is missing when too small>

## Rulings

- <date> — <the cut the person ruled on, and their call in their words>
