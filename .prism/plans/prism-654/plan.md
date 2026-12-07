---
title: The retro's fix ladder with a registry entry as its first rung, the proposal shape in the retro report, and the rung in lesson-promotion.md
ticket: https://github.com/HunterMcGrew/PRISM/issues/654
stage: plan
status: draft
---

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3, after T1 and T2

### T1: Put the registry rung first in the retro's review-miss step

- files: .ai-skills/skills/prism-retro/shared.md, .claude/skills/prism-retro/SKILL.md, .cursor/skills/prism-retro/SKILL.md, .claude/agents/prism-retro.md, .codex/agents/prism-retro.toml
- proof: `grep -n 'patterns.json' .ai-skills/skills/prism-retro/shared.md` prints exactly one line, numbered `2.`, that also holds `#N`, `/pull/N`, `lower-cased`, `ratchet.mjs --update`, `then a hook or lint rule, then an architect-doc rule, then a`, `{"class":"<class>","resolved":"YYYY-MM-DD","fix":"<path>"}`, and `With no person present`; `npx --no-install tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; console.log(JSON.stringify(measureSkillLoad(process.cwd(),"prism-retro")))'` prints `"bodyLines":35` and `"files":[".prism/templates/retro-report.md"]`
- proof fails on main: yes
- depends on: none

Step 2 stays one line and names `lesson-promotion.md` by neither link nor backticked path, because `measureSkillLoad` would add every line of that doc to the 117.
Regenerate the four platform copies with `pnpm --config.verify-deps-before-run=false prism:build`; never edit them by hand.

### T2: Describe the registry proposal in both report grains

- files: .prism/templates/retro-report.md, .claude/templates/retro-report.md, .codex/templates/retro-report.md, .cursor/templates/retro-report.md, templates/install/.prism/templates/retro-report.md
- proof: `grep -c 'exemplar' .prism/templates/retro-report.md` prints 2, `grep -c 'no open class' .prism/templates/retro-report.md` prints 2, `wc -l < .prism/templates/retro-report.md` prints 82, and `grep -c '^## ' .prism/templates/retro-report.md` prints the same number as `git show origin/main:.prism/templates/retro-report.md | grep -c '^## '`
- proof fails on main: yes
- depends on: none

Extend each `## Review-miss classes` placeholder inside its existing line and add no line, because the template's 82 lines are counted in the 117 and the report's headings are frozen.

### T3: Document the review-miss fix ladder in lesson-promotion.md

- files: .prism/architect/_toolkit/lesson-promotion.md, .claude/architect/_toolkit/lesson-promotion.md, .codex/architect/_toolkit/lesson-promotion.md, .cursor/architect/_toolkit/lesson-promotion.md, templates/install/.prism/architect/_toolkit/lesson-promotion.md
- proof: `grep -n '^## Review-miss fix ladder' .prism/architect/_toolkit/lesson-promotion.md` prints a line, `grep -c '](./pattern-ratchet.md)' templates/install/.prism/architect/_toolkit/lesson-promotion.md` prints at least 1, the T1 `measureSkillLoad` command prints `"totalLines":117`, `node --test scripts/ai-skills/skill-loaded-lines.test.ts` passes, `git diff --name-only origin/main...HEAD -- .prism/rules scripts/ai-skills/hooks` prints nothing while `git diff --name-only origin/main...HEAD` lists `.ai-skills/skills/prism-retro/shared.md`, and `pnpm --config.verify-deps-before-run=false prism:check` exits 0
- proof fails on main: yes
- depends on: T1, T2

Starts only after A1 (#651) merges and `origin/main` is merged into the branch, because the seed copy's `./pattern-ratchet.md` link fails crossref-lint's install relative-link pass until A1's seed copy exists.
Check every claim against `reconcile.mjs` and `pattern-ratchet.md` as written, and cite `pattern-ratchet.md` for the registry format rather than re-listing its validation.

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

## Decisions

- **A class repeats across tickets when its miss rows carry two or more distinct PR numbers.** Three rows from one PR are one ticket's habit, so the row-count threshold alone can't tell repetition across tickets. The count groups rows by trimmed, lower-cased class as `openClasses` does and reads `N`, `#N`, and a `/pull/N` URL as PR N, because the session logs `pr` in whatever form it holds. Counting every open class lost because the approved intent says "repeats across tickets".
- **The follow-up that lands an approved entry appends the resolve row, and the retro doesn't.** The class stays open until the entry exists, so a later retro still sees it if the follow-up never lands. Resolving at approval lost because it closes the class on a promise.
- **The template names the frozen field names inline, and `lesson-promotion.md` cites `pattern-ratchet.md` for them.** A run loads the template and no architect doc, so the template is the only place a run learns the shape, and the epic freezes the names. Restating the format in the architect doc lost to the cite-don't-restate rule in `.prism/rules/implementation-task-detail.md`.
- **No canonical file A5 edits names the registry path where crossref-lint resolves it.** A4 creates `.prism/patterns.json` in the same group, so a resolvable path in `lesson-promotion.md` or the template would fail crossref-lint if A5 merged first; the skill body isn't a scan root, so step 2 names it. If a merged child exempts both registry files in `isLazyOrHistoricalTarget`, or A4's registry exists on the branch, the builder may name the path plainly; A1 left that exemption to A2 or A6.
- **After A4 (#653) merges, the word `load-bearing` appears in files A5 edits only directly after a backtick or a double quote.** A4's entry counts bare copies with a one-character lookbehind, so the word must open its backticked span, and a backticked phrase with the word in its middle still counts. The builder follows this from the start, because a later merge of `origin/main` would surface any bare copy.
- **The build starts only after A1 (#651) merges and `origin/main` is merged into the branch.** The seed copy of `lesson-promotion.md` links `./pattern-ratchet.md`, and crossref-lint's install relative-link pass fails it until A1's seed copy exists. A backticked path lost because the doc's other cross-references are relative links.

## Verification

## Review

## PR Readiness

Retro:
