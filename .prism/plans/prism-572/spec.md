---
title: Always-on budget
ticket: https://github.com/HunterMcGrew/PRISM/issues/572
stage: spec
status: draft
epic: prism-499
child: 15
---

Child 15 of the Kitchen Line epic (#499). The design source is `.prism/plans/prism-499/spec.md`: row 15 of its second Children table and the "Always-on budget" part of its "Third amendment, 2026-11-26" section. The epic's approved `intent.md` covers this child through its third amendment. Row 16 owns the changelog and the docs sweep, and this child leaves both alone.

Every number below was measured on `main` at `23393b10`, with children 10 to 14 merged, unless it is called a target or an estimate. Words are counted after the frontmatter and split on whitespace, the way the epic spec defines the budget.

## Requirements

1. `pnpm prism:build` and `pnpm prism:check` count the words in every canonical rule that declares `load: always` and print the total beside the existing `AGENTS.md` size line. They exit 1 when the total is over 5,000, and the failure names each rule's count so the cut is easy to aim.
2. A rule that declares `load: paths` or `load: skill` adds nothing to the count, and neither does any rule's frontmatter.
3. A new `rule-budget.test.ts` shows the check failing on a fixture set over the ceiling, passing on one at the ceiling, and passing on the repo's shipped rules.
4. The shipped always-on set totals at most 5,000 words. The plan's target is about 4,790, which leaves about 210 words of headroom, and the plan records the measured total. Headroom does not cover a second new rule.
5. Five rules move to `load: paths` with a `paths:` list, as named under "Tiering". No rule moves to `load: skill`.
6. A new always-on rule of about 150 words summarizes the writing voice: answer first, explain the why, plain words over metaphor, onboarding voice and not mandate voice, no session-context leakage, and count rules and not numbers. Its last line points at the full `writing-voice.md`.
7. About 60 words of `code-standards.md` stay always-on, folded into `core-principles.md`: stop and explain before changing a public API, a shared type, or a shared utility, or adding a dependency; propose a large architectural change and do not execute it; and the gist of removal and rename completeness, which applies to docs, rules, and templates as well as code.
8. Every other rule that stays `load: always` is cut to its policy: the rule, a one-line reason, and how it applies. The per-rule targets under "Cuts" are where the plan starts, and the plan records the measured result.
9. `workflow.md` keeps the sizes, the limits, a short statement of approval, advancing, and scope changes, the build report, and the resume table. The commit-subject paragraph leaves it, because `git-conventions.md` already holds those subjects. Text removed from it either already lives in the stage skill that acts on it, moves into that skill, or is cut.
10. On a plan that cuts its work into parts, `bundles.mjs` offers only the current part's open tasks. The current part is the lowest part whose PR has not merged. While that part has no open task and a later part has one, `bundles.mjs` prints no groups and says part `<k+1>` waits for part `<k>` to merge.
11. A part counts as merged when `origin/<defaultBranch>` holds a commit whose subject names the plan folder's ticket and ends `(part <k> of <m>)`. A merged part's tasks count as done. `shipping-flow.md` says a stacked PR's title ends that way, and `REVIEW.md` says a review line with `(part <k> of <m>)` is final for its part and never for the ticket.
12. The resume table reads the current part on a stacked plan, as one sentence above the table. Its retro row applies only when the current part is the last, or the plan has no Part line.
13. Every string another file pins stays, as listed under "What other files pin". `pnpm prism:test` passes unedited for those pins.
14. A search of the tree for each removed or moved heading and phrase finds no reference that now points nowhere. The curated seed twins `templates/install/.prism/rules/branch-plan.md` and `templates/install/.prism/rules/skill-routing.md` are edited by hand to match their canonical files.
15. No skill passes the 120-line loaded cap, and `OVER_CAP_ALLOWLIST` in `scripts/ai-skills/skill-loaded-lines.test.ts` stays empty.
16. `AGENTS.md` is rebuilt. The lead-section test passes with `AGENTS_MD_LEAD_RULES` unchanged, and `pnpm prism:check` reports no drift in `AGENTS.md` or `.codex/config.toml`.
17. `spec-scope-lint.ts` treats every canonical `.prism/rules/*.md` as always-on spec content, whatever its load tier, so moving a rule to the path tier does not drop it from the trip-wire. A test covers a `load: paths` rule.
18. `.prism/architect/guides/writing-a-rule.md` states the ceiling, that the build enforces it for PRISM's own rules, which tier to pick before adding to the always-on set, and why the budget moves rules by path tier and not skill tier.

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
- **`code-comments.md`** and **`code-standards.md`**, on source files, with one `paths:` line per extension the way `accessibility.md` writes its list. The list is broader than accessibility's: `ts`, `tsx`, `js`, `jsx`, `mjs`, `cjs`, `vue`, `svelte`, `php`, `py`, `rb`, `go`, `rs`, `java`, `kt`, `cs`, `swift`, and `sh`. Cut to about 700 and 650 words.
- **`lazy-artifacts.md`**, on `.prism/**` and `templates/install/**`. Cut to about 250 words.

Moving them takes 10,641 words off the always-on set. Three costs follow, and each has an answer:

- **Commits, PR bodies, and tickets are not file paths.** A path-tier `writing-voice.md` never loads while a session writes a commit message, a PR body (written to a temp file under `pr-description.md`), or a ticket. The new always-on voice summary covers those, and for Codex too, because it reaches `AGENTS.md`. A citation in `shipping-flow.md` or `pr-description.md` would miss commits from other personas, tickets, and Codex.
- **Codex loads only `AGENTS.md`.** The five path-tier rules stop reaching a Codex session unless a skill cites them. The voice summary and the folded `core-principles.md` text are the always-on remainder.
- **The spec-scope trip-wire keyed on `load: always`.** Requirement 17 re-keys it, so the five rules stay in it.

### Cuts

The rules that stay always-on take the rest of the cut. Targets are the plan's starting point:

| Rule | Now | Target | What stays |
| --- | --- | --- | --- |
| `workflow.md` | 1,533 | 950 | Sizes, limits, one short paragraph each on approval, advancing, and scope changes, the build report and its three routes, the resume table and its stack sentence |
| `skill-routing.md` | 1,085 | 750 | The routing table, the named-invocation personas, how to route, who ships |
| `git-conventions.md` | 1,352 | 600 | Subject forms, folder-plan subjects, body and HEREDOC form, branch naming, who merges, force push |
| `followup-scope.md` | 1,422 | 350 | The three-row vehicle table, the scope-fit gate, a pointer to the lint that holds the spec-content trip-wire |
| `response-shape.md` | 1,031 | 380 | Verdict first, the bolded lead, self-contained references, one closing action, narration cadence |
| `session-orientation.md` | 951 | 350 | The two batteries, battery persistence, re-anchors |
| `context-reuse.md` | 623 | 200 | Read once and refer back, and the architect-routing section the doctor message names |
| ten behavioral norms | 1,945 | 1,060 | About 100 words each, with `core-principles.md` carrying about 60 more for the folded code-standards text |
| new voice summary | 0 | 150 | The six voice points and a last line pointing at `writing-voice.md` |

The targets sum to 4,790. That is 210 words under the ceiling, and the ceiling is the number the build enforces. The measured total comes at plan time, after each rule is cut. The plan cuts in this order and measures after each rule: incident narratives and examples first, then the Why paragraphs down to one sentence, then duplicated lists. A reason that explains a rule stays, per `writing-voice.md`, and a story about how the rule was found goes to the ADR or the lesson that already holds it, or is cut.

The epic's 4,000 is out of reach without cutting a rule's reason. The target lands above it, so the ceiling stays 5,000.

The new voice summary is a new file, `.prism/rules/writing-voice-summary.md`, with `load: always`. The build mirrors a non-curated rule into the install seed and warns when it has no curation entry, so the plan classifies it in `seed-curation.json`. Whether that file needs an edit is not verified here, and the Affected systems block covers it in case.

### workflow.md

The epic row asks for sizes and the resume table. Three skills cite the build report by name from "the workflow rule", and moving its format block into `prism-implement` costs that skill about 12 lines for text three stages share, so the report stays here at about 150 words. Approval and scope-change text already lives in `prism-plan` (the ask-once rule, the confirm round, the architect-first verdict, the re-plan), `prism-intent`, and `prism-design`. What no skill holds is the scope-change rule for later stages. It stays in `workflow.md` as one short paragraph because no single stage owns it, and the detail the paragraph drops goes to `prism-implement`, which has 48 lines of headroom.

The Approval paragraph keeps its heading and one sentence of the chat-approval mechanics, because ADR-0086 cites "the Approval paragraph" and Cursor has no hook to teach the rest. A short line is added that logic a plan's Decisions explain is read before it is removed, which `branch-plan.md` carries today and loses on moving to the path tier.

### Stacks: a part-aware build loop

`workflow.md` says a standard ticket may ship as a stack. The stacks PRISM has shipped merge in order: part 2's branch is cut from `origin/<defaultBranch>` after part 1 squash-merges. A squash leaves part 1's task commits unreadable to `tasks.mjs`, so part 2 has opened with a plan-only commit that records part 1 as shipped. Prose alone does not stop a fresh session on part 1's branch from building part 2 into it, so the build loop reads the cut:

- **The cut is recorded.** The plan stage writes one line per part inside `## Tasks`, above the first task: `Part <k> of <m>: <task IDs>`, with IDs comma-separated and `T<a>-T<b>` ranges allowed. A plan with no such line is one part, and every script and row reads as it does today. `tasks.mjs` already skips lines before the first `###` heading, so the lines break nothing that reads tasks.
- **`tasks.mjs` reads the cut.** A new `parseParts` returns each part's number, the stack size, and its task IDs. It throws on a malformed Part line, a task in two parts, and a task in no part once any Part line exists. `loadPlanState` returns the parts and the set of merged ones. A part is merged when `git log origin/<defaultBranch>` holds a subject that names the plan folder's name, such as `prism-572`, without regard to case, and ends `(part <k> of <m>)`. A merged part's tasks join `done`. This replaces the opening commit that records part 1 as shipped for the purpose of finding done tasks.
- **`bundles.mjs` offers the current part only.** The current part is the lowest part not yet merged. Later parts' open tasks are left out of the duplicate-claim, import-edge, and cycle checks, because the parts never run side by side. With no open task in the current part and some in a later one, it prints `Part <k+1> waits for part <k> to merge.` in place of the groups and exits 0. About 40 lines across the two scripts, and a case each in `plan-bundles.test.ts` and `plan-tasks.test.ts`.
- **`shipping-flow.md` step 6 gains one line.** A stacked PR's title ends `(part <k> of <m>)`, so the squash-merge subject carries the signal `tasks.mjs` reads.
- **Review lines already carry the part.** `prism-review` writes `"part": { "k", "m" }` into its report when the plan declares a stack and this PR is not the last part, and `record.mjs` turns that into the line's `(part <k> of <m>)`. The last part's line has no marker, so it is the ticket's final verdict. The skill's sentence names where the stack is declared as the plan's Decisions. It changes to the plan's Part lines. `merge-bar.mjs` already treats a part line like any other, because each part merges as its own PR. `REVIEW.md` says a part line is "never a final verdict", and it changes to "final for its part, never for the ticket", so the resume row for review does not fire again on a clean part 1.
- **The resume table gets one sentence above it.** On a plan with Part lines, the rows read the current part, which `bundles.mjs` names, and the retro row applies only when the current part is the last. A `## Verification` section describes the head it was written at, so part `<k+1>` opens with a plan-only commit that empties it, and its review lines are told apart by their part marker.
- **Rejected:** making part 2's first task depend on part 1's last. A dependency inside one plan cannot see a merge, so it would pass with part 1's PR still open. GitHub's own stacked-PR feature is not used here and not assessed: the convention cuts each part from the default branch.

### The check

A new `scripts/ai-skills/rule-budget.ts` exports the ceiling, a word counter that drops the frontmatter, and a function that returns each `load: always` rule's count and the total. It reads the load tier through `parseRuleLoad` in `rule-load.ts`, so a rule with no valid `load:` fails the same way it does in the build today.

`build.ts` calls it in `main()` right after `validateCanonicalRuleLoadDeclarations`, on the canonical rules directory, in build mode and check mode alike, because a word count is not drift. It prints the total in the line that already reports `AGENTS.md` bytes and the always-on bytes. `prism update` does not call it, so a consumer's own rules are never counted.

The check lands in the same PR as the cuts, because the build would fail on the old set. A merged state never fails its own build.

### spec-scope-lint

`isAlwaysOnSpecContent` returns true for a skill body, `REVIEW.md`, a `.prism/review/<name>.md` pass file, and a file whose frontmatter says `load: always`. After the tier moves, `branch-plan.md` and `writing-voice.md` match none of those. One more pattern, `.prism/rules/<name>.md` at the top of the rules directory, covers every canonical rule whatever its tier. It matches against the same pattern path the other checks use, so a curated twin is judged as its canonical file. About 3 lines plus a test case in `spec-scope-lint.test.ts`. The sentence in `followup-scope.md` that says "a rule declaring `load: always`" changes to match.

### What other files pin

These stay, because a test or a hook reads them:

- In `workflow.md`: the text `verify → review → PR → retro`, and the row `| small or standard, no PR |` directly after a row that names `prism-review`, pinned by `one-review.test.ts`.
- In `skill-routing.md`: the `**Eric**` and `**Briar**` rows naming `prism-review`, and the `/review` override line, pinned by the same test.
- In `writing-voice.md`: the heading "Keep it short enough to be read", named by `hooks/architect-route.mjs`.
- In `context-reuse.md`: the architect-routing section, named by the message in `doctor.ts`, and by `docs/ai-skills/compatibility.md`.
- In `branch-plan.md`: the "Plan Lookup" heading, cited by `hooks/compact-handoff.mjs`, `hooks/plan/lookup.mjs`, `lib/resolve-live-plan.ts`, and a test.
- In `git-conventions.md` and `followup-scope.md`: no review label name, per `one-review.test.ts`.
- In `code-standards.md`: the removal and rename completeness section that `REVIEW.md` cites stays in the path-tier rule, and the always-on gist in `core-principles.md` is what a docs or rules edit sees. If the plan finds the citation needs a new target, `REVIEW.md` is repointed.

The removal sweep covers the citations of the workflow rule's removed text. The ones found are the skill bodies `prism-design`, `prism-docs`, `prism-implement`, `prism-intent`, `prism-plan`, and `prism-review`, two lines of `REVIEW.md`, and `ticket-workflows.md`, which cites sizes that stay. The sweep also covers any citation of a branch-plan section the cut drops.

### Generated outputs and Codex

`pnpm prism:build` rewrites the platform rule copies, the Cursor `.mdc` frontmatter (a path-tier rule gets `globs:` there), the seed mirror for the non-curated rules, and the `AGENTS.md` block. At the targets, `AGENTS.md` lands near 36 KB by estimate, so it still passes 32 KiB and Codex still needs `project_doc_max_bytes`. The lead sections end near 20 KB by the same estimate, well inside the default window, so `agents-md-budget.test.ts` passes without edits.

`syncCodexProjectDocLimit` keeps a larger existing value and never lowers one. For a file near 36 KB it computes 131,072, and the repo's 262,144 is larger, so the build leaves `.codex/config.toml` alone.

### Delivery

The change spans rules, skills, two curated seed twins, scripts and tests, and regenerated copies, well over ten files, so it ships as a two-PR stack. The plan stage counts the files and proposes the cut to the person before it creates the stack.

- **Part 1, stack support:** `tasks.mjs`, `bundles.mjs`, their sidecars and tests, the `shipping-flow.md` line, the `REVIEW.md` sentence, the `prism-review` and `prism-plan` lines, the `plan.md` template line, the `plan-chain-scripts.md` note, and the resume sentence in `workflow.md`, with the regenerated copies. It comes first so part 2's build runs on a loop that reads the cut.
- **Part 2, the budget:** the tier moves, the cuts, the voice summary, the folded `core-principles.md` text, the `spec-scope-lint.ts` change, `rule-budget.ts` and its test, the `build.ts` call, the guide paragraph, and the regenerated copies. The check and the cuts share this PR, because the check fails on the old set. Part 2 keeps the resume sentence and the Part-line text that part 1 landed.

Part 2's branch is cut from the default branch after part 1 merges. It opens with a plan-only commit that empties `## Verification`. If part 2 is too large to review as one PR, the plan stage may cut it again at the check, which then lands last.

## Affected systems

```text
.prism/rules/**
.prism/templates/plan.md
.prism/references/shipping-flow.md
.prism/architect/guides/writing-a-rule.md
.prism/architect/_toolkit/plan-chain-scripts.md
.prism/plans/prism-572/**
.ai-skills/skills/prism-plan/**
.ai-skills/skills/prism-implement/**
.ai-skills/skills/prism-docs/**
.ai-skills/skills/prism-design/**
.ai-skills/skills/prism-intent/**
.ai-skills/skills/prism-review/**
.ai-skills/definitions/seed-curation.json
REVIEW.md
scripts/ai-skills/rule-budget.ts
scripts/ai-skills/rule-budget.test.ts
scripts/ai-skills/build.ts
scripts/ai-skills/one-review.test.ts
scripts/ai-skills/spec-scope-lint.ts
scripts/ai-skills/spec-scope-lint.test.ts
scripts/ai-skills/hooks/plan/tasks.mjs
scripts/ai-skills/hooks/plan/tasks.d.mts
scripts/ai-skills/hooks/plan/bundles.mjs
scripts/ai-skills/hooks/plan/bundles.d.mts
scripts/ai-skills/plan-tasks.test.ts
scripts/ai-skills/plan-bundles.test.ts
templates/install/**
AGENTS.md
CLAUDE.md
.claude/**
.codex/**
.cursor/**
```

`templates/install/**` holds the seed copies the build mirrors from the rules, the template, the reference, the guide, and `REVIEW.md`, plus the two curated rule twins edited by hand. `AGENTS.md`, `CLAUDE.md`, and the three host directories are regenerated by the same build. `.ai-skills/definitions/seed-curation.json` is listed in case the new voice summary needs a classification, and a copy of the hook scripts under `.claude/hooks/` is regenerated with the rest.

## Decisions

- **Rules leave the always-on set by path tier, never by skill tier.** prism-architect verdict: proceed with changes. A `load: skill` rule is charged in full to each citing skill, and the measured headroom is 0 to 4 lines in six skills. Considered: `load: skill` for `followup-scope.md` and `git-conventions.md`. Rejected, because `prism-retro`, `prism-start-ticket`, and `prism-implement` would pass 120 lines. Cutting first and tiering second keeps the cap test as it is, with an empty allowlist. The tradeoff, that a path-tier rule reaches Codex only through skill citations, is written into `writing-a-rule.md`.
  - → promoted to .prism/architect/guides/writing-a-rule.md (its section Pick the tier before the always-on set)
- **Five rules move to the path tier, with a source-file extension list for the two code rules.** prism-architect verdict: proceed with changes. `code-comments.md` and `code-standards.md` use the broad list under "Tiering" and not `accessibility.md`'s shorter one, because a Python, Go, or shell file is code too. Considered: keeping `writing-voice.md` always-on at 900 words, which puts the set near 5,500 and over the ceiling. Rejected for that reason alone.
  - → no promotion needed (each moved rule's `paths:` frontmatter carries its list, and `writing-a-rule.md` carries the tier choice)
- **A 150-word always-on voice summary replaces the path-tier voice rule where no path matches.** prism-architect verdict: proceed with changes. A `load: paths` rule never loads for a commit message, a PR body, or a ticket, and Codex loads no path-tier rule. The summary covers all three and reaches Codex through `AGENTS.md`. Rejected: a citation in `shipping-flow.md` or `pr-description.md`, which misses commits from other personas, tickets, and Codex. This settles the open question on a Codex voice summary.
  - → promoted to .prism/architect/guides/writing-a-rule.md (its section Pick the tier before the always-on set: the always-on set keeps at most a short summary that points at a path-tier rule)
- **About 60 words of `code-standards.md` fold into `core-principles.md`.** prism-architect verdict: proceed with changes. The stop-and-explain bullets for public APIs, shared types, shared utilities, and new dependencies, and the gist of removal and rename completeness, apply to docs, rules, and templates, which no source-file glob reaches. `REVIEW.md` cites the completeness section.
  - → no promotion needed (the folded text lives in `.prism/rules/core-principles.md` itself)
- **The always-on target is about 4,790 words, and the 5,000 ceiling stands.** prism-architect verdict: proceed with changes. The target is 4,580 for the cut rules, 150 for the voice summary, and 60 for the folded text, and it replaces the earlier 4,600 target. The epic's 4,000 is not reachable without cutting a rule's reason, since the total lands above it. The baseline of 20,583 is measured and 4,790 is a target, so the plan records the measured total. This closes the open question on 4,000.
  - → promoted to .prism/architect/guides/writing-a-rule.md (its section Pick the tier before the always-on set states the 5,000-word ceiling; the 4,790 target was a plan number, and the measured total is 4,702)
- **The spec-scope trip-wire keys on any canonical rule, whatever its tier.** prism-architect verdict: proceed with changes. The change is about 3 lines in `spec-scope-lint.ts`, so no tier move loosens the guard on a rule edit. The trip-wire exists to keep a one-line process edit from riding an unrelated ticket. Rejected: leaving the lint alone, which would drop `branch-plan.md` and `writing-voice.md` from it.
  - → promoted to .prism/rules/followup-scope.md (its section Spec content never rides an unrelated ticket, which now opens with any canonical rule)
- **`workflow.md` keeps the build report and a one-paragraph scope-change rule.** The epic row cuts the file to the sizes and the resume table. The report is cited by three skills and the scope rule has no stage owner, and moving either costs lines in skills with 0 to 4 lines of headroom. The file still drops from 1,533 to about 950 words.
  - → no promotion needed (the cut `workflow.md` holds both the build report and the scope-change paragraph)
- **A stack's current part is read by script, not by prose.** prism-architect verdict: proceed with changes. A sentence in the resume table does not reach the build loop, which runs `bundles.mjs` on every wave. `tasks.mjs` reads `Part <k> of <m>: <task IDs>` lines and finds a merged part by a commit on `origin/<defaultBranch>` whose subject names the ticket and ends `(part <k> of <m>)`. `bundles.mjs` offers only the current part's open tasks, and waits with a message while an earlier part is open. Rejected: making part 2's first task depend on part 1's last, because a dependency cannot see a merge. This replaces the earlier decision that the stack gap needs no script and no new row.
  - → promoted to .prism/architect/_toolkit/plan-chain-scripts.md (the Parts bullet of its Bundle check section, landed in part 1)
- **A review line with a part marker is final for its part.** prism-architect verdict: proceed with changes. The last part writes no marker, so its line is the ticket's final verdict. The `prism-review` skill reads the stack from the plan's Part lines and not from its Decisions, because that is where the cut is now recorded.
  - → promoted to REVIEW.md (the part-line sentence: final for its part, never for the ticket, landed in part 1)
- **The stack rule follows the parts PRISM already ships, which merge in order.** Part 2 is cut from the default branch after part 1 squash-merges, as the stacks of PRISM-553 and PRISM-568 were. Considered: parts built on each other's branches with each PR opened against the one below, which GitHub's stacked-PR feature supports. Rejected for this ticket, because `size.mjs` already reads a branch stacked on another feature branch as standard, `tasks.mjs` needs a first-parent range to count one right, and nothing here has verified the feature.
  - → promoted to .prism/architect/_toolkit/plan-chain-scripts.md (its Tasks and subjects section: a squash-merged earlier part counts as merged, and the current part is the lowest one not merged)
- **`.codex/config.toml` keeps 262,144.** prism-architect verdict: proceed with changes. The sync never lowers a larger value, since a team may have raised it for nested files. Lowering it by hand saves nothing, because Codex reads only what the file holds.
  - → no promotion needed (`syncCodexProjectDocLimit` never lowers a larger value, and its code enforces that)
- **No ADR for the budget.** prism-architect verdict: proceed with changes. The ceiling and its reason live in the epic spec's Decisions, and the choice fails the hard-to-reverse gate in `.prism/references/triple-gated-adr-criterion.md`, since a ceiling or a tier is a one-line edit to change back. The path-tier-not-skill-tier tradeoff goes into `writing-a-rule.md`, where the next author of a rule looks.
  - → no promotion needed (the hard-to-reverse gate in `.prism/references/triple-gated-adr-criterion.md` fails, as the Decision says)
