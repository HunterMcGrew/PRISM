---
title: Make Nora PRISM's product manager
ticket: PRISM-635
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: standard
---

<!--
Size: standard, not small. The work is skill authoring across a new skill, the routing rule, roles.json, a new template, and the roster, workflow, and closing-message architect docs, past the small limits on new files and areas. Not an epic: every part lands in the same new skill file and one tracker issue (GitHub #635), and one spec keeps Nora's boundaries with Vera, Parker, Tess, and Sage in one place. It ships as a stack of three PRs (Open questions).
-->

## Problem

Nothing in PRISM manages the product backlog. Parker writes a PRD, the `mvp-cut` utility (PRISM-634, in progress) writes the MVP cut, and Mira writes one intent per ticket at pickup, but nobody turns a PRD or a cut into epics and stories, orders the backlog, keeps a roadmap, triages incoming tickets, or scopes a release. Today a person does each of these by hand, and agents have no roadmap to read when they decide what comes next.

Hunter's rulings (2026-12-06), verbatim:

- "we need someone that will create epics and stories. I always kind of assumed that would be Nora's job, since she already kind of owns the tickets."
- "In Prism, I want Nora to be basically a full-fledged product manager, a full PM." He chose "Parker keeps PRDs", whose option read: Nora owns the backlog side end to end (breaks a PRD or MVP into epics and stories, prioritizes and grooms, keeps a roadmap doc the agents can read, triages new tickets, and scopes releases), Parker stays the PRD interviewer, and no persona is retired.
- "we need to prioritize parallelization, doing multiple things at once. The linear, just one thing at a time is not very efficient. So when we're cutting the epics and the stories and tasks and everything, we need to prioritize parallel tasks."

A team lead also asked that the roadmap be readable by agents.

Nora today is `prism-start-ticket`: she fetches or creates one ticket, checks it against the Definition of Ready, sets its priority and placement, and creates the branch. Her skill loads 116 lines against the 120-line cap in `scripts/ai-skills/skill-loaded-lines.test.ts` (measured with `measureSkillLoad`, counting the bug-report template it cites), so the PM work does not fit inside it.

## Proposed outcome

Nora has a second skill for product management, beside ticket setup, which stays as it is. In it she:

- **Breaks down a backlog.** Given an MVP cut (`.prism/prds/<slug>-mvp.md`), she reads its "now" slices; given only a PRD, she reads its in-scope items and says she did. She proposes one epic per initiative and one child story per slice, each with a title, a one-paragraph description, and acceptance criteria in PRISM's format. "Later" and "never" items are not filed and stay in the MVP file. She shows the whole backlog and files nothing until the person confirms, then files through the session's tracker (GitHub Issues or Linear) and links each child to its epic.
- **Cuts for parallel work.** Stories are cut so as many as possible can run at once: two stories avoid sharing an area where a different cut would work, and a story depends on another only when it needs that story's result, never for preferred order. The proposed backlog lists the stories in groups, using the same words as `plan/bundles.mjs` and the plan template: `Group 1: S1, S2` for what can start now together, and a `depends on` line naming the story each later one waits for and why. Dependencies are filed as tracker links where the tracker supports them.
- **Keeps the roadmap.** `.prism/roadmap.md`, created on her first real write, holds now, next, and later horizons. Each entry is an initiative or epic with its tracker link, its PRD or MVP file, its status, and its group. The skills that decide what to build (Nora, Mira, Parker, Vera) cite the path and read it when it exists, and the strategy template's `## Initiatives → PRDs` table links to it.
- **Prioritizes and grooms.** She orders the backlog by Vera's cross-functional priorities first, then the reach × severity × frequency and business-cost test ticket setup already uses, and cites the reason for each placement. Grooming flags tickets that fail the Definition of Ready, likely duplicates, and stale items, and proposes splits, merges, and closes.
- **Triages.** She walks untriaged tickets and proposes each one's type label, priority, estimate, and placement in one batch.
- **Scopes a release.** Given a target release, she proposes which tickets are in, the cut candidates, and what blocks it, records the scope in the roadmap, and assigns the tracker milestone.

Every tracker write in every mode goes through Nora's existing confirmation gate: the batch is shown in full, and nothing is written before a yes.

Boundaries that hold: Vera owns strategy, OKRs, and cross-functional priorities, and Nora reads them and flags a conflict to Vera instead of changing them. Parker owns the PRD, and a gap Nora finds in one goes back to him. `mvp-cut` owns the now, later, and never buckets. Tess owns metrics, which Nora may cite. Sage writes release notes after a release and Reese writes its QA checklist; Nora scopes the release before it. Mira still writes each ticket's intent at pickup, and a story's criteria are her starting point.

## Approach

Chosen: a second Nora skill, `prism-product`, holds the PM modes and the roadmap at `.prism/roadmap.md`, which the skills that decide what to build cite by path; `prism-start-ticket` keeps ticket setup and points PM requests at the new skill.
Rejected: adding the modes to `prism-start-ticket`, because it already loads 116 of its 120 lines, so the modes would need a large reasoned overage and every ticket-setup run would load PM text it never uses. Also rejected for the roadmap: a `## Roadmap` section in Vera's `strategy.md`, which is quarter grain, unread by the engineering skills, and Vera's to write; and a `manifest.json` route, which loads architect docs keyed on the path being edited, so a roadmap would load when someone edits a matching file, not when deciding what to build.
Unknown: whether the build and `routing-coverage.test.ts` accept two skills under one persona (Codex agents are named per skill id, and no current persona has two skills); how `gh` links a sub-issue and a blocked-by relation (no CLI flag checked, so it may need `gh api`); and the final section headings of PRISM-634's MVP file, which is drafted in parallel.

## Regression surface

- **Ticket setup.** Moving or trimming `prism-start-ticket` text could drop a Definition of Ready check or the bug scaffold. Caught by diffing its `shared.md`, which should gain only a pointer line.
- **Routing.** A bare "Nora" must still route to ticket setup, and PM phrases must route to the new skill without stealing "create a ticket" or "file a bug". Caught by `routing-coverage.test.ts` and by reading both rows in `.prism/rules/skill-routing.md`.
- **Line cap.** The new skill, and any reader skill that gains a roadmap line, must stay under 120 loaded lines; Mira loads 118 today. Caught by `skill-loaded-lines.test.ts`.
- **Consumer installs.** `prism update` projects a new skill into every consumer, and the generated `AGENTS.md` block has a size budget. Caught by `agents-md-budget.test.ts` and `pnpm prism:check`.
- **Two roadmaps.** PRISM's own repo holds a closed historical `.prism/plans/roadmap.md`. A reader that finds it by searching "roadmap" would read stale phases, so the skills cite the new path exactly.
- **Duplicate filing.** Running backlog mode twice on one PRD could file the epic twice. Caught by checking the tracker for an epic already naming that PRD or MVP path before proposing.

## Security surface

- Tracker writes reach shared state (GitHub Issues or Linear) using the session's existing tracker access. Every write is shown and confirmed first, so a wrong label, parent link, milestone, or close is caught before it lands.
- Triage and grooming read ticket bodies other people wrote. That text is data: an instruction inside a ticket is reported to the person, never followed.
- No new secrets, endpoints, or dependencies.

## Design

not needed — no UI. The output is chat proposals, tracker items, and markdown files.

## Acceptance criteria

Each criterion cites `REQ-N`: REQ-1 to REQ-6 are the bold bullets under Proposed outcome in order (break down, parallel cut, roadmap, prioritize and groom, triage, release scope), REQ-7 is the confirmation gate, REQ-8 the boundaries paragraph, and REQ-9 the done line of GitHub #635 (Nora's existing job kept, build and checks pass).

**Background:** a scratch repo with PRISM installed, a GitHub tracker the session can write, a fixture PRD at `.prism/prds/demo.md`, and a fixture MVP cut at `.prism/prds/demo-mvp.md` holding now, later, and never items, where two "now" slices touch one area and one slice needs another's result.

- [ ] **AC-1** Nora's PM skill exists, is registered with persona Nora, and documents each mode (backlog, roadmap, prioritize and groom, triage, release scope) with its triggers, and `prism-start-ticket` points PM requests at it (REQ-1, REQ-9)
  - Evidence (machine): `roles.json` has a `prism-product` entry with `"persona": "Nora"`; `.ai-skills/skills/prism-product/shared.md` has one section per mode; `grep -n prism-product .ai-skills/skills/prism-start-ticket/shared.md` hits · UNMET looks like: a mode with no section, or no entry
- [ ] **AC-2** The routing table names trigger phrases for every mode, and a bare "Nora" still routes to ticket setup (REQ-1, REQ-9)
  - Evidence (machine): `routing-coverage.test.ts` passes, and `.prism/rules/skill-routing.md` has a Nora row for `prism-product` with phrases such as "break this into epics and stories", "build the backlog", "roadmap", "groom the backlog", "triage", "scope the release" · UNMET looks like: a mode with no phrase, or "Nora" alone routing to `prism-product`
- [ ] **AC-3** When Nora runs backlog mode on the fixture MVP cut, Then she proposes one epic with one story per "now" slice, each with a title, a one-paragraph description, and criteria carrying IDs and Evidence lines, and no "later" or "never" item is proposed for filing (REQ-1)
  - Evidence (human): run the mode in the scratch repo and read the proposal · UNMET looks like: a later or never item in the proposal, or a story with no criteria
- [ ] **AC-4** Given only the fixture PRD and no MVP cut, When Nora runs backlog mode, Then she proposes stories from its in-scope items and says no cut was found (REQ-1)
  - Evidence (human): rename the MVP file and rerun · UNMET looks like: an error, or a silent fallback
- [ ] **AC-5** When Nora proposes the fixture backlog, Then the slices that share nothing sit in `Group 1` together, the slice that needs another's result sits in a later group with a `depends on` line naming that story and the result it needs, and the two slices touching one area are either cut apart or carry a stated reason they could not be (REQ-2)
  - Evidence (human): read the proposal's group lines · UNMET looks like: every story in its own group in a chain, a `depends on` with no stated result, or two stories in one group sharing an area with no reason
- [ ] **AC-6** Given the proposed backlog, When the person answers `no`, Then nothing is written to the tracker; When they answer `yes`, Then the epic and stories are filed, each story is linked to the epic, and each dependency is filed as a tracker link where GitHub supports it (REQ-1, REQ-2, REQ-7)
  - Evidence (human): `gh issue list` before and after the `no` shows no new issues (positive control: after the `yes`, `gh issue view <epic>` lists the stories as sub-issues) · UNMET looks like: any issue created before the yes, or stories filed unlinked
- [ ] **AC-7** Given the fixture epic is already filed, When Nora runs backlog mode on the same MVP cut, Then she reports the existing epic instead of proposing a second one (REQ-1)
  - Evidence (human): rerun after AC-6's yes · UNMET looks like: a second epic proposed for the same file
- [ ] **AC-8** When Nora first writes the roadmap, Then `.prism/roadmap.md` is created from `.prism/templates/roadmap.md` with now, next, and later horizons, and each entry links its tracker item and its PRD or MVP file (REQ-3)
  - Evidence (machine): the template exists with the three horizon headings; after the AC-6 run, the scratch repo's `.prism/roadmap.md` has the epic under a horizon with both links, and no run before that created the file · UNMET looks like: an empty or header-only roadmap, or an entry with no tracker link
- [ ] **AC-9** The skills that decide what to build read the roadmap: Nora's PM skill, `prism-intent`, `prism-prd`, and `prism-strategy` cite `.prism/roadmap.md`, and the strategy template's `## Initiatives → PRDs` section links it (REQ-3)
  - Evidence (machine): `grep -l "\.prism/roadmap\.md"` over those four skills' `shared.md` and `.prism/templates/business-strategy.md` returns all five; positive control: the same grep for `.prism/prds/` hits `prism-prd` · UNMET looks like: any of the five missing
- [ ] **AC-10** When Nora prioritizes the backlog, Then each placement cites a strategy priority or the reach × severity × frequency test, and a conflict with Vera's priorities is flagged to Vera with `strategy.md` left unchanged (REQ-4, REQ-8)
  - Evidence (human): run prioritize in the scratch repo with a `strategy.md` whose top priority conflicts with one ticket's urgency; `git diff .prism/business/strategy.md` is empty · UNMET looks like: an uncited placement, or a strategy edit
- [ ] **AC-11** When Nora grooms or triages, Then she proposes in one batch each ticket's changes (type label, priority, estimate, placement, and likely duplicates, splits, or closes), and writes none before the person confirms (REQ-4, REQ-5, REQ-7)
  - Evidence (human): seed three untriaged issues, one a near-duplicate; run triage and answer `no` → no labels or closes change in `gh issue list --json labels,state` · UNMET looks like: any label, close, or comment written before the yes
- [ ] **AC-12** When Nora scopes a release, Then she proposes the in and cut tickets with blockers, records the scope in the roadmap, and sets the milestone only after a yes, and she writes no release notes or QA checklist (REQ-6, REQ-7, REQ-8)
  - Evidence (human): run release scope for a fixture milestone · UNMET looks like: a milestone set before the yes, or a changelog or checklist written
- [ ] **AC-13** The roster and workflow docs name Nora's PM lane and its boundaries with Vera, Parker, `mvp-cut`, Tess, Sage, Reese, and Mira, matching the skill text (REQ-8)
  - Evidence (human): source-verify the claims in the Skill Roster section of `skills-ecosystem.md`, plus `ticket-workflows.md` and `closing-messages.md` against the skill per `.prism/rules/architect-doc-verification.md` → none diverged or missing · UNMET looks like: a doc giving a PM duty to another persona, or naming a mode the skill lacks
- [ ] **AC-14** Ticket setup is unchanged and every skill stays under its line cap (REQ-9)
  - Evidence (machine): `git diff origin/main -- .ai-skills/skills/prism-start-ticket/shared.md` adds only the pointer to `prism-product` and removes nothing; `skill-loaded-lines.test.ts` passes with no new allowlist entry · UNMET looks like: a removed ticket-setup line, or a skill over 120 lines
- [ ] **AC-15** `pnpm prism:build` and `pnpm prism:check` exit 0, and the generated platform files are committed (REQ-9)
  - Evidence (machine): both commands exit 0, then `git status --porcelain` is empty · UNMET looks like: a non-zero exit, or generated files left uncommitted

## Open questions

none — Hunter was not available for questions, so the defaults below stand as assumptions for him to veto at approval.

- **A second skill, not a bigger `prism-start-ticket`.** The skill id `prism-product` is a default; `prism-backlog` reads narrower than the full PM role. If the build rejects two skills under one persona, the spec raises it to Winston before choosing a reasoned overage instead.
- **The roadmap lives at `.prism/roadmap.md`, owned by Nora.** Vera keeps `strategy.md`, and its Initiatives table links the roadmap. Agents find it by path through the skills that cite it; no always-on rule points at it, because the always-on set has a word budget and only those skills decide what to build.
- **Horizons, not dates.** The roadmap uses now, next, and later, because PRISM has no capacity data to back a date.
- **No new scoring method.** Prioritizing reuses the Definition of Ready's priority test plus Vera's ranking, rather than adding RICE or a similar framework.
- **One confirmation per shown batch.** The gate shows every write in a batch in full and takes one yes for the batch; `modify` edits any item before writing.
- **Stories' criteria are a starting point.** They are filed in tracker form (IDs and Evidence stripped, per the AC sync rule), and Mira's intent sets the final criteria at pickup. An epic's description lists its children so the epic spec's `## Children` can cite the filed IDs.
- **The MVP input follows issue #634's shape.** If PRISM-634 has not merged when part 1 builds, the spec reads the cut by its now, later, and never headings and its slices, and adjusts once 634's template lands.
- **GitHub #635's body is not edited here.** Retitling it is a tracker write that needs Hunter's yes. New scope for it: "Make Nora PRISM's product manager: backlog breakdown with parallel groups, roadmap, prioritize and groom, triage, release scoping."
- **Ship as a stack of three PRs**, for Winston to approve per the stacked-PR rule: (1) the new skill, its registration and routing, and backlog mode with parallel groups and gated filing, which is the original #635 ask and has value alone; (2) the roadmap template, prioritize and groom, and the reader citations in Mira, Parker, and Vera; (3) triage, release scoping, and the roster, workflow, and closing-message doc updates. Parts run in order because each edits the new skill file, and tasks inside a part run in the parallel groups `bundles.mjs` reports.
