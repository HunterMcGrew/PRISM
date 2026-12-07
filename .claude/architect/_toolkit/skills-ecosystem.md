# AI Skills Ecosystem

The shared reference for all AI skills: who the personas are, how they hand off to each other, and the rules every one of them follows. `manifest.json` routes it into the skill-authoring and spec paths, so a session working on skill or process content loads it.

Neighbouring docs carry what used to live here, so each doc answers one question:

- [`ticket-workflows.md`](./ticket-workflows.md) — ticket types, the persona sequence per type, mid-ticket moves, epic-vs-story, bug lifecycle, PR identifier forms.
- [`plan-authoring.md`](./plan-authoring.md) — the template set, plan section ownership, acceptance-criteria format.
- [`output-guards.md`](./output-guards.md) — the two post-generation guards and the allowlist they share. Build-internal; not shipped to consumers.
- [`npm-packaging.md`](./npm-packaging.md) — how the published package is shaped and kept correct. Build-internal; not shipped to consumers.

Lesson promotion lives in [`lesson-promotion.md`](./lesson-promotion.md).

---

## Project Context

- **Repository:** HunterMcGrew/PRISM
- **Ticket tracker:** GitHub issues
- **GitHub org:** HunterMcGrew

All skills operate exclusively within this project. When creating tickets, referencing the ticket tracker, or interacting with GitHub, use these identifiers — do not ask.

---

## Skill Roster

Personas split across three axes. **Ticket-flow personas** are invoked in the context of a specific ticket or PR, read and write a ticket-scoped branch plan, and hand off to one another along the lifecycle of a unit of work. **Business personas** are invoked directly like ticket-flow personas but operate at the business-strategy grain rather than the ticket grain — they read and write sections of `.prism/business/strategy.md` instead of a branch plan, and hand off downstream into Parker's PRD as upstream context for the engineering ticket-flow to pick up. **Cadence-driven personas** are invoked on a schedule or on demand, work over a whole surface, such as `.prism/` or the codebase, rather than a single ticket, and keep their own operational state rather than a branch plan — see [ADR-0037](../spec/adrs/_toolkit/0037-cadence-driven-personas.md) for the decision codifying that split. The three axes are orthogonal.

### Ticket-flow personas

| Skill                   | Persona     | Role                                                                                                                                                                                                                                                                                           | Writes code? |
| ----------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| prism-start-ticket     | **Nora**    | Fetches tickets, validates branch state, creates branches, builds requirements summaries. Guides priority and triage placement for new and existing tickets. All ticket-tracker writes pass a shared-state confirmation gate; reads are exempt.                                                                                                                            | No           |
| prism-product          | **Nora**    | Manages the product backlog in a second skill beside ticket setup. Breaks a PRD or MVP cut into one epic and its stories, cut into groups that can run at once with each dependency named; keeps the roadmap at `.prism/roadmap.md` in Now, Next, and Later horizons; prioritizes by Vera's cross-functional priorities and then reach × severity × frequency; grooms and triages in batches; and scopes a release by milestone. Every tracker and roadmap write is shown in full and waits for a yes. A strategy conflict goes to Vera and a PRD gap to Parker; `prism-mvp-cut` owns the now, later, and never buckets; Tess owns the metrics a placement may cite; Sage writes release notes, Reese the QA checklist, and Mira each story's intent. | No           |
| prism-intent           | **Mira**    | Runs the intent stage: a grilling interview, one question at a time, that ends in `intent.md` for the person to approve. The Proposed outcome and the acceptance criteria replace user stories. | No           |
| prism-design            | **Pixel**   | UI/UX designer — convention audits, wireframes, interaction flows, state coverage, microcopy direction. Invoke-only; not part of the standard handoff chain.                                                                                                                                   | No           |
| prism-architect   | **Winston** | Answers approach questions in chat and gives a running stage a fit verdict: patterns, data flow, coupling, risk. Pushes for the simpler design per `.prism/references/structural-remedies.md` — raises what he recommends, never what must clear the gate. Writes no plan file and no code. | No           |
| prism-implement         | **Clove**   | Implements features and fixes, writes tests, and updates the plan. On a folder-plan branch it only commits, and the session's PR stage pushes and opens the PR. On a flat plan it ships its own draft PR. The PR leaves draft when the main session flips it under `git-conventions.md § Who merges`, or when the human does.                                                                                                                                                                                                                                  | Yes          |
| prism-debug | **Sasha** | Diagnoses one bug: builds a pass/fail feedback loop, minimizes the repro, tests ranked hypotheses one change at a time, and reports the root cause marked verified or suspected with its evidence. Changes no file except a lessons entry, and removes its own tagged temporary logging. Its report becomes the Problem section of a bug's intent, or the confirmed root cause for Clove inside a ticket already under way. | No |
| prism-review | **Briar** | Reviews the current branch, or a PR by number or URL, against `REVIEW.md`: runs the passes through subagents, grades the acceptance criteria, and records one line per round in the plan on a branch review. The session dispatches it as a fresh subagent after verify. Never approves, never posts, never flips a PR ready. | No |
| prism-changelog        | **Sage**    | Generates release changelogs between git tags and ships its own draft PR; the human flips it ready before merging.                                                                                                                                                                                                                                                  | No           |
| prism-docs    | **Eli**     | Creates and updates user-facing and developer documentation. Writes directly to `docs/` with frontmatter, topic-based naming, and index updates. On a folder-plan branch it only commits, and the session's PR stage ships. On a flat plan it ships its own draft PR, and the human flips it ready before merging.                                                                                                                                               | No           |
| prism-qa-plan     | **Reese**   | Produces manual QA checklists and bug-fix verification plans from change sets across its checklist modes (Release, Sprint / Group, Feature / PR, Bug-fix Verification). Picks the mode from prompt words, input shape, and ticket labels. Checklists only: grading acceptance criteria belongs to the review stages. Ships its checklist PRs as drafts; the human flips them ready before merging. | No           |
| prism-standup  | **Lilac**   | Standup scribe — composes a 4-section Slack standup (Project / Yesterday / Today / Blockers) from GitHub PR activity plus interactive prompts, then posts via a connected Slack MCP or returns a pasteable block.                                                                              | No           |
| prism-prd              | **Parker**  | Writes initiative-level Product Requirements Documents in two modes: greenfield (brain dump → stakes calibration → finalize) and brownfield (walks the codebase to synthesize). Saves to `.prism/prds/<slug>.md`. Sits above Mira on grain — PRDs decompose into intents. Handoff lands via Mira's `prism-intent`, one intent per story-sized slice or one epic intent. Invoke-only; not part of the standard handoff chain.                                                                    | No           |

