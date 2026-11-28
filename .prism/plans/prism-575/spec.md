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
5. `auto-approve.mjs` passes a listed file that is on a stop path when a line of the `## Affected systems` fence in `spec.md` equals that file's path after `path.posix.normalize`. The comparison is case-sensitive, and the fence line is compared as `affectedSystemsGlobs` already returns it, trimmed. It covers both stop-path kinds. (AC-3)
6. A stop-path file whose only fence match is a glob, or whose fence line differs from its path only in case, still fails with `stop paths failed`. (AC-3)
7. `scripts/ai-skills/hooks/plan/stop-paths.mjs`, the commit gate, and `size.mjs` are unchanged. The exemption lives only in `auto-approve.mjs`, so matching there keeps ignoring case, and the commit gate keeps requiring a task carrying `new dependency:` for a dependency change. (AC-3, regression surface)
8. `scripts/ai-skills/plan-auto-approve.test.ts` gains three cases. An exact-path case exits 0. A glob-only control exits 1, and so does a case-mismatch control, each with `stop paths failed`. The existing `dependency-file` fixture lists `package.json` as an exact fence line, so it changes to cover `package.json` by a glob only, and keeps asserting the failure. (AC-3)
9. The Affected systems bullet of `.ai-skills/skills/prism-spec/shared.md` says to list a stop-path file as its exact path only when the approved intent calls for that change, such as a new dependency or a contract edit. A stop-path need the intent doesn't name goes in the report for the person. The bullet's sentence saying a file outside every glob "forces a person to approve the plan" changes to the Scope changes route. (AC-4)
10. `.prism/rules/workflow.md` Advancing and Scope changes, with the detail in `.ai-skills/skills/prism-implement/shared.md`, state three branches for a question raised after intent approval. The person is asked mid-run only when the architect finds it intent-level and either blocking the build or changing a later part or PR. A local intent-level question is built on the architect's default, listed in the PR body and the closing summary, and posted inline. A default that would change an acceptance criterion becomes a `proposed` AC adjustment and a decision item, and is never built silently. (AC-5)
11. The dispatched mode of `.ai-skills/skills/prism-architect/shared.md` also answers whether a later part or PR depends on the question. (AC-5)
12. The PR stage posts each local intent-level veto point inline through `review/post.mjs`, beside the PR-body listing that `.prism/references/shipping-flow.md` step 6 already requires. (AC-5)
13. The Advancing stop list carries a `prism-architect` `don't proceed` verdict on work a task depends on, folded into its existing scope-change clause. The Approval paragraph sends `plan.md` to the person only when exit 1 names a condition only the person clears. The resume table's plan-approval row stops saying "the person on exit 1". (AC-6)
14. The "When a review pauses" section of `REVIEW.md` keeps three person pauses: a dependency, a shared type or public API, and destructive git. A file outside the plan becomes a Scope changes item, which a dispatched review returns in its report for the session to route. `.ai-skills/skills/prism-review/shared.md` stops saying "four triggers". (AC-7)
15. `scripts/ai-skills/hooks/plan/approve.mjs` and `scripts/ai-skills/hooks/approve-guard.mjs` are unchanged, and workflow.md's Approval paragraph still opens with `intent.md` always needing the person's approval. (AC-8)
16. The Auto-approval and Stop paths sections of `.prism/architect/_toolkit/plan-chain-scripts.md`, and the JSDoc header of `auto-approve.mjs`, describe the exact-path exemption and its case-sensitive match. (AC-9)
17. The budgets hold, measured as the build measures them. workflow.md is at most 975 words by `countRuleWords`, the always-on set is at most 5,000, and every changed skill is at most 120 loaded lines by `measureSkillLoad`. (AC-9)
18. `docs/workflow.md` agrees with the new stops: its "A few things add a touch" list and its stage-5 line no longer say every failed auto-approval, every intent-level change, and every outside-the-plan review asks the person. (regression surface)
19. `pnpm prism:build` regenerates every mirror of the changed sources, and `pnpm prism:check` exits 0. (AC-9, regression surface)

## Design

**Auto-approve exemption.** `autoApprove` reads the spec's fence once through `affectedSystemsGlobs` and passes the lines to `checkAffectedSystems` and `checkStopPaths`. Today only the first of those reads it. `checkStopPaths` skips a file when the fence lines include `path.posix.normalize(file)`, which is the same normalization `checkAffectedSystems` uses. Otherwise it calls `matchStopPath` as it does today.

A fence line holding a glob character can never equal a listed file, because `tasks.mjs` rejects glob characters in `files`. So equality is the whole test. An exact line also satisfies the Affected systems check, because `compileMatcher` reads a glob with no wildcard literally.

`matchStopPath` stays exported and unchanged, because the commit gate and `size.mjs` import it. A per-file exemption inside it would change what both of them stop on, and the intent requires that neither changes (`.prism/architect/_toolkit/hook-runtime.md`, Commit gate). The `.d.mts` sidecar is unchanged, because no export changes.

**Why exact and case-sensitive.** `matchStopPath` ignores case on purpose: macOS paths ignore it, and a `Package.json` claim must not slip past a stop list (`.prism/architect/_toolkit/plan-chain-scripts.md`, Stop paths). The exemption runs the other way, letting a file through, so it takes the narrowest match. A glob would let one spec line clear a whole tree. A case-insensitive match would let a fence line clear a differently cased file that the person's approved intent never named. A directory claim stays closed too. `checkTaskFiles` fails a listed path that exists as a directory. For a path that doesn't exist yet, the commit gate's Stops check still requires a task that lists the real dependency file.

