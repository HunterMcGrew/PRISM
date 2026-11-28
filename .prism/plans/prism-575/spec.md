---
title: Route post-intent questions to the architect; ask the person only for blocking intent changes
ticket: PRISM-575
stage: spec
status: draft
---

## Requirements

1. The Approve section of `.ai-skills/skills/prism-plan/shared.md` maps each `auto-approve.mjs` exit-1 condition, by the name the script prints before ` failed:`, to one action. `frontmatter`, `tasks`, `task count`, `files`, and `challenge` (a blocking last round included) are fixed by the planner, which reruns the script without asking the person. (AC-1)
2. `files failed: no git checkout above the plan folder to check paths in` is reported as `blocked`, not fixed and not asked. (AC-1)
3. `affected systems` goes through the workflow rule's Scope changes route. On `proceed` or `proceed with changes`, the plan stage dispatches `prism-spec` in a fresh context, with the verdict in the brief, to amend the Affected systems globs. It then reruns `auto-approve.mjs`. The planner never edits `spec.md` and never writes a waiver into `plan.md`. A `don't proceed` on work a task depends on stops for the person. (AC-2)
4. A `stop paths` failure on a change the approved intent calls for sends `prism-spec` back, in a fresh context, to add the exact-path line. A stop-path need the intent doesn't name goes to the person, and so does an `intent` failure. Each person ask happens once, after every pending edit lands, and `approve.mjs` runs only after a fresh chat approval. (AC-1, AC-4, AC-6)
5. The re-plan step in `prism-plan` handles a failed `auto-approve.mjs <folder> --check` with the same exit-1 mapping, instead of asking the person. (AC-1, AC-2)
6. In `prism-plan`'s Group and challenge section, the sentence about a major challenge finding narrows. The person is asked only when the architect's verdict finds the finding intent-level **and** finds that it blocks the build or changes a later part or PR. (AC-5)
7. `auto-approve.mjs` passes a listed file that is on a stop path when a line of the `## Affected systems` fence in `spec.md` equals that file's path after `path.posix.normalize`. The comparison is case-sensitive, and the fence line is compared as `affectedSystemsGlobs` already returns it, trimmed. It covers both stop-path kinds. (AC-3)
8. A stop-path file whose only fence match is a glob, or whose fence line differs from its path only in case, still fails with `stop paths failed`. (AC-3)
9. `scripts/ai-skills/hooks/plan/stop-paths.mjs`, `size.mjs`, the commit gate, and `auto-approve.d.mts` are unchanged. The exemption lives only in `auto-approve.mjs`, so matching there keeps ignoring case. The commit gate keeps requiring a task carrying `new dependency:` for a dependency change. (AC-3, regression surface)
10. `scripts/ai-skills/plan-auto-approve.test.ts` gains three cases. An exact-path case exits 0. A glob-only control exits 1, and so does a case-mismatch control, each with `stop paths failed`. (AC-3)
11. The `dependency-file` fixture lists `package.json` as an exact fence line, so it changes to cover it by a glob only, such as `*.json`. Its expected message, which ends `a dependency path (package.json)`, stays as it is. So does the test where the repo config replaces the default list. (AC-3)
12. `.ai-skills/skills/prism-spec/shared.md` makes three changes:
    - Its Affected systems bullet says to list a stop-path file as its exact path only when the approved intent calls for that change, such as a new dependency or a contract edit. A stop-path need the intent doesn't name goes in the report for the person.
    - The bullet's "forces a person to approve the plan" changes to the Scope changes route, and its sentence about a bracket being read as a character class is dropped.
    - An open question the intent leaves goes in the report with a recommended default, and the session dispatches `prism-architect` and folds the verdict back in, because the spec stage has no subagent tool. (AC-4)
