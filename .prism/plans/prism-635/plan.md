---
title: Make Nora PRISM's product manager
ticket: PRISM-635
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Part 1 of 2: T1-T5
Part 2 of 2: T6-T11

Group 1: T1
Group 2: T2
Group 3: T4
Group 4: T5

### T1: Let a role share its persona through `sharesPersonaWith`

- files: scripts/ai-skills/generate-skills.ts, scripts/ai-skills/discovery-metadata.test.ts
- proof: grep -q sharesPersonaWith scripts/ai-skills/generate-skills.ts && grep -q sharesPersonaWith scripts/ai-skills/discovery-metadata.test.ts && pnpm exec tsx --test scripts/ai-skills/discovery-metadata.test.ts
- proof fails on main: yes
- depends on: none

Add the description check here too, as a function the test calls on every sharing role in `roles.json`, with a fixture case whose description holds "Nora" as its positive control, because no sharing role exists until T3.
Keep the `Persona 'x' is claimed by both 'a' and 'b'` message, which the existing case matches, and leave `CLAUDE_AGENT_MODEL_DEFAULTS` as it is (Decisions).

### T2: Document the shared-persona case in the skill-authoring rule

- files: .prism/rules/skill-authoring.md, .claude/rules/skill-authoring.md, .codex/rules/skill-authoring.md, .cursor/rules/skill-authoring.mdc
- proof: grep -q sharesPersonaWith .prism/rules/skill-authoring.md && grep -q sharesPersonaWith .claude/rules/skill-authoring.md && grep -q sharesPersonaWith .codex/rules/skill-authoring.md && grep -q sharesPersonaWith .cursor/rules/skill-authoring.mdc
- depends on: none

One sentence, with its reason: a sharing role names the owner, and its description never carries the persona name, so a bare name keeps routing to the owner.

### T3: Add `prism-product` with backlog mode and route to it

- files: .ai-skills/definitions/roles.json, .ai-skills/skills/prism-product/frontmatter.yml, .ai-skills/skills/prism-product/shared.md, .claude/skills/prism-product/SKILL.md, .claude/skills/prism-product/.ai-skill-generated, .cursor/skills/prism-product/SKILL.md, .cursor/skills/prism-product/.ai-skill-generated, .claude/agents/prism-product.md, .codex/agents/prism-product.toml, .prism/rules/skill-routing.md, templates/install/.prism/rules/skill-routing.md, .claude/rules/skill-routing.md, .codex/rules/skill-routing.md, .cursor/rules/skill-routing.mdc, AGENTS.md, templates/install/AGENTS.md.tmpl
- proof: pnpm exec tsx --test scripts/ai-skills/discovery-metadata.test.ts scripts/ai-skills/routing-coverage.test.ts scripts/ai-skills/persona-voice.test.ts scripts/ai-skills/skill-loaded-lines.test.ts scripts/ai-skills/agents-md-budget.test.ts && grep -q "## Backlog" .ai-skills/skills/prism-product/shared.md && grep -q "Group 1" .ai-skills/skills/prism-product/shared.md && grep -q "depends on" .ai-skills/skills/prism-product/shared.md && grep -q "number,body" .ai-skills/skills/prism-product/shared.md && grep -q -- "--limit" .ai-skills/skills/prism-product/shared.md && grep -q linearInitiativeId .ai-skills/skills/prism-product/shared.md && grep -q prism-product templates/install/.prism/rules/skill-routing.md && grep -q prism-product templates/install/AGENTS.md.tmpl && pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-product").totalLines <= 55 ? 0 : 1)'
- depends on: T1

Backlog mode takes Parker's handoff (title, Problem paragraph, PRD path, stakes) and returns the filed epic's ID; the duplicate check, a draft cut, and the returned ID follow Decisions.
The description and routing row carry the backlog phrases only and never "Nora"; the `prism-start-ticket` row stays first, and the rule gains the persona-name sentence in Decisions.

### T4: Point ticket setup at `prism-product` for backlog breakdown

