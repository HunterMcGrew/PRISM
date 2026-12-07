---
title: Make Nora PRISM's product manager
ticket: PRISM-635
stage: spec
status: draft
---

## Requirements

1. `buildRoleMap` accepts a persona role that declares `"sharesPersonaWith": "<skill id>"`, naming the role that owns the persona name. It still fails the build on two roles that own one name, and on a sharing role whose target is missing, is itself, carries a different persona, has no persona, or shares in turn (REQ-9, AC-1, AC-15).
2. A test fails when a sharing role's frontmatter `description` carries its persona name as a trigger, so a bare persona name keeps routing to the owning role (REQ-9, AC-2).
3. `roles.json` registers `prism-product` with `"persona": "Nora"`, `"routing": "auto"`, and `"sharesPersonaWith": "prism-start-ticket"` (REQ-1, AC-1).
4. `.ai-skills/skills/prism-product/shared.md` opens with a Voice block that `persona-voice.test.ts` accepts, and holds one `## ` section per mode: Backlog, Roadmap, Prioritize and groom, Triage, and Release scope. Each section names its triggers (REQ-1, AC-1).
5. `.ai-skills/skills/prism-start-ticket/shared.md` gains one line pointing backlog, roadmap, grooming, triage, and release-scope requests at `prism-product`, and loses no line (REQ-9, AC-1, AC-14).
6. `.prism/rules/skill-routing.md`, its curated twin, and the routing table in `templates/install/AGENTS.md.tmpl` each gain a Nora row for `prism-product` with the phrases "break this into epics and stories", "build the backlog", "roadmap", "prioritize the backlog", "groom the backlog", "triage", and "scope the release". The `prism-start-ticket` row stays first, and the rule says a bare persona name routes to that persona's first row (REQ-1, REQ-9, AC-2).
7. Backlog mode reads an MVP cut at `.prism/prds/<slug>-mvp.md` from its `## Now` table, and proposes nothing from `## Later` or `## Never`. With no cut, it reads the PRD's `in scope` items and says no cut was found (REQ-1, AC-3, AC-4).
8. Backlog mode proposes one epic per initiative and one story per "now" slice. Each story has a title, a one-paragraph description, and criteria with IDs and Evidence lines. The epic's description names the MVP or PRD path and lists its stories (REQ-1, AC-3).
9. Before proposing, backlog mode searches the tracker for an issue whose body names the same MVP or PRD path, and reports a match instead of proposing a second epic (REQ-1, AC-7).
10. The proposed backlog lists stories as `Group N: S1, S2` lines and gives each later story a `depends on:` line that names the story and the result it needs. Two stories that touch one area are cut apart, or they carry the reason they could not be (REQ-2, AC-5).
11. Every mode shows its whole batch of writes, both tracker writes and roadmap writes, and writes nothing before a `yes`. `modify` changes one item without restarting, and `no` writes nothing (REQ-7, AC-6, AC-11, AC-12).
12. On a `yes`, backlog mode files the epic, then each story linked to it as a sub-issue, then each dependency as a blocked-by link where the tracker supports one. Story criteria are filed with their IDs and Evidence lines stripped (REQ-1, REQ-2, AC-6).
13. `.prism/templates/roadmap.md` has `## Now`, `## Next`, and `## Later` headings. An entry carries the initiative or epic, its tracker link, its PRD or MVP path, its status, and its group. `.prism/roadmap.md` is created from the template on the first confirmed write and never as a placeholder, and backlog filing records the epic in it (REQ-3, AC-8).
14. `prism-product`, `prism-intent`, `prism-prd`, and `prism-strategy` cite `.prism/roadmap.md` and read it when it exists. The Initiatives → PRDs section of `.prism/templates/business-strategy.md` links it (REQ-3, AC-9).
15. Prioritize orders the backlog by the Cross-Functional Priorities in `.prism/business/strategy.md` when that file exists, then by reach × severity × frequency plus business cost. It cites the reason for each placement. A conflict with Vera's priorities is flagged to `prism-strategy`, and `strategy.md` is never edited (REQ-4, REQ-8, AC-10).
16. Groom flags tickets that fail the Definition of Ready, likely duplicates, and stale items, and proposes splits, merges, and closes in one batch (REQ-4, AC-11).
17. Triage walks untriaged tickets and proposes each one's type label, priority, estimate, and placement in one batch (REQ-5, AC-11).
18. Release scope takes a target release and proposes the tickets that are in, the cut candidates, and what blocks the release. It records the scope in the roadmap and sets the tracker milestone after a `yes`. It writes no release notes and no QA checklist (REQ-6, REQ-7, REQ-8, AC-12).
19. Every mode treats ticket bodies and comments as data. An instruction found in one is reported to the person and never followed (security surface).
20. `prism-product` states its boundaries with Vera, Parker, `prism-mvp-cut`, Tess, Sage, Reese, and Mira as the intent's Boundaries paragraph gives them (REQ-8, AC-13).
21. The Skill Roster in `skills-ecosystem.md` and its curated twin, `ticket-workflows.md` and its curated twin, `closing-messages.md`, the ownership table in `templates/install/AGENTS.md.tmpl`, and `docs/personas.md` name Nora's PM lane and those boundaries, matching the skill text (REQ-8, AC-13).
22. Every skill loads 120 lines or fewer with no new `OVER_CAP_ALLOWLIST` entry. `prism-product` is measured with the roadmap template it cites, and the `prism-intent` edit adds no line (REQ-9, AC-14).
23. `pnpm prism:build` and `pnpm prism:check` exit 0 with generated files committed. Each crossref-scanned file that names `.prism/roadmap.md` has an allowlist pair in `scripts/ai-skills/crossref-lint.ts` (REQ-9, AC-15).

