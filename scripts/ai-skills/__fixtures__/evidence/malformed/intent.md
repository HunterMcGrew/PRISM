---
title: Malformed Evidence fixture
ticket: https://example.com/issues/4
stage: intent
status: approved
---

## Acceptance criteria

- [ ] **AC-1** No class token. (REQ-1)
  - Evidence (test): the test passes.
- [ ] **AC-2** A misspelled kind. (REQ-1)
  - Evidence (machine, tset): the test passes.
- [ ] **AC-3** No space after the comma. (REQ-1)
  - Evidence (machine,test): the test passes.
- [ ] **AC-4** A capitalized class. (REQ-1)
  - Evidence (Machine, test): the test passes.
- [ ] **AC-5** A backticked class. (REQ-1)
  - Evidence (`machine`): the test passes.
- [ ] **AC-6** A human line with a machine kind. (REQ-1)
  - Evidence (human, log): the log shows it.
- [ ] **AC-7** Both classes in one tag. (REQ-1)
  - Evidence (machine + human): the test passes and a person checks it.
- [ ] **AC-8** Two machine lines. (REQ-1)
  - Evidence (machine, test): the first test passes.
  - Evidence (machine, log): the second log shows it.
- [ ] **AC-9** An ID two criteria carry, first copy. (REQ-1)
  - Evidence (machine, test): the test passes.
- [ ] **AC-9** An ID two criteria carry, second copy. (REQ-1)
  - Evidence (machine, log): the log shows it.
- [ ] **AC-10** A repeated ID whose first copy is malformed. (REQ-1)
  - Evidence (machine, tset): the test passes.
- [ ] **AC-10** A repeated ID whose second copy is well formed. (REQ-1)
  - Evidence (machine, test): the test passes.
- [ ] **AC-11** A well-formed criterion among the defects. (REQ-1)
  - Evidence (machine, test): the test passes.
