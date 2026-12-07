# Spec Editing

Architect context for edits under `.claude/` spec surfaces — the Tier 0 SPEC.md, skills, templates, rules, ADRs, architect context, references, and plan files.

## Rules that apply here

Rules that apply to spec edits include, but aren't limited to:

- `.prism/rules/writing-voice.md` — onboarding voice, not mandate voice; explain the why; keep it short enough to be read
- `.prism/rules/branch-plan.md` — plan file structure and lifecycle (applies to `.prism/plans/**`)
- `.prism/rules/architect-doc-verification.md` — source-verified review for architect docs (and paired dev docs when `documentation.keepsDevDocs` is `true`)

The "include, but aren't limited to" framing keeps an agent from reading the list as closed and skipping an unlisted rule — don't collapse it into a closed list. Treating an enumerated list as exhaustive is a known LLM failure mode that has produced voice drift in spec content. When a new rule governs spec content, add it to this list and keep the preamble.

## Spec content never rides an unrelated ticket

A canonical rule, a skill body under `.ai-skills/skills/**`, `REVIEW.md`, or a `.prism/review/*.md` pass file never changes on a ticket whose plan never names it, outside its bookkeeping sections, unless a `## Decisions` entry names the path and the reason. `pnpm prism:spec-scope-lint` enforces it in `pnpm prism:check`, and its source holds the bookkeeping list.

## Why this file exists

The skill routes in `manifest.json` load `skills-ecosystem.md`, which covers the skill roster and lifecycle — not the voice or reasoning rules. No broad route backfills the gap, and none can: `manifest.json` rejects a catch-all pattern at validation time, because a route matching every path would make the write gate hold up every write in the repo. So each spec path is routed here by name. `writing-voice.md` is a `load: paths` rule. It loads when a session touches a file matching `*.md`, `**/*.md`, `.ai-skills/skills/**`, `.prism/templates/**`, or `docs/**`, and `writing-voice-summary.md` is the always-on short form. On hosts that load path-tier rules, a spec path the rule's list misses, such as `.prism/architect/manifest.json`, gets only the summary. Codex reads only `AGENTS.md`, so on Codex every spec path gets only the summary unless a skill cites the full rule. Routing through the manifest names the full rule in the same context window as the file being edited, at the moment of the edit, for every spec path listed under Scope.

Onboarding voice (humane language over mandates) — absolute mandates invert across models, so the voice itself carries the constraint. Explaining the why alongside every rule means a rule without its reason doesn't get treated as arbitrary and skipped in edge cases. Both of these are in `.prism/rules/writing-voice.md`.

## Scope

This context loads for edits under:

- `.prism/SPEC.md` — the Tier 0 meta-doc that defines the spec hierarchy itself
- `.claude/skills/**`
- `.ai-skills/skills/**`
- `scripts/ai-skills/**`
- `.prism/templates/**`
- `.prism/rules/**`
- `.prism/spec/adrs/**`
- `.prism/architect/**`
- `.prism/references/**`
- `REVIEW.md` and `.prism/review/**` — the review rulebook and its pass files, which every review stage reads as spec
- `.prism/plans/**` — durable sections only; in-progress `## History`, `## Debugged Issues`, and `## Review Issues` are working notes, and so are a plan folder's `## Review` and `## Verification`

Out of scope: `.prism/lessons.md`, `.claude/docs/`, `.prism/design/mocks/` — working notes and design artifacts, not durable spec.

If you add a new `.claude/` subfolder or a new top-level `.claude/*.md` file, decide whether it's spec content. If yes, add a manifest route pointing it here.
