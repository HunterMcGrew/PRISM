---
title: Always-on budget
ticket: https://github.com/HunterMcGrew/PRISM/issues/572
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-28
---

> Closed: 2026-11-28

## Acceptance Criteria

Child 15 of the Kitchen Line epic (#499), from its `## Children` row 15 and `spec.md`. Each criterion names the part that builds it and cites the spec requirement it grades as `(REQ-n)`. Part 1's review grades only part 1's criteria.

- [ ] **AC-1** (part 1) Given a plan whose `## Tasks` holds `Part <k> of <m>: <task IDs>` lines above its first task, When `parseParts` reads it, Then it returns each part's number, the stack size, and its task IDs with `T<a>-T<b>` ranges expanded; it throws on a line that opens `Part <n> of <n>` in any other shape (a missing colon included), a task listed in two parts, and a task in no part once any Part line exists; a Part line inside an HTML comment and a prose line opening `Part` parse as nothing; and a plan with no Part line returns no parts. (REQ-10)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/plan-tasks.test.ts` passes with one case per outcome above, and `grep -n 'export function parseParts' scripts/ai-skills/hooks/plan/tasks.mjs` prints a line (absent on `main` at `23393b10`).
- [ ] **AC-2** (part 1) Given `origin/<defaultBranch>` holds a commit whose subject names the plan folder's ticket and ends `(part 1 of 2)`, with or without GitHub's trailing ` (#<n>)`, When `loadPlanState` runs, Then part 1 is in the merged set and its tasks are in `done`; a subject naming a ticket whose number only starts with this one (`prism-57` against `PRISM-572`), or naming another part, counts for nothing; and a repo with no `origin/<defaultBranch>` ref reads as no part merged, not an error. (REQ-11)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/plan-tasks.test.ts` passes with a case for each condition above, the fixture repos setting the default-branch ref with `git update-ref`.
- [ ] **AC-3** (part 1) Given a plan with Part lines, When `bundles.mjs` runs, Then it prints `Part <k> of <m>` for the current part (the lowest part not merged) and groups only that part's open tasks; later parts' tasks are left out of the duplicate-claim, import-edge, and cycle checks; with no open task in the current part and some in a later one it prints `Part <k+1> waits for part <k> to merge.` in place of the groups and exits 0; and a plan with no Part line prints what it printed before. (REQ-10)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/plan-bundles.test.ts` passes with a case for each outcome above, including a duplicate claim between a current-part task and a later-part task that exits 0.
- [ ] **AC-4** (part 1) Given the stack text, When read, Then `shipping-flow.md` step 6 says a stacked PR's title ends `(part <k> of <m>)`; `REVIEW.md` says a part line is final for its part and never for the ticket; `prism-review` reads the stack from the plan's Part lines; `prism-plan` writes them; the plan template's `## Tasks` comment shows one; and `plan-chain-scripts.md` describes `parseParts`, the merged-part rule, and the current-part filter, and no longer tells a later part to open with a commit recording the earlier part as shipped. (REQ-11)
  - Evidence (machine): `grep -n 'part <k> of <m>' .prism/references/shipping-flow.md` prints a line in step 6; `grep -c 'never a final verdict' REVIEW.md` prints 0 and `grep -n 'final for its part' REVIEW.md` prints a line; `grep -n 'Part lines' .ai-skills/skills/prism-review/shared.md .ai-skills/skills/prism-plan/shared.md` prints a line for each; `grep -n 'Part 1 of' .prism/templates/plan.md` prints a line; `grep -n 'parseParts' .prism/architect/_toolkit/plan-chain-scripts.md` prints a line and `grep -c 'Record part 1 as shipped' .prism/architect/_toolkit/plan-chain-scripts.md` prints 0.
- [ ] **AC-5** (part 1) Given the workflow rule, When its resume table is read, Then one sentence above the table says that on a plan with Part lines the rows read the current part, which `bundles.mjs` names, that the retro row applies only when the current part is the last or the plan has no Part line, and that part `<k+1>` opens with a plan-only commit that empties `## Verification`. (REQ-12)
  - Evidence (machine): `grep -n 'current part' .prism/rules/workflow.md` prints a line, `grep -B3 '^| Folder state' .prism/rules/workflow.md | grep -c 'current part'` prints 1, and `npx tsx --test scripts/ai-skills/one-review.test.ts` passes.
- [ ] **AC-6** (part 2) Given the build, When `pnpm prism:build` or `pnpm prism:check` runs, Then it prints the always-on word total in the line that reports the `AGENTS.md` bytes, exits 1 when the total is over 5,000 naming each `load: always` rule's count, and counts no `load: paths` or `load: skill` rule and no frontmatter; `rule-budget.test.ts` fails a fixture set over the ceiling, passes one exactly at it, and passes the shipped rules. (REQ-1, REQ-2, REQ-3)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/rule-budget.test.ts` passes with those three cases plus a fixture where a `load: paths` rule and a long frontmatter add nothing, and `grep -n 'rule-budget' scripts/ai-skills/build.ts` prints an import line and a call inside `main()`.
- [ ] **AC-7** (part 2) Given the shipped rules, When counted, Then the always-on set totals at most 5,000 words and the plan's Decisions record the measured total and each always-on rule's count. (REQ-4, REQ-8)
  - Evidence (machine): the `pnpm prism:build` output line names a total of 5,000 or less, and `grep -n 'Measured always-on total' .prism/plans/prism-572/plan.md` prints a Decision line.
- [ ] **AC-8** (part 2) Given the rule frontmatter, When read, Then `branch-plan.md`, `writing-voice.md`, `code-comments.md`, `code-standards.md`, and `lazy-artifacts.md` declare `load: paths` with a `paths:` list as "Tiering" in the spec names it, and no rule newly declares `load: skill`. (REQ-5)
  - Evidence (machine): `grep -l '^load: paths' .prism/rules/branch-plan.md .prism/rules/writing-voice.md .prism/rules/code-comments.md .prism/rules/code-standards.md .prism/rules/lazy-artifacts.md` prints all five, `grep -c '"\*\*/\*\.sh"' .prism/rules/code-comments.md .prism/rules/code-standards.md` prints 1 for each, and `grep -l '^load: skill' .prism/rules/*.md` prints only `pr-description.md` and `worktree-git.md`.
- [ ] **AC-9** (part 2) Given `writing-voice-summary.md`, When read, Then it declares `load: always`, holds at most 160 words after its frontmatter, covers answer first, explain the why, plain words over metaphor, onboarding voice and not mandate voice, no session-context leakage, and count rules and not numbers, and its last line points at `.prism/rules/writing-voice.md`; and it is rendered into `AGENTS.md`. (REQ-6)
  - Evidence (machine): `tail -1 .prism/rules/writing-voice-summary.md` names `writing-voice.md`; `grep -c 'writing-voice-summary' AGENTS.md` prints at least 1.
  - Evidence (human): each of the six points is stated in its own sentence or bullet.
- [ ] **AC-10** (part 2) Given `core-principles.md`, When read, Then it says to stop and explain before changing a public API, a shared type, or a shared utility, or adding a dependency; to propose and not execute a large architectural change; and that a removal or rename sweeps every reference across docs, rules, and templates as well as code. (REQ-7)
  - Evidence (machine): `grep -n 'shared utilit' .prism/rules/core-principles.md`, `grep -n 'architectural' .prism/rules/core-principles.md`, and `grep -n 'rename' .prism/rules/core-principles.md` each print a line, and none of the three prints on `main` at `23393b10`.
- [ ] **AC-11** (part 2) Given `workflow.md`, When read, Then it keeps the sizes, the limits, the Approval paragraph with one sentence of the chat-approval mechanics, short Advancing and Scope changes paragraphs, the build report with its three routes, the resume table with its stack sentence, and a line that logic a plan's Decisions explain is read before it is removed; it has no commit-subject paragraph; and `prism-implement` names `git-conventions.md` for the task subject forms and carries the scope-change detail the rule dropped. (REQ-9)
  - Evidence (machine): `grep -c '^\*\*Commit subjects' .prism/rules/workflow.md` prints 0; `grep -c '^\*\*Approval\.\*\*\|^\*\*Advancing\.\*\*\|^\*\*Scope changes\.\*\*\|^\*\*Limits\.\*\*\|^\*\*Build report\.\*\*\|^\*\*Resume\.\*\*' .prism/rules/workflow.md` prints 6; `grep -n 'git-conventions.md' .ai-skills/skills/prism-implement/shared.md` prints a line.
- [ ] **AC-12** (part 2) Given the strings other files pin, When `pnpm prism:test` runs, Then it passes with `one-review.test.ts`, `compact-handoff.test.ts`, and `umbrella-speed-bump.test.ts` unedited, the heading "Keep it short enough to be read" still in `writing-voice.md`, and the context-reuse architect-routing section still present. (REQ-13)
  - Evidence (machine): `git diff origin/main -- scripts/ai-skills/one-review.test.ts scripts/ai-skills/compact-handoff.test.ts scripts/ai-skills/umbrella-speed-bump.test.ts` prints nothing at part 2's head; `grep -c '^## Keep it short enough to be read' .prism/rules/writing-voice.md` prints 1; `grep -c 'Architect-context routing is diff-blind' .prism/rules/context-reuse.md` prints 1; the PR's `prism:check` job is green.
- [ ] **AC-13** (part 2) Given every heading another file cites, When the cuts land, Then the heading still exists in its rule or the citation was repointed in the same PR, and the two curated seed twins carry the same rule as their canonical files. (REQ-14)
  - Evidence (machine): each of these prints at least 1: `grep -c '^#.*Plan Lookup\|^#.*Before Closing\|^#.*Landing a plan-only commit\|^#.*One Plan Per Ticket\|^#.*Open-question Decision variant' .prism/rules/branch-plan.md` (prints 5), `grep -c '^#.*Anti-pattern: Session-context leakage\|^#.*Answer first, one offer at a time\|^#.*Plain language over jargon\|^#.*Explain the why' .prism/rules/writing-voice.md` (prints 4), `grep -c '^#.*Refactor scope\|^#.*Removal and rename completeness\|^## General\|^## Naming' .prism/rules/code-standards.md` (prints 4), `grep -c '^#.*Review Rules' .prism/rules/code-comments.md` (prints 1), `grep -c '^#.*Who merges\|^#.*Commit Messages\|^#.*Worktrees\|^#.*Keeping a Branch Current' .prism/rules/git-conventions.md` (prints 4), `grep -c '^#.*Authors ship, reviewers review' .prism/rules/skill-routing.md templates/install/.prism/rules/skill-routing.md` (1 each), `grep -c '^#.*Spec content never rides an unrelated ticket' .prism/rules/followup-scope.md` (prints 1).
  - Evidence (human): the seed twins of `branch-plan.md` and `skill-routing.md` differ from their canonical files only by the curation boundary in `install-layout.md`.
- [ ] **AC-14** (part 2) Given the skill-size check, When it runs, Then no skill loads more than 120 lines and `OVER_CAP_ALLOWLIST` is still `{}`. (REQ-15)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` passes, and `grep -n 'OVER_CAP_ALLOWLIST: Record<string, { thinnedBy: string; max: number }> = {};' scripts/ai-skills/skill-loaded-lines.test.ts` prints a line.
- [ ] **AC-15** (part 2) Given the rebuilt outputs, When `pnpm prism:check` runs, Then it reports no drift in `AGENTS.md` or `.codex/config.toml`, the lead-section test passes, and `AGENTS_MD_LEAD_RULES` is unchanged. (REQ-16)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/agents-md-budget.test.ts scripts/ai-skills/agents-md-block.test.ts` passes, and `git diff origin/main -- scripts/ai-skills/agents-md-block.ts` prints nothing.
- [ ] **AC-16** (part 2) Given a changed canonical rule that declares `load: paths`, When `spec-scope-lint.ts` judges it on a branch whose plan never names it, Then it is a violation, as a `load: always` rule is. (REQ-17)
  - Evidence (machine): `npx tsx --test scripts/ai-skills/spec-scope-lint.test.ts` passes with a `load: paths` case that fails on `main` at `23393b10`.
- [ ] **AC-17** (part 2) Given `writing-a-rule.md`, When read, Then it states the 5,000-word ceiling, that the build enforces it for PRISM's own rules and never for a consumer's, which tier to pick before adding to the always-on set, and why the budget moves rules by path tier and not skill tier. (REQ-18)
  - Evidence (machine): `grep -n '5,000' .prism/architect/guides/writing-a-rule.md` prints a line, and `grep -n 'load: skill' .prism/architect/guides/writing-a-rule.md` prints a line in the same section.
- [ ] **AC-18** (both parts) Given each part's head, When CI runs, Then `pnpm prism:check` passes on both platforms. (REQ-13, REQ-16)
  - Evidence (machine): the PR's check rollup shows the `prism:check` job green on ubuntu and windows for each part.

## Tasks

Part 1 of 2: T1-T6
Part 2 of 2: T7-T21

Part 1 (stack support) teaches `tasks.mjs` and `bundles.mjs` to read the lines above, so part 2 is built by a loop that waits for part 1 to merge. Part 2 (the budget) moves five rules to the path tier, cuts the rest, adds the voice summary, and lands the word check last, because the check fails on the old set.

Generated copies sit in each part's build task (T6, T21) so each path belongs to one task. A build task commits only the listed paths `git status -s` shows changed, because `plan/commit.mjs` rejects an unchanged path, and reports any other changed path as `unlisted:`. The curated seed twins of `branch-plan.md` and `skill-routing.md` are hand-edited beside their canonical files (T10, T15), because the build never rewrites them.

Every cut task proves its word count with this counter, which drops the frontmatter and splits on whitespace the way the build will: `awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' <files> | wc -w`. The always-on caps sum to 4,885, which leaves 115 words of headroom.

Bundle groups (from `node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-572/plan.md`):

Group 1: T1 (architect context `_toolkit/hook-runtime.md`, `_toolkit/plan-chain-scripts.md`, `_toolkit/skills-ecosystem.md`, `_toolkit/spec-editing.md`).
Every other task waits on T1, so later groups print as tasks finish.

### T1: Part 1 — read Part lines and merged parts in tasks.mjs

- files: scripts/ai-skills/hooks/plan/tasks.mjs, scripts/ai-skills/hooks/plan/tasks.d.mts, scripts/ai-skills/plan-tasks.test.ts
- proof: npx tsx --test scripts/ai-skills/plan-tasks.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: none

Strip HTML comments first as `parseTasks` does; a Part line is exactly `Part <k> of <m>: <ids>` before the first `###`, a line opening `Part <n> of <n>` in any other shape throws, and other prose such as `Part 1 (stack support) teaches...` is skipped, each with a test; the merged match is case-insensitive on the folder name followed by a non-alphanumeric character, and accepts `(part <k> of <m>)` at the end or followed by ` (#<digits>)`, because every squash subject on `main` ends with the PR number.
A missing `origin/<defaultBranch>` reads as no part merged, and the default-branch read is its own `git log` call, separate from the task-subject range.

### T2: Part 1 — offer only the current part in bundles.mjs

- files: scripts/ai-skills/hooks/plan/bundles.mjs, scripts/ai-skills/hooks/plan/bundles.d.mts, scripts/ai-skills/plan-bundles.test.ts
- proof: npx tsx --test scripts/ai-skills/plan-bundles.test.ts scripts/ai-skills/plan-tasks.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T1

`analyzeBundles` takes optional `parts` and `merged` inputs and filters to the current part before every check, so the tests reach it without git; `--json` gains `part` and `waiting`.
Print `Part <k> of <m>` as the first output line when the plan has Part lines, because T4 and T5 read the current part from it; the waiting line also names the subject shape it looks for on the default branch.

### T3: Part 1 — document Part lines in plan-chain-scripts.md

- files: .prism/architect/_toolkit/plan-chain-scripts.md
- proof: grep -n 'parseParts' .prism/architect/_toolkit/plan-chain-scripts.md && ! grep -q 'Record part 1 as shipped' .prism/architect/_toolkit/plan-chain-scripts.md && pnpm prism:crossref-lint
- depends on: T1, T2

Rewrite the squash-merge sentences in the Tasks and subjects section and add the current-part rule to the Bundle check section; walk every claim against T1 and T2 per `architect-doc-verification.md`.

### T4: Part 1 — stack text in the workflow rule, REVIEW.md, shipping flow, and plan template

- files: .prism/rules/workflow.md, REVIEW.md, .prism/references/shipping-flow.md, .prism/templates/plan.md
- proof: grep -n 'current part' .prism/rules/workflow.md && grep -n 'final for its part' REVIEW.md && grep -n 'part <k> of <m>' .prism/references/shipping-flow.md && grep -n 'Part 1 of' .prism/templates/plan.md && npx tsx --test scripts/ai-skills/one-review.test.ts scripts/ai-skills/plan-templates.test.ts
- depends on: T2

The workflow sentence sits directly above the resume table's header and says a review line marked with another part neither satisfies the review row nor counts toward the two rounds; it leaves the rows, `verify → review → PR → retro`, and the PR row as `one-review.test.ts` pins them.
The template's Part line goes inside the `## Tasks` comment so it parses as nothing; the shipping-flow line is one sentence in step 6.

### T5: Part 1 — Part lines in prism-plan and prism-review

- files: .ai-skills/skills/prism-plan/shared.md, .ai-skills/skills/prism-review/shared.md
- proof: grep -n 'Part lines' .ai-skills/skills/prism-plan/shared.md .ai-skills/skills/prism-review/shared.md && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: T2

`prism-plan` loads 109 lines, so add one bullet under "Write the plan" of at most two lines; in `prism-review`, replace "the plan's Decisions declare a stack" with Part lines and take `k` from the part `bundles.mjs` names.

### T6: Part 1 — regenerate the outputs

- files: .claude/architect/_toolkit/plan-chain-scripts.md, .codex/architect/_toolkit/plan-chain-scripts.md, .cursor/architect/_toolkit/plan-chain-scripts.md, templates/install/.prism/architect/_toolkit/plan-chain-scripts.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, templates/install/REVIEW.md, .claude/references/shipping-flow.md, .codex/references/shipping-flow.md, .cursor/references/shipping-flow.md, templates/install/.prism/references/shipping-flow.md, .claude/templates/plan.md, .codex/templates/plan.md, .cursor/templates/plan.md, templates/install/.prism/templates/plan.md, .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md, .claude/skills/prism-review/SKILL.md, .cursor/skills/prism-review/SKILL.md, .claude/agents/prism-review.md, .codex/agents/prism-review.toml, AGENTS.md, .codex/config.toml
- proof: pnpm prism:build && pnpm prism:check
- depends on: T3, T4, T5

Fix a failure in the task that owns the source file, not here.

### T7: Part 2 — empty part 1's verification record

- files: .prism/plans/prism-572/plan.md
- proof: node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-572/plan.md && ! awk '/^## Verification/{f=1;next} /^## /{f=0} f&&NF' .prism/plans/prism-572/plan.md | grep -q .
- depends on: T6

The session makes this commit on part 2's branch, cut from `main` after part 1 squash-merges, with subject `T7: Empty part 1's verification record`; the proof prints `Part 2 of 2`, which shows part 1 read as merged.
Every part 2 task waits on T7, so the `bundles.mjs` on `main` today, which ignores Part lines, never offers part 2 beside T1.

### T8: Part 2 — key the spec-scope trip-wire on every canonical rule

- files: scripts/ai-skills/spec-scope-lint.ts, scripts/ai-skills/spec-scope-lint.test.ts
- proof: npx tsx --test scripts/ai-skills/spec-scope-lint.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T7
- behavior change: the case `isAlwaysOnSpecContent: false when frontmatter declares a non-always load value` writes `.prism/rules/some-rule.md` with `load: paths` and asserts false; REQ-17 makes every canonical rule spec content whatever its load value, so the case asserts true and its name says so.
- amended: scripts/ai-skills/spec-scope-lint.test.ts: the builder returned needs-replan, because REQ-17 reverses that existing assertion and the task declared no behavior change.

Match `.prism/rules/<name>.md` at the top of the rules directory against the pattern path, so a curated twin judges as its canonical file.
The `LEDGER_SECTION_HEADINGS` comment says `followup-scope.md` names the same list by hand; reword it to say this list is the one copy, because T17 drops the list from the rule.

### T9: Part 2 — add the rule word counter and its test

- files: scripts/ai-skills/rule-budget.ts, scripts/ai-skills/rule-budget.test.ts
- proof: npx tsx --test --test-name-pattern=fixture scripts/ai-skills/rule-budget.test.ts && pnpm prism:check-types
- proof fails on main: yes
- depends on: T7

Read the tier through `parseRuleLoad` and export the 5,000 ceiling; every fixture case's name holds "fixture", and the shipped-rules case's does not, because it passes only once T10 to T19 land and T21's proof runs it.

### T10: Part 2 — move branch-plan.md to the path tier and cut it

- files: .prism/rules/branch-plan.md, templates/install/.prism/rules/branch-plan.md
- proof: grep -n '^load: paths' .prism/rules/branch-plan.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/branch-plan.md | wc -w)" -le 1980
- depends on: T7

Keep every heading `git grep -n 'branch-plan.md'` shows cited (Plan Lookup, Before Closing, Landing a plan-only commit, One Plan Per Ticket, Open-question Decision variant, and the template's Decisions and Debugged Issues), and `paths:` is `.prism/plans/**`.
Edit the seed twin to the same rule within the curation boundary in `install-layout.md`; a story about how a rule was found is cut, while the reason it gives stays.

### T11: Part 2 — move writing-voice.md to the path tier and add the voice summary

- files: .prism/rules/writing-voice.md, .prism/rules/writing-voice-summary.md
- proof: grep -n '^load: paths' .prism/rules/writing-voice.md && grep -n '^load: always' .prism/rules/writing-voice-summary.md && grep -c '^## Keep it short enough to be read' .prism/rules/writing-voice.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/writing-voice.md | wc -w)" -le 990 && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/writing-voice-summary.md | wc -w)" -le 150
- depends on: T7

Keep the headings other files cite: Keep it short enough to be read, Answer first, one offer at a time, Anti-pattern: Session-context leakage, Plain language over jargon, and Explain the why.
`paths:` follows `accessibility.md`'s list form and covers markdown, `.ai-skills/skills/**`, `.prism/templates/**`, and `docs/**`; the summary's last line points at `.prism/rules/writing-voice.md`.

### T12: Part 2 — move the two code rules to the path tier and fold their always-on core

- files: .prism/rules/code-comments.md, .prism/rules/code-standards.md, .prism/rules/core-principles.md
- proof: grep -l '^load: paths' .prism/rules/code-comments.md .prism/rules/code-standards.md && grep -n 'shared utilit' .prism/rules/core-principles.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/code-comments.md | wc -w)" -le 770 && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/code-standards.md | wc -w)" -le 715 && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/core-principles.md | wc -w)" -le 160
- depends on: T7

One `paths:` entry per extension in the spec's list, `**/*.ts` through `**/*.sh`, in both rules; `code-standards.md` keeps its General, Naming, Refactor scope, and Removal and rename completeness headings and `code-comments.md` its Review Rules heading, because `REVIEW.md`, `followup-scope.md`, and `.prism/review/architecture.md` cite them.

### T13: Part 2 — move lazy-artifacts.md to the path tier

- files: .prism/rules/lazy-artifacts.md
- proof: grep -n '^load: paths' .prism/rules/lazy-artifacts.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/lazy-artifacts.md | wc -w)" -le 275
- depends on: T7

`paths:` is `.prism/**` and `templates/install/**`.

### T14: Part 2 — cut workflow.md and move its scope-change detail into prism-implement

- files: .prism/rules/workflow.md, .ai-skills/skills/prism-implement/shared.md
- proof: grep -n 'current part' .prism/rules/workflow.md && grep -n 'At most 20 subagents' .prism/rules/workflow.md && grep -n 'exits 2' .prism/rules/workflow.md && grep -n 'watch-ci.mjs' .prism/rules/workflow.md && ! grep -q '^\*\*Commit subjects' .prism/rules/workflow.md && grep -n 'git-conventions.md' .ai-skills/skills/prism-implement/shared.md && npx tsx --test scripts/ai-skills/one-review.test.ts scripts/ai-skills/skill-loaded-lines.test.ts && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/workflow.md | wc -w)" -le 975
- depends on: T7
- amended: .prism/rules/workflow.md: review round 1's two Majors restored the re-approval and scope-change stop sentences (about 40 words), so the cap rises from 950 to 975.

Keep what skills and the main session cite: the sizes with the epic bullet, the Limits caps (`prism-plan` and `prism-review` cite the round and subagent caps, while the confirm-round detail `prism-plan` already holds may go), the chain-script exit 2 sentence (`prism-plan`), the `watch-ci.mjs` sentence and its exits (the main session has no stage skill), the Approval paragraph (ADR-0086), and part 1's resume sentence.
Add the line that logic a plan's Decisions explain is read before it is removed; `prism-implement` line 25 names `.prism/rules/git-conventions.md` for the subject forms and gains only the scope-change detail no other skill holds.

### T15: Part 2 — cut skill-routing.md

- files: .prism/rules/skill-routing.md, templates/install/.prism/rules/skill-routing.md
- proof: npx tsx --test scripts/ai-skills/one-review.test.ts scripts/ai-skills/routing-coverage.test.ts && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/skill-routing.md | wc -w)" -le 820
- depends on: T7

Keep the `**Eric**` and `**Briar**` rows, the `/review` override, and the Routing table, Named-invocation personas, Utility skills, Onboarding intent routing, and Authors ship headings, with every id `routing-coverage.test.ts` reads under its heading; cut Utility skills prose, How to route, and Authors ship.
Edit the seed twin to match within the curation boundary; the 820 cap is above the spec's 750 because the routing-coverage sections stay.

### T16: Part 2 — cut git-conventions.md

- files: .prism/rules/git-conventions.md
- proof: npx tsx --test scripts/ai-skills/one-review.test.ts && grep -c '^#.*Who merges\|^#.*Commit Messages\|^#.*Worktrees\|^#.*Keeping a Branch Current' .prism/rules/git-conventions.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/git-conventions.md | wc -w)" -le 600
- depends on: T7

The Folder-plan branches subjects stay whole, because `workflow.md` (T14) drops its own copy and `prism-implement` points here; Keeping a Branch Current and Worktrees keep their headings for their citations, cut to a line or two each.

### T17: Part 2 — cut followup-scope.md

- files: .prism/rules/followup-scope.md
- proof: npx tsx --test scripts/ai-skills/one-review.test.ts && grep -c '^#.*Spec content never rides an unrelated ticket' .prism/rules/followup-scope.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/followup-scope.md | wc -w)" -le 350
- depends on: T7

The Spec content section shrinks to a pointer at `pnpm prism:spec-scope-lint` under its own heading, and its "a rule declaring `load: always`" wording becomes any canonical rule, matching T8.

### T18: Part 2 — cut response-shape.md, session-orientation.md, and context-reuse.md

- files: .prism/rules/response-shape.md, .prism/rules/session-orientation.md, .prism/rules/context-reuse.md
- proof: grep -c 'Architect-context routing is diff-blind' .prism/rules/context-reuse.md && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/response-shape.md | wc -w)" -le 380 && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/session-orientation.md | wc -w)" -le 350 && test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/context-reuse.md | wc -w)" -le 200
- depends on: T7

`doctor.ts` and `docs/ai-skills/compatibility.md` name the context-reuse architect-routing section, so its heading stays word for word.

### T19: Part 2 — cut the nine behavioral norms

- files: .prism/rules/plan-before-building.md, .prism/rules/subagent-strategy.md, .prism/rules/self-improvement-loop.md, .prism/rules/verification-before-done.md, .prism/rules/demand-elegance.md, .prism/rules/autonomous-bug-fixing.md, .prism/rules/bash-output-minimization.md, .prism/rules/cross-agent-handoff-accountability.md, .prism/rules/pre-compaction-checkpoint.md
- proof: test "$(awk 'FNR==1{f=0} FNR==1&&$0=="---"{f=1;next} f&&$0=="---"{f=0;next} !f' .prism/rules/plan-before-building.md .prism/rules/subagent-strategy.md .prism/rules/self-improvement-loop.md .prism/rules/verification-before-done.md .prism/rules/demand-elegance.md .prism/rules/autonomous-bug-fixing.md .prism/rules/bash-output-minimization.md .prism/rules/cross-agent-handoff-accountability.md .prism/rules/pre-compaction-checkpoint.md | wc -w)" -le 900
- depends on: T7

About 100 words each, keeping the rule, a one-line reason, and how it applies; `core-principles.md` is T12's.

### T20: Part 2 — state the ceiling and the tier choice in writing-a-rule.md

- files: .prism/architect/guides/writing-a-rule.md
- proof: grep -n '5,000' .prism/architect/guides/writing-a-rule.md && grep -n 'load: skill' .prism/architect/guides/writing-a-rule.md && pnpm prism:crossref-lint
- depends on: T9

The guide is `mirrored` to consumers, so say PRISM's own build enforces the ceiling on PRISM's rules and never counts a consumer's, without naming `rule-budget.ts` or a `pnpm prism:` command; check each claim against T9 and T21.

### T21: Part 2 — wire the check into the build and regenerate the outputs

- files: scripts/ai-skills/build.ts, .claude/rules/branch-plan.md, .codex/rules/branch-plan.md, .cursor/rules/branch-plan.mdc, .claude/rules/writing-voice.md, .codex/rules/writing-voice.md, .cursor/rules/writing-voice.mdc, templates/install/.prism/rules/writing-voice.md, .claude/rules/writing-voice-summary.md, .codex/rules/writing-voice-summary.md, .cursor/rules/writing-voice-summary.mdc, templates/install/.prism/rules/writing-voice-summary.md, .claude/rules/code-comments.md, .codex/rules/code-comments.md, .cursor/rules/code-comments.mdc, templates/install/.prism/rules/code-comments.md, .claude/rules/code-standards.md, .codex/rules/code-standards.md, .cursor/rules/code-standards.mdc, templates/install/.prism/rules/code-standards.md, .claude/rules/core-principles.md, .codex/rules/core-principles.md, .cursor/rules/core-principles.mdc, templates/install/.prism/rules/core-principles.md, .claude/rules/lazy-artifacts.md, .codex/rules/lazy-artifacts.md, .cursor/rules/lazy-artifacts.mdc, templates/install/.prism/rules/lazy-artifacts.md, .claude/rules/workflow.md, .codex/rules/workflow.md, .cursor/rules/workflow.mdc, templates/install/.prism/rules/workflow.md, .claude/rules/skill-routing.md, .codex/rules/skill-routing.md, .cursor/rules/skill-routing.mdc, .claude/rules/git-conventions.md, .codex/rules/git-conventions.md, .cursor/rules/git-conventions.mdc, templates/install/.prism/rules/git-conventions.md, .claude/rules/followup-scope.md, .codex/rules/followup-scope.md, .cursor/rules/followup-scope.mdc, templates/install/.prism/rules/followup-scope.md, .claude/rules/response-shape.md, .codex/rules/response-shape.md, .cursor/rules/response-shape.mdc, templates/install/.prism/rules/response-shape.md, .claude/rules/session-orientation.md, .codex/rules/session-orientation.md, .cursor/rules/session-orientation.mdc, templates/install/.prism/rules/session-orientation.md, .claude/rules/context-reuse.md, .codex/rules/context-reuse.md, .cursor/rules/context-reuse.mdc, templates/install/.prism/rules/context-reuse.md, .claude/rules/plan-before-building.md, .codex/rules/plan-before-building.md, .cursor/rules/plan-before-building.mdc, templates/install/.prism/rules/plan-before-building.md, .claude/rules/subagent-strategy.md, .codex/rules/subagent-strategy.md, .cursor/rules/subagent-strategy.mdc, templates/install/.prism/rules/subagent-strategy.md, .claude/rules/self-improvement-loop.md, .codex/rules/self-improvement-loop.md, .cursor/rules/self-improvement-loop.mdc, templates/install/.prism/rules/self-improvement-loop.md, .claude/rules/verification-before-done.md, .codex/rules/verification-before-done.md, .cursor/rules/verification-before-done.mdc, templates/install/.prism/rules/verification-before-done.md, .claude/rules/demand-elegance.md, .codex/rules/demand-elegance.md, .cursor/rules/demand-elegance.mdc, templates/install/.prism/rules/demand-elegance.md, .claude/rules/autonomous-bug-fixing.md, .codex/rules/autonomous-bug-fixing.md, .cursor/rules/autonomous-bug-fixing.mdc, templates/install/.prism/rules/autonomous-bug-fixing.md, .claude/rules/bash-output-minimization.md, .codex/rules/bash-output-minimization.md, .cursor/rules/bash-output-minimization.mdc, templates/install/.prism/rules/bash-output-minimization.md, .claude/rules/cross-agent-handoff-accountability.md, .codex/rules/cross-agent-handoff-accountability.md, .cursor/rules/cross-agent-handoff-accountability.mdc, templates/install/.prism/rules/cross-agent-handoff-accountability.md, .claude/rules/pre-compaction-checkpoint.md, .codex/rules/pre-compaction-checkpoint.md, .cursor/rules/pre-compaction-checkpoint.mdc, templates/install/.prism/rules/pre-compaction-checkpoint.md, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml, .claude/architect/guides/writing-a-rule.md, .codex/architect/guides/writing-a-rule.md, .cursor/architect/guides/writing-a-rule.md, templates/install/.prism/architect/guides/writing-a-rule.md, AGENTS.md, .codex/config.toml
- proof: npx tsx --test scripts/ai-skills/rule-budget.test.ts && pnpm prism:build && npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts scripts/ai-skills/agents-md-budget.test.ts scripts/ai-skills/agents-md-block.test.ts scripts/ai-skills/one-review.test.ts && pnpm prism:check
- depends on: T8, T9, T10, T11, T12, T13, T14, T15, T16, T17, T18, T19, T20

Call the check in `main()` right after `validateCanonicalRuleLoadDeclarations`, in build and check mode alike, and print the total in the existing `AGENTS.md` bytes line; the build warns once that it mirrored `writing-voice-summary.md` unclassified, which is expected.
Report the printed total and each always-on rule's count in the build report, so the session records them in the "Measured always-on total" Decision; a cap missed is fixed in the task that owns the rule.

## Challenge

round 1: blocking 3
  - T15 (blocking): `routing-coverage.test.ts` pins the `## Onboarding intent routing`, `## Named-invocation personas`, and `## Utility skills` sections of `skill-routing.md` and its seed twin, so every `named-only` id in `roles.json` (7 of 9 appear only under Utility skills) and `prism-onboard` must stay; the spec's "What stays" and "What other files pin" omit them and T15's proof does not run the test.
  - T1 (blocking): "malformed Part line" is undefined, and this plan's own `## Tasks` prose line starts with "Part 1 (stack support) teaches", so a loose `^Part` matcher makes `parseParts` throw on its own plan; state the exact grammar (`Part <k> of <m>: <ids>`, anything else is prose) and test a prose line that begins with "Part".
  - T14 (blocking): the cut can drop workflow-rule text that skill bodies cite, such as the exit-2 stop rule (`prism-plan` line 42, from the Approval paragraph), the round limits (`prism-plan` line 30), and the subagent cap (`prism-review` line 33); no part 2 task edits those skills and no proof checks the sentences survive, so REQ-14 has no owner.
  - T14 (non-blocking): the main session has no stage skill, so the Advancing and Limits text (CI watch, exit handling) has no other home; name which sentences survive.
  - T9 (non-blocking): the caps sum to 4,995, leaving 5 words against the spec's 210-word headroom, so any later edit to an always-on rule, including the retro's promotions, fails the build; set caps at the targets.
  - T15 (non-blocking): with the pinned sections kept, the table's 455 words plus the other sections strain the 780 cap, so it may need to rise and the sum then needs room elsewhere.
  - T20 (non-blocking): `writing-a-rule.md` is mirrored byte for byte to consumers, so it should not tell them to read PRISM-only `rule-budget.ts` or `pnpm prism:build`.
  - plan (non-blocking): AC-5's evidence ("line numbered below the header's line minus 3 and above it") cannot be checked as written; use `grep -B3` on the header.
  - plan (non-blocking): `.prism/architect/_toolkit/spec-editing.md` says writing-voice reaches an agent through CLAUDE.md and AGENTS.md preload, which stops being true after the tier move, and it sits outside Affected systems.

round 2: blocking 2
  - T12 (blocking): `.prism/review/architecture.md` cites the `Naming` heading of `code-standards.md` (line 12) and the `Review Rules` heading of `code-comments.md` (line 17), but T12's keep list and AC-13's grep name neither heading, so the 715 and 770 caps can drop them and leave the review pass pointing at nothing.
  - T1 (blocking): T4 puts a Part line inside the template's `## Tasks` comment "so it parses as nothing", but T1 never says `parseParts` strips HTML comments the way `parseTasks` does, so a plan that keeps the comment gets a phantom part and `parseParts` throws on its unassigned tasks; state it and test it.
  - T14 (non-blocking): by hand count the kept text (sizes, Limits whole, the resume table, the build report, the stack sentence) is already about 770 to 870 words, so the 950 cap leaves little for the Approval, Advancing, and Scope paragraphs plus the four sentences T14 mandates; run the awk counter on those sections before dispatch.
  - T16 (non-blocking): the 600 cap looks tight for the kept sections, with Who merges carrying the merge-bar command and the main-session flag; measure the kept sections first, and if the caps move, recompute the 140-word headroom.
  - T7 (non-blocking): the proof prints `Part 2 of 2` but never checks `## Verification` is empty, so the task can pass without doing its stated work.
  - T4 (non-blocking): part 1's marked review lines stay under `## Review` on part 2, so the stack sentence should say a line marked with another part does not satisfy the review row, nor count toward the two-round cap.
  - T1 (non-blocking): a Part line missing its colon reads as prose, so a typo silently leaves a one-part plan; consider throwing on a line that starts `Part <k> of <m>` without the grammar.

round 3: resolved 2
  - T21 (non-blocking): `install-layout.md` contradicts itself on a new unclassified canonical file, since one paragraph says the build only warns and the next says `prism:check` fails; verify against `build.ts` before dispatch, and list `.ai-skills/definitions/seed-curation.json` in T21 if the check fails, because a changed path the task does not list reports as `unlisted:`.
  - T2 (non-blocking): a part reads as merged only when the squash subject on `origin/<defaultBranch>` ends `(part <k> of <m>)`, so an edited merge subject leaves part 2 waiting with no hint; have the waiting line name the subject it looks for.
  - T4 (non-blocking): nothing says who cuts part 2's branch from `origin/<defaultBranch>` after part 1 merges, and a fresh session on the default branch reads "current part 2" with no row for the cut; add it to the stack sentence.
  - T1 (non-blocking): AC-1's evidence lists no case for the HTML-comment strip or the missing-colon Part line; name both in the test list.
  - T14 (non-blocking): the 950 and 600 caps for `workflow.md` and `git-conventions.md` are still unmeasured against the kept sections, carried from round 2.

round 4: clean
  - T8 (non-blocking): the `behavior change` and `amended` lines added to T8 are uncommitted and change `## Tasks`, so run `auto-approve.mjs --check` on the plan before committing them.
  - T21 (non-blocking): `install-layout.md` still says both that the build only warns on an unclassified canonical file and that `prism:check` fails on one; the build's `writing-voice-summary.md` seed copy is listed, so only `seed-curation.json` would report as `unlisted:` if the check does fail.
  - plan (non-blocking): the `spec-editing.md` preload sentence stays an open item for row 16, already recorded in Decisions.

## Decisions

- **This child ships as a two-PR stack, cut after T6.** Part 1 works alone: Part lines mean nothing until a plan carries them, and a plan with none reads as it does today. Part 2 is built by part 1's loop, so the plan is the first to use the cut it adds. Rejected: one PR, past the size where review gets painful, and the check cannot land before the cuts.
  - → no promotion needed (the two-PR cut is this ticket's delivery tactic, recorded by the Part lines in `## Tasks`)
- **A merged part's subject may end with GitHub's PR number.** The spec says the subject ends `(part <k> of <m>)`, but every squash subject on `main` ends ` (#<n>)` after it, as `PRISM-568: ... (part 2 of 2) (#571)` does, so a literal end match would never fire. `tasks.mjs` accepts the marker at the end or followed by ` (#<digits>)`, and requires a non-alphanumeric character after the folder name so `prism-57` never matches `PRISM-572`. This follows from the approved outcome. Rejected: having the shipping flow strip the number, which GitHub adds at merge.
  - → promoted to .prism/architect/_toolkit/plan-chain-scripts.md (the merged-part paragraph of its Tasks and subjects section, landed in part 1)
- **The spec's open items, settled by reading the files.** `seed-curation.json` needs no edit: a rule with no entry is mirrored as non-curated by default, as `workflow.md` and the other always-on rules are, and the build's unclassified warning fires once when the seed copy is new. Both `.d.mts` sidecars change, because `loadPlanState` returns parts and `analyzeBundles` takes them. `REVIEW.md` keeps citing `code-standards.md` for removal and rename completeness and for its General bullets, since T12 keeps both headings in the path-tier rule.
  - → no promotion needed (each open item was settled by reading files, and each outcome lives in the diff)
- **Cut tasks prove against caps that sum to 4,885.** Each always-on cap is the spec's target except the two raised below, so meeting every cap keeps the set under 5,000 with 115 words of headroom for later edits, such as a retro promoting into a rule; review round 1's restored `workflow.md` sentences moved the sum from 4,860 and the headroom from 140. `skill-routing.md` gets 820 in place of 750, because `routing-coverage.test.ts` pins its Named-invocation personas, Utility skills, and Onboarding intent routing sections, which the spec's targets did not count. Path-tier rules prove against their target plus 10 percent. Rejected: target-plus-slack caps summing to 4,995, which left 5 words for any later rule edit.
  - → no promotion needed (the per-rule caps were this plan's proof targets; the ceiling itself is in `.prism/architect/guides/writing-a-rule.md`)
- **`spec-editing.md` keeps its preload sentence for row 16.** After the tier move, writing-voice no longer reaches an agent through `AGENTS.md`, so the sentence in `.prism/architect/_toolkit/spec-editing.md` about reaching an agent only by preload reads stale. The file is outside Affected systems and the docs sweep belongs to row 16, so the PR body lists it as an open item. Rejected: widening Affected systems for one sentence the epic already assigns elsewhere.
  - → no promotion needed (an open item handed to child 16 and listed in the PR body)
- **`workflow.md` keeps the Limits caps, not the whole paragraph.** Measured on `main`, the sizes, the Limits paragraph, the resume table, and the build report already total about 780 words of the 950 cap set at plan time, which would leave too little for Approval, Advancing, and Scope changes. Skills cite only the caps, and `prism-plan` already holds the confirm-round and major-finding rules, so that detail goes. Rejected at plan time: raising the cap, which spends the headroom the caps decision keeps; review round 1 later raised it to 975 (see the cap Decision below).
  - → no promotion needed (the cut `workflow.md` is itself the record of what stayed)
- **Part 2 folds in two review findings on part 1's scripts as a `T1 fix:` commit.** `parseParts` accepts any whitespace after a Part line's dash, and the `bundles.mjs` waiting line says the subject's ticket matches in any case, because PR #574's review listed both and `tasks.mjs` and `bundles.mjs` sit inside Affected systems.
  - → no promotion needed (review fixes to part 1's scripts, whose behavior `plan-chain-scripts.md` already describes)
- **ADR-0035 gets a References line pointing at `writing-a-rule.md`'s tier section,** because its Tier 1 list names five rules this child moved to the path tier, so it is a doc the change makes false and follows from the approved outcome.
  - → no promotion needed (the ADR-0035 References line is itself the durable edit)
- **`lazy-artifacts.md`'s `paths:` adds `.ai-skills/registry/**`,** because the rule governs Atlas's onboarding state there by name, and a path list without it would stop loading the rule for the one file it names outside `.prism/`; this follows from the approved outcome.
  - → no promotion needed (the `paths:` entry in `lazy-artifacts.md` is itself the durable edit)
- **workflow.md cap 950 → 975:** the restored safety sentences outrank the cap; the always-on total stays under the 5,000 ceiling.
  - → no promotion needed (a proof-cap change for this plan; the restored sentences live in `workflow.md`)
- **Measured always-on total: 4,702 words, 298 under the 5,000 ceiling.** Counted by `measureAlwaysOnRules` in `rule-budget.ts` after review round 1's fixes, which drops frontmatter and splits on whitespace as the plan's awk counter does, and down from 20,644 on `main` at `d9e26742`. Round 1 restored the re-ask and scope-change stop sentences in `workflow.md` and two qualifiers in `context-reuse.md`, which moved `workflow.md` to 972, 22 over its original 950 cap and 3 under the raised 975, and `context-reuse.md` to 183. Each rule: `workflow.md` 972, `skill-routing.md` 820, `git-conventions.md` 600, `session-orientation.md` 347, `response-shape.md` 341, `followup-scope.md` 331, `context-reuse.md` 183, `core-principles.md` 144, `writing-voice-summary.md` 144, `demand-elegance.md` 106, `cross-agent-handoff-accountability.md` 102, `subagent-strategy.md` 101, `verification-before-done.md` 100, `plan-before-building.md` 95, `autonomous-bug-fixing.md` 88, `bash-output-minimization.md` 86, `pre-compaction-checkpoint.md` 72, `self-improvement-loop.md` 70. The path-tier rules land at `branch-plan.md` 1,980, `writing-voice.md` 986, `code-comments.md` 765, `code-standards.md` 703, and `lazy-artifacts.md` 227, which the count leaves out.
  - → no promotion needed (a frozen measurement; the build prints the live total on every run)

## Verification

verdict: done
base: d9e26742
head: 6b210b0e

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.phxwjgFB26/typecheck.log |
| test | pass | /tmp/tmp.phxwjgFB26/test.log |
| lint | pass | /tmp/tmp.phxwjgFB26/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.phxwjgFB26/build.log |
| spec | pass | /tmp/tmp.phxwjgFB26/spec.log |

### Failures

- none

## Review

- review round 1 at 718c6346 (part 1 of 2): clean
- review round 2 at c55f1ab0 (part 1 of 2): clean
- review round 1 at e6babfd1: 0 critical, 2 major, 6 minor, 3 nit
- review round 2 at b1dd81f1: clean

## PR Readiness

Retro: .prism/retros/prism-499/prism-572.md
