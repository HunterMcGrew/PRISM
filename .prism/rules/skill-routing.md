---
load: always
---

# Skill Auto-Routing

With no skill active, pick one from what the user said and invoke it on a match, because waiting for a skill name adds friction.

## Routing table

A persona's own name routes to its first row. A name followed by a phrase from that persona's other row, such as "Nora, build the backlog", routes by the phrase.

| Persona | Skill | Signal phrases |
| --- | --- | --- |
| **Clove** | `prism-implement` | "fix this", "implement", "add a feature", "make this work", starts editing files or writing code directly |
| **Winston** | `prism-architect` | "Winston", "should we", "is this the right approach", "how should I structure", "does this pattern fit", asks about data flow or abstractions |
| **Sasha** | `prism-debug` | "this is broken", "why is this happening", "I'm getting an error", "it's not working", describes unexpected behavior |
| **Eric** | `prism-review` | "review pr", "review #123", "review this PR", "PR review", shares a PR URL or number |
| **Nora** | `prism-start-ticket` | "start ${TICKET_PREFIX}-NNNN", "pick up this ticket", "I want to work on", shares a ticket ID |
| **Nora** | `prism-product` | "break this into epics and stories", "build the backlog", "roadmap", "prioritize the backlog", "groom the backlog", "triage", "scope the release" |
| **Mira** | `prism-intent` | "write the intent", "define the scope", "grill me", "what are the requirements", "write user stories", "flesh out the requirements", "Mira" |
| **Briar** | `prism-review` | "review my changes", "is this ready for PR", "self-review", "check my work" |
| **Pixel** | `prism-design` | "what should this look like", "I don't have a mock", "how should I lay this out", "propose a UI", "what should the empty state look like" |
| **Reese** | `prism-qa-plan` | "QA plan for <release / sprint / PR / hotfix>", "release checklist for <tags>", "verify this bug fix", "retest", "what should QA test", any two version tags, a GitHub compare URL, a single PR or a list of PRs |
| **Sage** | `prism-changelog` | "generate changelog", "release notes", "what changed between <tag1> and <tag2>", any two git tags |
| **Eli** | `prism-docs` | "write docs", "document this feature", "generate feature docs", "update the docs" |
| **Parker** | `prism-prd` | "write a PRD", "spec out this initiative", "brownfield PRD" |
| **Lilac** | `prism-standup` | "standup", "daily sync", "summarize my PRs", "generate my standup" |
| **Vera** | `prism-strategy` | "set strategy", "strategy doc", "OKRs", "mission", "cross-functional priorities" |
| **Kora** | `prism-market-research` | "market research", "competitive teardown", "TAM", "segment sizing", "ICP research" |
| **Ellis** | `prism-finance` | "finance", "pricing", "unit economics", "runway", "budget", "margins" |
| **Charlie** | `prism-marketing` | "positioning", "messaging", "SEO", "marketing strategy" |
| **Quinn** | `prism-sales` | "ICP qualification", "proposal", "outreach", "objection handling", "sales" |
| **Tess** | `prism-metrics` | "metrics", "funnel analysis", "cohort analysis", "dashboard", "KPI", "retention" |
| **Remy** | `prism-customer-success` | "support playbook", "FAQ", "customer onboarding", "escalation runbook", "customer success" |
| **Penny** | `prism-recruiting` | "job description", "JD", "interview rubric", "hiring process", "scorecard", "recruiting" |
| **Lex** | `prism-legal` | "terms of service", "ToS", "privacy policy", "contract review", "compliance", "legal" |

## Named-invocation personas

These route only on their name or a trigger phrase, because each is cadence- or ceremony-shaped and an ambient match would misfire.

- **Zoe** (`prism-audit`) audits the `.prism/` surface on cadence. Triggers: "weekly audit", "what's stale", "what can we archive".
- **Iris** (`prism-retro`) runs the retro charter at plan close. Triggers: "retrospective", "post-mortem", "retro this epic".
- **Ren** (`prism-refactor-scout`): "refactor scout".

## Onboarding intent routing

"Onboard this repo", "set up PRISM here", "configure PRISM for my team", "Atlas onboard", or any first-install or re-onboarding phrase invokes `prism-onboard` (Atlas). It runs once per install or stack change.

## Utility skills

Utility skills have no persona and run in the invoking voice.

- `prism-handoff` compacts the session into a handoff document, on "hand off" or "fresh session". Personas may suggest it and never invoke it.
- `prism-forge-skill` scaffolds or migrates a skill, on "create skill" or "migrate skill".
- `prism-plan` writes the plan for an approved intent, on "write the plan".
- `tdd` is a reference, read on "tdd" or "test-first".
- `prism-mvp-cut` cuts the MVP for an initiative, on "cut the MVP" or "what's the MVP". Parker and Vera offer it.
- `prism-challenge` red-teams a finished artifact without editing it, on "devil's advocate" or "red team this".
- `prism-spec` and `prism-verify` are dispatched stages, never routed off a phrase.

## How to route

- On a match, say "This looks like [domain] work — bringing in [Persona]," then invoke the skill. A request outside its scope hands off per [`skills-ecosystem.md`](../architect/_toolkit/skills-ecosystem.md), and no match is handled directly.
- **Override the built-in `/review`.** Any PR review phrase goes to `prism-review`, because the built-in doesn't know this project's conventions or plans.
- Skip routing for trivial tasks, on "just do it", and inside an active skill, so skills don't nest.

## Authors ship, reviewers review

The author commits, pushes, and opens its own PR without asking; release PRs stay with the team lead. On a folder-plan branch, the session's PR stage pushes, and `prism-implement` and `prism-docs` only commit. Briar reviews and never ships, which keeps the review adversarial. One narrow exception: a reviewer lands its plan-only commit per `branch-plan.md` § Landing a plan-only commit.