**Exit-1 mapping in `prism-plan`.** The script already prints `auto-approve: <condition> failed: <detail>`, one line per failure, so the mapping keys on the printed name and the script's output format doesn't change. Mechanical failures loop as fix and rerun inside the stage's round limits. The two judgment conditions are cleared by something other than the planner judging itself:

- **Affected systems** is cleared by a fresh-context `prism-spec` amendment, carrying the architect's verdict.
- **Stop paths** are cleared only by an exact fence line that the approved intent calls for.

This is the approach the intent chose. A planner-written waiver lost because approval would become the planner's own self-assessment. `prism-spec` already revises an existing `spec.md` in place when the brief asks, so the amendment needs no new mode.

**Workflow prose.** The rule text stays in workflow.md, which every session loads. The per-stage detail goes in the skills, matching how Scope changes already defers to `prism-implement`. The run's session is the one that reads verdicts and routes them, so the three branches in Requirement 10 must be legible in workflow.md itself. The AC-adjustment guard and the inline post can sit in `prism-implement` and `shipping-flow.md`.

Measured at 3eae5c8a, workflow.md is 972 words, so the rewrites may net at most +3. Narrowing the Approval clause, and folding `don't proceed` plus the intent-level reach into the existing scope-change clause, adds words. The plan has to offset them in the same paragraphs, for example by merging the Scope changes veto sentence with the Advancing stop clause it repeats.

**Inline post target.** `review/post.mjs` exits 1 on a never-reviewed path, and `.prism/plans/**` is one (`.prism/architect/_toolkit/review-runtime.md`, `review/ignore.mjs`). So a veto point can't be pinned to its Decision entry. It is pinned to a changed line in a file the default touched. When there is no such line, or `post.mjs` exits 1, the PR-body entry carries it alone, the way `REVIEW.md` already handles a 422.

**Skill line budgets** (`measureSkillLoad` at 3eae5c8a, cap 120, empty allowlist):

| Skill | Loaded lines |
| --- | --- |
| `prism-spec` | 120 |
| `prism-plan` | 111 |
| `prism-architect` | 86 |
| `prism-implement` | 73 |
| `prism-review` | 52 |

`prism-spec` has no line to spare, so Requirement 9 rewrites its existing Affected systems bullet in place. The bullet's last sentence says a glob reads `[` as a character class. That contradicts `compileMatcher` (`.prism/architect/_toolkit/plan-chain-scripts.md`, Globs) and is the likeliest words to cut.

**Always-on budget.** The always-on set is 4,702 of 5,000 words at 3eae5c8a. The build enforces the 5,000 ceiling (`scripts/ai-skills/rule-budget.ts`). No check enforces the 975-word cap on workflow.md, so a task proof measures it with `countRuleWords`.

**Sweep results.**

- `.prism/rules/implementation-task-detail.md` says `auto-approve.mjs` tests each file against Affected systems. It stays true and is unchanged.
- `.ai-skills/skills/prism-challenge/shared.md` says the script reads the round line. It stays true and is unchanged.
- `AGENTS.md` regenerates from workflow.md.
- The `prism-plan` description's "auto-approves or asks" stays true and is unchanged.
- ADR-0086 and ADR-0088 record past decisions and are not edited.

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

The workflow rule records scope changes in `spec.md`'s Decisions, and the PR body reads them there, so this standard spec keeps the section. Each entry below follows from the approved outcome. Each still waits on a `prism-architect` fit verdict, because this spec run had no way to dispatch one.

- **OPEN — TBD, needs prism-architect input.** Whether `prism-architect/shared.md` should gain the "does a later part or PR depend on it" answer. The intent requires the verdict to say it, and the dispatched mode today answers only whether the build can go on. **Default path (used until resolved):** add the clause (Requirement 11).
- **OPEN — TBD, needs prism-architect input.** Whether `shipping-flow.md` step 6 carries the inline post. `post.mjs` refuses plan paths, and no other file tells the session to post. **Default path (used until resolved):** post on a changed line the default touched, and fall back to the PR body alone (Requirement 12, and the Design section's inline post target).
- **OPEN — TBD, needs prism-architect input.** Whether the sweep extends to `prism-review/shared.md`, `docs/workflow.md`, the resume row, and the fixture. "Four triggers" becomes false once `REVIEW.md` keeps three. `docs/workflow.md` lists the old stops. The `dependency-file` fixture would start passing. **Default path (used until resolved):** fix all four (Requirements 8, 13, 14, 18).
- **OPEN — TBD, needs prism-architect input.** Whether the exemption should exempt only a direct glob match, not the directory-holds arm of `matchStopPath`. Splitting the arms would change an export the commit gate imports. **Default path (used until resolved):** plain equality with no arm split, because `checkTaskFiles` and the commit gate already close the directory case (Requirement 5).
- **OPEN — TBD, needs prism-architect input.** Whether to drop the false bracket sentence from `prism-spec`'s Affected systems bullet. The bullet is rewritten anyway, and the line budget is at its cap. **Default path (used until resolved):** drop it (Requirement 9).
