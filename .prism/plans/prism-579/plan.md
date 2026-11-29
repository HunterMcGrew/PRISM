---
title: Kitchen Line child 16 — release refresh
ticket: https://github.com/HunterMcGrew/PRISM/issues/579
stage: plan
status: approved
approved_by: auto
approved_at: 2026-11-28
---

> Closed: 2026-11-28

## Tasks

Group 1: T1
Group 2: T2, T3, T4, T5, T6
Group 3: T7
Group 4: T8
Group 5: T9
T10 waits on T1 to T9, and T11 waits on T10.

### T1: Rewrite the 1.0.0 changelog entry for the tree that ships

- files: CHANGELOG.md
- proof: on the extract awk '/^## \[1\.0\.0\]/{f=1;next} /^## \[/{f=0} f' CHANGELOG.md: grep -nE 'prism-code-review-(pr|self).*prism-review' prints two rows; grep -c -E 'has-minors|reviewIgnore|record.mjs|post.mjs|retro-trigger|Part <k> of <m>|5,000|merge-bar|overrides.briar|pauseBeforeCommit' prints at least 10 (0 on main); grep -n -i 'reconcile' prints only lines calling the gate removed or naming the reconcile.mjs script; grep -n 'deprecated/' prints a line; grep -cE '\]\((\.|docs/|[A-Za-z_-]+\.md)' prints 0; grep -c 'https://github.com/HunterMcGrew/PRISM/blob/main/' prints at least 1
- depends on: none

Check each claim against the owning file named in the spec's "Source of truth" paragraph, and requirement 2's update line against `scripts/ai-skills/update.ts`, not against PR bodies.
Set the `## [1.0.0]` heading date to the build date in Central time, and name that date in the build report's paragraph for the PR body.

### T2: Collapse docs/workflow.md to one review stage before the draft PR

- files: docs/workflow.md
- proof: git grep -n -E "prism-pr-review|PR review stage|\bEric\b" -- docs/workflow.md prints nothing; grep -n "prism-review" docs/workflow.md prints a line in the stages list; grep -n "retro-trigger" docs/workflow.md and grep -n -i "security" docs/workflow.md each print a line (the security grep prints nothing on main)
- depends on: none

The stage numbers after the merged review stage shift down; renumber every in-page reference to them.

### T3: Stop naming Eric and the reconcile gate in the persona and overview pages

- files: docs/personas.md, README.md, docs/overview.md, docs/ai-skills/compatibility.md
- proof: git grep -n -i -E "prism-pr-review|prism-self-review|reconcile-gate|reconcile gate|SubagentStop" -- docs/personas.md README.md docs/overview.md docs/ai-skills/compatibility.md prints nothing; git grep -n "\bEric\b" over the same files prints only lines saying the name routes to prism-review; grep -n ".ai-skills/skills/prism-review" docs/personas.md prints a line; grep -c "always loaded)" README.md prints 0
- depends on: none

`README.md` line 70 calls every rule "always loaded"; since the tiering some rules load by path or skill, so fix that tree comment too.

### T4: Update the parameterization page and the testGlobs schema description

- files: docs/parameterization.md, .ai-skills/config.schema.json
- proof: node -e "JSON.parse(require('fs').readFileSync('.ai-skills/config.schema.json','utf8'))" exits 0; grep -n "size.mjs" .ai-skills/config.schema.json prints a line; grep -c reviewIgnore, grep -c overrides.briar, and grep -c merge-bar on docs/parameterization.md each print at least 1; git grep -n -E "overrides\.eric|prism-pr-review|has-minors" -- docs/parameterization.md prints nothing; npx tsx --test scripts/ai-skills/plan-config-schema.test.ts passes
- depends on: none

The schema edit changes the `testGlobs` description string only; no key, type, or example changes.
The persona-name list near line 128 keeps Eric only as a name that routes to `prism-review`.

### T5: Fix the troubleshooting rows for the retired gate, the size deny, and Windows stages

- files: docs/troubleshooting.md
- proof: git grep -n -E "Reconcile gate|reconcile-gate" -- docs/troubleshooting.md prints nothing; grep -n -E "size: standard" docs/troubleshooting.md and grep -n "Git Bash" docs/troubleshooting.md each print a line
- depends on: none

### T6: Bring docs/what-prism-writes.md up to the shipped review, verify, and plan scripts

