---
load: skill
---

# PR Description

## PR Title

- Format: `${TICKET_PREFIX}-NNNN: <description>` for the primary implementation PR
- Follow-up PRs (cleanup, review fixes, architecture updates after the main PR has merged): `${TICKET_PREFIX}-NNNN followup: <description>`

## What goes in the PR body

The PR description carries reasoning the diff can't show. File-level change details live in the GitHub diff, and the body doesn't repeat them. Acceptance criteria live in the ticket tracker and the branch plan, and the body never copies a criterion's text: on a folder-plan branch, `## Evidence` carries each criterion's ID, kind, artifact, and result.

## Structure

The canonical shape lives in `.prism/templates/pr-description.md`. Sections in order:

- `## Evidence` — optional, written by the PR stage on a folder-plan branch from the plan folder's `evidence.md` and the criteria awaiting a person; delete the heading on a branch with no plan folder
- `## Summary` — a BLUF scaled to the PR's size: one line for a small PR, a lead line plus a few bullets for a large one. The reviewer should know what they're walking into before the first heading scroll.
- `## What did you do?` — concrete description of the change
- `## Why did you do it?` — motivation or problem
- `## How did you achieve it?` — approach, key decisions; skippable on trivial changes
- `## Screenshots` — UI PRs only; delete the heading when not applicable
- `## Notes` — edge cases, follow-ups, reviewer callouts, deployment notes; delete the heading when there's nothing to add
- `## Ticket` — ${TICKET_PREFIX}-#### or ticket URL
- `## Type of Change` and the pre-submit checklist — preserved from the base GitHub template

**Why this order:** scanners read top-down. Evidence leads because it is what the review graded, so a reader sees the proof before the story of the change. Summary orients. What / Why / How delivers narrative in the order a reviewer thinks — "what did you change, why did you change it, how did you change it." Don't reshuffle without a reason.

**Why optionality is placeholder text, not branching:** templates stay linear and scannable. `[Skip this section if the change is self-evident from the diff.]` teaches contributors what's expected and signals that empty sections are acceptable when honest.

## AC lives in the ticket tracker, not the PR body

Acceptance criteria live in the ticket and the branch plan, and the PR's `## Ticket` link points reviewers to them. The body never copies a criterion's text, because a third copy drifts the moment any of the three is edited. On a folder-plan branch, `## Evidence` carries each criterion's ID, kind, artifact, and result, which is proof about the criteria rather than their words.

## File changes live in the diff, not the PR body

Do not add a `## Changes` section listing files. The GitHub diff — file count, tree, per-file line counts, inline content — is the authoritative record of what changed. A prose inventory duplicates it and goes stale the moment a late commit lands. If a specific file change needs narrative context, put that context in `## How did you achieve it?` or `## Notes`.

## Intentional divergence from `.github/pull_request_template.md`

The GitHub template stays minimal on purpose. A PR body using this richer structure is a signal — the skill generated it. A PR body matching the sparse GitHub template is a signal too — the PR was opened cold without running the skill. Reviewers can use this as a tell.

**Why:** the tell above only works while the two files differ. Future agents: do not "helpfully" sync the two files. If `.github/pull_request_template.md` grows sections to match this template, the signal disappears.

## Writing mechanics

When updating an existing PR description:

- Use the GitHub REST API (`gh api repos/{owner}/{repo}/pulls/{number} -X PATCH -F body=@file.md`) instead of `gh pr edit --body` — the latter hits a GraphQL Projects Classic deprecation error
- Alternatively, write the body to a temporary file and use `gh pr edit --body-file /tmp/pr-body.md` — this also prevents bash from escaping backticks and breaking markdown formatting
- Preserve any existing screenshot section (`## Screenshots`, `## Before/After`, or similar) — do not delete or overwrite screenshots that were previously added
- Do not delete the base template footer (`## Ticket`, `## Type of Change`, and the pre-submit checklist)
- Escape bare `#N` references when they aren't real PR/issue links. GitHub autolinks `#N` in PR bodies to PR/issue N in this repo. When referencing internal items — plan step numbers, comment numbers, list positions — wrap them in backticks: write `` `#3` ``, not `#3`. The same rule applies to commit message bodies — see `git-conventions.md` § Body

## Keeping the PR in sync with scope

The PR body describes current scope — what's shipping right now — not the scope at PR-open time. This matters because ${PROJECT} squash-merges (per `.prism/rules/git-conventions.md`), so the body becomes the merge commit description in `main` history. A stale body at merge time means a stale record forever.

**Why:** branches evolve during implementation. Follow-up commits from review feedback, drive-by scope expansions, deferred work splits, and mid-implementation approach shifts all drift the body away from reality if nobody's updating it. The team's existing sync patterns — the intent stage offering the AC sync, plan `## History` appending without prompting — show the precedent: when the trigger is confident, the sync happens.

**Two enforcement moments:**

- **The PR stage** — on a folder-plan branch, the sync step of `.prism/references/shipping-flow.md` rewrites the agent-owned sections before each push when the commits the push carries, or a scope change or `**PROPOSAL —**` entry recorded in the Decisions of `spec.md` or `plan.md`, add something the body doesn't describe, or when the push carries a change to `evidence.md`. Silent. Mentioned in the closing line (one line: "PR #N body synced to current scope").
- **Clove** — on a flat-plan branch, in the shipping flow, when pushing to a branch with an existing PR and the plan's `## History` has new entries past the last PR-body write, rewrite the agent-owned sections before push. Silent. Mentioned in the two-path closing.

**Section ownership:**

- **Agent-owned** — `## Evidence` and the narrative sections generated from `.prism/templates/pr-description.md` (Summary, What did you do?, Why did you do it?, How did you achieve it?, Ticket, Type of Change, pre-submit checklist). Auto-sync rewrites these, and on a folder-plan branch it rewrites Evidence on every sync.
- **User-owned** — `## Screenshots`, `## Notes`, and any section the agent didn't originate (reviewer callouts, deployment notes, ad-hoc context). The agent may seed initial content in Screenshots and Notes at first body creation, but never rewrites them on subsequent syncs — once the template places the heading, the content belongs to the user. Auto-sync preserves these verbatim. The screenshot-preservation bullet in Writing mechanics above is a specific case of this general rule.

**Why "seed once, never rewrite":** the agent can't tell whether a Notes section was user-edited without tracking edit history it doesn't have. "Seed once, never rewrite" is the behavioral rule that keeps section ownership decidable without that tracking.

**Session-scoped opt-out:** if the user says "don't touch the PR body" during a session, honor it for the rest of that session. No per-push prompting — prompting every push is the friction this invariant is designed to avoid.

**First PR body creation is unchanged.** Auto-sync applies to subsequent updates. The Clove PR-open flow still authors the first body once at PR creation.

## Pre-submit checklist

Check only the items you can confirm:

- `Git conflicts have been resolved` — if the branch is clean
- `You have removed all console.logs, unnecessary comments, and/or whitespace` — if confirmed
- `You've evaluated whether the code you are adding or editing is using best practices` — if the fix is surgical and well-tested

Leave all UI-related items unchecked if there are no UI changes.
