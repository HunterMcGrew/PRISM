---
title: Trust evidence over code review
ticket: https://github.com/HunterMcGrew/PRISM/issues/650
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: epic
---

<!--
size: epic. The work splits into six stories under one tracker parent (#650), across a new verify script, two templates, the verify and review skills, the PR body, the review rulebook, and the rules that hold the stop-and-explain check-in. Three of them can start at once and the rest build on their results, which one ticket can't run in parallel.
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
- Verify writes one evidence record per machine-checkable criterion: the criterion ID, the proof kind, the artifact, the head commit, and the result. The record format lives in one place with one writer, a criterion with no proof yet reads as missing and never as met, and a second verify run at the same head adds no duplicate records.
- A catching-test check runs new or changed tests on the base commit and at head. Per Hunter's Q19 ruling, it fails only for tests on a task marked `proof fails on main: yes` and for bug fixes; every other new test is reported, not failed.
- Review grades each criterion on its evidence record, so a criterion with missing or weak evidence is unmet whatever the code looks like. The PR body opens with the evidence table.
- Risky areas (stop paths, hooks and gates, shared utilities) get stronger automatic checks instead of a human tier: verify enforces the catching-test check on their new tests whatever the task's marker says, and a change to a shared utility runs the full test suite of its consumers.
- Per Hunter's Q18 ruling, the "stop and explain" check-ins for public APIs, shared types, and shared utilities come out of `.prism/rules/core-principles.md` and `.prism/rules/autonomous-bug-fixing.md`. The same check-in has copies elsewhere, and B5 sweeps them too so no copy keeps asking (see open question 4): the General section of `.prism/rules/code-standards.md`, the "When a review pauses" section of `REVIEW.md`, the lines in `prism-implement` and `prism-architect` that hold a public-API or shared-type change for the person, and the reasoning in the Stop paths section of `.prism/architect/_toolkit/plan-chain-scripts.md` that leans on the review's pause. A new dependency stays a proposal to Hunter, and destructive git stays a pause.
- Constraints: the catching-test check leaves the working tree and index as it found them, and no new package lands without Hunter's approval. The always-on rules don't grow. That set measured 4,993 of its 5,000-word ceiling on main at afe6a44f on 2026-12-06, and the I1 epic draws on the same budget. B5's Q18 rewrite removes words from two always-on rules, so it should free room rather than spend it. B2a keeps any change to `.prism/rules/acceptance-criteria.md`, a path-tier rule, out of the always-on set.

**Intended children,** from Nora's backlog proposal that Hunter approved on 2026-12-06. The epic spec sets the final children and merge order.

- Group 1: B1, the catching-test check (#658); B2a, the proof bar in the acceptance-criteria template (#659); B2b, the evidence record format (#660).
- Group 2: B3, verify collects evidence and runs the catching-test check, depending on B1 and B2b (#661); B4, review grades evidence and the PR leads with it, depending on B2b (#662).
- Group 3: B5, risk handled by checks plus the Q18 rule rewrite, depending on B1 and B3 (#663).

**Parallel writers.** Hunter raised the cap to 15 parallel writers for the I1 and I2 work on 2026-12-06, from the workflow rule's default of 3. Each writer still owns files no other writer touches, and each group's stories were cut so their files don't overlap.

**Waits on other work.** No I2 story waits on #641 or on the F1 follow-up to #630. Within the I1 epic (#649), A3 waits on F1 and A7 waits on #641. The one shared file is `.prism/architect/_toolkit/hook-runtime.md`, which F1 changes and B1 may document its script in, so whichever lands second merges the other's edit.

**Shared files with the I1 epic (#649).** B5 and I1's A2 can both edit `.ai-skills/config.schema.json`, and B1 and A2 can both edit `hook-runtime.md`. The two epic specs order those children so no two writers hold one file at once.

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
- **The review's pause and the stop-path exemption.** The "When a review pauses" section of `REVIEW.md` asks the person before a shared type or public API changes, and the Stop paths section of `plan-chain-scripts.md` names that pause as the control behind its one-line Affected systems exemption. Sweeping the pause out has to keep the dependency and destructive-git pauses, and has to restate the exemption's control (the spec stage and the stronger checks), or the doc describes a safeguard that no longer runs.

## Security surface

- **Removing a human checkpoint.** Q18 drops a stop-and-explain step before changes to public APIs, shared types, and shared utilities, in the two rules and in each copy B5 sweeps. B5 replaces it with stronger automatic checks on those areas, and lands the rule change with the checks so the gap never opens. New dependencies still go to Hunter.
- **Logs in committed records.** An evidence record can quote a test log, and a log can hold an environment value or token. Records keep excerpts short, and the commit still passes through the existing secrets gate.
- **Running base-commit code.** The catching-test check runs tests at the base commit, which is code already in the repo's history and carries the same trust as running the suite today.

## Design

not needed — no UI. The work is a verify script, templates, skill prose, the PR body template, and rule text.

## Acceptance criteria

none — this is an epic, and each child story carries its own criteria, seeded from its issue and set in the epic spec and the child's plan.

## Open questions

1. **Where do evidence records live?** Recommended: one `evidence.md` in the plan folder beside `plan.md`, written only through a verify script. `plan.md` stays short, and the verify stage has no Edit or Write tool, so a script is already how it records results.
2. **Does a new test that fails on base only because the code it imports doesn't exist yet count as catching?** Recommended: yes. The behavior it checks was absent on base, which is the case Meta's catching tests count, and telling an import error apart from a failed assertion would need per-runner parsing.
3. **How are risky areas defined?** Recommended: a new `riskPaths` key in `.ai-skills/config.json`, with PRISM defaults for hooks, gates, and shared utilities that a repo can override, matched with the same glob matcher `stopPaths` uses. It should not be a new `stopPaths` kind. Any `stopPaths` match stops plan auto-approval and sends the plan to a person (the Stop paths section of `.prism/architect/_toolkit/plan-chain-scripts.md`), which would bring back the human tier Hunter ruled out. A risk path should only make verify run stronger checks. The existing `stopPaths` kinds keep their meaning: a new dependency still goes to Hunter, and `contract` stays empty unless a repo opts in.
4. **Does the Q18 sweep reach past the two rules Hunter named?** Recommended: yes. Remove the public-API, shared-type, and shared-utility check-in from every copy listed under Proposed outcome, and keep the dependency and destructive-git pauses. A copy left in `REVIEW.md` or `code-standards.md` would keep stopping work the two rewritten rules no longer stop, and `.prism/rules/core-principles.md` asks a removal to sweep every reference. A change the approved intent doesn't call for still goes to the person, because that is an intent change. B5's plan names each swept path, which `.prism/rules/followup-scope.md` requires before a canonical rule, skill body, or `REVIEW.md` changes.