- files: .ai-skills/skills/prism-start-ticket/shared.md, .claude/skills/prism-start-ticket/SKILL.md, .cursor/skills/prism-start-ticket/SKILL.md, .claude/agents/prism-start-ticket.md, .codex/agents/prism-start-ticket.toml
- proof: grep -q prism-product .ai-skills/skills/prism-start-ticket/shared.md && git diff --numstat origin/main -- .ai-skills/skills/prism-start-ticket/shared.md | grep -qP '^1\t0\t' && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

One added line and nothing removed, so the skill loads 117 lines.

### T5: Add the backlog fixtures for the human checks

- files: .prism/plans/prism-635/fixtures/demo.md, .prism/plans/prism-635/fixtures/demo-mvp.md
- proof: grep -q "## Now" .prism/plans/prism-635/fixtures/demo-mvp.md && grep -q "## Later" .prism/plans/prism-635/fixtures/demo-mvp.md && grep -q "## Never" .prism/plans/prism-635/fixtures/demo-mvp.md && grep -q "Start together" .prism/plans/prism-635/fixtures/demo-mvp.md && grep -qi "in scope" .prism/plans/prism-635/fixtures/demo.md
- depends on: none

The MVP cut follows the PRISM-634 shape in the spec's Backlog mode design: two Now slices touching one area, one slice that needs another's result, and Later and Never rows.
Write no section sign and no Decision-title citation in them, because the plan-folder citation lint reads every file in the folder.

### T6: Add the roadmap, prioritize, groom, triage, and release-scope modes

- files: .ai-skills/skills/prism-product/shared.md, .ai-skills/skills/prism-product/frontmatter.yml, .claude/skills/prism-product/SKILL.md, .cursor/skills/prism-product/SKILL.md, .claude/agents/prism-product.md, .codex/agents/prism-product.toml, .prism/templates/roadmap.md, templates/install/.prism/templates/roadmap.md, .claude/templates/roadmap.md, .codex/templates/roadmap.md, .cursor/templates/roadmap.md
- proof: pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts scripts/ai-skills/persona-voice.test.ts scripts/ai-skills/discovery-metadata.test.ts && grep -q "## Roadmap" .ai-skills/skills/prism-product/shared.md && grep -q "## Prioritize and groom" .ai-skills/skills/prism-product/shared.md && grep -q "## Triage" .ai-skills/skills/prism-product/shared.md && grep -q "## Release scope" .ai-skills/skills/prism-product/shared.md && grep -qF .prism/roadmap.md .ai-skills/skills/prism-product/shared.md && grep -qF .prism/templates/roadmap.md .ai-skills/skills/prism-product/shared.md && grep -q "## Now" .prism/templates/roadmap.md && grep -q "## Next" .prism/templates/roadmap.md && grep -q "## Later" .prism/templates/roadmap.md && grep -q "## Releases" .prism/templates/roadmap.md && test "$(wc -l < .prism/templates/roadmap.md)" -le 20 && pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-product").totalLines <= 118 ? 0 : 1)'
- depends on: none

The template carries the `## Releases` table too and stays at 20 lines or fewer, and the skill with the template loads 118 lines or fewer; backlog filing gains the line that records the epic under Now.
The description gains the remaining mode phrases from the spec's routing list, still without "Nora"; grooming uses the 90-day stale default in Decisions.

### T7: Link the roadmap from the strategy template and allowlist its references

- files: .prism/templates/business-strategy.md, templates/install/.prism/templates/business-strategy.md, .claude/templates/business-strategy.md, .codex/templates/business-strategy.md, .cursor/templates/business-strategy.md, scripts/ai-skills/crossref-lint.ts
- proof: grep -n .prism/roadmap.md .prism/templates/business-strategy.md && pnpm run prism:crossref-lint
- depends on: none

Add allowlist pairs for every file that names `.prism/roadmap.md` in this part: both business-strategy templates, both roadmap templates, and both `skills-ecosystem.md` copies, so T6 and T9 need no edit to this file.

### T8: Cite the roadmap in Mira, Parker, and Vera, and point Parker and Nora at `prism-product`

