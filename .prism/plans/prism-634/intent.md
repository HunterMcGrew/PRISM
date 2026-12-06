---
title: Add an MVP-cut utility skill for greenfield projects
ticket: PRISM-634
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: small
---

## Problem

Starting a project from scratch needs a PRD and an MVP cut. PRISM has Parker (`prism-prd`) for the PRD and nothing for the cut: no skill, template, rule, or doc mentions an MVP. So a greenfield PRD hands `prism-intent` an initiative with every requirement at the same priority, and nobody argues for what to leave out of the first release.

Hunter ruled on 2026-12-06 that the MVP is not part of the PRD. It is a small utility skill that Parker calls, the way Clove reads `tdd`. He also ruled out a fixed "what would justify moving past the MVP" test: the agent decides that at the time.

## Proposed outcome

A persona-less utility skill, `prism-mvp-cut`, cuts the MVP for an initiative and writes `.prism/prds/<slug>-mvp.md` beside the PRD, from a new template, `.prism/templates/mvp-cut.md`.

- **Callers.** Parker offers it after finalizing a greenfield PRD. Vera offers it for a strategy priority that bets on a new product. A person can invoke it directly ("cut the MVP for X").
- **What the file holds:**
  - the riskiest assumption the MVP tests;
  - now / later / never buckets, where each later item names what would bring it in and "never" blocks scope creep;
  - slices with one checkable outcome each, where a slice that needs "and" to describe it is two slices;
  - a sizing verdict (too large, just right, too small) with named cut candidates;
  - a stakes dial: cut hard when testing an idea, ease off under a fixed mandate, and don't trim a hobby project early.
- **Slices are cut to run in parallel** wherever possible, per Hunter's rule that linear, one-at-a-time work is not efficient. Each slice has an independent outcome and touches as few shared areas as it can. A dependency is named only when one slice needs another's result. The file marks which "now" slices can start together.
- **The person decides.** The skill argues for specific cuts, and the person rules on them. Run with no person, it lists cut candidates, cuts nothing, and leaves the file a draft.
- **Handoff.** Each "now" slice becomes one intent for `prism-intent`, or one child of one epic intent.
- **No exit test.** The skill holds no fixed rule for when to move past the MVP, per Hunter's ruling.
- The file follows `.prism/rules/lazy-artifacts.md` (written only once the cut has content) and `.prism/rules/writing-voice.md`.

## Approach

Chosen: Model the skill on `tdd`: `.ai-skills/skills/prism-mvp-cut/frontmatter.yml` and `shared.md`, a `type: "utility"`, `routing: "named-only"` entry in `.ai-skills/definitions/roles.json`, no Voice block, greeting, or batteries. Add the template, one line each in Parker's and Vera's `shared.md` saying when to offer it, and a line in every list that names the utility skills: `.prism/rules/skill-routing.md` (which regenerates the `AGENTS.md` block), `.prism/architect/_toolkit/skills-ecosystem.md`, their curated install twins under `templates/install/.prism/`, and the utility table in `docs/personas.md`. Then run `pnpm prism:build`.
Rejected: The bare ID `mvp-cut` from the issue. `scripts/ai-skills/ownership.ts` lists `tdd` as the one bare ID PRISM owns, the review ignore list in `scripts/ai-skills/hooks/review/ignore.mjs` names only `prism-*` and `tdd`, and `.prism/architect/guides/writing-a-skill.md` says new PRISM skills take the prefix. A bare `mvp-cut` would need code changes in both files, and until then `prism update` and `prism eject` would treat it as a consumer's skill. Also rejected: an MVP section inside the PRD, which Hunter ruled out, and which would hide the cut from Vera and from direct use.
Unknown: none — the utility-skill registration path, its generic tests (`scripts/ai-skills/discovery-metadata.test.ts` and `persona-voice.test.ts`), the ownership check, and the spec-scope lint were read on origin/main.

## Regression surface

- **Parker's and Vera's flows.** Each gains one next-step offer. Their existing PRD and strategy steps don't change, and a reread of both bodies catches a step the edit disturbed.
- **Routing.** `named-only` routing means no auto-route misfire, and the build's generated adapters and `AGENTS.md` block show the new lines.
- **Spec-scope lint.** `pnpm prism:spec-scope-lint` resolves this branch to `plan.md`, which for a small ticket is the bare `plan-small.md` copy and names none of the spec paths above. The session adds a `## Decisions` entry naming each path and the reason before `prism-verify` runs, or `pnpm prism:check` fails.
- **Curated twins.** The install twins of `skill-routing.md` and `skills-ecosystem.md` get no drift check, so they are edited by hand in the same commit.

## Security surface

none — the change is markdown skill text, a template, and a roles entry. It adds no input handling, endpoint, secret, or script, and the skill writes one local file under `.prism/prds/`.

## Design

not needed — no UI. The skill and its template are text an agent reads.

## Acceptance criteria

