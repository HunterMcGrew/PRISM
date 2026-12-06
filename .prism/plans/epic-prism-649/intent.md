---
title: Stop agents copying bad patterns with a pattern ratchet
ticket: https://github.com/HunterMcGrew/PRISM/issues/649
stage: intent
status: draft
size: epic
---

<!--
size: epic. The work splits into seven stories under one tracker parent (#649), across a new script, the commit gate, the adopt flow, CI, and three skills. Two stories wait on other branches (#641 and the F1 follow-up to #630), so one ticket would sit blocked on work it doesn't own.
-->

## Problem

Coding agents read the repo as context and copy the patterns they find there, bad ones included. Hunter has seen it in Thrive: a pattern the team stopped wanting keeps coming back because it is still all over the code. PRISM's answer today is prose, a rule or a lessons line, and an agent that sees a pattern many times in the code follows the code. Nothing counts the old pattern, so nothing stops it from spreading, and a team can't ban a pattern until it has cleaned up every copy.

The outside evidence points the same way:

- OpenAI's "Harness engineering" (2026-02-11) reports that its agent replicates patterns already in the repository, and answers it by encoding principles mechanically, with linters whose errors carry fix instructions and background agents that open small cleanup PRs. https://openai.com/index/harness-engineering/
- Lauren Tan, "All Code Is Slop (Except Mine)", AI Engineer CODE 2026 (2026-11-11): anti-patterns spread through a codebase, every repeated correction becomes a lint rule, and human review is the last and most expensive layer of trust. https://ai.engineer/code/2026/talks/lauren-tan
- Claude Code's best practices say to name the old patterns new code must not copy, point at exemplars, and move a rule Claude keeps missing into a hook. https://code.claude.com/docs/en/best-practices
- Ratchet tools show how to ban a pattern without a cleanup first: ESLint bulk suppressions (https://eslint.org/docs/head/use/suppressions), Betterer, and ArchUnit's FreezingArchRule. Factory uses lint rules as a migration engine, warn first and then error (https://www.factory.ai/using-linters-to-direct-agents).
- Two small studies: defective code in the context raised the share of defective output (https://arxiv.org/pdf/2512.20334v2), and "LLMs are Bug Replicators" (https://arxiv.org/abs/2503.11082v1).

This hurts PRISM itself and every repo that adopts it. Hunter ruled on 2026-12-06 that it ships in PRISM 1.0.

## Proposed outcome

- Each repo has one pattern registry. An entry names the pattern, a detector (a regex and a file glob; a lint rule ID optional), the replacement, an exemplar path to copy, and the reason. The checks compile from that one file, so "don't copy X, copy Y" and its check can't drift apart.
- A committed baseline holds each entry's count. The ratchet fails when a count rises and lets the baseline shrink when a count falls, so a team can ban a pattern today and clean up later. Its failure message names the replacement and the exemplar, so the agent that hit it can fix the code without asking.
- Per Hunter's Q20 ruling (2026-12-06), the ratchet runs in the commit gate on the changed files, per file, and as a full scan through a verify `commands` slot and CI.
- `prism adopt` gives a consumer repo the same gate and `commands` slot. No empty registry ships; the file is created with its first entry, per `.prism/rules/lazy-artifacts.md`.
- A review finding that repeats across tickets becomes a proposed registry entry at the retro, not another lessons line. Zoe's audit reports each entry's count against its baseline and flags a broken exemplar. Ren proposes entries and drives the burn-down with small cleanup PRs.
- Constraints: no always-on rule grows, because that set sits a few words under its 5,000-word budget; no new package without Hunter's approval; the gate's cost grows with the commit, not with the repo.

**Intended children,** from Nora's backlog proposal that Hunter approved on 2026-12-06. The epic spec sets the final children and merge order.

- Group 1: A1, the registry format and ratchet engine (#651).
- Group 2, each depending on A1: A2, the commit gate runs the ratchet and the `commands` slot (#652); A4, PRISM's own registry, baseline, and CI scan (#653); A5, the retro correction ladder (#654); A6, Zoe's registry audit lane (#655).
- Group 3: A3, delivery to adopting repos, depending on A1 and A2 and waiting on the F1 follow-up to #630 (#656); A7, Ren feeds the registry and the burn-down, depending on A1 and A4 and waiting on #641 (#657).

**Parallel writers.** Hunter raised the cap to 15 parallel writers for the I1 and I2 work on 2026-12-06, from the workflow rule's default of 3. Each writer still owns files no other writer touches, and the Group 2 stories were cut so their files don't overlap.

## Approach

Chosen: a stack-agnostic registry with regex and glob detectors, counted by one engine against a committed per-entry baseline, run in the commit gate on changed files and as a full scan in verify and CI, built as the seven stories above in three groups.
Rejected: building the ratchet on lint rules alone, such as ESLint bulk suppressions. It ties the feature to one language and one linter, while PRISM adopts into repos of any stack; a lint rule ID stays an optional detector. Also rejected: more prose rules and lessons, which is what fails today.
Unknown: whether regex detectors are precise enough on real patterns (Thrive's and PRISM's) to avoid noisy false positives; how long the commit gate takes on a large commit; and when #641 and the F1 follow-up to #630 merge, which gates A7 and A3.

## Regression surface

- **The commit gate.** Every agent commit passes through it, so a crash or a slow scan blocks or stalls all work. A repo with no registry must behave exactly as before, and gate tests cover both.
- **Config schema.** A new `commands` slot must stay optional, so existing `.ai-skills/config.json` files in PRISM and consumer repos still validate.
- **The adopt flow.** A3 changes `scripts/ai-skills/adopt.ts`, which the F1 follow-up to #630 also changes. Starting A3 after F1 merges avoids a conflict, and the adopt and pack tests catch a broken install.
- **Retro and audit output.** A5 and A6 add to what `prism-retro` and `prism-audit` write. Their existing reports and verdicts must not change shape.
- **Always-on rule budget.** Any rule text must fit the budget the build already checks.

## Security surface

- **Regexes from a committed file run inside a hook.** A badly written registry regex can hang the commit gate (catastrophic backtracking). The engine needs a time or size limit per entry, and the registry is reviewed as code because it is committed.
- **File globs.** A glob must stay inside the repo root, so a registry entry can't make the gate read files outside the checkout.
- No network calls, no secrets, and no new endpoints.

## Design

not needed — no UI. The work is a script, hook wiring, config schema, CI, skill prose, and docs.

## Acceptance criteria

none — this is an epic, and each child story carries its own criteria, seeded from its issue and set in the epic spec and the child's plan.

## Open questions

1. **How does the baseline shrink?** Recommended: the commit gate never edits files. When a count falls it passes and tells the agent to run the ratchet's update command and commit the smaller baseline, and the CI full scan fails when the baseline is looser than the actual counts, so a shrink can't be skipped. A hook that rewrites files during a commit changes what the agent staged without the agent seeing it.
2. **Do lint-rule detectors count in 1.0?** Recommended: no. 1.0 counts regex and glob detectors only, and a lint rule ID is recorded on the entry for the repo's own linter to enforce. Running a linter from the gate would tie PRISM to that linter, or need a new dependency.
3. **What format and location does the registry use?** Recommended: JSON with a schema at `.prism/patterns.json`, and the baseline beside it as its own file. The hooks are plain Node and PRISM's config is already JSON, so YAML would need a new parser dependency. The spec stage can settle the exact names.