- files: .ai-skills/skills/prism-intent/shared.md, .ai-skills/skills/prism-prd/shared.md, .ai-skills/skills/prism-strategy/shared.md, .ai-skills/skills/prism-start-ticket/shared.md, .claude/skills/prism-intent/SKILL.md, .cursor/skills/prism-intent/SKILL.md, .claude/agents/prism-intent.md, .codex/agents/prism-intent.toml, .claude/skills/prism-prd/SKILL.md, .cursor/skills/prism-prd/SKILL.md, .claude/agents/prism-prd.md, .codex/agents/prism-prd.toml, .claude/skills/prism-strategy/SKILL.md, .cursor/skills/prism-strategy/SKILL.md, .claude/agents/prism-strategy.md, .codex/agents/prism-strategy.toml, .claude/skills/prism-start-ticket/SKILL.md, .cursor/skills/prism-start-ticket/SKILL.md, .claude/agents/prism-start-ticket.md, .codex/agents/prism-start-ticket.toml
- proof: grep -qF .prism/roadmap.md .ai-skills/skills/prism-intent/shared.md && grep -qF .prism/roadmap.md .ai-skills/skills/prism-prd/shared.md && grep -qF .prism/roadmap.md .ai-skills/skills/prism-strategy/shared.md && grep -q prism-product .ai-skills/skills/prism-prd/shared.md && grep -q linearInitiativeId .ai-skills/skills/prism-prd/shared.md && grep -q prism-product .ai-skills/skills/prism-start-ticket/shared.md && git diff --numstat origin/main -- .ai-skills/skills/prism-start-ticket/shared.md | grep -qP '^1\t0\t' && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; process.exit(measureSkillLoad(".", "prism-intent").totalLines <= 118 ? 0 : 1)'
- depends on: none

Mira's citation rides her "Look before you ask" line so she stays at 118; Parker's Finalize offer names `prism-product` in place of `prism-start-ticket` and keeps the four handoff fields and the `linearInitiativeId` store.
Nora gains a second pointer line naming the other modes and leaves the part 1 line as it is, so AC-14's diff for this part adds one line and removes nothing.

### T9: Route every mode and name Nora's PM lane in the roster

- files: .prism/rules/skill-routing.md, templates/install/.prism/rules/skill-routing.md, .claude/rules/skill-routing.md, .codex/rules/skill-routing.md, .cursor/rules/skill-routing.mdc, AGENTS.md, templates/install/AGENTS.md.tmpl, .prism/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, scripts/ai-skills/routing-coverage.test.ts, scripts/ai-skills/generate-skills.ts, scripts/ai-skills/discovery-metadata.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/routing-coverage.test.ts scripts/ai-skills/agents-md-budget.test.ts scripts/ai-skills/discovery-metadata.test.ts && ( for f in .prism/rules/skill-routing.md templates/install/.prism/rules/skill-routing.md templates/install/AGENTS.md.tmpl; do for p in "break this into epics and stories" "build the backlog" "roadmap" "prioritize the backlog" "groom the backlog" "triage" "scope the release" "pick up this ticket"; do grep -qF "\"$p\"" "$f" || exit 1; done; done ) && grep -q prism-product .prism/architect/_toolkit/skills-ecosystem.md && grep -q prism-product templates/install/.prism/architect/_toolkit/skills-ecosystem.md && grep -qE '^\| Nora .*(backlog|roadmap)' templates/install/AGENTS.md.tmpl && pnpm exec tsx scripts/ai-skills/build.ts --check
- depends on: none
- amended: scripts/ai-skills/routing-coverage.test.ts: part 1 review deferred two minors here, a test that keeps an owner's routing row above a sharing role's row and a roster check that names a sharing skill's id
- amended: scripts/ai-skills/generate-skills.ts: part 1 review deferred a nit, the "claimed by both" build error naming `sharesPersonaWith` as the fix
- amended: scripts/ai-skills/discovery-metadata.test.ts: the existing "claimed by both" case asserts the new hint
- behavior change: the roster check for a sharing role reads only the Skill Roster rows, because review round 1 found a whole-file match passing on the Cross-skill Handoffs row with the roster row deleted

