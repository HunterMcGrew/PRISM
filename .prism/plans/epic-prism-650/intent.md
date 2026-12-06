---
title: Trust evidence over code review
ticket: https://github.com/HunterMcGrew/PRISM/issues/650
stage: intent
status: draft
size: epic
---

<!--
size: epic. The work splits into six stories under one tracker parent (#650), across a new verify script, two templates, the verify and review skills, the PR body, and two always-on rules. Three of them can start at once and the rest build on their results, which one ticket can't run in parallel.
-->

## Problem

PRISM's trust in a change rests on review reading the code. That doesn't scale with AI-written code: a reviewer reading lines is the most expensive check PRISM runs and an unreliable one, and Hunter has ruled out a human code-review tier for risky changes. Meanwhile the proof that a change works is uneven. Verify runs the configured checks but writes no per-criterion record, the PR body doesn't lead with proof, and nothing confirms that a new test catches anything. A plan task can carry `proof fails on main: yes` (`.prism/templates/plan.md`), but no stage checks that the test really fails on the base commit, so a test that checks nothing passes review looking like coverage.

The outside evidence:

- Meta keeps generated code only when it shows no regression and a measurable improvement (Assured LLM-based software engineering, https://arxiv.org/abs/2402.04380; TestGen-LLM, https://arxiv.org/abs/2402.09171), and treats a test that fails before a change and passes after it as the useful kind (JIT catching tests, https://engineering.fb.com/2026/02/11/developer-tools/the-death-of-traditional-testing-agentic-development-jit-testing-revival/). Its RADAR work routes changes through an automated risk funnel (https://arxiv.org/abs/2605.30208).
- Lauren Tan, AI Engineer CODE 2026 (2026-11-11): review has shrunk to looking at verification artifacts such as videos, screenshots, and model checks, and the verification skill is treated as critical infrastructure. https://ai.engineer/code/2026/talks/lauren-tan
- A caution from METR: about half of test-passing SWE-bench PRs would not be merged by maintainers (https://metr.org/notes/2026-03-10-many-swe-bench-passing-prs-would-not-be-merged-into-main/). Green tests alone aren't proof, so grading against the acceptance criteria and the approved intent still matters.

Hunter's decisions on 2026-12-06: this ships in PRISM 1.0 and applies to PRISM and to adopting repos. He approves intents and proposals only, with no human code-review tier for high-risk changes, and risk goes into mechanical checks and evidence. In his words: "I basically want the agents and me to work as a team."

## Proposed outcome

- Every acceptance criterion's Evidence line names a proof kind (a catching test, a before-and-after measurement, a captured screenshot or video, or a log), and a `human` Evidence line points at a captured artifact, never at someone reading the code.
- Verify writes one evidence record per criterion: the criterion ID, the proof kind, the artifact, the head commit, and the result.
- A catching-test check runs new or changed tests on the base commit and at head. Per Hunter's Q19 ruling, it fails only for tests on a task marked `proof fails on main: yes` and for bug fixes; every other new test is reported, not failed.
- Review grades each criterion on its evidence record, so a criterion with missing or weak evidence is unmet whatever the code looks like. The PR body opens with the evidence table.
- Risky areas (stop paths, hooks and gates, shared utilities) get stronger automatic checks instead of a human tier. Per Hunter's Q18 ruling, the "stop and explain" check-ins for public APIs, shared types, and shared utilities come out of `.prism/rules/core-principles.md` and `.prism/rules/autonomous-bug-fixing.md`. A new dependency stays a proposal to Hunter.
- Constraints: the always-on rules don't grow, because that set sits a few words under its 5,000-word budget; the catching-test check leaves the working tree and index as it found them; no new package without Hunter's approval.

**Intended children,** from Nora's backlog proposal that Hunter approved on 2026-12-06. The epic spec sets the final children and merge order.

- Group 1: B1, the catching-test check (#658); B2a, the proof bar in the acceptance-criteria template (#659); B2b, the evidence record format (#660).
- Group 2: B3, verify collects evidence and runs the catching-test check, depending on B1 and B2b (#661); B4, review grades evidence and the PR leads with it, depending on B2b (#662).
- Group 3: B5, risk handled by checks plus the Q18 rule rewrite, depending on B1 and B3 (#663).

**Parallel writers.** Hunter raised the cap to 15 parallel writers for the I1 and I2 work on 2026-12-06, from the workflow rule's default of 3. Each writer still owns files no other writer touches, and each group's stories were cut so their files don't overlap.

## Approach

Chosen: verify produces the proof (evidence records and the catching-test check) and review consumes it, with one record format fixed first so both sides build against it; risky areas get stronger checks in verify, and the stop-and-explain rule text comes out in the same story that adds those checks, so no window opens with neither.
Rejected: a human review tier for risky changes. Hunter ruled it out on 2026-12-06 because it puts the most expensive check on the critical path. Also rejected: mutation testing as the measure of a test's worth, which needs a tool per language and runs far longer than running a test twice.
Unknown: whether a consumer's test runner can run a named subset of tests on a base checkout; the `commands.test` slot in `.ai-skills/config.schema.json` runs the whole suite, so a portable per-test run may need a new slot. Also unchecked: how much running tests twice adds to a verify run on PRISM's own suite.

## Regression surface

- **Verify results.** B3 and B5 add ways for verify to fail. Q19 limits enforcement to marked tasks and bug fixes, so a plan whose tasks are unmarked keeps passing verify. A verify test on an unmarked fixture plan would catch a change to that.
- **The working tree.** The catching-test check runs tests against the base commit. If it checks out files in place instead of in a separate worktree, it can clobber an agent's uncommitted work. Its tests pin the tree and index as unchanged.
- **Review grades.** Grading on evidence can turn a criterion that review used to mark met into unmet. That is intended for new plans, and the spec decides how plans already past verify are treated.
- **PR bodies.** The template change reorders sections the shipping flow rewrites on every push; user-added sections must survive, per `.prism/rules/pr-description.md`.
- **Always-on rules.** The Q18 rewrite edits two always-on rules, so the build's word-budget check applies, and the new-dependency proposal must survive the edit.

## Security surface

- **Removing a human checkpoint.** Q18 drops a stop-and-explain step before changes to public APIs, shared types, and shared utilities. B5 replaces it with stronger automatic checks on those areas, and lands the rule change with the checks so the gap never opens. New dependencies still go to Hunter.
- **Logs in committed records.** An evidence record can quote a test log, and a log can hold an environment value or token. Records keep excerpts short, and the commit still passes through the existing secrets gate.
- **Running base-commit code.** The catching-test check runs tests at the base commit, which is code already in the repo's history and carries the same trust as running the suite today.

## Design

not needed — no UI. The work is a verify script, templates, skill prose, the PR body template, and rule text.

## Acceptance criteria

none — this is an epic, and each child story carries its own criteria, seeded from its issue and set in the epic spec and the child's plan.

## Open questions

1. **Where do evidence records live?** Recommended: one `evidence.md` in the plan folder beside `plan.md`, written only through a verify script. `plan.md` stays short, and the verify stage has no Edit or Write tool, so a script is already how it records results.
2. **Does a new test that fails on base only because the code it imports doesn't exist yet count as catching?** Recommended: yes. The behavior it checks was absent on base, which is the case Meta's catching tests count, and telling an import error apart from a failed assertion would need per-runner parsing.
3. **How are risky areas defined?** Recommended: extend the `stopPaths` config in `.ai-skills/config.schema.json`, which plan approval and the commit gate already read (its `dependency` and `contract` kinds), with a kind for hooks, gates, and shared utilities that PRISM fills by default and a repo can override. One list keeps the plan gates and the risk checks from disagreeing about what is risky.