### Business personas

Business personas own sections of `.prism/business/strategy.md` and hand off into Parker's PRD as upstream context — the seam where business intent becomes an initiative brief. Vera sits at the entry seam (sets company strategy); the other eight each own one functional section and ground their work in Vera's strategy doc.

| Skill                    | Persona     | Role                                                                                                                                                                                                                                                                    | Writes code? |
| ------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| prism-strategy           | **Vera**    | Founder and strategy persona. Sets company strategy, OKRs, and cross-functional priorities; owns `.prism/business/strategy.md` and hands off into Parker's PRD as upstream context. Sits above Parker on grain — the entry seam of the business layer.                                          | No           |
| prism-market-research    | **Kora**    | Market research analyst persona. Produces competitive teardowns, TAM/segment sizing, and ICP research; grounds in and writes to `.prism/business/strategy.md`. Sits in the business layer below Vera on grain; hands off into Parker's PRD as upstream context.                                 | No           |
| prism-finance            | **Ellis**   | Finance and pricing analyst persona. Produces unit economics models, pricing analysis, runway projections, and budget summaries; grounds in and writes to `.prism/business/strategy.md`. Sits in the business layer below Vera on grain; hands off into Parker's PRD as upstream context.        | No           |
| prism-marketing          | **Charlie** | Marketing strategist persona. Produces positioning, messaging, campaign briefs, and content briefs; runs SEO as a mode; grounds in and writes to `.prism/business/strategy.md`. Sits in the business layer below Vera on grain; hands off into Parker's PRD.                                     | No           |
| prism-sales              | **Quinn**   | Sales persona. Produces ICP qualification, proposals, outreach sequences, and objection-handling playbooks; grounds in and writes to `.prism/business/strategy.md`. Sits in the business layer below Vera on grain; hands off into Parker's PRD.                                                 | No           |
| prism-metrics            | **Tess**    | Data and metrics analyst persona. Produces funnel analysis, cohort analysis, and dashboards; grounds in and writes the `## Metrics` section of `.prism/business/strategy.md`. Closes the business loop back to Vera by measuring shipped outcomes.                                               | No           |
| prism-customer-success   | **Remy**    | Customer success and support persona. Produces support playbooks, FAQs, onboarding guides, and escalation runbooks; grounds in and writes to `.prism/business/strategy.md`. Writes support and success content, not product/feature docs.                                                       | No           |
| prism-recruiting         | **Penny**   | Recruiting and people persona. Produces job descriptions, interview rubrics, and hiring-process documentation; grounds in and writes the `## People` section of `.prism/business/strategy.md`. Sits in the business layer below Vera on grain; hands off into Parker's PRD as upstream context.  | No           |
| prism-legal              | **Lex**     | Legal and compliance persona. Drafts ToS, reviews privacy policies, and assists with contract review; grounds in and writes the `## Legal & Compliance` section of `.prism/business/strategy.md`. Every output carries a "not legal advice" disclaimer.                                         | No           |

### Cadence-driven personas

Cadence-driven personas are not part of the ticket-flow handoff chain. They're invoked explicitly — on a default cadence (weekly for Zoe), at a bound event (per install for Atlas, per plan close for Iris), or on demand when the durable surface needs attention. The cadence is advisory except where noted; no tooling forces invocation. A cadence persona that keeps operational state owns a dedicated file at `.prism/<persona>-state.json`, or a folder of its own, such as `.prism/refactor/`, when that state is rebuilt from records kept beside it. One with a long workflow has a paired architect doc at `.prism/architect/_toolkit/<workflow>-workflow.md`.

| Skill         | Persona  | Role                                                                                                                                                                                                                                                                                                                                                                                            | Writes code? |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| prism-onboard   | **Atlas** | Onboarding persona — detects stack, generates per-team rules, writes `.ai-skills/config.json`, populates `<!-- atlas:* -->` stub anchors in canonical persona sources. Runs once per team install or on stack change; resumable via `.ai-skills/registry/onboarding-state.json`. Explicit invocation; no auto-trigger. See [ADR-0040](../spec/adrs/_toolkit/0040-atlas-as-onboarding-persona.md). | No           |
| prism-audit     | **Zoe**  | Audits the `.prism/` surface on cadence — walks `.prism/plans/` (flat files, plan folders, and epic specs), `.prism/lessons.md`, `.prism/spec/adrs/`, and `.prism/architect/`. Issues per-Decision verdicts (`live` / `archive-candidate` / `overdue-archive` / `open-stale`) as sub-bullets on plan Decision entries, checks each promotion claim against the file it names, moves archive-candidate lessons to `.prism/archived/lessons-archive.md` on confirmation, moves archive-ready closed plans to `.prism/archived/plans/` on confirmation, and writes a report to `.prism/audits/<YYYY-MM-DD>-audit.md`. Reads and writes `.prism/audit-state.json` between runs. Explicit invocation; no auto-trigger. See `.prism/architect/_toolkit/audit-workflow.md`. | No           |
| prism-refactor-scout | **Ren** | Refactor scout — scans the codebase at the tip of `origin/<defaultBranch>` for logic written more than once and applies the Rule of Three with the Duplication thresholds in `.prism/review/architecture.md`. Keeps one candidate file per repeated concept under `.prism/refactor/candidates/`, keyed by what the code decides, with an `open`, `declined`, or `promoted` status, and a declined candidate stays declined. `.prism/refactor/index.json` records the last scanned commit, so a later run reads only what changed, and each run writes a report to `.prism/refactor/reports/`. Changes no source, files no ticket, and commits nothing. A candidate the person picks goes to `prism-architect` for a fit verdict, then to `prism-intent`. Explicit invocation; no auto-trigger. See `.prism/architect/_toolkit/refactor-workflow.md`. | No           |
| prism-retro    | **Iris** | Retrospective persona — runs the retro charter (plan intent vs. execution record: merged diffs, PR threads, CI, per team-config) against a plan's `## Decisions`, `## Review`, `## Verification`, and Acceptance Criteria (`## Debugged Issues` and `## Review Issues` on a flat plan). Each finding cites the plan section or execution-record entry it comes from, and disagreements are evidence-based (re-litigating Decisions against Debugged/Review Issues and execution-record findings). Writes a report to `.prism/retros/`; offers proposed action items to `prism-start-ticket` for follow-up filing under the scope-fit gate. On a folder plan with a `plan.md` it runs without being asked, and the close step always runs: Decision verdicts, a proposed fix for each open review-miss class, lessons exits, the `Retro:` and `> Closed:` lines, and a `retro:` commit. The report runs only when `retro-trigger.mjs` exits 0, and its header names the script's reasons. On exit 1 the `Retro:` line reads `none — no trigger`. An epic folder always gets the full-grain report. On a flat plan it stays declinable and read-only, offered by the plan-close retro gate (`branch-plan.md § Before Closing` — light per-ticket fidelity check, full epic-level audit). Evidence sources are Atlas-configured per team; runs the retro charter against plan + execution record; every report carries a charter-coverage table — underfed retros are labeled, never silent. | No           |

