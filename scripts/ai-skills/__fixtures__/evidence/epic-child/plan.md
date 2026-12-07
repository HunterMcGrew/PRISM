---
title: Epic child fixture
ticket: https://example.com/issues/2
stage: plan
status: approved
---

## Acceptance Criteria

- [ ] **AC-1** Given the child's change, When its test runs, Then it passes. (REQ-1)
  - Evidence (machine, test): `node --test child.test.mjs` passes.
- [ ] **AC-2** A person reads the new doc section. (REQ-2)
  - Evidence (human, capture): a screenshot of the rendered section.

## Tasks

### T1: Change the thing

- files: src/thing.ts
- proof: node --test child.test.mjs
- depends on: none