The loop checks the part 1 phrases and the unchanged `prism-start-ticket` phrase as well as the new ones, so a dropped case fails; the `AGENTS.md.tmpl` ownership row gains Nora's PM lane.
Write the roster row from the spec's mode list and boundaries, since the review source-verifies it against the landed skill, and edit the curated twins by hand.

### T10: Name Nora's PM lane in the workflow and closing-message docs

- files: .prism/architect/_toolkit/ticket-workflows.md, templates/install/.prism/architect/_toolkit/ticket-workflows.md, .claude/architect/_toolkit/ticket-workflows.md, .codex/architect/_toolkit/ticket-workflows.md, .cursor/architect/_toolkit/ticket-workflows.md, .prism/architect/_toolkit/closing-messages.md, templates/install/.prism/architect/_toolkit/closing-messages.md, .claude/architect/_toolkit/closing-messages.md, .codex/architect/_toolkit/closing-messages.md, .cursor/architect/_toolkit/closing-messages.md
- proof: grep -q prism-product .prism/architect/_toolkit/closing-messages.md && grep -q prism-product .prism/architect/_toolkit/ticket-workflows.md && grep -q prism-product templates/install/.prism/architect/_toolkit/ticket-workflows.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- depends on: none

The Parker row in `closing-messages.md` routes the ticket-initiative handoff to Nora's `prism-product`, and the other rows stay as they are.
These docs say "the roadmap" and never the path, so they need no crossref pair; the `ticket-workflows.md` twin is curated and edited by hand.

### T11: Describe Nora's PM lane in the human persona docs

- files: docs/personas.md, docs/ai-skills/parker.md, docs/workflow.md
- proof: grep -q prism-product docs/personas.md && grep -q roadmap docs/personas.md && grep -q prism-product docs/ai-skills/parker.md && grep -q prism-product docs/workflow.md
- depends on: none
- amended: docs/ai-skills/parker.md: review round 1 found it still describes Parker's handoff as an optional Linear initiative and the descent as Parker to Nora's ticket setup
- amended: docs/workflow.md: review round 1 found its persona table lists Nora only as `prism-start-ticket`

Set the page's `last_updated` per the docs convention.

## Challenge

round 1: blocking 5
  - T1 (blocking): the proof passes on the pre-change tree (exit 0, `pass 20`, `fail 0`) while the task carries `proof fails on main: yes`
  - T3 (blocking): files omits `.claude/skills/prism-product/.ai-skill-generated` and `.cursor/skills/prism-product/.ai-skill-generated`, which the build writes for every skill and git tracks
  - T8 (blocking): the proof never checks the reworded `prism-start-ticket` pointer, and its `grep -l` over three files exits 0 when only one file cites the roadmap
  - T9 (blocking): the proof passes on the pre-change tree (tests `pass 37`, `grep -c` prints 1 and 1), and `grep -c` counts lines, so dropping "groom the backlog" or "scope the release" from the row changes nothing
  - T10 (blocking): the proof passes on the pre-change tree (`build.ts --check` exit 0, 15 hits for "Nora"), and the task has no gotcha line saying why
round 2: resolved 5
  - T3 (non-blocking): the duplicate-check Decision reads `gh issue list --state all --json number,body`, whose default `--limit` is 30, so an epic filed beyond the newest 30 issues is missed and AC-7 passes only on a small fixture repo; name a high `--limit`, say how Linear is searched, and grep for it in the proof
  - T9 (non-blocking): the proof cannot fail for the `AGENTS.md.tmpl` ownership row, because T3 already puts `prism-product` in that file; anchor a grep on the Nora ownership row. Its gotcha asks for source-verifying the roster row against the skill, but T9 has no `depends on` T6 and the Decisions leave that check to review; reword the gotcha
  - T8 (non-blocking): the proof runs the 120-line cap and never measures `prism-intent` at 118 as the task text states; add a `measureSkillLoad` check. Its `^1\t1\t` diff reads one removed line against AC-14's "removes nothing", so record in Decisions that AC-14 is read against each part's base
  - T6 (non-blocking): nothing greps that `shared.md` cites `.prism/templates/roadmap.md`, and without the citation the 118 measure silently leaves out the template's lines
  - T7 (non-blocking): the task lists four generated copies and the seed twin, but the proof runs no `build.ts --check`, so drift first shows in a sibling task's proof; T2, T4, and T8 share the gap

