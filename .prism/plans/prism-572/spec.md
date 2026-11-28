---
title: Always-on budget
ticket: https://github.com/HunterMcGrew/PRISM/issues/572
stage: spec
status: draft
epic: prism-499
child: 15
---

Child 15 of the Kitchen Line epic (#499). The design source is `.prism/plans/prism-499/spec.md`: row 15 of its second Children table and the "Always-on budget" part of its "Third amendment, 2026-11-26" section. The epic's approved `intent.md` covers this child through its third amendment. Row 16 owns the changelog and the docs sweep, and this child leaves both alone.

Every number below was measured on `main` at `23393b10`, with children 10 to 14 merged. Words are counted after the frontmatter and split on whitespace, the way the epic spec defines the budget.

## Requirements

1. `pnpm prism:build` and `pnpm prism:check` count the words in every canonical rule that declares `load: always` and print the total beside the existing `AGENTS.md` size line. They exit 1 when the total is over 5,000, and the failure names each rule's count so the cut is easy to aim.
2. A rule that declares `load: paths` or `load: skill` adds nothing to the count, and neither does any rule's frontmatter.
3. A new `rule-budget.test.ts` shows the check failing on a fixture set over the ceiling, passing on one at the ceiling, and passing on the repo's shipped rules.
4. The shipped always-on set totals at most 5,000 words. The plan targets about 4,600, so one new rule fits without a cut.
5. The five rules named under "Tiering" move to `load: paths` with a `paths:` list. No rule moves to `load: skill`.
6. Every rule that stays `load: always` is cut to its policy: the rule, a one-line reason, and how it applies. The per-rule targets under "Cuts" are where the plan starts, and the plan records the measured result.
7. `workflow.md` keeps the sizes, the limits, a short statement of approval, advancing, and scope changes, the build report, and the resume table. The commit-subject paragraph leaves it, because `git-conventions.md` already holds those subjects. Text removed from it either already lives in the stage skill that acts on it, moves into that skill, or is cut.
8. The resume table covers a stack's earlier part: on a plan that cuts the work into parts, a session on part 1's branch whose PR is open does not build part 2, and the rows from the task row to the PR row read the current part's own work (design under "Resume: a stack's earlier part").
9. Every string another file pins stays, as listed under "What other files pin". `pnpm prism:test` passes unedited for those pins.
10. A search of the tree for each removed or moved heading and phrase finds no reference that now points nowhere. The curated seed twins `templates/install/.prism/rules/branch-plan.md` and `templates/install/.prism/rules/skill-routing.md` are edited by hand to match their canonical files.
11. No skill passes the 120-line loaded cap, and `OVER_CAP_ALLOWLIST` in `scripts/ai-skills/skill-loaded-lines.test.ts` stays empty.
12. `AGENTS.md` is rebuilt. The lead-section test passes with `AGENTS_MD_LEAD_RULES` unchanged, and `pnpm prism:check` reports no drift in `AGENTS.md` or `.codex/config.toml`.
13. `.prism/architect/guides/writing-a-rule.md` states the ceiling, that the build enforces it for PRISM's own rules, and which tier to pick before adding to the always-on set.

## Design

### Measured baseline

The `load: always` rules total 20,583 words and 130,017 bytes. The generated `AGENTS.md` is 136,161 bytes, and its lead sections end at byte 32,167 of the 32,768 Codex reads by default. The block sits between 3,020 bytes of preamble and 2,013 bytes of tail.

| Rule | Words now | Tier now |
| --- | --- | --- |
| `branch-plan.md` | 4,641 | always |
| `writing-voice.md` | 2,840 | always |
| `workflow.md` | 1,533 | always |
| `followup-scope.md` | 1,422 | always |
| `git-conventions.md` | 1,352 | always |
| `code-comments.md` | 1,340 | always |
| `code-standards.md` | 1,289 | always |
| `skill-routing.md` | 1,085 | always |
| `response-shape.md` | 1,031 | always |
| `session-orientation.md` | 951 | always |
| `context-reuse.md` | 623 | always |
| `lazy-artifacts.md` | 531 | always |
| ten behavioral norms | 1,945 | always |

The ten norms are `plan-before-building.md`, `subagent-strategy.md`, `self-improvement-loop.md`, `verification-before-done.md`, `demand-elegance.md`, `autonomous-bug-fixing.md`, `core-principles.md`, `bash-output-minimization.md`, `cross-agent-handoff-accountability.md`, and `pre-compaction-checkpoint.md`, at 147 to 266 words each. The rules already off the always-on set are the path-scoped `accessibility.md`, `implementation-task-detail.md`, `acceptance-criteria.md`, `verification-commands.md`, `skill-authoring.md`, `architect-doc-verification.md`, and `design-governance.md`, and the skill-scoped `pr-description.md` and `worktree-git.md`.

The loaded-line cap leaves little room. Measured loads are `prism-spec` 120, `prism-forge-skill` 119, `prism-intent` 118, `prism-retro` 117, `prism-docs` 117, `prism-start-ticket` 116, `prism-plan` 109, `prism-design` 108, `prism-debug` 107, and `prism-implement` 72. The rest sit at 94 or below.

### Tiering

A `load: skill` rule is charged in full to every skill that cites it, so it only suits a rule few skills cite and those skills have room for. None of the large rules qualifies: `branch-plan.md` is 462 lines and cited eight times from skill bodies and references, and `git-conventions.md` is 145 lines cited by `prism-implement` and `prism-start-ticket`. `followup-scope.md` is 83 lines against 3 and 4 lines of headroom in `prism-retro` and `prism-start-ticket`. The path tier is not charged to any skill.

Five rules move to `load: paths`, because each applies when a session touches a kind of file and not on every turn:

- **`branch-plan.md`**, on `.prism/plans/**`. Cut to about 1,800 words, keeping the Plan Lookup section, the Decisions do-not-undo contract, the folder-plan close, and the flat-plan template for legacy plans.
- **`writing-voice.md`**, on markdown and the skill, rule, template, and docs trees. Cut to about 900 words. The section "Keep it short enough to be read" keeps its exact heading, because a hook names it.
- **`code-comments.md`** and **`code-standards.md`**, on common source-file globs written the way `accessibility.md` writes its list. Cut to about 700 and 650 words.
- **`lazy-artifacts.md`**, on `.prism/**` and `templates/install/**`. Cut to about 250 words.

Moving them takes 10,641 words off the always-on set. Two costs follow, and both are recorded under Decisions. Codex has no rules directory it loads on its own, so these five stop reaching a Codex session unless a skill cites them. And `spec-scope-lint.ts` keys on `load: always`, so edits to these five no longer need a named place in the ticket's plan.

### Cuts

The rules that stay always-on take the rest of the cut. Targets are the plan's starting point:

| Rule | Now | Target | What stays |
| --- | --- | --- | --- |
| `workflow.md` | 1,533 | 950 | Sizes, limits, one short paragraph each on approval, advancing, and scope changes, the build report and its three routes, the resume table |
| `skill-routing.md` | 1,085 | 750 | The routing table, the named-invocation personas, how to route, who ships |
| `git-conventions.md` | 1,352 | 600 | Subject forms, folder-plan subjects, body and HEREDOC form, branch naming, who merges, force push |
| `followup-scope.md` | 1,422 | 350 | The three-row vehicle table, the scope-fit gate, a pointer to the lint that holds the spec-content trip-wire |
| `response-shape.md` | 1,031 | 380 | Verdict first, the bolded lead, self-contained references, one closing action, narration cadence |
| `session-orientation.md` | 951 | 350 | The two batteries, battery persistence, re-anchors |
| `context-reuse.md` | 623 | 200 | Read once and refer back, and the architect-routing section the doctor message names |
| ten behavioral norms | 1,945 | 1,000 | About 100 words each: the rule, the reason, how it applies |

The targets sum to 4,580. That is 420 words under the ceiling, and the ceiling is the number the build enforces. The plan cuts in this order and measures after each rule: incident narratives and examples first, then the Why paragraphs down to one sentence, then duplicated lists. A reason that explains a rule stays, per `writing-voice.md`, and a story about how the rule was found goes to the ADR or the lesson that already holds it, or is cut.

### workflow.md

The epic row asks for sizes and the resume table. Three skills cite the build report by name from "the workflow rule", and moving its format block into `prism-implement` costs that skill about 12 lines for text three stages share, so the report stays here at about 150 words. Approval and scope-change text already lives in `prism-plan` (the ask-once rule, the confirm round, the architect-first verdict, the re-plan), `prism-intent`, and `prism-design`. What no skill holds is the scope-change rule for later stages. It stays in `workflow.md` as one short paragraph because no single stage owns it, and the detail the paragraph drops goes to `prism-implement`, which has 48 lines of headroom.

The Approval paragraph keeps its heading and one sentence of the chat-approval mechanics, because ADR-0086 cites "the Approval paragraph" and Cursor has no hook to teach the rest. A short line is added that logic a plan's Decisions explain is read before it is removed, which `branch-plan.md` carries today and loses on moving to the path tier.

### Resume: a stack's earlier part

`workflow.md` says a standard ticket may ship as a stack, and `REVIEW.md` says every PR in a stack shares one plan folder, with each non-final PR's review line carrying `(part <k> of <m>)` and never final. The stacks PRISM has shipped merge in order: part 2's branch is cut from `origin/<defaultBranch>` after part 1 squash-merges, and part 2 opens with a plan-only commit such as `T1-T14: Record part 1 as shipped`, because a squash leaves part 1's task commits unreadable to `tasks.mjs` (`plan-chain-scripts.md`, "Tasks and subjects"). The resume table knows none of this. With part 1's PR open and part 2's tasks uncommitted, the row `standard, a task with no commit naming it` sends a fresh session to build part 2 into part 1's branch. After part 1 reviews `(part 1 of 2): clean`, the row `no final review line` still matches, because a part line is never a final verdict, and the session reviews part 1 again.

The design adds no script and no row:

- **The cut is recorded.** The plan stage writes one line per part above the first task, beside the parallel groups: `Part <k> of <m>: <task IDs>`. A plan with no such line is one part, and every row reads as it does today. `prism-plan` and `.prism/templates/plan.md` each gain one line for it.
- **The current part** is the lowest part with a task no commit names, once every earlier part has merged. While an earlier part's PR is open and unmerged, no later task is current, so the session ends its run at that PR and says the next part waits for the merge. The merge is a person's act, per `git-conventions.md`.
- **The rows from the task row to the PR row read the current part's own work:** its tasks, its `## Verification`, its review line, and its PR. A `(part <k> of <m>)` review line that reads `clean` or is round 2 is final for part k, so the review row does not fire again on it. A `## Verification` written at an earlier part's head counts as empty for the next part.
- **One new sentence above the table** says the rows read the current part on a stacked plan. The existing rows give the right order once they are scoped.

Three things are not checked here, and the plan stage checks them first: that `tasks.mjs` and `bundles.mjs` ignore the new `Part` lines the way they ignore the group lines, that `review/record.mjs` takes `<k>` and `<m>` from its report, and that the review row's wording matches what `review/lines.mjs` reads as final. GitHub's own stacked-PR feature is not used here and not assessed: the convention above cuts each part from the default branch.

### The check

A new `scripts/ai-skills/rule-budget.ts` exports the ceiling, a word counter that drops the frontmatter, and a function that returns each `load: always` rule's count and the total. It reads the load tier through `parseRuleLoad` in `rule-load.ts`, so a rule with no valid `load:` fails the same way it does in the build today.

`build.ts` calls it in `main()` right after `validateCanonicalRuleLoadDeclarations`, on the canonical rules directory, in build mode and check mode alike, because a word count is not drift. It prints the total in the line that already reports `AGENTS.md` bytes and the always-on bytes. `prism update` does not call it, so a consumer's own rules are never counted.

The check lands in the same child that gets the set under the ceiling, as the epic order says. A single PR holds both, or in a stack the cuts go first and the check goes last, so no merged state fails its own build.

### What other files pin

These stay, because a test or a hook reads them:

- In `workflow.md`: the text `verify → review → PR → retro`, and the row `| small or standard, no PR |` directly after a row that names `prism-review`, pinned by `one-review.test.ts`.
- In `skill-routing.md`: the `**Eric**` and `**Briar**` rows naming `prism-review`, and the `/review` override line, pinned by the same test.
- In `writing-voice.md`: the heading "Keep it short enough to be read", named by `hooks/architect-route.mjs`.
- In `context-reuse.md`: the architect-routing section, named by the message in `doctor.ts`, and by `docs/ai-skills/compatibility.md`.
- In `branch-plan.md`: the "Plan Lookup" heading, cited by `hooks/compact-handoff.mjs`, `hooks/plan/lookup.mjs`, `lib/resolve-live-plan.ts`, and a test.
- In `git-conventions.md` and `followup-scope.md`: no review label name, per `one-review.test.ts`.

The removal sweep covers the citations of the workflow rule's removed text. The ones found are the skill bodies `prism-design`, `prism-docs`, `prism-implement`, `prism-intent`, `prism-plan`, and `prism-review`, two lines of `REVIEW.md`, and `ticket-workflows.md`, which cites sizes that stay. The sweep also covers any citation of a branch-plan section the cut drops.

### Generated outputs and Codex

`pnpm prism:build` rewrites the platform rule copies, the Cursor `.mdc` frontmatter (a path-tier rule gets `globs:` there), the seed mirror for the non-curated rules, and the `AGENTS.md` block. At the targets, `AGENTS.md` lands near 35 KB, so it still passes 32 KiB and Codex still needs `project_doc_max_bytes`. The lead sections end near 20 KB, well inside the default window, so `agents-md-budget.test.ts` passes without edits.

`syncCodexProjectDocLimit` keeps a larger existing value and never lowers one. For a 35 KB file it computes 131,072, and the repo's 262,144 is larger, so the build leaves `.codex/config.toml` alone.

### Delivery

The change spans rules, skills, two curated seed twins, a script, a test, and regenerated copies, well over ten files, so the plan stage counts them and, past ten, cuts a two-PR stack. Part 1 holds the tier moves, the cuts, the skill and `REVIEW.md` repointing, the resume-table sentence and the `Part` line, and the regenerated copies. Part 2 holds `rule-budget.ts`, its test, the `build.ts` call, and the guide paragraph, and it can only merge after part 1 because the check fails on the old set. Part 2's branch is cut from the default branch after part 1 merges, and its first task records part 1 as shipped. This ticket is itself the first one the new resume rows serve.

## Affected systems

```text
.prism/rules/**
.prism/templates/plan.md
.prism/architect/guides/writing-a-rule.md
.prism/plans/prism-572/**
.ai-skills/skills/prism-plan/**
.ai-skills/skills/prism-implement/**
.ai-skills/skills/prism-docs/**
.ai-skills/skills/prism-design/**
.ai-skills/skills/prism-intent/**
.ai-skills/skills/prism-review/**
REVIEW.md
scripts/ai-skills/rule-budget.ts
scripts/ai-skills/rule-budget.test.ts
scripts/ai-skills/build.ts
scripts/ai-skills/one-review.test.ts
templates/install/**
AGENTS.md
CLAUDE.md
.claude/**
.codex/**
.cursor/**
```

`templates/install/**` holds the seed copies the build mirrors from the rules, the template, the reference, the guide, and `REVIEW.md`, plus the two curated rule twins edited by hand. `AGENTS.md`, `CLAUDE.md`, and the three host directories are regenerated by the same build.

## Decisions

- **Rules leave the always-on set by path tier, never by skill tier.** A `load: skill` rule is charged in full to each citing skill, and the measured headroom is 0 to 4 lines in six skills. Considered: `load: skill` for `followup-scope.md` and `git-conventions.md`. Rejected, because `prism-retro`, `prism-start-ticket`, and `prism-implement` would pass 120 lines. Cutting first and tiering second keeps the cap test as it is, with an empty allowlist.
- **Five rules move to the path tier, and Codex stops loading them on its own.** Codex reads only `AGENTS.md`, and its copies of path-tier rules sit in a directory it does not load. Skills still cite them by path. Considered: keeping `writing-voice.md` always-on at 900 words, which puts the set near 5,500 and over the ceiling. Rejected for that reason alone. If Codex sessions need the voice rule in view, a 150-word always-on summary is the cheap fix, and 420 words of headroom pays for it.
- **Moving a rule to the path tier takes it out of the spec-scope trip-wire.** `spec-scope-lint.ts` fires on `load: always` content, so the five rules no longer need a named place in a ticket's plan before they change. The trip-wire exists to keep a one-line process edit from riding an unrelated ticket. Accepted, because the alternative is keeping all five always-on.
- **`workflow.md` keeps the build report and a one-paragraph scope-change rule.** The epic row cuts the file to the sizes and the resume table. The report is cited by three skills and the scope rule has no stage owner, and moving either costs lines in skills with 0 to 4 lines of headroom. The file still drops from 1,533 to about 950 words.
- **The always-on target is about 4,600 words, above the epic's 4,000.** The measured set is 20,583, and the epic gave 5,000 as the enforced ceiling. Whether 4,000 is reachable without cutting policy is not known until the cuts are measured, so the plan reports the result and stops at the first number that keeps every rule's reason.
- **The stack gap takes no new row.** Scoping the existing rows to the current part is one sentence, where a new row for each stage would repeat the table. Considered: a script that reads the cut and prints the current part. Rejected, because the table is read by a person or model with no script run, and the epic adds no resume script.
- **`.codex/config.toml` keeps 262,144.** The sync never lowers a larger value, since a team may have raised it for nested files. Lowering it by hand saves nothing, because Codex reads only what the file holds.
- **No ADR for the budget.** The epic spec's Decisions hold the ceiling and its reason. The plan stage applies `.prism/references/triple-gated-adr-criterion.md` and records the result before it confirms there is nothing to write.
- **The stack rule follows the parts PRISM already ships, which merge in order.** Part 2 is cut from the default branch after part 1 squash-merges, as the stacks of PRISM-553 and PRISM-568 were. Considered: parts built on each other's branches with each PR opened against the one below, which GitHub's stacked-PR feature supports. Rejected for this ticket, because `size.mjs` already reads a branch stacked on another feature branch as standard, `tasks.mjs` needs a first-parent range to count one right, and nothing here has verified the feature. A session on part 1 after its PR opens stops and waits for the merge.
- **OPEN — TBD, needs Hunter input.** Whether Codex sessions should keep a short always-on voice summary once `writing-voice.md` leaves the set. **Default path (used until resolved):** none, and the five rules reach Codex through skill citations only.
- **OPEN — TBD, needs Hunter input.** Whether the set can reach the epic's 4,000 without cutting policy. **Default path (used until resolved):** the 5,000 ceiling stands and the plan records the measured number.