13. `.prism/rules/workflow.md` Advancing and Scope changes, with the detail in `.ai-skills/skills/prism-implement/shared.md`, state three branches for a question raised after intent approval. The person is asked mid-run only when the architect finds it intent-level and either blocking the build or changing a later part or PR. A local intent-level question is built on the architect's default, listed in the PR body and the closing summary, and posted inline. A default that would change an acceptance criterion becomes a `proposed` AC adjustment and a decision item, and is never built silently. The AC-adjustment guard and the posting detail stay in `prism-implement` and `shipping-flow.md`, not workflow.md. (AC-5)
14. The dispatched mode of `.ai-skills/skills/prism-architect/shared.md` gives every dispatched question two answers, whether it is a scope idea or a challenge finding. Is it intent-level, and does it block the build or reach a later part or PR? (AC-5)
15. `.prism/references/shipping-flow.md` gains a step after steps 6 and 7 that posts each local intent-level veto point inline through `review/post.mjs`. Each is posted once, on the push that first carries its Decision entry, which is the same trigger step 4 uses. It is pinned to a changed line in a file the default touched. On any `post.mjs` exit 1, or with no such line, the PR-body listing carries it alone. (AC-5)
16. The Advancing stop list folds its scope-change clause into one clause: a question `prism-architect` finds intent-level that blocks the build or changes a later part or PR, or a `don't proceed` on work a task depends on. The Approval paragraph sends `plan.md` to the person only when exit 1 names a condition only the person clears. The resume table's plan-approval row's next-stage cell becomes "plan approval (`auto-approve.mjs`; exit 2 stops)". (AC-6)
17. The "When a review pauses" section of `REVIEW.md` keeps three person pauses: a dependency, a shared type or public API, and destructive git. Its "one of four things" sentence changes to match. A file outside the plan becomes a Scope changes item, which a dispatched review returns in its report for the session to route. `.ai-skills/skills/prism-review/shared.md` stops saying "four triggers". (AC-7)
18. `scripts/ai-skills/hooks/plan/approve.mjs` and `scripts/ai-skills/hooks/approve-guard.mjs` are unchanged, and workflow.md's Approval paragraph still opens with `intent.md` always needing the person's approval. (AC-8)
19. The Auto-approval and Stop paths sections of `.prism/architect/_toolkit/plan-chain-scripts.md`, and the JSDoc header of `auto-approve.mjs`, describe the exact-path exemption and its case-sensitive match. (AC-9)
20. The budgets hold, measured as the build measures them. workflow.md is at most 975 words, and the task that edits it proves this by running `countRuleWords` and asserting the number. The always-on set is at most 5,000. Every changed skill is at most 120 loaded lines by `measureSkillLoad`. (AC-9)
21. `docs/workflow.md` agrees with the new stops. Its "A few things add a touch" list no longer says these ask the person: every failed auto-approval (line 23), every intent-level change (line 24), and every outside-the-plan review (line 26). Its stage-5 line changes the same way. (regression surface)
22. `pnpm prism:build` regenerates every mirror of the changed sources, and `pnpm prism:check` exits 0. (AC-9, regression surface)

## Design

**Auto-approve exemption.** `autoApprove` reads the spec's fence once through `affectedSystemsGlobs` and passes the lines to `checkAffectedSystems` and `checkStopPaths`. Today only the first of those reads it. `checkStopPaths` skips a file when the fence lines include `path.posix.normalize(file)`, which is the same normalization `checkAffectedSystems` uses. Otherwise it calls `matchStopPath` as it does today.

A fence line holding a glob character can never equal a listed file, because `tasks.mjs` rejects glob characters in `files`. So equality is the whole test. An exact line also satisfies the Affected systems check, because `compileMatcher` reads a glob with no wildcard literally.

`matchStopPath` stays exported and unchanged, because the commit gate and `size.mjs` import it. A per-file exemption inside it would change what both of them stop on, and the intent requires that neither changes (`.prism/architect/_toolkit/hook-runtime.md`, Commit gate).

**Why exact and case-sensitive.** `matchStopPath` ignores case on purpose: macOS paths ignore it, and a `Package.json` claim must not slip past a stop list (`.prism/architect/_toolkit/plan-chain-scripts.md`, Stop paths). The exemption runs the other way, letting a file through, so it takes the narrowest match. A glob would let one spec line clear a whole tree. A case-insensitive match would let a fence line clear a differently cased file the person's approved intent never named. A directory claim stays closed too. `checkTaskFiles` fails a listed path that exists as a directory. For a path that doesn't exist yet, the commit gate's Stops check still requires a task listing the real dependency file.

**Exit-1 mapping in `prism-plan`.** The script already prints `auto-approve: <condition> failed: <detail>`, one line per failure, so the mapping keys on the printed name and the script's output doesn't change. Mechanical failures loop as fix and rerun inside the stage's round limits. The two judgment conditions are cleared by something other than the planner judging itself:

- **Affected systems** is cleared by a fresh-context `prism-spec` amendment, carrying the architect's verdict.
- **Stop paths** are cleared only by an exact fence line that the approved intent calls for.