## Decisions

- **`sharesPersonaWith` on `RoleDefinition`, approved by `prism-architect` (2026-12-06).** Two skills under one persona need the build's uniqueness check to keep one owner per name; the new optional field does that with a small checked change. The description test rejects the persona name as a word anywhere in a sharing role's description, so a bare "Nora" keeps routing to ticket setup. The field changes a shared type and a shared function, so the PR body lists it. A reasoned line-cap overage on `prism-start-ticket` lost because every ticket setup would load PM text.
  - → promoted to `.prism/rules/skill-authoring.md`
- **`skill-authoring.md` gets one sentence for the shared-persona case (`prism-architect`, 2026-12-06).** Authors meet the field through the rule that governs skill sources. The spec's Affected systems gained the rule and its three platform copies; there is no seed twin, because `seed-curation.json` excludes the rule. Leaving it undocumented lost because the next author would hit the build error with no guide.
  - → promoted to `.prism/rules/skill-authoring.md`
- **The stack is two PRs, not three (`prism-architect`, 2026-12-06).** Part 1 is the field, backlog mode, and routing, which is the original #635 ask and stands alone. Part 2 merges the spec's parts 2 and 3: roadmap, prioritize, groom, triage, release scope, the reader citations, and the roster, workflow, and closing-message docs. Three parts lost because parts 2 and 3 both rewrite `prism-product` and neither is useful alone. Hunter can veto the cut from the PR body.
  - → no promotion needed (the cut is this ticket's stack schedule, and the PR body lists it for the veto)
- **Parker's next-step offer points at `prism-product` (`prism-architect`, 2026-12-06).** It ships in part 2 with the closing-messages Parker row (T8, T10). Backlog mode accepts Parker's handoff input, the title, the Problem paragraph, the PRD path, and the stakes (`prism-prd` `shared.md` Finalize), from part 1 on, and returns the epic ID Parker stores in `linearInitiativeId`. Keeping the offer on `prism-start-ticket` lost because ticket setup files one ticket, not an epic with stories.
  - → promoted to `.prism/architect/_toolkit/closing-messages.md`
- **Routing phrases and Nora's pointer ship with the modes they serve.** Part 1's routing row, description, and `prism-start-ticket` pointer name backlog breakdown only. Part 2 widens the row and the description to every mode (T6, T9) and adds a second pointer line for the other modes (T8), so neither part's `prism-start-ticket` diff removes a line, as AC-14 reads it. Routing "triage" or "roadmap" to a skill that lacks those sections between the two merges lost, because the routed session would have no instructions. The routing rule's persona-name sentence also says that a persona name followed by a phrase from that persona's other row, as in "Nora, groom the backlog", routes by the phrase, because the name alone would send it to ticket setup.
  - → promoted to `.prism/rules/skill-routing.md`
- **Line budget per part.** `prism-product` loads 55 counted lines or fewer after part 1, and 118 or fewer after part 2 with the roadmap template it cites, the template at 20 lines or fewer. The template rides in T6 with the skill, because the cap measures the two together. `prism-start-ticket` goes from 116 to 117 in part 1 and to 118 in part 2, `prism-intent` stays at 118, `prism-prd` goes from 62 to about 63, and `prism-strategy` from 91 to about 92. The always-on rules stay under their 5,000-word ceiling, with about 60 words added across both parts. A skill that comes in over the cap is cut, not allowlisted.
  - → no promotion needed (the per-part numbers are this stack's schedule, and the 120-line cap already lives in `scripts/ai-skills/skill-loaded-lines.test.ts`)
- **The duplicate check filters the tracker locally, not through issue search.** Backlog mode reads `gh issue list --state all --limit 1000 --json number,body` and matches the input file's exact path in each body, because the default limit of 30 would miss an older epic. On Linear it lists the team's issues through the session's tracker tool and matches the path the same way. GitHub's issue search is token-based and lags after an issue is filed, so the spec's `in:body` search could miss an epic filed moments earlier, which is AC-7's exact case.
  - → promoted to `.ai-skills/skills/prism-product/shared.md`
- **Backlog mode returns the epic issue's ID on every tracker.** Parker stores it in his existing `linearInitiativeId` field. On Linear the epic is a parent issue, not an initiative, so the field name overstates it. Creating a Linear initiative lost because the intent files one epic per initiative as an issue, and renaming Parker's field is outside this ticket.
  - → promoted to `.ai-skills/skills/prism-product/shared.md`
- **`prism-product` takes the default Claude agent tier.** The build gives it `sonnet`, as it gives `prism-start-ticket` and `prism-prd`, so T1 leaves `CLAUDE_AGENT_MODEL_DEFAULTS` alone. Raising it to `opus` for the parallel cut lost for now because model tiers are Hunter's call, and the PR body names the default so he can raise it.
  - → no promotion needed (the default map in `scripts/ai-skills/generate-skills.ts` already gives the role `sonnet`, as the generated agent file shows, and the PR body names it)
- **The docs tasks run beside the skill task.** T9, T10, and T11 write from the spec's mode list and boundaries while T6 writes the skill, and the review's source-verify pass checks them against the landed skill before the PR. Making them depend on T6 lost because it serializes half of part 2 for a check the review already runs.
  - → no promotion needed (a scheduling call for this ticket, and review round 1 caught the two doc gaps it left)
- **The drift check runs once per head, not in every proof.** T2, T4, T7, and T8 list generated copies but run no `build.ts --check`, because builders share one worktree and a check there can trip on a sibling's edit that is not built yet. The verify stage's `pnpm prism:check` on the committed head catches drift in any task's copies.
  - → no promotion needed (a scheduling call for this ticket, and the verify run passed the build and spec checks once on the committed head)
- **Part 1's deferred review findings fold into part 2.** The duplicate check's `--jq` filter rides T6, which rewrites backlog mode. The owner-row-order test, the roster check for a sharing skill's id, and the "claimed by both" hint ride T9, which edits the routing rows and the roster, so T9 gains `routing-coverage.test.ts`, `generate-skills.ts`, and `discovery-metadata.test.ts`. A follow-up PR lost because each finding touches a file this part already edits or its test.
  - → no promotion needed (the findings shipped in T6 and T9, and the part 1 review record names them)
- **Open-question defaults from the spec stand.** PRISM-634 merges first, and each part runs `git merge origin/main` before its PR stage, keeping both sides' added lines. A cut with `status: draft` is reported as undecided, with a recommendation to finish it in `prism-mvp-cut`, and backlog mode proposes from it only on the person's go-ahead. Grooming calls an item stale after 90 days with no update, and states the threshold in the proposal so the person can change it for that run.
  - → promoted to `.ai-skills/skills/prism-product/shared.md`

## Verification

verdict: done
base: d70814a6
head: 35beb683

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.HKfYXZYWuw/typecheck.log |
| test | pass | /tmp/tmp.HKfYXZYWuw/test.log |
| lint | pass | /tmp/tmp.HKfYXZYWuw/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.HKfYXZYWuw/build.log |
| spec | pass | /tmp/tmp.HKfYXZYWuw/spec.log |

### Failures

- none

## Review

- review round 1 at e0b56138 (part 1 of 2): 0 critical, 1 major, 2 minor, 2 nit
- review round 2 at cd83a3b0 (part 1 of 2): clean
- review round 1 at f3722548 (part 2 of 2): 0 critical, 1 major, 3 minor, 5 nit
- review round 2 at d35c9404 (part 2 of 2): clean

## PR Readiness

Retro: .prism/retros/per-pr/prism-635.md