- [ ] **AC-1** The skill is registered as a utility and generates for every host (REQ-1)
  - Evidence (machine): after `pnpm prism:build`, `.claude/skills/prism-mvp-cut/SKILL.md`, `.agents/skills/prism-mvp-cut/SKILL.md`, and `.cursor/skills/prism-mvp-cut/SKILL.md` exist, `roles.json` holds `{ "id": "prism-mvp-cut", "type": "utility", "routing": "named-only" }`, and no `.codex/agents/prism-mvp-cut.toml` exists · UNMET looks like: a missing adapter, a persona field on the entry, or a Codex agent file.
- [ ] **AC-2** The skill body covers the five contents: the riskiest assumption, now / later / never buckets with a trigger on every later item, single-outcome slices with the "and" test, the sizing verdict with named cut candidates, and the stakes dial with its three settings (REQ-1, REQ-2)
  - Evidence (human): read `.ai-skills/skills/prism-mvp-cut/shared.md` and tick each of the five · UNMET looks like: any of the five absent, or a fixed "move past the MVP" test present.
- [ ] **AC-3** Slices are cut for parallel work, and the MVP file marks which "now" slices can start together (REQ-3)
  - Evidence (human): the skill's slice rules say to cut slices with independent outcomes and few shared areas, and to name a dependency only when one slice needs another's result; the template has a place that groups the "now" slices that can start together · UNMET looks like: no parallel rule in the skill, or no start-together marking in the template.
- [ ] **AC-4** Given a person runs the cut, When the skill proposes cuts, Then it argues for specific cuts and the person decides; Given no person is present, Then it lists cut candidates, cuts nothing, and leaves the file a draft (REQ-2)
  - Evidence (human): the skill body states both behaviors, and the template's status field has a draft value the unattended run keeps · UNMET looks like: the skill cuts on its own, or no unattended rule.
- [ ] **AC-5** The template exists and the skill points to it rather than restating it, and the artifact lands at `.prism/prds/<slug>-mvp.md` only once it has content (REQ-1)
  - Evidence (human): `.prism/templates/mvp-cut.md` exists with a section per content item; `shared.md` names the template path and the artifact path and says the file is written only once there is content · UNMET looks like: the template's sections duplicated in the skill, or a placeholder file written up front.
- [ ] **AC-6** Each "now" slice hands off to `prism-intent` as one intent or one child of one epic intent (REQ-1)
  - Evidence (human): the skill's closing step says so · UNMET looks like: no handoff, or a handoff to another skill.
- [ ] **AC-7** Parker offers the cut after a greenfield PRD, and Vera offers it for a new-product priority (REQ-1)
  - Evidence (machine): `grep -n prism-mvp-cut .ai-skills/skills/prism-prd/shared.md .ai-skills/skills/prism-strategy/shared.md` hits once in each, in Parker's Finalize section and Vera's Policy section · UNMET looks like: either file has no hit, or Parker's line also covers brownfield.
- [ ] **AC-8** Every list that names the utility skills names this one (REQ-1)
  - Evidence (machine): `grep -ln prism-mvp-cut` hits `.prism/rules/skill-routing.md`, `AGENTS.md`, `.prism/architect/_toolkit/skills-ecosystem.md`, both twins under `templates/install/.prism/`, and `docs/personas.md`; positive control: `grep -ln '`tdd`'` hits the same six files · UNMET looks like: a file the control hits that the new grep misses.
- [ ] **AC-9** The build and checks pass (REQ-1)
  - Evidence (machine): `pnpm prism:build` leaves `git status --porcelain` empty after the commit, and `pnpm prism:check` exits 0, including the spec-scope lint and the utility-skill tests · UNMET looks like: a nonzero exit or a drift report.

## Open questions

none blocking. These defaults were taken without a grilling, for the approver to confirm or override:

1. **ID `prism-mvp-cut`, not `mvp-cut`** — the reason is under Approach.
2. **Parker offers, and doesn't auto-run.** His Finalize runs no next step unasked, so the cut is the first next step he offers after a greenfield PRD. A brownfield PRD documents what exists, so it gets no offer.
3. **Vera's trigger** is a ranked priority that bets on a new product. With no PRD yet, the cut reads her strategy section and takes its slug from the Initiatives row.
4. **No `preloads`.** `preloads` feeds a gated agent's `skills:` list, and Parker and Vera aren't gated, so the pointer is a line in each body.
5. **Triggers:** "cut the MVP", "MVP cut", "what's the MVP".
6. **Frontmatter** mirrors the PRD's: slug, the PRD path or null, the stakes-dial setting, status `draft` or `decided`, created, and lastEdited. `decided` comes only from the person's ruling, and editing a decided file needs their OK, as a finalized PRD does.
7. **No new tests.** The existing utility-skill tests cover registration, and Hunter's ruling on the exit test means there is no MVP-exit rule to test.
8. **Out of scope:** a Nora backlog mode, which is undecided.

<!--
Size: small. Every changed file is markdown, JSON, or under .prism/, so size.mjs counts no product line, no new product file, and no stop path. Hunter: "it's just a skill utility file. We could probably do that parallel, get it in with 1.0."

REQ-1 is the issue's done-when: the skill, its utility entry, Parker's and Vera's pointers, the template, and a passing build. REQ-2 is Hunter's 2026-12-06 rulings: the MVP is not part of the PRD, no fixed exit test, and the person decides. REQ-3 is Hunter's parallelization rule: cut slices to run at once wherever possible.
-->