A planner-written waiver lost because approval would become the planner's own self-assessment. `prism-spec` already revises an existing `spec.md` in place when the brief asks, so the amendment needs no new mode. The re-plan's `--check` run uses the same mapping, so a re-plan doesn't fall back to asking the person.

**Workflow prose.** The rule text stays in workflow.md, which every session loads. The per-stage detail goes in the skills and in `shipping-flow.md`, matching how Scope changes already defers to `prism-implement`. Measured at 3eae5c8a, workflow.md is 972 words, so its edits may net at most +3. The plan budgets them with two cuts:

- Advancing's separate stop clauses for a challenge finding and a scope change merge into the single clause in Requirement 16, which AC-5 needs anyway.
- The resume row's "then the person on exit 1, or a stop on exit 2" shrinks to "exit 2 stops".

**Inline post step.** Step 6 of `shipping-flow.md` runs only when no PR exists yet. A veto point recorded after the PR opens would be missed there, so the post gets its own step after steps 6 and 7. The trigger is the one step 4 uses: a Decision entry the push carries for the first time. That posts each veto point once and never again on later pushes.

`review/post.mjs` exits 1 on a never-reviewed path, and `.prism/plans/**` is one (`.prism/architect/_toolkit/review-runtime.md`, `review/ignore.mjs`). So a veto point is pinned to a changed line in a file the default touched, and any exit 1 falls back to the PR body. In PRISM's own tree the fallback will be common, because `reviewIgnore` covers the skills and `.prism/`. That is acceptable, because the PR body already lists every scope change.

Only step 1 of `shipping-flow.md` is cited from outside it, so renumbering the later steps breaks no reference. The steps cite each other by number inside the file, so the edit renumbers those too.

**Spec stage and open questions.** `prism-spec` runs with no subagent tool, so it can't dispatch `prism-architect` itself. It reports each open question with its recommended default. The session dispatches the architect and folds the verdicts into `spec.md`. This spec's own Decisions came about that way.

**Skill line budgets** (`measureSkillLoad` at 3eae5c8a, cap 120, empty allowlist):

| Skill | Loaded lines |
| --- | --- |
| `prism-spec` | 120 |
| `prism-plan` | 111 |
| `prism-architect` | 86 |
| `prism-implement` | 73 |
| `prism-review` | 52 |

`measureSkillLoad` counts physical lines, and it adds the full length of every file a skill body cites. So a rewrite in place costs nothing, a new line costs one, and a new path citation costs the whole cited file. `prism-spec` has no room: its Affected systems bullet and its open-question sentence are rewritten in place. `prism-plan` has about 4 lines of room after its Approve mapping. `prism-architect`'s dispatched-mode line is rewritten in place, as one physical line. None of these edits may cite a file the skill doesn't already cite.

**Always-on budget.** The always-on set is 4,702 of 5,000 words at 3eae5c8a. The build enforces the 5,000 ceiling (`scripts/ai-skills/rule-budget.ts`). No check enforces the 975-word cap on workflow.md, which is why Requirement 20 puts the measurement in a task proof.

**Sweep results.**

- `.prism/rules/implementation-task-detail.md` says `auto-approve.mjs` tests each file against Affected systems. It stays true and is unchanged.
- `.ai-skills/skills/prism-challenge/shared.md` says the script reads the round line. It stays true and is unchanged.
- The `prism-plan` description's "auto-approves or asks" stays true and is unchanged.
- ADR-0086 and ADR-0088 record past decisions and are not edited.
- The deprecated `prism-pr-review` is left alone.
- `AGENTS.md` and the `templates/install/REVIEW.md` copy regenerate from their sources.

## Affected systems

```text
scripts/ai-skills/hooks/plan/auto-approve.mjs
scripts/ai-skills/plan-auto-approve.test.ts
scripts/ai-skills/__fixtures__/auto-approve/**
.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
templates/install/.prism/rules/workflow.md
AGENTS.md
REVIEW.md
templates/install/REVIEW.md
.prism/references/shipping-flow.md
.claude/references/shipping-flow.md
.codex/references/shipping-flow.md
.cursor/references/shipping-flow.md
templates/install/.prism/references/shipping-flow.md
.ai-skills/skills/prism-plan/shared.md
.ai-skills/skills/prism-spec/shared.md
.ai-skills/skills/prism-implement/shared.md
.ai-skills/skills/prism-architect/shared.md
.ai-skills/skills/prism-review/shared.md
.claude/skills/prism-plan/SKILL.md
.claude/skills/prism-spec/SKILL.md
.claude/skills/prism-implement/SKILL.md
.claude/skills/prism-architect/SKILL.md
.claude/skills/prism-review/SKILL.md
.cursor/skills/prism-plan/SKILL.md
.cursor/skills/prism-spec/SKILL.md
.cursor/skills/prism-implement/SKILL.md
.cursor/skills/prism-architect/SKILL.md
.cursor/skills/prism-review/SKILL.md
.claude/agents/prism-spec.md
.claude/agents/prism-implement.md
.claude/agents/prism-architect.md
.claude/agents/prism-review.md
.codex/agents/prism-spec.toml
.codex/agents/prism-implement.toml
.codex/agents/prism-architect.toml
.codex/agents/prism-review.toml
docs/workflow.md
```

## Decisions

The workflow rule records scope changes in `spec.md`'s Decisions, and the PR body reads them there, so this standard spec keeps the section.

- **prism-architect answers two questions on every dispatched question.** Its dispatched mode answered only whether the build can go on, and the intent needs it to also say whether later parts or PRs depend on the question. prism-architect verdict: proceed with changes. Rewrite the dispatched-mode line in place so both answers cover scope ideas and challenge findings alike. Narrow `prism-plan`'s major-finding ask to match, and send its re-plan `--check` through the same exit-1 mapping (Requirements 5, 6, and 14).
  - → promoted to `.ai-skills/skills/prism-architect/shared.md` (the Dispatched bullet) and `.ai-skills/skills/prism-plan/shared.md` (the major-finding route)
- **The inline post is its own `shipping-flow.md` step.** `post.mjs` refuses plan paths, and only `REVIEW.md` tells the session to post. prism-architect verdict: proceed with changes. Use a new step after steps 6 and 7, posting once on the push that first carries the Decision, with the PR body as the fallback on any exit 1. Putting it in step 6 lost, because step 6 runs only before the PR exists (Requirement 15).
  - → promoted to `.prism/references/shipping-flow.md` (step 8, Post veto points inline)
- **The sweep covers the stale stop text and the fixture.** prism-architect verdict: proceed. The confirmed sites are `prism-review/shared.md` ("four triggers"), `REVIEW.md` ("one of four things"), the workflow.md resume row, and `docs/workflow.md`. They also include the `dependency-file` fixture moving to a glob with its message unchanged. The deprecated `prism-pr-review` stays as it is (Requirements 11, 16, 17, and 21).
  - → no promotion needed (the sweep's scope for this ticket; the swept text is the durable record)
- **The exemption is plain, trimmed, case-sensitive equality.** Splitting `matchStopPath`'s directory arm would change a function the commit gate imports. prism-architect verdict: proceed. `matchStopPath`, `size.mjs`, and `auto-approve.d.mts` stay unchanged, because the commit gate's exact file claim closes the directory and case gaps (Requirements 7 and 9).
  - → promoted to `.prism/architect/_toolkit/plan-chain-scripts.md` (Stop paths, the exemption paragraph)
- **prism-spec drops its bracket sentence.** It contradicts `compileMatcher`, and the bullet is rewritten at the line cap anyway. prism-architect verdict: proceed (Requirement 12).
  - → no promotion needed (an edit to one sentence; the corrected Affected systems bullet in `prism-spec` is the record)
- **The spec stage reports open questions, and the session asks the architect.** `prism-spec` has no subagent tool, so it can't get a verdict itself. The person ruled to fold this in, on 2026-11-28 (Requirement 12).
  - → promoted to `.ai-skills/skills/prism-spec/shared.md` (the paragraph on the intent as the source of requirements)
- **Watch item: the exemption's only source is `spec.md`, which no person signs off.** The backstops are `prism-spec`'s rule that the approved intent must call for the change, and the review's pause on a shared type or public API. Making `auto-approve.mjs` look for the path in `intent.md` was rejected as brittle, because intent prose names changes, not always paths. No change for now. prism-architect verdict: record it and revisit only if a stop path slips through.
  - → promoted to `.prism/architect/_toolkit/plan-chain-scripts.md` (Stop paths, the exemption paragraph's closing sentences)
- **OPEN — TBD, needs a follow-up in child 16.** Stages 8 and 10 of `docs/workflow.md` name `prism-self-review` and `prism-pr-review`, which no longer exist. That is outside this ticket's outcome. **Default path (used until resolved):** left as it is here, and listed in the PR body as an open item.
  - → no promotion needed (open item carried to child 16 of epic #499, listed in the PR #577 body; not a lasting decision)
