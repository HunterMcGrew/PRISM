---
title: Proof bar in the acceptance-criteria template
ticket: https://github.com/HunterMcGrew/PRISM/issues/659
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Acceptance Criteria

Child B2a of the evidence-over-code epic (#650), from its `## Children` row B2a and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. Probes compare against `3c9ec681`, the last commit before this plan, where the template still holds the old tag.

- [ ] **AC-1** The Gradeability Bar's format block reads `Evidence (<machine|human>, <kind>): <procedure> → <expected observation> · UNMET looks like: <failure signature>`, and its prose spells the tag lower-case with a comma and one space, as in `Evidence (machine, test):`. (REQ-1)
  - Evidence (machine, log): `grep -cF 'Evidence (<machine|human>, <kind>):' .prism/templates/acceptance-criteria.md` and `grep -cF 'Evidence (machine|human):' .prism/templates/acceptance-criteria.md` → the first prints 1 or more and the second prints 0; the second, run on `git show 3c9ec681:.prism/templates/acceptance-criteria.md`, prints 1 · UNMET looks like: the first prints 0, or the second prints 1 or more at head
- [ ] **AC-2** The template defines the four kinds as list items, each saying what its Evidence line names: `test` a repo path the writing task lists, `measurement` a bound and, for a relative bound, the before value with its base sha, `capture` a saved path or an `https` URL, and `log` a command and its expected line, with a positive control on an absence probe. (REQ-2)
  - Evidence (machine, log): `grep -cE '^- \*\*.(test|measurement|capture|log).\*\*' .prism/templates/acceptance-criteria.md` prints 4, and piping each kind's line from `grep -E '^- \*\*.<kind>.\*\*'` into `grep -c` prints 1 for `test`/`repo path`, `measurement`/`base sha`, `capture`/`https`, and `log`/`positive control` · UNMET looks like: a count other than 4, or any pair printing 0
- [ ] **AC-3** A `human` Evidence line takes `capture` only and names where the artifact is saved, with the reason that a person grades an artifact and never the code. (REQ-3)
  - Evidence (machine, log): `grep -cE 'human. Evidence line takes .capture. only' .prism/templates/acceptance-criteria.md` prints 1 or more and `grep -cE 'Evidence \(human, (test|measurement|log)\)' .prism/templates/acceptance-criteria.md` prints 0; positive control: `grep -cF 'Evidence (human, capture)' .prism/templates/acceptance-criteria.md` prints 1 or more · UNMET looks like: the first count is 0, the second is 1 or more, or the control prints 0
- [ ] **AC-4** The template maps today's evidence onto the kinds: `inspected` file-state evidence is `log`; a behavior-still-holds criterion is `log` unless a `preserves behavior: yes` task lists its test file; an intent's criteria default to `log`; every other `test` fails on the base commit and passes at head; and a `human` prose-reading line becomes a `machine, log` probe with a positive control for placement or presence, a criterion cut to what a check can confirm with that check as its Evidence line for tone or quality, and a `machine, log` over the saved transcript for agent behavior. (REQ-4)
  - Evidence (machine, log): for each pattern in `preserves behavior: yes`, `default to .log.`, `fails on the base commit and passes at head`, `placement or presence`, `what a check can confirm`, `becomes its Evidence line`, `log. over the saved transcript`, run `grep -ciE '<pattern>' .prism/templates/acceptance-criteria.md` → each prints 1 or more at head and 0 on `git show 3c9ec681:.prism/templates/acceptance-criteria.md` · UNMET looks like: any phrase prints 0 at head
- [ ] **AC-5** Rule 3 of the Gradeability Bar says a behavioral criterion takes `test`, `measurement`, `capture`, or a `log` of a run, and keeps a file-state `log` for non-behavioral constraints. (REQ-5)
  - Evidence (machine, log): `grep -E '^3\. ' .prism/templates/acceptance-criteria.md | grep -c 'measurement.*capture.*of a run.*non-behavioral'` → prints 1 at head and 0 on `git show 3c9ec681:.prism/templates/acceptance-criteria.md` · UNMET looks like: prints 0 at head
- [ ] **AC-6** Every Evidence line in the template names a kind and carries an UNMET signature, the bar's examples cover all four kinds, and the `human, capture` example names a saved artifact. (REQ-6)
  - Evidence (machine, log): `grep -E 'Evidence \(' .prism/templates/acceptance-criteria.md | grep -vE 'Evidence \((machine|human), (test|measurement|capture|log)\)|Evidence \(<machine'` prints nothing (positive control: the same pipe on `git show 3c9ec681:.prism/templates/acceptance-criteria.md` prints the legacy `Evidence (machine):` line); `grep -oE 'Evidence \((machine|human), (test|measurement|capture|log)\)' .prism/templates/acceptance-criteria.md | sort -u` prints the four pairs `(human, capture)`, `(machine, log)`, `(machine, measurement)`, `(machine, test)`; `grep -E '^ *- Evidence \(' .prism/templates/acceptance-criteria.md | grep -vc 'UNMET looks like:'` prints 0; `grep -F 'Evidence (human, capture)' .prism/templates/acceptance-criteria.md | grep -cE '\.(png|jpg|webm|mp4)|https://'` prints 1 or more · UNMET looks like: any line from the first pipe, fewer than four pairs, a nonzero third count, or a zero fourth count
- [ ] **AC-7** The Acceptance Criteria Format section of `plan-authoring.md` describes the two-part tag and the `human`-takes-`capture` limit, names the template as the home of the proof kinds and their bars, doesn't enumerate the four kinds, and adds no heading. (REQ-7)
  - Evidence (machine, log): in `.prism/architect/_toolkit/plan-authoring.md`, `grep -cF 'Evidence (<machine|human>, <kind>)'` prints 1 or more, `grep -cE 'capture. only'` prints 1 or more, `grep -ci 'proof kinds'` prints 1 or more, `grep -c 'measurement'` prints 0 (positive control: the same grep on the template prints 1 or more), `grep -cE 'tagged .machine. or .human.'` prints 0 (1 on `git show 3c9ec681:.prism/architect/_toolkit/plan-authoring.md`), and `grep -c '^#'` prints the same count as on that `3c9ec681` copy · UNMET looks like: any of those counts differs
- [ ] **AC-8** The host copies of both files and the install copy of the template come from `pnpm prism:build`, the curated install copy of `plan-authoring.md` carries the same edit by hand with its existing curation differences kept, and `pnpm prism:check` passes. (REQ-8)
  - Evidence (machine, log): on a clean tree at head, `pnpm prism:build` exits 0 and `git status --short` afterwards prints nothing; `diff -q` of each source against its `.claude/`, `.codex/`, and `.cursor/` copy, and of the template against `templates/install/.prism/templates/acceptance-criteria.md`, prints nothing; `diff .prism/architect/_toolkit/plan-authoring.md templates/install/.prism/architect/_toolkit/plan-authoring.md` prints the same output as that diff over the two files' `git show 3c9ec681:` copies, and `grep -cF 'Evidence (<machine|human>, <kind>)' templates/install/.prism/architect/_toolkit/plan-authoring.md` prints 1 or more; `pnpm prism:check` exits 0 · UNMET looks like: the build leaves a changed file, a `diff -q` line, a source-to-seed diff that differs from the base one, a zero count, or a nonzero exit
- [ ] **AC-9** The change touches only the ten Affected systems paths and this plan folder, so `.prism/templates/intent.md`, `prism-intent`, `.prism/rules/acceptance-criteria.md`, every `load: always` rule, other plans, and the fixtures stay as written. (REQ-9)
  - Evidence (machine, log): `git diff --name-only $(git merge-base origin/main HEAD) HEAD` → prints only the ten paths in the spec's Affected systems block and paths under `.prism/plans/prism-659/`, and the list includes `.claude/templates/acceptance-criteria.md` and `.claude/architect/_toolkit/plan-authoring.md` (positive control that the build wrote the copies) · UNMET looks like: any other path, or either control path missing

## Tasks

Group 1: T1
Group 2: T2

### T1: Rewrite the Gradeability Bar with the proof kinds

- files: .prism/templates/acceptance-criteria.md, .claude/templates/acceptance-criteria.md, .codex/templates/acceptance-criteria.md, .cursor/templates/acceptance-criteria.md, templates/install/.prism/templates/acceptance-criteria.md
- proof: the AC-1 through AC-6 probes print their expected output, and `pnpm prism:build` exits 0 with `git status --short` listing only this task's five files
- depends on: none

Each kind is one list item opening `- **` and the backticked kind, which the AC-2 probe reads; the tone-or-quality branch cuts the criterion to what a check can confirm, and that check becomes its Evidence line, so every criterion keeps one.
Edit only the source and let `pnpm prism:build` write the four copies; the Gherkin and checklist sections keep their criterion-text examples.

### T2: Describe the two-part tag in plan-authoring.md

- files: .prism/architect/_toolkit/plan-authoring.md, .claude/architect/_toolkit/plan-authoring.md, .codex/architect/_toolkit/plan-authoring.md, .cursor/architect/_toolkit/plan-authoring.md, templates/install/.prism/architect/_toolkit/plan-authoring.md
- proof: the AC-7 probes and AC-8's host-copy and source-to-seed diff probes print their expected output, `pnpm prism:build` exits 0 with `git status --short` listing only this task's five files, and `pnpm prism:check` exits 0
- depends on: T1

Point at the template for the kinds and their bars rather than listing the four tokens, which would be re-enumeration drift under `.prism/rules/architect-doc-verification.md`; check each claim against the template as T1 left it.
The install-seed copy is `curated` in `.ai-skills/definitions/seed-curation.json`, so the build skips it: apply the same paragraph edit to it by hand and keep its existing curation differences.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 2
  - T2 (blocking): `templates/install/.prism/architect/_toolkit/plan-authoring.md` is listed under `curated` in `.ai-skills/definitions/seed-curation.json`, and the build skips curated files, so `pnpm prism:build` never writes it; the gotcha "let the build write it" leaves it stale, and `commit.mjs` exits 1 on a listed path with no change; hand-edit that twin with the same minimum edit and add a probe for it to AC-8
  - T1 (blocking): the AC-3 probe `grep -cE 'human. line takes .capture. only'` prints 0 on the spec's own wording "A `human` Evidence line takes `capture` only", because "Evidence" sits between `human` and `line`; make the probe `human. Evidence line takes .capture. only` or fix the wording in both
  - plan (non-blocking): the T1 proof (`pnpm prism:build`, which ends by running `pnpm run prism:test`) and the T2 and AC-8 proof (`pnpm prism:check`) are aggregate commands, left unrun; narrow each to the task's own check

round 2: blocking 1
  - T2 (blocking): the proof names the AC-8 and AC-9 probes, which only hold on committed work: AC-8 needs `git status --short` empty "at head" and AC-9 diffs `merge-base..HEAD`, so before T2's commit the tree lists T2's five files and `.claude/architect/_toolkit/plan-authoring.md` is absent from the diff; reword T2's proof to the pre-commit form (the AC-7 probes, the host-copy and seed diffs, `pnpm prism:build` exit 0 with `git status --short` listing only T2's five files, as T1's proof does) and leave the AC-8 and AC-9 head checks to verify
  - plan (non-blocking): AC-7 says the doc "lists none of the kind tokens", but Requirement 7 has it say `human` takes `capture` only, so `capture` is present and a verifier reading the sentence literally grades it unmet; say it does not enumerate the four kinds, which is what the `measurement` count of 0 checks
  - plan (non-blocking): the build and check proofs stay aggregate and unrun, kept by the Decision on proofs; the single-purpose probes all ran

round 3: resolved 1
  - plan (non-blocking): the T1 proof's `pnpm prism:build` and the T2 proof's `pnpm prism:build` and `pnpm prism:check` are aggregate and unrun, kept by the Decision on proofs; the single-purpose probes ran on the base tree
  - AC-4 (non-blocking): the phrase `default to` and the phrase `saved transcript` are generic enough that incidental wording satisfies the probe, so it checks presence and not the mapping; pair each with the surrounding words the spec's Requirement 4 uses
  - AC-3 (non-blocking): the first probe says it prints 1 but only a 0 is graded unmet, so a second matching line prints 2 and the verdict is ambiguous; say 1 or more

## Decisions

- **B1's `preserves behavior` field isn't on main yet.** #658 (B1, still open) adds the `preserves behavior: yes` task field this template describes, and B2a builds in parallel against the epic spec's spelling. If B1 merges before review, merge `origin/main` into this branch first, so review reads the template beside the live field. Waiting for B1 before building lost because the epic puts both children in group 1.
  - → no promotion needed (a merge-order note for this PR; the field's spelling lives in the epic spec)
- **Scope change: the template carries the proof kinds, not the intent skill.** #659's "Done when" says the intent skill asks for a proof kind on every criterion. The epic spec overrides that, because `prism-intent` loads 118 of its 120 lines with its template, and its criteria line already says an Evidence line follows the acceptance-criteria template, so the kinds reach every intent through the template. List this in the PR body so Hunter can veto it. An `OVER_CAP_ALLOWLIST` entry for `prism-intent` lost because it spends budget restating what the template holds.
  - → no promotion needed (a one-time scope call on this ticket; the kinds' home is the template, which `plan-authoring.md` already names)
- **The tone-or-quality branch keeps one Evidence line.** Winston's fit review round 2 asks Requirement 4's tone-or-quality branch to read that the criterion is cut to what a check can confirm and that check becomes its Evidence line, because every criterion keeps one Evidence line. The spec's "gets no Evidence line" read alone would leave a criterion with none, which the Gradeability Bar's opening sentence forbids.
  - → promoted to .prism/templates/acceptance-criteria.md
- **Proofs are probes, not a new test file.** No test pins the template's text, and the spec's Affected systems names no test file, so each task proves itself with the criteria's grep probes against `3c9ec681` plus the build and check runs. A test that pins template prose lost because it would fail on every wording edit and adds a file outside Affected systems. T1 keeps `pnpm prism:build` and T2 keeps `pnpm prism:check` despite challenge round 1's note that both are aggregate runs, because the build is what writes T1's copies and Requirement 8 names the check.
  - → no promotion needed (a ticket-local choice of proofs; no rule changes)
- **The curated install copy of `plan-authoring.md` is a hand edit.** `.ai-skills/definitions/seed-curation.json` lists it as `curated`, which the build skips on write and compare, so the spec's Copies paragraph and Requirement 8 ("never edited by hand") don't hold for that one file. T2 applies the paragraph edit to it by hand, as the curated-twin rule in `.prism/architect/_toolkit/install-layout.md` asks, and AC-8 checks the source-to-seed diff is unchanged from base. Leaving it to the build lost because the build never writes it, so the consumer copy would keep the old tag with every gate green.
  - → no promotion needed (`install-layout.md` already assigns curated seed copies to the author)

## Verification

verdict: done
base: 1b968cf0
head: 1e5e4393

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.pZMw6WLm8n/prism:check-types.log |
| test | pass | /tmp/tmp.pZMw6WLm8n/prism:test.log |
| lint | pass | /tmp/tmp.pZMw6WLm8n/prism:crossref-lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.pZMw6WLm8n/prism:build.log |
| spec | pass | /tmp/tmp.pZMw6WLm8n/prism:check.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at d8d0e3a0: clean
- review round 2 at 2e5d7ee7: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/prism-650/prism-659.md
