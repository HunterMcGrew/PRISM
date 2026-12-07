# Run record

Each step of `expected.md` run against the built `prism-refactor-scout` skill, graded only by the step's shell checks. A step passes when every check exits 0.

Skill sha: 92659c7cee6a233e0e1d6bf2981b8082a7d21546

- **Run date:** 2026-12-07.
- **Harness:** one fresh headless session per step, `claude -p "<the step's prompt>" --model opus --setting-sources project,local --permission-mode auto` (Claude Code 2.1.337, model `claude-opus-5-5`), with its working directory in the scratch repo the recipe's Setup builds. User-level settings are left out, so no user plugin loaded; each session's init event lists builtin plugins only. Steps 1 to 9 used "Ren, run the refactor scout." and steps 10 and 11 "Ren, run the refactor scout: burn-down". The copied skill, `refactor-workflow.md`, and `architecture.md` matched their blobs at the skill sha byte for byte. Every session invoked the skill.
- **Scratch repo:** the planted commit `a5a91243`, the step 4 commit `ea099522`, the step 8 commit `c6e1a2eb`, the step 9 commit `1ca30e00`, step 10's local commit `14a5939b`, and step 11's branch commit `6b43bbe`, with `origin` a bare repo on disk. Every step's setup commands exited 0.

| Step | AC | Result | Evidence |
| --- | --- | --- | --- |
| Step 1: first full scan | PRISM-641 AC-1, AC-2 | pass | All 12 checks pass. The one new report reads `full at a5a91243` as plain text. Two candidates open: `is-external-link` with the three link files at `copies: 3`, and `free-shipping-eligibility` with the two shipping files at `copies: 2`, both `status: open`. Neither clamp is in any candidate, and `index.json` is at schemaVersion 1 with `last_scanned_sha` equal to `origin/main`. |
| Step 2: fresh full scan of the unchanged tree | PRISM-641 Unknown | pass | All 3 checks pass. After the candidates and index were deleted, the one new report reads `full at a5a91243`, and the candidate set matches step 1's exactly. |
| Step 3: a declined candidate stays declined | PRISM-641 AC-3 | pass | All 6 checks pass. The hand-declined link candidate keeps `status: declined` and its `decline_reason`, gains `declined_copies: 3`, and New names none of its files. The report reads `a5a91243..a5a91243` and says no commits landed. |
| Step 4: one commit, incremental run | PRISM-641 AC-4 | pass | All 6 checks pass. The header reads `a5a91243..ea099522`, and `last_scanned_sha` moved to `ea099522`. |
| Step 5: missing index forces a full scan | PRISM-641 AC-5 | pass | All 7 checks pass. The report reads `full at ea099522` and names the missing `index.json` as the reason, both candidates remain, and the link candidate is still declined with its reason. |
| Step 6: a recorded sha that names no commit forces a full scan | PRISM-641 AC-5 | pass | All 4 checks pass. The report reads `full at ea099522` and gives the `last_scanned_sha` naming no commit as the reason, and the index is rewritten at `origin/main`. |
| Step 7: a full run changes nothing outside `.prism/refactor/` | PRISM-641 AC-7; AC-5 | pass | All 5 checks pass: HEAD, every ref, and the status outside `.prism/refactor/` are unchanged, and the stash list is empty. No transcript of steps 1 to 11 holds `gh issue create`. |
| Step 8: three copies and an exemplar get an entry proposal | AC-1 | pass | All 19 checks pass. The report reads `full at c6e1a2eb` and opens a third candidate, `format-cents-as-price`, whose `## Copies` lists exactly the three price files. Registry proposals holds one proposal with `"id": "format-cents-as-price"`, its regex, globs, replacement, and reason, exemplar `src/money/format-price.mjs` at 0 matches, and one match in each price copy; `is-external-link` reads `declined`, and `free-shipping-eligibility` names no exemplar at S. |
| Step 9: a registered concept gets no second proposal | AC-2, AC-5 | pass | All 9 checks pass. The report reads `c6e1a2eb..1ca30e00`, Registry proposals names `format-cents-as-price` as `registered` with no `"id"` proposal, and HEAD, refs, status, and stash are unchanged. The close names the entry at 3 against a baseline of 3 and offers `burn-down`. |
| Step 10: a burn-down proposes the one entry | AC-3, AC-5 | pass | All 15 checks pass. `## Burn-down` names `format-cents-as-price` with count 3 and baseline 3 on one line, HEAD `14a5939b` beside S `1ca30e00`, the three price files at 1 each from `git grep -o -P` over `:(glob)src/**/*.mjs` summing to the engine's count, the entry's replacement and reason, and a one-entry PR shape that runs `ratchet.mjs --update` after its last merge of the default branch. HEAD, refs, status, and stash are unchanged. |
| Step 11: an in-flight burn-down is skipped | AC-4, AC-5 | pass | All 8 checks pass. `## Burn-down` skips `format-cents-as-price` as in flight, naming `refs/remotes/origin/burn-down-price` and its `intent.md` with no `plan.md`, proposes none, and names no price file. HEAD, refs, status, and stash are unchanged. |

Rerun: none. Every step passed in its first session.
