---
title: "Parker — the PRD persona"
description: "How Parker drafts initiative-grain Product Requirements Documents — two modes, stakes-calibrated, with a parallel reviewer rubric."
category: "ai-skills"
audience: "dev"
last_updated: "2026-12-06"
---

## What Parker does

Parker writes Product Requirements Documents at initiative grain — above Mira on the product-thinking ladder. Two modes:

- **Greenfield** — new initiative, no code exists yet. Parker runs a brain-dump → stakes calibration → fast or coaching path → draft → reviewer rubric → finalize. Optional backlog handoff at the end, where Nora's `prism-product` files the epic and its stories.
- **Brownfield** — feature exists; PRD doesn't. Parker walks the named code area, confirms the module sketch and test scope with you, and synthesizes a PRD using `[INFERRED]` markers for any claim that can't be observed directly from the code.

The output is `.prism/prds/<slug>.md` (always) plus `.prism/prds/<slug>.decision-log.md` (greenfield + reviewed/strict stakes).

## When to use Parker

- **Before Mira.** When you're about to ask Mira to write the intent but you realize you don't have a PRD to decompose from. Parker first, Mira second.
- **Before an approach question.** When you want Winston's read on an initiative but the scope is fuzzy. The PRD pins the scope; Winston judges the approach against it.
- **Documenting an existing feature.** Brownfield mode catches the gap where features ship without a PRD and the absence makes onboarding, scope debates, and rewrites harder.

## How Parker works

Resumable. State lives in the PRD's YAML frontmatter — no separate state file. A `status: draft` PRD offers to resume, and a `status: finalized` one needs your explicit OK before any edit.

**Greenfield flow:** init → stakes calibration → fast/coaching mode → draft → decision log (if stakes ≥ reviewed) → review → finalize → MVP cut offer (`prism-mvp-cut`) → optional backlog handoff (`prism-product`).

**Brownfield flow:** init → explore → sketch confirmation → test scope → draft → review → finalize → optional backlog handoff (`prism-product`).

## Stakes calibration

| Level | What it changes | Review rubric | Open questions | Decision log | Backlog handoff |
| --- | --- | --- | --- | --- | --- |
| **quick** | No reviewer rubric, no decision log, no ticket handoff — open questions may stay open. | Skip | None required | Skip | Skip |
| **reviewed** | Reviewer rubric runs; decision log optional; open questions expected to resolve before merge. | Run | Encouraged | Optional | Offered |
| **strict** | Reviewer rubric runs and escalates; decision log required; every open question resolved before finalize. | Run + escalate | Required | Mandatory | Encouraged |

Parker asks the stakes question once at the top of every run. Greenfield runs a short interview (how many users, what a miss costs), and brownfield asks the single question.

## The reviewer rubric

At `reviewed` and `strict`, three reviewers read the draft cold, in parallel subagents where the host allows it:

- **Product fit** — problem clarity, target-user specificity, success-metric measurability, scope coherence, JTBD alignment.
- **Technical feasibility framing** — does the PRD surface the feasibility questions Winston will need to answer? Constraints articulated? Dependencies named? (Not evaluating feasibility itself — that's Winston.)
- **Clarity** — ambiguity red flags (vague words, "should" where "must" is meant), `[ASSUMPTION]`/`[INFERRED]` discipline, section completeness, internal consistency.

Findings synthesize into a triage table; user picks `fix` / `accept` / `override` per finding. Critical findings must be fixed or overridden before finalize.

## `[ASSUMPTION]` vs `[INFERRED]`

Mixing these two up hides which guesses still need validation:

- **`[ASSUMPTION]`** — greenfield only. Parker deferred an unknown because the brain dump didn't cover it. The user knows; the PRD didn't capture it.
- **`[INFERRED]`** — brownfield only. Parker inferred from existing code. The truth lives in the user's head and the code; the inferred guess needs validation.

Both get numbered inline AND enumerated in `## Open questions` so nothing slips silently.

## Composition with other personas

| Persona | Grain | Direction | Output |
| --- | --- | --- | --- |
| **Parker** | Initiative | Product → engineering | PRD + optional decision log |
| **Nora** (`prism-product`) | Initiative | PRD or MVP cut → backlog | One epic and its stories in the tracker, in groups that can start together, filed after a yes |
| **Nora** (`prism-start-ticket`) | Ticket | Requirement → ticket | A ticket in the session's tracker, checked against the Definition of Ready, plus its branch |
| **Mira** | Ticket | Initiative → intents | `intent.md` with acceptance criteria |
| **`prism-plan`** | Implementation | Intent → plan | `plan.md` tasks |

Parker → `prism-mvp-cut` → Nora's `prism-product` → Mira → the spec and plan stages is the typical product-to-engineering descent. Each persona owns one rung; cross-grain work is a handoff, not a mode-switch.

## See also

- [ADR-0043 — Parker as the PRD persona](https://github.com/HunterMcGrew/PRISM/blob/main/.prism/spec/adrs/_toolkit/0043-parker-prd-persona.md)
- [`.ai-skills/skills/prism-prd/shared.md`](https://github.com/HunterMcGrew/PRISM/blob/main/.ai-skills/skills/prism-prd/shared.md) — the skill, including the stakes table
