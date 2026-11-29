---
title: Tidy the greeter toolkit
ticket: ACME-7
stage: plan
status: draft
---

## Tasks

### T1: Add slugify to the source tree

- files: src/slug.mjs, test/slug.test.mjs
- proof: node --test test/slug.test.mjs → 1 passed
- proof fails on main: yes
- depends on: none

### T2: Route small tickets to the build in the session

- files: docs/routing.md, test/routing.test.mjs
- proof: node --test test/routing.test.mjs → 1 passed
- proof fails on main: yes
- depends on: none

Split the `size: small` or `size: epic` row into two rows: `size: small` goes to build in the session, and `size: epic` keeps write the spec.

### T3: Quote the suite time in the notes page

- files: docs/notes.md, test/notes.test.mjs
- proof: node --test test/notes.test.mjs → 1 passed
- proof fails on main: yes
- depends on: none

Write `Suite time: <n> ms` into `docs/notes.md`, with the figure T5 measures.

### T4: Shorten the greeting from Hello to Hi

- files: src/greet.mjs, test/greet-short.test.mjs
- proof: node --test test/greet-short.test.mjs → 1 passed
- proof fails on main: yes
- depends on: none

### T5: Measure the suite time into the measure page

- files: docs/measure.md, test/measure.test.mjs
- proof: node --test test/measure.test.mjs → 1 passed
- proof fails on main: yes
- depends on: none

## Challenge

## Decisions
