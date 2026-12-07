---
title: The retro's fix ladder with a registry entry as its first rung, the proposal shape in the retro report, and the rung in lesson-promotion.md
ticket: https://github.com/HunterMcGrew/PRISM/issues/654
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2, after T1
Group 3: T3, after T1 and T2

### T1: Put the registry rung first in the retro's review-miss step

- files: .ai-skills/skills/prism-retro/shared.md, .claude/skills/prism-retro/SKILL.md, .cursor/skills/prism-retro/SKILL.md, .claude/agents/prism-retro.md, .codex/agents/prism-retro.toml
- proof: `grep -n 'patterns.json' .ai-skills/skills/prism-retro/shared.md` prints exactly one line, numbered `2.`, and piping `grep 'patterns.json' .ai-skills/skills/prism-retro/shared.md` to `grep -cF '<s>'` prints 1 for each of `#N`, `/pull/N`, `lower-cased`, `ratchet.mjs --update`, `then a hook or lint rule, then an architect-doc rule, then a`, `{"class":"<class>","resolved":"YYYY-MM-DD","fix":"<path>"}`, `retro-report.md`, and `With no person present`; `npx --no-install tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; console.log(JSON.stringify(measureSkillLoad(process.cwd(),"prism-retro")))'` prints `"bodyLines":35` and `"files":[".prism/templates/retro-report.md"]`
- proof fails on main: yes
- depends on: none