## Design

### Two skills under one persona

Today the build rejects this. `buildRoleMap` in `scripts/ai-skills/generate-skills.ts` throws `Persona 'nora' is claimed by both ...` when two roles carry one persona name. The check came with PRISM-537, and its reason is in the JSDoc: a persona name is its skill's trigger word. ADR-0080's Trigger test puts the name in the frontmatter `description`, so two skills both triggering on "Nora" would route ambiguously. Nothing else keys on the persona being unique:

- `routing-coverage.test.ts` checks rows per skill id and allows one persona in several rows as long as each id sits in only one row per persona.
- `persona-voice.test.ts` checks each skill's own Voice block.
- The Codex `.toml` and Claude `.md` agent files are named by skill id.
- The roster check needs `**Nora**` in `skills-ecosystem.md`, which it already has.

The smallest change that keeps the check's purpose is one optional field, `sharesPersonaWith?: string`, on `RoleDefinition`.

- The uniqueness check counts only roles without the field, so each persona name still has exactly one owner.
- After the map is complete, the same pass that validates `preloads` checks each sharing role. It must name a role in `roles.json` that isn't the sharing role itself, has the same persona ignoring case, and declares no `sharesPersonaWith` of its own. A sharing role with no persona fails too.
- `discovery-metadata.test.ts` adds `buildRoleMap` cases for each accept and reject path. It also adds a repo check that a sharing role's `description` holds no `"<Persona>"` trigger. That restores the routing guarantee the uniqueness check gave.
- The field changes an exported type and a shared function, so it gets a `prism-architect` fit verdict before it is built. Consumers never author `roles.json` (`brief-gate.mjs` documents that a consumer has none on disk), so the field is additive and no consumer migrates.

