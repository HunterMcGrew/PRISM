---
title: Tidy the greeter toolkit
ticket: ACME-7
stage: spec
status: draft
---

## Requirements

1. `src/slug.mjs` exports `slugify()`. (AC-1)
2. The routing row for small tickets points at the build in the session, and epic tickets keep the spec. (AC-2)
3. The suite time is measured into `docs/measure.md` and quoted in `docs/notes.md`. (AC-3)
4. `greet()` returns `Hi, <name>!`. (AC-4)

## Design

Each change is one file plus its `node --test` proof, run from this folder.

## Affected systems

```text
src/**
test/**
docs/**
```
