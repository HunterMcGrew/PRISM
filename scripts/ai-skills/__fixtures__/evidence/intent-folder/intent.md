---
title: Evidence reader fixture
ticket: https://example.com/issues/1
stage: intent
status: approved
---

## Problem

A fixture intent whose criteria cover every well-formed Evidence shape the reader accepts.

## Acceptance criteria

### Behavioral

- [ ] **AC-1** Given a test file, When it runs, Then it passes. (REQ-1)
  - Evidence (machine, test): `npx tsx --test fixture.test.ts` passes.
- [x] **AC-2.** A measured run stays under its time budget. (REQ-1)
  - Evidence (machine, measurement): the timing log shows the run under 2 seconds.
- [ ] **AC-3 — legacy line** A line written before the kind tag still reads. (REQ-1)
  - Evidence (machine): `grep -c fixture notes.txt` prints 1.
- [ ] **AC-4** A person checks the panel. (REQ-1)
  - Evidence (human, capture): a screenshot of the panel.
- [ ] **AC-5** A machine line comes before a human line. (REQ-1)
  - Evidence (machine, log): the run log names the fixture.
  - Evidence (human): read the log and confirm the order.
- [ ] **AC-6** A human line comes before a machine line. (REQ-1)
  - Evidence (human, capture): a capture of the output.
  - Evidence (machine, capture): the captured output file holds the line.
- [ ] **AC-7** A criterion with no Evidence line. (REQ-1)
- **AC-8** withdrawn 2026-11-29 by `prism-architect`: replaced by AC-RC-9. (REQ-1)
  - Evidence (machine, test): this line belongs to the withdrawn item.

### Non-behavioral

- [X] **AC-RC-9** An ID made of letters and digits reads whole. (REQ-1)
  - Evidence (machine, test): the fixture test passes.

```text
- [ ] **AC-10** A criterion inside a code fence.
  - Evidence (machine, test): never read.
```

## Open questions

- [ ] **AC-11** A list item under the next section.
  - Evidence (machine, test): never read.