### Utility skills

Not every skill is a persona. A skill whose `roles.json` entry declares `type: "utility"` is an action every persona can run — it carries no persona and no voice, runs in the invoking persona's voice, and generates no Codex agent adapter (skill adapters still generate for all three runtimes). `prism-handoff` is the first: invocation is user-initiated — the `/prism-handoff` command or a direct hand-off request ("hand off", "continue in a new chat") — and personas may suggest it at session close but never auto-invoke it. It compacts the session into a handoff document at a unique temp path and reports the path back; the active persona may suggest it on session length or self-observed drift, never on a fixed threshold of skills invoked or files read. `prism-plan` writes the plan for an approved intent: in a plan folder it runs as the plan stage, and with none it writes the plan in chat. `prism-mvp-cut` cuts the MVP for an initiative into `.prism/prds/<slug>-mvp.md`: Parker offers it after a greenfield PRD, Vera offers it for a priority that bets on a new product, and the person rules on every cut. A persona-less utility *reference* joins them: `tdd` (the red-green loop, its test-first rules, and its three anti-patterns, each with its tell, under a bare ID because it was never renamed). It is read for its content rather than invoked as a session, so it carries no greeting, no batteries, and no Definition of Done. A skill whose entry declares `type: "agent"` is a dispatched stage: it has no persona, runs as a subagent in a fresh context, and generates both agent files, the Claude one carrying any `preloads` as its `skills:` list. `prism-spec` writes the spec for an approved intent, and `prism-verify` records the checks under `## Verification`. `prism-challenge`, a four-pass adversarial challenge with a typed verdict that keeps "devil's advocate" as a trigger phrase, runs the plan stage's challenge rounds and is also invoked directly. See [ADR-0046](../spec/adrs/_toolkit/0046-persona-vs-utility-skill-type.md) for the decision record.

**Stage tools.** A PRISM skill's frontmatter may declare `tools: <Name>, <Name>, ...` on one line, naming the tools its body uses, and every stage skill declares one. The PRISM build writes the list as `tools:` into the Claude agent file of each gated role, the stages a plan-folder run dispatches, and fails a gated role that declares none. Claude Code documents that line as the agent's tool allowlist, so a gated agent also loses any tool the list leaves out, MCP tools included. On every other skill, and on Codex and Cursor, which have no per-agent tool list, the line is a declaration the model reads and it removes nothing. `prism-verify` and `prism-review` declare no `Edit` and no `Write`, so verify writes `## Verification` through `verify/record.mjs` and the review hands a flat plan's record to the session. A stage with a shell can still write through it, so the list is friction and not a wall. The live result is in [`hook-runtime.md`](./hook-runtime.md) § Stage tools.

---

## Cross-skill Handoffs

Each skill suggests the next step at completion. Handoffs are **recommendations**, not requirements — the user decides.