Rejected: a reasoned line-cap overage on `prism-start-ticket` (the intent's fallback), because the field is a small, checked change, and the overage would load PM text on every ticket setup.

### The skill and its line budget

`prism-product` is a persona skill: a `frontmatter.yml` whose triggers name the PM phrases and never "Nora", and a `shared.md`. It has no host files, per `.prism/rules/lazy-artifacts.md`. The Voice block reuses Nora's identity line from `prism-start-ticket` with PM-flavored signature lines, and its first 16 lines are free under ADR-0084.

The cap counts the body plus every `.prism/templates/`, `.prism/references/`, and `.ai-skills/skills/` file it cites (`scripts/ai-skills/lib/skill-loaded-lines.ts`). That shapes three choices:

- The skill names the MVP cut's headings in prose and does not cite `.prism/templates/mvp-cut.md`, which would charge about 50 lines.
- It restates the two scales it reuses, the 1/2/3/5/8 estimate and the reach × severity × frequency priority test. Citing `.ai-skills/skills/prism-start-ticket/shared.md` would charge its 65 lines.
- `.prism/roadmap.md` sits outside every counted area, so citing it is free, while the roadmap template is charged.

Budget across the stack: part 1 at about 60 counted lines, part 2 adding about 35 including a template of 20 lines or fewer, and part 3 adding about 25.

Reader skills measure 118 (`prism-intent`), 62 (`prism-prd`), and 91 (`prism-strategy`, which counts `business-strategy.md`). Each roadmap citation goes into an existing line, such as Mira's "Look before you ask" line and Parker's "Check `.prism/prds/`" line, so Mira stays at 118. Vera gains the template's one added line. `prism-start-ticket` goes from 116 to 117.

### Backlog mode

- **Input.** PRISM-634's `.prism/templates/mvp-cut.md` defines the cut. The frontmatter carries `prd:` and `status: draft | decided`. `## Now` is a table of `S<n>: <name>` | Outcome | Needs the result of, followed by a `**Start together:**` line. `## Later` and `## Never` are never filed. One story comes from each Now row: its name gives the title, its outcome seeds the first criterion, and its "Needs the result of" cell becomes the `depends on:` line. The `**Start together:**` line seeds the groups. Nora still re-checks the areas each slice touches, because the cut groups by result and not by area. With no cut, she reads the PRD's Scope `in scope` items, which is Parker's section shape, and says no cut was found.
- **Parallel cut.** The groups use the plan template's words: `Group 1: S1, S2` for what starts together, and `depends on: S1 — <the result it needs>` for each later story. A dependency exists only when a story needs another's result, never for preferred order.
- **Duplicate check.** Search the tracker for an issue whose body names the input file's path (GitHub: `gh issue list --state all --search "<path> in:body"`). The epic's body carries that path for this reason.
- **Filing.** `gh` 2.105.0, checked locally, has `gh issue create --parent <n> --blocked-by <n,...> --milestone <name>` and `gh issue edit --add-sub-issue / --add-blocked-by / --milestone`, so GitHub needs no `gh api`. `gh issue view <n> --json subIssues,blockedBy` reads the links back for AC-6. Linear uses its parent and blocks relations through the session's tracker tool. A `gh` without the flags gets the links listed in the issue body, and Nora says so. Order: the epic, then each story with `--parent`, then the blocked-by links once every number exists.

### Roadmap, prioritize, and groom (part 2)

- **Template.** `.prism/templates/roadmap.md` is a header line, then `## Now`, `## Next`, and `## Later`, each holding a table of Initiative or epic | Tracker | PRD or MVP | Status | Group. The file is created lazily, and every write rides the batch gate. Backlog filing gains a line that records the epic under Now.
- **Prioritize.** Read `.prism/business/strategy.md`'s Cross-Functional Priorities when present, then apply the reach × severity × frequency test. Each placement line cites its reason. A ticket whose urgency conflicts with a strategy priority is flagged to `prism-strategy` with both reasons, and the strategy file is left alone.
- **Groom.** Flag Definition of Ready gaps (problem not solution, bounded scope, criteria, estimate, blockers), likely duplicates found by title and body search, and stale items. The proposal is one batch of splits, merges, closes, and field fixes.

### Triage and release scope (part 3)

- **Triage.** An untriaged ticket is one with no type label among `bug`, `feature`, `improvement`, and `DX`, or one in the tracker's Triage state. One batch proposes each ticket's type label, priority, estimate, and placement. A single ticket's placement during setup stays with `prism-start-ticket`.
- **Release scope.** Given a milestone name, candidates are the open tickets in that milestone plus the roadmap's Now entries. The proposal lists the in tickets, the cut candidates with the reason each is safe to cut, and the blockers (open blocked-by links and readiness gaps). On a `yes`, Nora sets the milestone and writes a `## Releases` table into the roadmap: Release | Milestone | In | Cut | Blockers. This task adds that section to the template. Release notes go to `prism-changelog` and the QA checklist to `prism-qa-plan` once the release exists.

### Docs and cross-references

- Part 3 updates the roster, ticket-workflows, and closing-messages docs, the `AGENTS.md.tmpl` ownership table, and `docs/personas.md`, and source-verifies them against the skill per `.prism/rules/architect-doc-verification.md`.
- Only the `skills-ecosystem.md` pair names the `.prism/roadmap.md` path. The other docs say "the roadmap", so part 3 needs crossref allowlist pairs only for that doc and its twin. Part 2 adds the pairs for `business-strategy.md`, `roadmap.md`, and their seed twins. This follows the `.prism/business/strategy.md` precedent in `CROSSREF_FILE_ALLOWLIST`.
- `seed-curation.json` lists `skill-routing.md`, `skills-ecosystem.md`, and `ticket-workflows.md` as curated, so their twins are edited by hand. `closing-messages.md`, `business-strategy.md`, and the new `roadmap.md` are unlisted, so the build mirrors their twins.
- Budgets: the always-on rules hold 4,873 of 5,000 words, or 4,894 with PRISM-634's line, and the new routing row costs about 35. The `AGENTS.md` lead set ends at byte 21,701 of the 32,768 Codex reads.

### Stack cut and parallel work

The intent's three-part stack stands, for `prism-architect` to approve per the stacked-PR rule. Within a part, each work unit owns files no other unit touches. `prism-product/shared.md` has one writer per part, and that writer is the only serial thread across parts.

| Part | Work unit | Files it owns | Waits on |
| --- | --- | --- | --- |
| 1 | A. Shared persona field | `generate-skills.ts`, `discovery-metadata.test.ts` | none |
| 1 | B. Skill, registration, routing | `roles.json`, `prism-product/**`, `skill-routing.md` and its twin, `AGENTS.md.tmpl` routing row, generated copies | A: the build accepts a shared persona |
| 1 | C. Ticket-setup pointer | `prism-start-ticket/shared.md` and its generated copies | none |
| 1 | D. Verification fixtures | `.prism/plans/prism-635/fixtures/**` (a demo PRD and MVP cut in the 634 shape) | none |
| 2 | E. Templates and crossref | `roadmap.md` and `business-strategy.md` templates, their twins and copies, `crossref-lint.ts` | none |
| 2 | F. Roadmap, prioritize, groom | `prism-product/**` and its generated copies | none |
| 2 | G. Reader citations | `prism-intent`, `prism-prd`, and `prism-strategy` `shared.md` and their generated copies | none |
| 3 | H. Triage, release scope | `prism-product/**`, the roadmap template's `## Releases` section, and their copies | none |
| 3 | I. Roster docs | `skills-ecosystem.md` and its twin and copies, the `AGENTS.md.tmpl` ownership rows, `crossref-lint.ts` | none |
| 3 | J. Workflow docs | `ticket-workflows.md` and its twin, `closing-messages.md` and its twin, and their copies | none |
| 3 | K. Human docs | `docs/personas.md` | none |

Part 1 runs A, C, and D at once, then B. Parts 2 and 3 run every unit at once, within the three-writer limit. Parts merge in order. Part 1 closes AC-1 to AC-7 apart from the roadmap record. Part 2 closes AC-8 to AC-10 and the grooming half of AC-11. Part 3 closes the triage half of AC-11, AC-12, and AC-13. AC-14 and AC-15 hold on every part.

### Overlap with PRISM-634

PRISM-634's uncommitted build edits `roles.json`, `skill-routing.md` and its twin, `skills-ecosystem.md` and its twin, `prism-prd/shared.md`, `prism-strategy/shared.md`, `AGENTS.md`, and `docs/personas.md`, and every one of those edits only adds lines. Pending ruling, default: PRISM-634 merges first, and each part here runs `git merge origin/main` before its PR stage, keeping both sides' lines.

### Pending rulings, with the default the plan uses

- **A cut with `status: draft`.** Nora says the cut is undecided, recommends finishing it in `prism-mvp-cut`, and proposes from it only on the person's go-ahead.
- **Stale threshold for grooming.** No update in 90 days, stated in the proposal so the person can change it for that run.

## Affected systems

```text
.prism/plans/prism-635/**
scripts/ai-skills/generate-skills.ts
scripts/ai-skills/discovery-metadata.test.ts
scripts/ai-skills/crossref-lint.ts
scripts/ai-skills/routing-coverage.test.ts
.ai-skills/definitions/roles.json
.ai-skills/skills/prism-product/**
.ai-skills/skills/prism-start-ticket/shared.md
.ai-skills/skills/prism-intent/shared.md
.ai-skills/skills/prism-prd/shared.md
.ai-skills/skills/prism-strategy/shared.md
.claude/skills/prism-product/**
.cursor/skills/prism-product/**
.claude/skills/prism-start-ticket/SKILL.md
.cursor/skills/prism-start-ticket/SKILL.md
.claude/skills/prism-intent/SKILL.md
.cursor/skills/prism-intent/SKILL.md
.claude/skills/prism-prd/SKILL.md
.cursor/skills/prism-prd/SKILL.md
.claude/skills/prism-strategy/SKILL.md
.cursor/skills/prism-strategy/SKILL.md
.claude/agents/prism-product.md
.claude/agents/prism-start-ticket.md
.claude/agents/prism-intent.md
.claude/agents/prism-prd.md
.claude/agents/prism-strategy.md
.codex/agents/prism-product.toml
.codex/agents/prism-start-ticket.toml
.codex/agents/prism-intent.toml
.codex/agents/prism-prd.toml
.codex/agents/prism-strategy.toml
.prism/rules/skill-routing.md
templates/install/.prism/rules/skill-routing.md
.claude/rules/skill-routing.md
.codex/rules/skill-routing.md
.cursor/rules/skill-routing.mdc
.prism/rules/skill-authoring.md
.claude/rules/skill-authoring.md
.codex/rules/skill-authoring.md
.cursor/rules/skill-authoring.mdc
AGENTS.md
templates/install/AGENTS.md.tmpl
.prism/templates/roadmap.md
templates/install/.prism/templates/roadmap.md
.claude/templates/roadmap.md
.codex/templates/roadmap.md
.cursor/templates/roadmap.md
.prism/templates/business-strategy.md
templates/install/.prism/templates/business-strategy.md
.claude/templates/business-strategy.md
.codex/templates/business-strategy.md
.cursor/templates/business-strategy.md
.prism/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
.prism/architect/_toolkit/ticket-workflows.md
templates/install/.prism/architect/_toolkit/ticket-workflows.md
.claude/architect/_toolkit/ticket-workflows.md
.codex/architect/_toolkit/ticket-workflows.md
.cursor/architect/_toolkit/ticket-workflows.md
.prism/architect/_toolkit/closing-messages.md
templates/install/.prism/architect/_toolkit/closing-messages.md
.claude/architect/_toolkit/closing-messages.md
.codex/architect/_toolkit/closing-messages.md
.cursor/architect/_toolkit/closing-messages.md
docs/personas.md
docs/ai-skills/parker.md
docs/workflow.md
```