- files: docs/what-prism-writes.md
- proof: grep -c -E "review/record.mjs|review/post.mjs|review/ignore.mjs|review/lines.mjs|review/merge-bar.mjs|verify/record.mjs|plan/size.mjs|plan/retro-trigger.mjs" docs/what-prism-writes.md prints at least 8; git grep -n -E "reconcile-gate|has-minors" -- docs/what-prism-writes.md prints nothing; grep -n "review-misses.jsonl" docs/what-prism-writes.md prints a row naming the session, not the PR review; git grep -n -i -E "reconcile gate|SubagentStop" -- docs/what-prism-writes.md prints nothing
- depends on: none

Line 96's `.claude/settings.json` row drops the reconcile gate's `SubagentStop` registration and the reconcile gate from the switch sentence (check `templates/install/.claude/settings.json`).

### T7: Say writing-voice loads by path in spec-editing.md and its install twin

- files: .prism/architect/_toolkit/spec-editing.md, templates/install/.prism/architect/_toolkit/spec-editing.md, .claude/architect/_toolkit/spec-editing.md, .codex/architect/_toolkit/spec-editing.md, .cursor/architect/_toolkit/spec-editing.md
- proof: grep -n "writing-voice-summary.md" .prism/architect/_toolkit/spec-editing.md templates/install/.prism/architect/_toolkit/spec-editing.md prints a line for each; pnpm prism:build exits 0; diff .prism/architect/_toolkit/spec-editing.md templates/install/.prism/architect/_toolkit/spec-editing.md prints nothing
- depends on: none

`writing-voice.md` is `load: paths`, and per `.prism/architect/guides/writing-a-rule.md` a path-tier rule reaches Codex only through a skill that cites it; say exactly that, and reread the "Why this file exists" paragraphs, which rest on the old preload premise.
Name the paths `writing-voice.md` loads on as its frontmatter lists them, not as "the spec and doc trees".

### T8: Route a small intent in closing-messages.md and cover small tickets in prism-implement's architect-doc bullet

- files: .prism/architect/_toolkit/closing-messages.md, templates/install/.prism/architect/_toolkit/closing-messages.md, .claude/architect/_toolkit/closing-messages.md, .codex/architect/_toolkit/closing-messages.md, .cursor/architect/_toolkit/closing-messages.md, .ai-skills/skills/prism-implement/shared.md, .claude/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml, .cursor/skills/prism-implement/SKILL.md
- proof: grep -n "size: small" .prism/architect/_toolkit/closing-messages.md templates/install/.prism/architect/_toolkit/closing-messages.md prints a line for each; grep -n "Load the architect docs" .ai-skills/skills/prism-implement/shared.md prints a line that also names a small ticket; npx tsx --test scripts/ai-skills/skill-loaded-lines.test.ts passes; pnpm prism:build exits 0
- depends on: none

### T9: Name the no-trigger Retro value in both plan templates

- files: .prism/templates/plan.md, .prism/templates/plan-small.md, templates/install/.prism/templates/plan.md, templates/install/.prism/templates/plan-small.md, .claude/templates/plan.md, .claude/templates/plan-small.md, .codex/templates/plan.md, .codex/templates/plan-small.md, .cursor/templates/plan.md, .cursor/templates/plan-small.md
- proof: grep -n "none — no trigger" .prism/templates/plan.md .prism/templates/plan-small.md templates/install/.prism/templates/plan.md templates/install/.prism/templates/plan-small.md prints a line for each; diff <(sed -n '/^## PR Readiness/,$p' .prism/templates/plan.md) <(sed -n '/^## PR Readiness/,$p' .prism/templates/plan-small.md) prints nothing; pnpm prism:build exits 0
- depends on: none

### T10: Run the release proof and record it under ## Release proof

- files: .prism/plans/prism-579/plan.md
- proof: sed -n '/^## Release proof/,/^## [A-Z]/p' .prism/plans/prism-579/plan.md | grep -c "prism doctor" prints at least 3, and the same extract piped to grep -n "AGENTS.md" prints the fresh adopt's byte size; grep -n '"version": "1.0.0"' package.json prints a line; pnpm prism:check exits 0
- depends on: T1, T2, T3, T4, T5, T6, T7, T8, T9