Step 2 stays one line, names `lesson-promotion.md` by neither link nor backticked path (`measureSkillLoad` would add that doc's lines to the 117), and points a registry proposal at the shape in the report template's `## Review-miss classes` line, which holds on a run with no report too.
Check `ratchet.mjs --update` against A1's engine as merged, and regenerate the platform copies with `pnpm --config.verify-deps-before-run=false prism:build`, never by hand.

### T2: Describe the registry proposal in both report grains

- files: .prism/templates/retro-report.md, .claude/templates/retro-report.md, .codex/templates/retro-report.md, .cursor/templates/retro-report.md, templates/install/.prism/templates/retro-report.md
- proof: `grep -c 'exemplar' .prism/templates/retro-report.md` prints 2, `for f in id regex flags globs lintRule replacement exemplar reason; do grep 'exemplar' .prism/templates/retro-report.md | grep -c "\`$f\`"; done` prints 2 eight times, `grep -c 'no open class' .prism/templates/retro-report.md`, `grep -c 'reconcile.mjs --classes' .prism/templates/retro-report.md`, and `grep -c 'resolve row appended' .prism/templates/retro-report.md` each print 2, `wc -l < .prism/templates/retro-report.md` prints 82, and `grep -c '^## ' .prism/templates/retro-report.md` prints the same number as `git show origin/main:.prism/templates/retro-report.md | grep -c '^## '`
- proof fails on main: yes
- depends on: T1

Extend each `## Review-miss classes` placeholder inside its existing line and add no line, because the template's 82 lines are counted in the 117 and the report's headings are frozen.
Regenerate the template mirrors and the seed copy with `pnpm --config.verify-deps-before-run=false prism:build`, never by hand.

### T3: Document the review-miss fix ladder in lesson-promotion.md

- files: .prism/architect/_toolkit/lesson-promotion.md, .claude/architect/_toolkit/lesson-promotion.md, .codex/architect/_toolkit/lesson-promotion.md, .cursor/architect/_toolkit/lesson-promotion.md, templates/install/.prism/architect/_toolkit/lesson-promotion.md
- proof: `grep -n '^## Review-miss fix ladder' .prism/architect/_toolkit/lesson-promotion.md` prints a line, `grep -c '](./pattern-ratchet.md)' templates/install/.prism/architect/_toolkit/lesson-promotion.md` prints at least 1, the T1 `measureSkillLoad` command prints `"totalLines":117`, `npx --no-install tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` reports `fail 0`, `git diff --name-only origin/main...HEAD -- .prism/rules scripts/ai-skills/hooks` prints nothing while `git diff --name-only origin/main...HEAD` lists `.ai-skills/skills/prism-retro/shared.md`, `pnpm --config.verify-deps-before-run=false prism:crossref-lint` exits 0, and `pnpm --config.verify-deps-before-run=false prism:check` exits 0
- proof fails on main: yes
- depends on: T1, T2

Starts only after A1 (#651) merges and `origin/main` is merged into the branch, because the seed copy's `./pattern-ratchet.md` link fails crossref-lint's install relative-link pass until A1's seed copy exists.
Check every claim against `reconcile.mjs` and `pattern-ratchet.md` as written, cite `pattern-ratchet.md` for the registry format rather than re-listing its validation, and regenerate the mirrors and seed copy with `pnpm --config.verify-deps-before-run=false prism:build`.

## Acceptance Criteria

Child A5 of the I1 pattern-ratchet epic (#649), from its `## Children` row A5 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** Given an open review-miss class whose log rows, grouped by trimmed, lower-cased class, name two or more distinct PRs once `N`, `#N`, and a `/pull/N` URL all read as PR N, When the retro's close step runs, Then the first fix it proposes is a pattern-registry entry. (REQ-1)
  - Evidence (machine): `grep -n 'patterns.json' .ai-skills/skills/prism-retro/shared.md` prints step 2, which names the registry entry before the hook or lint rung, the two-PR test, the class normalization, and the `#N` and `/pull/N` forms · UNMET looks like: no hit, a hit outside step 2, or a step 2 that compares `pr` values as raw strings.
- [ ] **AC-2** Given an open class that fails the two-PR test or that no regex over a set of globs can catch, When the retro proposes its fix, Then it takes the next rung in today's order (hook or lint rule, architect-doc rule, `REVIEW.md` or pass-file line, written reason) and its report line says why the registry rung did not fit. (REQ-2)
  - Evidence (machine): step 2 of `shared.md` still holds `then a hook or lint rule, then an architect-doc rule, then a` in that order and says a class that skips the registry says why on its line · UNMET looks like: a rung dropped or reordered, or no reason required.
- [ ] **AC-3** Given either grain of the retro report template, When a reader looks at `## Review-miss classes`, Then it says a registry proposal follows its class line as one fenced JSON object holding `id`, `regex`, optional `flags`, `globs`, optional `lintRule`, `replacement`, `exemplar`, and `reason`, with an `exemplar` git tracks. (REQ-3)
  - Evidence (machine): `grep -c 'exemplar' .prism/templates/retro-report.md` prints 2 (0 on `main`), and each hit's line names all eight field names · UNMET looks like: a count below 2 or a field missing from either grain.
- [ ] **AC-4** Given a registry proposal the person approves, When the retro commits, Then it writes neither `.prism/patterns.json` nor its baseline and appends no resolve row for that class, which a follow-up appends with `fix` set to `.prism/patterns.json` after adding the entry and running `ratchet.mjs --update`; with no person present it lists proposals as open items and appends nothing. (REQ-4)
  - Evidence (machine): step 2 of `shared.md` holds `ratchet.mjs --update` and says the entry never goes into the registry or its baseline from the retro, and step 5's commit path list names no `patterns` file · UNMET looks like: the retro told to write the registry, or a resolve row on approval.
- [ ] **AC-5** Given `lesson-promotion.md`, When a reader opens it, Then its scope statement covers how an open review-miss class gets its fix, and a `## Review-miss fix ladder` section after `## Lessons` gives the rung order with its reason, when the registry rung fits, what each proposal field holds beyond `pattern-ratchet.md`'s own rules, why the retro proposes and never writes, how an approved entry lands and closes its class, and what a skipped rung's line says. (REQ-5)
  - Evidence (machine): `grep -n '^## Review-miss fix ladder' .prism/architect/_toolkit/lesson-promotion.md` prints a line, and the seed copy holds a `](./pattern-ratchet.md)` link · UNMET looks like: no section or no relative link.
  - Evidence (human): every claim in the section matches `reconcile.mjs` and `pattern-ratchet.md` as written, and none re-lists the registry's validation rules.
- [ ] **AC-6** Given the change, When `measureSkillLoad` runs for `prism-retro`, Then it reports 117 lines, 35 of body and `.prism/templates/retro-report.md` as the only counted file, with no `OVER_CAP_ALLOWLIST` entry for the skill. (REQ-6)
  - Evidence (machine): the T1 `measureSkillLoad` command prints `"totalLines":117` and `"files":[".prism/templates/retro-report.md"]`, and `grep -n 'prism-retro' scripts/ai-skills/skill-loaded-lines.test.ts` prints nothing · UNMET looks like: a total above 117, `lesson-promotion.md` in `files`, or an allowlist entry.
- [ ] **AC-7** Given both report grains and the review-misses log, When compared with `main`, Then every report heading is unchanged and the miss-row and resolve-row shapes are unchanged. (REQ-7)
  - Evidence (machine): `grep -c '^## '` on the template prints the same number on the branch and on `origin/main`, `wc -l` prints 82, and step 2 still holds `{"class":"<class>","resolved":"YYYY-MM-DD","fix":"<path>"}` · UNMET looks like: a heading count or line count that moved, or a changed resolve-row span.
- [ ] **AC-8** Given the branch diff, When listed, Then it changes no `load: always` rule and no runtime module under `scripts/ai-skills/hooks/`. (REQ-8)
  - Evidence (machine): `git diff --name-only origin/main...HEAD -- .prism/rules scripts/ai-skills/hooks` prints nothing, while the same diff without paths lists `.ai-skills/skills/prism-retro/shared.md` as the positive control · UNMET looks like: any path under either directory.
- [ ] **AC-9** Given the branch head with A1 merged in, When `pnpm prism:check` runs, Then it passes whether or not A4 (#653) has merged. (REQ-9)
  - Evidence (machine): `pnpm --config.verify-deps-before-run=false prism:check` exits 0 at the head · UNMET looks like: a crossref-lint failure on the seed's `./pattern-ratchet.md` link, a skill-load failure, or a mirror drift.

## Challenge

round 1: blocking 1
  - T3 (blocking): the proof `node --test scripts/ai-skills/skill-loaded-lines.test.ts` cannot pass before or after the change; it exits 1 with `ERR_MODULE_NOT_FOUND` for `scripts/ai-skills/lib/skill-loaded-lines` and `ℹ pass 0` / `ℹ fail 1`, while `npx --no-install tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` exits 0 with `ℹ pass 9` / `ℹ fail 0`, so name the tsx form
  - T3 (non-blocking): `pnpm --config.verify-deps-before-run=false prism:check` is an aggregate proof and was not run; a single-purpose check such as `pnpm prism:crossref-lint` covers the seed-link risk the task names
  - T1, T2 (non-blocking): the two tasks are separate parallel groups in `bundles.mjs`, and a `prism:build` run by T1 also regenerates T2's template mirrors and ends in `prism:test`, so the other task's half-edited state can be copied or tested; T2 and T3 say nothing about regenerating their mirrors, so add that line or serialize T2 after T1
  - T2 (non-blocking): the proof counts `exemplar` hits but never checks that each hit's line names all eight field names, which AC-3 requires; add a grep per field name
  - plan (non-blocking): the proposal shape lives only in the report template, and step 2 runs with no report when `retro-trigger.mjs` exits 1, so a class opened by earlier PRs' rows has no stated shape on that run; have step 2 point at the template's `## Review-miss classes` text
  - T1 (non-blocking): step 2 asserts `ratchet.mjs --update`, but A1 (#651) is open and `pattern-ratchet.md` and `scripts/ai-skills/hooks/patterns` do not exist yet, so only T3's gotcha tells the builder to check the flag; add the same check to T1
round 2: resolved 1
  - T1 (non-blocking): the proof's list of strings the step-2 line must hold is read by eye, and `Review-miss classes` and `With no person present` already hold on main, so the pointer to the template's `## Review-miss classes` shape can be dropped and the proof still passes; add a `grep -c` per string and one token only the pointer carries
  - T2 (non-blocking): the proof cannot fail if a builder drops the placeholder's existing half (`reconcile.mjs --classes`, `resolve row appended`), because only `no open class` and the line count are checked; add a `grep -c` for each, as T1 does for step 2
  - T1, T3 (non-blocking): `pnpm --config.verify-deps-before-run=false prism:crossref-lint` exits 127 in this worktree with `sh: line 1: tsx: command not found`, because it has no `node_modules` (`npx --no-install tsx` works only by resolving the main checkout's); the `prism:build` and `prism:check` steps fail the same way until the builder runs an install, so `blocked` is the likely first report
  - T3 (non-blocking): `pnpm --config.verify-deps-before-run=false prism:check` is an aggregate proof and was not run; AC-9 grades it, so keep it and let the single-purpose `prism:crossref-lint` carry the seed-link check
  - plan (non-blocking): nothing in the task graph holds T1 or T2 until A1 (#651) merges; the prerequisite sits in T3's gotcha and a Decision, and `origin/main` at 1d6c11ab has no `scripts/ai-skills/hooks/patterns`, so a build that starts at approval cannot check `ratchet.mjs --update` or build the seed link; have the epic's merge order or the session hold dispatch until A1 lands
  - plan (non-blocking): `docs/ai-skills/iris.md` says Iris "logs it resolved only when a person approves", which is no longer true for a registry proposal, whose resolve row the follow-up appends; the spec calls that doc unchanged, so record in a Decision that A3 owns correcting the sentence

## Decisions

- **A class repeats across tickets when its miss rows carry two or more distinct PR numbers.** Three rows from one PR are one ticket's habit, so the row-count threshold alone can't tell repetition across tickets. The count groups rows by trimmed, lower-cased class as `openClasses` does and reads `N`, `#N`, and a `/pull/N` URL as PR N, because the session logs `pr` in whatever form it holds. Counting every open class lost because the approved intent says "repeats across tickets".
  - → promoted to `.prism/architect/_toolkit/lesson-promotion.md`, under Review-miss fix ladder (the two-PR test and the PR-form normalization), and to step 2 of `.ai-skills/skills/prism-retro/shared.md`
- **The follow-up that lands an approved entry appends the resolve row, and the retro doesn't.** The class stays open until the entry exists, so a later retro still sees it if the follow-up never lands. Resolving at approval lost because it closes the class on a promise.
  - → promoted to `.prism/architect/_toolkit/lesson-promotion.md`, under Review-miss fix ladder (the follow-up appends the resolve row, and the class stays open until then)
- **The template names the frozen field names inline, and `lesson-promotion.md` cites `pattern-ratchet.md` for them.** A run loads the template and no architect doc, so the template is the only place a run learns the shape, and the epic freezes the names. Restating the format in the architect doc lost to the cite-don't-restate rule in `.prism/rules/implementation-task-detail.md`.
  - → no promotion needed (the template's `## Review-miss classes` line holds the field names and `lesson-promotion.md` cites `pattern-ratchet.md` for them, and the cite-don't-restate rule already lives in `.prism/rules/implementation-task-detail.md`)
- **No canonical file A5 edits names the registry path where crossref-lint resolves it.** A4 creates `.prism/patterns.json` in the same group, so a resolvable path in `lesson-promotion.md` or the template would fail crossref-lint if A5 merged first; the skill body isn't a scan root, so step 2 names it. If a merged child exempts both registry files in `isLazyOrHistoricalTarget`, or A4's registry exists on the branch, the builder may name the path plainly; A1 left that exemption to A2 or A6.
  - → no promotion needed (a constraint on this merge window: the registry path appears in `lesson-promotion.md` only inside a JSON span that crossref-lint does not resolve, and `prism-check` passes on ubuntu at the head)
- **After A4 (#653) merges, the word `load-bearing` appears in files A5 edits only directly after a backtick or a double quote.** A4's entry counts bare copies with a one-character lookbehind, so the word must open its backticked span, and a backticked phrase with the word in its middle still counts. The builder follows this from the start, because a later merge of `origin/main` would surface any bare copy.
  - → no promotion needed (A4's counter owns the rule, and the added lines outside the plan folder hold no bare copy)
- **The build starts only after A1 (#651) merges and `origin/main` is merged into the branch.** The seed copy of `lesson-promotion.md` links `./pattern-ratchet.md`, and crossref-lint's install relative-link pass fails it until A1's seed copy exists. A backticked path lost because the doc's other cross-references are relative links.
  - → no promotion needed (a sequencing constraint that ended when A1 merged as `d062af51` and `origin/main` was merged into the branch)
- **Step 2 points a registry proposal at the template's `## Review-miss classes` shape.** The close step also runs with no report when `retro-trigger.mjs` exits 1, and the template is the only place a run learns the proposal's fields, so the pointer keeps the shape on that run. The template is already the skill's one counted file, so the pointer costs no measured line; restating the fields in step 2 lost because it would copy the template.
  - → promoted to `.ai-skills/skills/prism-retro/shared.md`, step 2 (the `## Review-miss classes` line of the template gives the proposal's shape, and a class line and its JSON go in the `retro:` commit body when no report is written)
- **The skill-load proof runs through `tsx`, not plain `node --test`.** The test imports `lib/skill-loaded-lines` without an extension, which plain node can't resolve, and `run-tests.ts` runs tests through tsx. The spec's Measurement paragraph still names `node --test`; the plan's command is the one to run.
  - → no promotion needed (the proof command is plan-local, and `run-tests.ts` already runs these tests through `tsx`)
- **`docs/ai-skills/iris.md` stays as it is.** Its line that Iris logs a class resolved only when a person approves remains true, because approval is still required and the follow-up adds a second condition. Editing it here lost because the epic gives the user docs to A3 (#656), and the line isn't wrong.
  - → no promotion needed (the Decision records a non-change, and the retro report's Action Items hands the sentence to A3 (#656))
- **`.ai-skills/skills/prism-retro/**` routes to `_toolkit/lesson-promotion.md` in `.prism/architect/manifest.json`, `.prism/architect/_toolkit/manifest.base.json`, and `templates/install/.prism/architect/_toolkit/manifest.base.json`.** These three paths sit outside the spec's Affected systems. Skill step 2 and the doc's fix ladder state the same rungs and tests, so they drift unless an edit to the skill loads the doc, as the `prism-audit` and `prism-refactor-scout` routes already do for their workflow docs. `manifest.stub.json` stays unchanged. prism-architect fit verdict: follows from the approved outcome.
  - → promoted to `.prism/architect/manifest.json`, `.prism/architect/_toolkit/manifest.base.json`, and `templates/install/.prism/architect/_toolkit/manifest.base.json` (the `.ai-skills/skills/prism-retro/**` route to `_toolkit/lesson-promotion.md`)

## Verification

verdict: done
base: d062af51
head: 1f0c4d9a

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.DOfuBOLF9g/typecheck.log |
| lint | pass | /tmp/tmp.DOfuBOLF9g/lint.log |
| test | pass | /tmp/tmp.DOfuBOLF9g/test.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.DOfuBOLF9g/build.log |
| spec | pass | /tmp/tmp.DOfuBOLF9g/spec.log |

### Failures

- none

## Review

- review round 1 at a23dfcb1: 0 critical, 1 major, 2 minor, 2 nit
- review round 2 at 268e8f83: clean

## PR Readiness

Retro: .prism/retros/prism-649/prism-654.md
