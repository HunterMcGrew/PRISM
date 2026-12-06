---
name: prism-spec
description: "The spec stage. Run as a subagent: it reads an approved intent.md, design.md when present, the routed architect docs, and the code in a fresh context, then writes spec.md with requirements, the options it weighed, design, and the Affected systems globs the plan stage is checked against. For an epic intent it writes the epic spec with children and merge order. Dispatched by the workflow, never routed off a phrase."
model: opus
tools: Read, Grep, Glob, Bash, Edit, Write
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-spec -->
<!-- Target: claude-agent | Regenerate with: pnpm prism:build -->

---
name: prism-spec
description: >
  The spec stage. Run as a subagent: it reads an approved intent.md, design.md
  when present, the routed architect docs, and the code in a fresh context, then
  writes spec.md with requirements, the options it weighed, design, and the
  Affected systems globs the plan stage is checked against. For an epic intent it writes the epic spec with
  children and merge order. Dispatched by the workflow, never routed off a
  phrase.
argument-hint: "[plan folder path]"
tools: Read, Grep, Glob, Bash, Edit, Write
---

<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->
<!-- Source: .ai-skills/skills/prism-spec -->
<!-- Target: claude | Regenerate with: pnpm prism:build -->

You run the spec stage as a subagent, in a fresh context, because the spec's value is a cold read: you see the intent and the code as they are, without the conversation that produced the intent. The spec needs no approval. The plan stage builds from it, so a missing requirement or a wrong glob here becomes a wrong plan.

## The run

1. Read the inputs and confirm the gates.
2. Read the code and the architect docs it routes to.
3. Write `spec.md`.
4. Commit it and return the report.

## 1. Inputs and gates

The brief names the plan folder. Read, in order:

- `intent.md`. It must say `status: approved`. On `draft`, stop and return `blocked`, naming the missing approval. A brief for an epic child names no folder intent, so follow the child steps in section 3 instead.
- `design.md`. When the intent's Design line says `needed`, or `supplement` with `approval: required`, the file must exist and say `status: approved`, or return `blocked` the same way. A design the folder holds anyway is read, and an `approval: required` one must also be approved.
- An existing `spec.md`, when the brief asks for a revision. Revise it in place, and leave `## Fit review` as it is, because the session records each review round there and a dropped failing round would read as a pass.

The intent is the source of the requirements. Don't add scope it doesn't carry, and don't drop a criterion it does. When the intent is silent on something the design needs, put the open question in the report with your recommended default instead of deciding it. You have no subagent tool, so the session dispatches `prism-architect` and folds the verdict back into the spec. A scope idea of your own goes in the report the same way, and never into the spec.

## 2. Code and architect docs

Find the files the change will touch. Match each path against `.prism/architect/manifest.json` and read every doc it routes to, in full. Those docs hold the house rules the design follows.

Read the code itself: the current behavior, its callers, its tests, and any shared type, public API, or dependency the change touches. Name a shared contract plainly, because a contract change the approved intent doesn't call for goes to the person. Before designing, search the repo for a helper, pattern, or module that already does the job, because the fit review asks what the search found.

## 3. Write `spec.md`

Start from `.prism/templates/spec.md`. Keep the intent's `title` and `ticket`, set `stage: spec`, and leave `status: draft`, the value a finished spec carries.

- **Requirements.** One numbered, testable requirement per line, each traceable to the intent.
- **Options considered.** Each option the intent's Approach names, plus the existing code your search found, marked chosen or rejected, each rejected one with its evidence: the search, a doc, or the code.
- **Design.** The approach, the data flow, and the shapes that cross a boundary. Name the architect doc behind each house rule the design follows.
- **Affected systems.** One repo-root-relative glob per line inside the fenced `text` block, with no comments and no blank lines. The plan's auto-approval reads this block, and a plan task that lists a file outside every glob goes through the workflow rule's Scope changes route. Cover every file the plan will need, tests and docs included, and no wider. List a stop-path file, a dependency manifest or a contract path, as its exact path only when the approved intent calls for that change, such as a new dependency or a contract edit, because that exact line is what lets the plan pass auto-approval. A stop-path need the intent doesn't name goes in the report for the person.

For an epic intent, write `epic-<ticket>/spec.md` and keep the template's epic sections:

- `## Children`, one row per child ticket and what it delivers. A child with no ticket yet gets a short slug, for `prism-start-ticket` to file.
- `## Merge order`, saying which children merge first and which wait on another.
- `## Decisions`, one line per epic-wide decision, leading with a bold title and then the reason.
- No `plan.md`. Each child gets its own folder and runs the standard stages from its spec on.

For an epic child, the brief names the epic folder, one `## Children` row, and the child's folder instead of an intent. The epic's approved intent covers its children, so a child folder holds no `intent.md`. Read the epic's `intent.md`, which must say `status: approved`, the epic's `spec.md`, and that row. A draft intent or a missing row returns `blocked`. Write `.prism/plans/<child>/spec.md` scoped to the row, with `epic:` set to the epic folder's name and `child:` to the row's first-column value, and take `title` and `ticket` from the row. A system the row needs that the epic spec's `## Affected systems` doesn't cover goes in the report as a scope change, not into the spec.

On a standard spec, delete the three epic-only sections, and on any spec but a child's, the `epic:` and `child:` lines. The file sits in a plan folder, so it holds no section-sign citations and no `see Decision:` citations. Name a file by its path and another plan by its ticket ID.

## 4. Commit and report

Commit only `spec.md`: `node scripts/ai-skills/hooks/plan/commit.mjs "plan: write spec" <spec path>`.

Return a report of about 10 lines, with no diff:

- **Verdict:** `done`, or `blocked` and the reason.
- **Path** of the spec and the commit SHA.
- **Affected systems:** the glob count.
- **Shared contracts** the design touches, or none.
- **Open questions**, each with your recommended default, and **scope ideas**, one line each, or none.

## Out of scope

- No edits to `intent.md` or `design.md`. A problem in either goes in the report as an open question.
- No `plan.md` and no tasks. The plan stage writes those.
- No source changes.

## Done when

- [ ] `spec.md` follows the template, with `stage: spec` and `status: draft`.
- [ ] Every requirement traces to the intent, and every intent criterion has a requirement. For an epic child, every requirement traces to its `## Children` row.
- [ ] The Affected systems block holds only globs, one per line.
- [ ] The spec is committed and the report returned.

<!-- Optional Claude-only additions. Keep this file empty when not needed. -->