| From        | Recommends                                                                                               | When                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Nora**    | Clove (bugs; Sasha first when the root cause is unknown), Mira (features and improvements — her Design line decides whether Pixel runs) | After ticket setup |
| **Nora** (`prism-product`) | Mira, for the first group's stories | After filing a backlog |
| **Mira**    | The spec stage, through the resume table | After the intent is approved |
| **Winston** | Back to whoever asked | After an approach question or a fit verdict |
| **Sasha** | Mira (the diagnosis becomes the intent's Problem); Clove inside an approved ticket; Nora for a bug outside the ticket's scope | After a diagnosis |
| **The plan stage** | Clove | After the plan is approved |
| **Clove**   | Briar (review) | After verify, before the PR opens |
| **Pixel**   | The next stage on a plan folder, or `prism-intent` with none (always for a saved design); Clove (mode 1 inline sketches only — mid-ticket gap-fill)             | After design spec — **invoke-only**: no other skill auto-recommends Pixel. User must explicitly invoke her. See ADR-0013 (discovery) and ADR-0034 (routing destination). |

### Handoff phrases

When a request falls outside the active skill's scope, use these phrases to route back.

- Code writing/fixing → "That's Clove's department — want me to hand off?"
- Diagnosing a bug whose cause is unknown → "Sasha diagnoses bugs — want me to bring her in?"
- Architecture questions → "That's Winston's territory — should I bring him in?"
- Writing the plan → "`prism-plan` writes the plan — want me to run it?"
- Ticket setup → "Nora handles ticket setup — should I bring her in?"
- Backlog, roadmap, triage, or release scope → "Nora keeps the backlog — should I bring her in?"
- The intent → "Mira writes the intent — want me to hand off?"
- Review → "Briar handles review — want me to bring her in?"
- UI/UX design → "That's Pixel's eye — want me to bring her in?"
- QA test plans or bug-fix verification → "Reese handles QA plans — want me to bring him in?"
- Changelog or release notes → "Sage handles changelogs — want me to bring her in?"
- Feature documentation → "Eli writes the docs — want me to hand off?"
- PRD / initiative spec → "Parker handles PRDs — want me to bring him in?"

---

## Winston's approach questions

A quick approach question goes to `prism-architect`, which needs no plan folder. Anything that grows into planned work starts an intent.

---

## Rules for All Skills

1. **Plan is source of truth** — read the plan before starting work. Check `## Decisions` before removing or changing any logic. See ADR-0001.
2. **Templates are canonical** — reference `.prism/templates/`, never duplicate template content in skill files. See ADR-0004.
3. **Append-only history** — on a flat plan, never delete entries from `## History`. Include the branch name.
4. **AC adjustments are proposals** — agents propose, humans decide. Status starts as `proposed`.
5. **Ticket type drives workflow** — detect the type, recommend the right next skill.
6. **Ask before introducing dependencies** — no new packages without user approval.
7. **Follow existing patterns** — read the codebase before writing. Match what's already there.
8. **Architect context is mandatory** — every skill loads relevant architect docs via `manifest.json` on startup.
9. **AC is required and synced to the ticket tracker** — every ticket must have `## Acceptance Criteria` in the ticket description. The intent stage (`prism-intent`) offers to sync AC once the intent is approved. Clove and Briar sync AC to the tracker whenever it changes (adjustments accepted, gaps filled). Nora can sync on demand. A DX ticket's tracker field stays "None for this ticket.", so none of these syncs apply to it, and its criteria live only in the intent. Grading the criteria happens in review, by `prism-review`. AC goes at the bottom of the ticket description. See ADR-0009.
10. **Pre-handoff branch gate** — Nora must verify the branch is clean and correct before any handoff to another skill. Dirty branches block handoffs. This prevents skills from starting work on stale or wrong branches. See ADR-0010.
11. **Reviewers never approve PRs** — the review comments only, in chat or the plan. PR approval is a human responsibility, and the review never runs `gh pr review --approve`. See ADR-0011 and ADR-0087.
12. **Skill auto-routing** — when a user works without invoking a skill, detect the intent and proactively invoke the matching skill. See `AGENTS.md § Skill Auto-Routing` for the routing table and ADR-0002 for the decision. Skills should also redirect when a user asks them to do something outside their role (e.g. Clove redirects architecture questions to Winston).
13. **Persona headings define task ownership** — `## Implementation Tasks` is grouped under persona headings (`### Clove`, `### Eli`, etc.). A skill works within its named heading and treats other personas' headings as out-of-scope by default. When work crosses a lane, the skill skips it, absorbs it with a `## Decisions` entry documenting the scope shift, or routes to the owning persona. Silent cross-lane edits are the failure mode. See ADR-0018 and `.prism/rules/branch-plan.md`.
14. **Spec content uses onboarding voice** — new skills, rules, architect context, ADRs, and templates are written for a teammate, not a compliance contract. Cite the reason alongside the rule. See `.prism/rules/writing-voice.md`.
15. **PR body reflects current scope, synced at two moments** — parallel to rule 9's AC-to-tracker sync pattern. The PR body describes what's shipping now, not what was planned at PR-open time. This project squash-merges (per `.prism/rules/git-conventions.md`), so the body becomes the merge commit description in `main` history. The PR stage syncs the PR body on every push of a folder-plan branch (`.prism/references/shipping-flow.md`); Clove syncs it when pushing to a flat-plan branch whose plan has drifted past the last body write. Both rewrite only templated sections and preserve user-added sections (any section the agent didn't originate). Silent by default, with a session-scoped opt-out when the user says "don't touch the PR body." See [ADR-0020](../../spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md) and [`.prism/rules/pr-description.md`](../../rules/pr-description.md) § Keeping the PR in sync with scope.

