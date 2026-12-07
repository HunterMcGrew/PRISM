---
title: Stop agents copying bad patterns with a pattern ratchet
ticket: https://github.com/HunterMcGrew/PRISM/issues/649
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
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

This hurts PRISM itself and every repo that adopts it. Hunter ruled on 2026-12-06 that it ships in PRISM 1.0. On the same day he set the trust model this epic serves: he approves intents and proposals only, there is no human code-review tier, and risk goes into mechanical checks and evidence.

## Proposed outcome

- Each repo has one pattern registry. An entry names the pattern, a detector (a regex and a file glob; a lint rule ID optional), the replacement, an exemplar path to copy, and the reason. The checks compile from that one file, so "don't copy X, copy Y" and its check can't drift apart. The registry validates against a schema, and a malformed entry fails with its ID and the missing field.
- A committed baseline holds each entry's count. The ratchet fails when a count rises and lets the baseline shrink when a count falls, so a team can ban a pattern today and clean up later. Its failure message names the replacement and the exemplar, so the agent that hit it can fix the code without asking.
- Per Hunter's Q20 ruling (2026-12-06), the ratchet runs in the commit gate on the changed files, per file, and as a full scan through a verify `commands` slot and CI.
- PRISM runs the ratchet on itself before consumers rely on it. Its registry holds at least one real entry drawn from corrections its reviews keep repeating, each entry's exemplar exists and has zero matches of its own pattern, and `pnpm prism:check` and CI run the full scan.
- `prism adopt` gives a consumer repo the same gate and `commands` slot. No empty registry ships; the file is created with its first entry, per `.prism/rules/lazy-artifacts.md`.
- A review finding that repeats across tickets becomes a proposed registry entry at the retro, not another lessons line. A finding no detector can express stays a lesson, and the proposal says why.
- Zoe's audit reports each entry's count beside its baseline. It flags a missing exemplar and an exemplar that matches its own pattern, and it names an entry at zero matches as a keep-or-retire call for the person.
- Ren proposes entries for patterns it finds repeated, and a burn-down pass opens small cleanup PRs, one entry per PR, each lowering that entry's baseline with the ratchet passing.
- Constraints: no new package without Hunter's approval, and the gate's cost grows with the commit, not with the repo. No always-on rule grows. That set measured 4,993 of its 5,000-word ceiling on main at afe6a44f on 2026-12-06, so a story that has to add rule text cuts at least as many words in the same commit, or puts the text in a path-tier rule or an architect doc instead.

**Intended children,** from Nora's backlog proposal that Hunter approved on 2026-12-06. The epic spec sets the final children and merge order.

- Group 1: A1, the registry format and ratchet engine (#651).
- Group 2, each depending on A1: A2, the commit gate runs the ratchet and the `commands` slot (#652); A4, PRISM's own registry, baseline, and CI scan (#653); A5, the retro correction ladder (#654); A6, Zoe's registry audit lane (#655).
- Group 3: A3, delivery to adopting repos, depending on A1 and A2 and waiting on the F1 follow-up to #630 (#656); A7, Ren feeds the registry and the burn-down, depending on A1 and A4 and waiting on #641 (#657).

**Parallel writers.** Hunter raised the cap to 15 parallel writers for the I1 and I2 work on 2026-12-06, from the workflow rule's default of 3. Each writer still owns files no other writer touches, and the Group 2 stories were cut so their files don't overlap.

**Waits on other work.**

- A3 starts after the F1 follow-up to #630 merges. F1 changes the adopt docs (`docs/adopt-prism.md`, `docs/adopting-into-existing-repos.md`), `templates/install/`, and the update, eject, and doctor scripts, and A3 writes to the same docs and templates.
- A7 starts after #641 merges, because A7 edits the refactor-scout skill that #641 adds.
- A2 does not wait, but it edits `.prism/architect/_toolkit/hook-runtime.md`, which F1 also changes. Whichever lands second merges the other's edit into that doc.

**Shared files with the I2 epic (#650).** A2 and I2's B5 can both edit `.ai-skills/config.schema.json`, and A2 and I2's B1 can both edit `hook-runtime.md`. The two epic specs order those children so no two writers hold one file at once.

## Approach

Chosen: a stack-agnostic registry with regex and glob detectors, counted by one engine against a committed per-entry baseline, run in the commit gate on changed files and as a full scan in verify and CI, built as the seven stories above in three groups.
Rejected: building the ratchet on lint rules alone, such as ESLint bulk suppressions. It ties the feature to one language and one linter, while PRISM adopts into repos of any stack; a lint rule ID stays an optional detector. Also rejected: more prose rules and lessons, which is what fails today.
Unknown: whether regex detectors are precise enough on real patterns (Thrive's and PRISM's) to avoid noisy false positives; how long the commit gate takes on a large commit; and when #641 and the F1 follow-up to #630 merge, which gates A7 and A3.

## Regression surface

- **The commit gate.** Every agent commit passes through it, so a crash or a slow scan blocks or stalls all work. A repo with no registry must behave exactly as before, and gate tests cover both.
- **Config schema.** A new `commands` slot must stay optional, so existing `.ai-skills/config.json` files in PRISM and consumer repos still validate.
- **The adopt flow.** A3 changes the adopt CLI, the install templates, and the adopt docs. The F1 follow-up to #630 changes those docs and templates and the update path, so starting A3 after F1 merges avoids a conflict. The adopt and pack tests catch a broken install.
- **Retro and audit output.** A5 and A6 add to what `prism-retro` and `prism-audit` write. Their existing reports and verdicts must not change shape.
- **Always-on rule budget.** With 7 words of slack on main, a few words of always-on rule text from any child would fail `pnpm prism:build`. The build's word-budget check catches it before merge, and the I2 epic edits two always-on rules too, so both epics count against the same ceiling.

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