Follow the spec's Release proof paragraph and PRISM-550's and PRISM-553's `## Release proof` sections: three consumers (fresh adopt, upgrade from a `37cdbd28` pack, upgrade from published `0.10.0`), each command with its exit, and the fresh adopt's `AGENTS.md` byte size.
A doctor warning about the consumer's own manifest still routing `prism-pr-review` is recorded, not failed; remove the worktree and scratch dir after.

### T11: Fix the reconcile gate, AGENTS.md size, and always-loaded rule count sentences in the adopting page

- files: docs/adopting-into-existing-repos.md
- proof: grep -c "far larger than that" and grep -c "one always-loaded rule" on docs/adopting-into-existing-repos.md each print 0; the line 45 sentence states a size that matches the byte count T10 recorded; git grep -n -i -E "prism-pr-review|prism-self-review|has-minors|reconcile-gate|reconcile gate|SubagentStop|pauseBeforeCommit|overrides\.eric" -- docs README.md prints nothing; pnpm prism:check exits 0
- depends on: T10

Line 37 drops the reconcile gate and its `SubagentStop` registration (check `templates/install/.claude/settings.json`), and line 88 names no count, for example "one of PRISM's always-loaded rules".

## Acceptance Criteria

Child 16 of the Kitchen Line epic (#499), from its `## Children` row 16 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** Given the `1.0.0` entry in `CHANGELOG.md`, When read, Then its rename table maps `prism-code-review-pr` and `prism-code-review-self` both to `prism-review`, no row or bullet names `prism-pr-review` or `prism-self-review` as a current skill, and one passage says `prism-pr-review` is retired to `.ai-skills/deprecated/` with "Eric", "review pr", and a PR URL routing to `prism-review`, plus one line for a repo that ran `update` from the unpublished `1.0.0` tree. (REQ-1, REQ-2)
  - Evidence (machine): the T1 awk extract piped to `grep -nE 'prism-code-review-(pr|self).*prism-review'` prints two rows, and piped to `grep -n 'deprecated/'` prints a line.
  - Evidence (human): every mention of `prism-pr-review` or `prism-self-review` in the entry describes a retirement or the pre-release upgrade line.
- [ ] **AC-2** Given the same entry, When read, Then the hooks section has no reconcile gate and names the review labels and verdict marker as removed; the workflow section lists the stages, the three sizes, the three review pauses, and questions going to `prism-architect` first; the review section states one fresh-subagent review, two rounds, the zero-Critical zero-Major exit, `reviewIgnore`, `review/record.mjs`, `review/post.mjs`, and the retro trigger; the lean plan, stacked parts, stage tool lists, `prism-implement` on the session's model, and the 5,000-word rule budget are covered; the config section names `reviewIgnore`, the merge bar, and the `eric` to `briar` rename under `modelTiers.overrides`; the manifest bullet tells an install to drop the `prism-pr-review` route; and `pauseBeforeCommit` is named as removed. (REQ-3 to REQ-10)
  - Evidence (machine): the T1 extract piped to `grep -c -E 'has-minors|reviewIgnore|record.mjs|post.mjs|retro-trigger|Part <k> of <m>|5,000|merge-bar|overrides.briar|pauseBeforeCommit'` prints at least 10, and piped to `grep -n -i 'reconcile'` prints only lines that call the gate removed.
  - Evidence (human): the stage list matches `docs/workflow.md` after T2, and nothing narrates the pre-release `1.0.0` state beyond requirement 2's line.
- [ ] **AC-3** Given the entry's links, When checked, Then every one is an absolute `https://github.com/HunterMcGrew/PRISM/blob/main/<path>` URL. (REQ-11)
  - Evidence (machine): the T1 extract piped to `grep -cE '\]\((\.|docs/|[A-Za-z_-]+\.md)'` prints 0, and piped to `grep -c 'https://github.com/HunterMcGrew/PRISM/blob/main/'` prints at least 1.
- [ ] **AC-4** Given `docs/workflow.md`, When read, Then one review stage (Briar, `prism-review`, a fresh subagent, two rounds) sits before the draft PR, no PR-review stage remains, stage 1 names the regression and security surfaces and the Approach lines, the retro stage says the close step always runs and the report runs on a trigger, and the page says `workflow.md` holds the sizes, limits, approvals, stops, and resume table while each stage's skill holds its steps. (REQ-12)
  - Evidence (machine): `git grep -n -E "prism-pr-review|\bEric\b" -- docs/workflow.md` prints nothing (prints lines on `main` at `c8b843dd`), and `grep -n "retro-trigger" docs/workflow.md` prints a line.
- [ ] **AC-5** Given `docs/`, `README.md`, and the `1.0.0` entry, When the spec's sweep grep runs, Then every hit that describes current behavior is gone, `docs/personas.md`'s Briar section names `prism-review` and its skill path, and Eric survives only as a name that routes to `prism-review`. (REQ-13)
  - Evidence (machine): `git grep -n -i -E "prism-pr-review|prism-self-review|has-minors|reconcile-gate|reconcile gate|SubagentStop|pauseBeforeCommit|overrides\.eric" -- docs README.md` prints nothing, and `grep -n ".ai-skills/skills/prism-review" docs/personas.md` prints a line.
  - Evidence (human): each remaining `Eric` hit in `docs/` and `README.md` says the name routes to `prism-review`.
- [ ] **AC-6** Given `docs/parameterization.md` and `.ai-skills/config.schema.json`, When read, Then the `github.owner` row does not name Eric, the `modelTiers` row and its overrides section name `overrides.briar` and the `prism-review` dispatch, the `mainSessionMayMerge` text names the merge bar with no `review:has-minors`, the `testGlobs` row and the schema description both say `size.mjs` reads the key, and a `reviewIgnore` row exists. (REQ-14, REQ-15)
  - Evidence (machine): `grep -n "size.mjs" .ai-skills/config.schema.json` prints a line (prints nothing on `main`), `grep -c -E "reviewIgnore|overrides.briar|merge-bar" docs/parameterization.md` prints at least 3, and `npx tsx --test scripts/ai-skills/plan-config-schema.test.ts` passes.
- [ ] **AC-7** Given `docs/troubleshooting.md` and `docs/what-prism-writes.md`, When read, Then the Reconcile gate row is gone, the Commit gate row names the small-size deny and its fresh-intent remedy, the Windows notes say a dispatched stage needs Git Bash, and `what-prism-writes.md` has rows for the eight review, verify, and plan scripts, a `reconcile.mjs` row with no labels, and a `review-misses.jsonl` row that says the session logs misses. (REQ-16, REQ-17)
  - Evidence (machine): T5's and T6's proofs pass.
- [ ] **AC-8** Given `docs/adopting-into-existing-repos.md`, When read, Then the line 45 sentence states the fresh adopt's `AGENTS.md` size as measured in `## Release proof`, and the line 88 sentence names no count of always-loaded rules. (REQ-18)
  - Evidence (machine): `grep -c "far larger than that" docs/adopting-into-existing-repos.md` and `grep -c "one always-loaded rule" docs/adopting-into-existing-repos.md` each print 0 (1 each on `main`).
  - Evidence (human): the size in the sentence agrees with the byte count recorded under `## Release proof`.
- [ ] **AC-9** Given `spec-editing.md`, `closing-messages.md`, `prism-implement`'s `shared.md`, and the two plan templates, each with its install twin and generated copies, When read, Then writing-voice is said to load by path with `writing-voice-summary.md` always on, Mira's row routes a `size: small` intent to implement in the session, `prism-implement` loads routes for the paths a small ticket changes, both templates' PR Readiness comments name `none — no trigger` identically, and `pnpm prism:check` reports no drift in the generated copies. (REQ-19, REQ-20, REQ-21)
  - Evidence (machine): T7's, T8's, and T9's grep proofs pass, and `pnpm prism:check` exits 0 at the branch head.
- [ ] **AC-10** Given three scratch consumers, When each runs `prism doctor` from this branch's pack (a fresh adopt, an upgrade from a `1.0.0` pack built at `37cdbd28`, and an upgrade from published `0.10.0`), Then each exits 0, `pnpm prism:check` passes, and `package.json` still reads `"version": "1.0.0"`. (REQ-22, REQ-23)
  - Evidence (machine): `## Release proof` records each command with exit 0 and the fresh adopt's `AGENTS.md` byte size, and `git diff origin/main -- package.json` prints nothing.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 2
  - plan (blocking): AC-2 (REQ-3 to REQ-10, the changelog's hooks, workflow, review, and config content) has no task proof; T1's proof covers only AC-1's rename rows and AC-3's links, and AC-2's `grep -c` count prints 0 on the current entry
  - T11 (blocking): AC-5's sweep grep over `docs README.md` is run by no task, and `docs/adopting-into-existing-repos.md` line 37 still names the reconcile gate and its `SubagentStop` registration, which no task or proof covers (`templates/install/.claude/settings.json` has neither)

round 2: blocking 1
  - T6 (blocking): `docs/what-prism-writes.md` line 96 names the reconcile gate's `SubagentStop` registration and says the brief, commit, and reconcile gates read both switches; spec requirement 17 and T6's proof name neither, and T11's sweep (`git grep ... -- docs README.md`) fails on it while T11 may not edit that file

round 3: resolved 1
  - T2 (non-blocking): the `grep -n -i "Approach"` proof already prints `docs/workflow.md` line 60 on main ("approach question"), so it cannot fail; name a stage 1 string such as the regression and security surfaces too
  - T8 (non-blocking): the `grep -n -i "small ticket"` proof already prints `shared.md` line 28 on main, so it cannot fail; point it at the architect-doc bullet on line 33
  - T6 (non-blocking): `docs/what-prism-writes.md` line 50 names `reconcile-gate.mjs` in the brief-gate row, and the `reconcile-gate|has-minors|label` proof reads "no line about reconcile.mjs"; add `git grep -c "reconcile-gate" -- docs/what-prism-writes.md` printing nothing, or T11's sweep fails on a file it cannot edit
  - T7 (non-blocking): `writing-voice.md` loads on `*.md`, `**/*.md`, `.ai-skills/skills/**`, `.prism/templates/**`, and `docs/**`, wider than the spec's "spec and doc trees"; state the paths as the rule lists them

## Decisions

- **One PR, not a stack.** The reviewer checks the release notes against the docs in one pass, and the adopting page's AGENTS.md sentence depends on the proof's measurement; a cut between the docs sweep and the changelog plus proof was rejected because neither half reads true alone. Ruled by prism-architect in place of Hunter.
  - → no promotion needed (a stack cut for this one PR, ticket-tactical; the PR body records the cut for veto)
- **Fold in the always-loaded rule count on docs/adopting-into-existing-repos.md line 88.** The "one always-loaded rule" error predates children 10 to 15 and sits on the page requirement 18 already edits; leaving it for a follow-up was rejected because the PR would ship a page it knowingly left wrong.
  - → no promotion needed (a one-time scope fold-in; the corrected sentence now lives in `docs/adopting-into-existing-repos.md`)
- **Fold in three false claims the round 1 review surfaced on pages this PR edits.** The 1.0.0 changelog named two leftover `.bak` guides where the `up010` release proof recorded four, and said PRISM always sets `project_doc_max_bytes` when `prism update` writes it only for an `AGENTS.md` over 32 KiB or an existing `.codex/config.toml`. `docs/workflow.md` let the session merge on a clean final review alone, leaving out the merge bar at the PR head and green CI that the git conventions rule requires. Each follows from the approved outcome of release notes and docs that match the shipped tree, so it goes ahead as a scope change the workflow rule allows. A follow-up was rejected because the PR would ship pages it knew were wrong.
  - → no promotion needed (a one-time scope fold-in; the corrected claims now live in `CHANGELOG.md` and `docs/workflow.md`, and the merge bar they describe is already owned by `git-conventions.md`)

## Release proof

Run 2026-11-28 at 6:24 PM Central. Three tarballs: `huntermcgrew-prism-1.0.0.tgz` packed with `pnpm pack` from this branch at `f760f248` (sha256 `7e28804d…`), the same name packed from a worktree at `37cdbd28` (sha256 `e045aa45…`, the hash PRISM-553 recorded for that tree), and `huntermcgrew-prism-0.10.0.tgz` from `npm pack @huntermcgrew/prism@0.10.0`. The two `1.0.0` tarballs share a name, so each was installed with `npm install --prefix` into its own directory. The branch tarball holds no path matching `prism-(pr|self)-review`, and the `37cdbd28` one holds 10.

Each consumer ran `git init -q -b main` and an empty commit, then `prism init --project Acme --ticket-prefix ACME --ticket-system github-issues --github-owner acme --github-repo app`, which sets no `hosts`, so all three hosts are on.

- **`fresh`**, all from the branch pack. `prism init` exited 0. `prism adopt --seed-agents-md` exited 0 (`91 no-op, 45 written`) and seeded a 541-byte `AGENTS.md`. `prism update` exited 0 (`136 no-op`) and filled its rules block: `AGENTS.md` is 30,938 bytes, under Codex's 32,768-byte default window, so update wrote no `.codex/config.toml`. `prism doctor` exited 0, printed `No issues found.` and `prism doctor: healthy.`
- **`up1`**, from the `37cdbd28` pack. `prism init` and `prism adopt` exited 0 (`91 no-op, 38 written`). `prism update` from the branch pack exited 0 (`64 no-op, 62 overwritten, 10 written, 2 removed, 1 removed-with-backup`), the backup at `.claude/hooks/reconcile-gate.mjs.bak`. `prism doctor` exited 0 and printed `prism doctor: healthy.` with one WARN: `1 manifest route(s) name an architect doc that is not on disk: _toolkit/eric-review-modes.md`. Its cause is the consumer's own `.prism/architect/manifest.json` line 13, `".claude/skills/prism-pr-review/**": "_toolkit/eric-review-modes.md"`, which update never rewrites, so it is recorded, not failed.
- **`up010`**, from the `0.10.0` pack. `prism init` and `prism adopt` exited 0 (`119 no-op, 4 written`). `prism update` from the branch pack exited 0 (`9 no-op, 55 overwritten, 68 written, 4 backed-up, 60 removed`). The four `.bak` files are `writing-a-plan.md`, `writing-a-rule.md`, `writing-a-skill.md`, and `writing-an-architect-doc.md` under `.prism/architect/guides/`, and `cmp` shows each byte-identical to the `0.10.0` tarball's seed copy, so no consumer edit was lost. `prism doctor` exited 0, printed `No issues found.` and `prism doctor: healthy.`

In all three consumers after update:

- `ls .claude/skills .cursor/skills .agents/skills .claude/agents .codex/agents | grep -cE 'prism-(pr|self)-review'` printed 0, and `prism-review` is in all five.
- `grep -c reconcile-gate` over `.claude/settings.json` and `.codex/hooks.json` printed 0.
- `.prism/.sync-manifest.json` records `"prismVersion": "1.0.0"`.

Every `prism doctor` run also printed `Version: 1.0.0 installed, 0.10.0 latest on npm.`, because `1.0.0` is not published, and the same INFO lines: the hook runtime registered for Claude Code and for Codex, git gates delivered and off with no `hooks` block, git hooks installed at `.githooks` with both `gitHooks` commands unset, and `REVIEW.md` current.

On the branch, `pnpm prism:verify-pack` printed `all 11 runtime-read path(s) present in the tarball.` and exited 0, `pnpm prism:check` exited 0, `package.json` reads `"version": "1.0.0"`, and `git diff origin/main -- package.json` prints nothing. The `37cdbd28` worktree and the scratch directory were removed after the run.

## Verification

verdict: done
base: c8b843dd
head: 6f73329f

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.ofVSLgrc2v/typecheck.log |
| lint | pass | /tmp/tmp.ofVSLgrc2v/lint.log |
| test | pass | /tmp/tmp.ofVSLgrc2v/test.log |
| build | pass | /tmp/tmp.ofVSLgrc2v/build.log |
| format | n/a: not configured | commands.format is empty in .ai-skills/config.json |
| spec | pass | /tmp/tmp.ofVSLgrc2v/spec.log |
| proofs-T1-T2-T3-T4-T6-T8 | pass | /tmp/tmp.ofVSLgrc2v/proofs.log |
| proof-T11-greps | pass | /tmp/tmp.ofVSLgrc2v/t11.log |
| proofs-T5-T7-T9-T10 | pass | /tmp/tmp.E8PWmRXXtR/proofs.log |
| proof-T4-schema-test | pass | /tmp/tmp.ofVSLgrc2v/t4-schema-test.log |
| proof-T8-loaded-lines-test | pass | /tmp/tmp.ofVSLgrc2v/t8-loaded-lines-test.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 1c7de885: 0 critical, 1 major, 1 minor, 3 nit
- review round 2 at 846e552d: clean

## PR Readiness

<!-- Fill the Retro line with the retro report's path. The retro always runs. -->

Retro: .prism/retros/prism-499/prism-579.md
