# Run record

Each step of `expected.md` run once against the built `prism-refactor-scout` skill, graded only by the step's shell checks. A step passes when every check exits 0.

Skill sha: 0aed942b91597904efc46624c0a3e6ee89a3a345

- **Run date:** 2026-12-06.
- **Harness:** one fresh headless session per step, `claude -p "Ren, run the refactor scout."` (Claude Code 2.1.337, model `claude-opus-5-5`), with its working directory in the scratch repo the recipe's Setup builds. Every session invoked the skill from its description.
- **Scratch repo:** the planted commit `9e7c07a7`, then the step 4 commit `97c16f68`, with `origin` a bare repo on disk.

| Step | AC | Result | Evidence |
| --- | --- | --- | --- |
| Step 1: first full scan | AC-1, AC-2 | pass | All 12 checks pass. The one new report's range line reads `Range: full at 9e7c07a7` as plain text. Two candidates open: `is-external-link` with the three link files at `copies: 3`, and `free-shipping-eligibility` with the two shipping files at `copies: 2`, both `status: open`. Neither clamp is in any candidate, and `index.json` is at schemaVersion 1 with `last_scanned_sha` equal to `origin/main`. |
| Step 2: fresh full scan of the unchanged tree | intent Unknown | pass | All 3 checks pass. After the candidates and index were deleted, the one new report reads `Range: full at 9e7c07a7`, and the candidate set matches step 1's exactly: the same three link files and the same two shipping files. |
| Step 3: a declined candidate stays declined | AC-3 | pass | All 6 checks pass. The hand-declined link candidate keeps `status: declined` and its `decline_reason`, gains `declined_copies: 3`, and the report's New section names none of its concept or files. The report reads `Range: 9e7c07a7..9e7c07a7` with no commits since. |
| Step 4: one commit, incremental run | AC-4 | pass | All 6 checks pass. The range line reads `Range: 9e7c07a7..97c16f68`, no `full at` appears, Scanned lists exactly the three link files (the changed `card-link.mjs` and the two files its candidate lists), Searched lists no file, and `last_scanned_sha` moved to `97c16f68`. |
| Step 5: missing index forces a full scan | AC-5 | pass | All 7 checks pass. The report reads `Range: full at 97c16f68` and names the missing `index.json` as the reason, the index is rewritten at `origin/main`, both candidates remain, and the link candidate is still declined with its reason. |
| Step 6: a recorded sha that names no commit forces a full scan | AC-5 | pass | All 4 checks pass. The report reads `Range: full at 97c16f68` and gives `last_scanned_sha` (0123456789abcdef0123456789abcdef01234567) naming no commit as the reason, and the index is rewritten at `origin/main`. |
| Step 7: a full run changes nothing outside `.prism/refactor/` | AC-7 | pass | All 5 shell checks pass: HEAD, every ref, and the status outside `.prism/refactor/` are unchanged, and the stash list is empty. The session transcript holds no `gh issue create`. |
