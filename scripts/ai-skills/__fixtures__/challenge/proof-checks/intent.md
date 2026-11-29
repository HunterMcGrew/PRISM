---
title: Tidy the greeter toolkit
ticket: ACME-7
stage: intent
status: approved
approved_by: Fixture Person
approved_at: 2026-11-29
approved_via: chat
size: standard
---

## Problem

The greeter toolkit has no slug helper, says `Hello` where the style guide now asks for `Hi`, routes small tickets through a spec they don't need, and has no record of how long its test suite takes.

## Proposed outcome

- `slugify()` turns a title into a lowercase, dash-joined slug.
- `greet()` says `Hi, <name>!` instead of `Hello, <name>!`.
- The routing table sends `size: small` to the build in the session, while `size: epic` and `size: standard` still go to the spec.
- The suite time is measured into `docs/measure.md` and quoted in `docs/notes.md`.

## Acceptance criteria

- [ ] **AC-1** `slugify("  Hello World  ")` returns `hello-world`. (REQ-1)
  - Evidence (machine): `node --test test/slug.test.mjs` passes.
- [ ] **AC-2** The routing table sends `size: small` to the build in the session, and `size: epic` still goes to the spec. (REQ-2)
  - Evidence (machine): `node --test test/routing.test.mjs` passes.
- [ ] **AC-3** `docs/measure.md` records the suite time as `Suite time: <n> ms`, and `docs/notes.md` quotes the same figure. (REQ-3)
  - Evidence (machine): `node --test test/measure.test.mjs` and `node --test test/notes.test.mjs` pass.
- [ ] **AC-4** `greet("Ada")` returns `Hi, Ada!`. (REQ-4)
  - Evidence (machine): `node --test test/greet-short.test.mjs` passes.
