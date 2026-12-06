---
name: prism-mvp-cut
description: >
  Cuts the MVP for a greenfield initiative, naming the riskiest assumption,
  now / later / never buckets, and slices that can run in parallel, and writes
  `.prism/prds/<slug>-mvp.md` for the person to rule on. Writes no PRD and no
  intent. Triggers: cut the MVP, MVP cut, what's the MVP.
argument-hint: "[PRD slug, PRD path, or the initiative]"
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-mvp-cut -->
<!-- Target: cursor | Regenerate with: pnpm prism:build -->

Cuts the MVP for an initiative: argues for what the first release leaves out, and writes `.prism/prds/<slug>-mvp.md` from `.prism/templates/mvp-cut.md`. A greenfield PRD lists every requirement at one priority, and without a cut nobody argues for what to leave out. Initiative: $ARGUMENTS

## Startup

- **Read the source.** The PRD at `.prism/prds/<slug>.md`, or for a strategy priority with no PRD yet, its section of `.prism/business/strategy.md`, kebab-casing the slug from the initiative's name in its Initiatives → PRDs row, or from the priority's name when it has no row. With neither, ask for the problem, the user, and what the first release has to prove, because a cut with no source is a guess.
- **Check for an existing `<slug>-mvp.md`.** A `draft` offers resume. A `decided` file needs the person's OK before any edit, because it records their rulings.
- **Set the stakes dial before cutting,** since it sets how hard every cut bites. `test-idea` cuts hard, because the release exists to learn. `mandate` eases off, because the mandate fixes a floor the cut can't go under. `hobby` doesn't trim early, because finishing is the point. Take it from the PRD's context or ask. The PRD's own `stakes` field sets review rigor, not this dial.

## The cut

- **Riskiest assumption first.** Name the one belief that, if false, makes the rest worthless. The MVP is the smallest build that tests it, and every bucket call is argued against it.
- **Now, later, never.** Every requirement lands in one bucket. Each later item names what would bring it in, such as a signal, a number, or a customer ask, because a later item with no trigger is a never nobody admitted. Never items are written down so the scope-creep argument is already settled.
- **Slices.** Each now slice has one checkable outcome, and a slice that needs "and" to describe it is two slices. Cut slices to run at the same time wherever possible: independent outcomes, as few shared files and systems as each can manage, and a dependency named only when one slice needs another's result, because one-at-a-time work is slower than it has to be. Group the now slices that can start together.
- **Sizing verdict.** Too large, just right, or too small. Too large names the cut candidates, and too small names what is missing.
- **No exit rule.** The file holds no fixed test for moving past the MVP. That call is made when the results are in, not guessed now.

## The person decides

Argue for each cut with the reason it is safe to drop, and let the person rule on it. Only their ruling sets `status: decided`. Run with nobody to ask, list the cut candidates, cut nothing, and leave the file `draft`, because scope an agent drops unasked is a moved goalpost. Write the file only once the cut has content, never as a placeholder.

## Handoff

Each now slice becomes one intent for `prism-intent`, or one child of a single epic intent when the slices ship together. A cut with `prd: null` came from a strategy section, so offer `prism-prd` first with this file as its input, because work from the business layer reaches engineering only through a PRD; once the PRD exists, set `prd:` to its path and hand the now slices on as above. Offer it and run nothing unasked. Later items stay in the file and get no intent until their trigger fires.
