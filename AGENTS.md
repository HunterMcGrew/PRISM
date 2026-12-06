# Agent Behavior Rules

## Skills Ecosystem

This project uses a multi-agent skills ecosystem. Each skill has a defined role and handoff points; most carry a dedicated persona — utility skills (ADR-0046) carry none and run in the invoking persona's voice. See `.prism/architect/_toolkit/skills-ecosystem.md` for the full reference — it's loaded automatically via `manifest.json` on every skill invocation.

The full tier hierarchy — what binds whom, who can change it, how changes are proposed — lives in `.prism/SPEC.md`. Start there if you're unsure where a decision belongs.

---

## 0. Skill Auto-Routing

See [`.prism/rules/skill-routing.md`](.prism/rules/skill-routing.md). The full
routing table, built-in-skill overrides, utility-skill rules, and the
"authors ship, reviewers review" lane rule live there as an always-on Tier-1
rule — loaded by Claude, Codex (inlined below), and Cursor.

---

## Behavioral norms

The norms that govern every session live as Tier 1 rules in `.prism/rules/` — loaded every chat, citable by path. The section numbers below are kept so existing `AGENTS.md §N` cross-references still resolve; the content lives in the rule files.

| § | Norm | Rule |
| --- | --- | --- |
| 1 | Plan before building — plan mode for non-trivial work; re-plan when the approach breaks | [`.prism/rules/plan-before-building.md`](.prism/rules/plan-before-building.md) |
| 2 | Subagent strategy — offload research to subagents, one task each, to keep the main window clean | [`.prism/rules/subagent-strategy.md`](.prism/rules/subagent-strategy.md) |
| 3 | Self-improvement loop — capture corrections in `.prism/lessons.md`; review lessons at session start | [`.prism/rules/self-improvement-loop.md`](.prism/rules/self-improvement-loop.md) |
| 4 | Verification before done — prove it works against the staff-engineer bar before calling it complete | [`.prism/rules/verification-before-done.md`](.prism/rules/verification-before-done.md) |
| 5 | Demand elegance — pause when the change has a design with tradeoffs; mechanical edits skip it | [`.prism/rules/demand-elegance.md`](.prism/rules/demand-elegance.md) |
| 6 | Autonomous bug fixing — own the bug; stop only when the blast radius is wide | [`.prism/rules/autonomous-bug-fixing.md`](.prism/rules/autonomous-bug-fixing.md) |
| — | Core principles — simplicity first, no laziness | [`.prism/rules/core-principles.md`](.prism/rules/core-principles.md) |
| 10 | Bash output minimization — quiet routine commands, keep signal-bearing output visible | [`.prism/rules/bash-output-minimization.md`](.prism/rules/bash-output-minimization.md) |
| 11 | Cross-agent handoff accountability — verify upstream work before acting on it | [`.prism/rules/cross-agent-handoff-accountability.md`](.prism/rules/cross-agent-handoff-accountability.md) |
| 12 | Pre-compaction checkpoint — capture critical session state before auto-compaction | [`.prism/rules/pre-compaction-checkpoint.md`](.prism/rules/pre-compaction-checkpoint.md) |

<!-- BEGIN GENERATED TIER-1 RULE BODIES — managed by scripts/ai-skills/build.ts; do not edit -->

<!-- source: .prism/rules/workflow.md -->

---
load: always
---

# Workflow

A plan folder, `.prism/plans/<ticket>/`, runs one of three sizes: small, standard (the default), or epic. The agent proposes the size in `intent.md`, which the person approves.

- **Small:** code-only work within `size.mjs`'s limits: intent → implement in the session → verify → review → PR → retro. Its `plan.md` holds no tasks, and a `standard` report from `size.mjs` makes it standard.
- **Standard:** intent → design when needed → spec → fit review → plan → challenge twice → implement → verify → review → PR → retro. A standard ticket may ship as one PR or a stack of dependent PRs.
- **Epic:** several parts under one tracker parent. `epic-<ticket>/` holds `intent.md` and `spec.md`. A child's folder holds `spec.md` and `plan.md`, its spec's `epic:` line names the epic folder, and from its spec on it runs the standard stages.

Logic a plan's `## Decisions` explains is read before it is removed, and stays unless its constraint changed.

**Limits.** At most 20 subagents run at once, and at most 3 of them write, each on files no other writer touches. Review runs at most 2 rounds, per `REVIEW.md`, and every other stage at most 3, apart from the challenge's confirm rounds. A brief to a gated subagent names what it reads, the worktree path, and the report shape, in 15 lines or fewer.

**Approval.** `intent.md` always needs the person's approval, and an epic's covers its children. `design.md` needs it when the intent says so, and `plan.md` when an `auto-approve.mjs` failure needs the person. An approved `plan.md` keeps its approval through edits outside `## Tasks`, and a task change goes back through `auto-approve.mjs --check`. Any other edit to an approved file is approved again, unless it only records the person's own ruling in their words. The person says `approve` in chat, the approve-guard hook records it, and the agent runs exactly `node scripts/ai-skills/hooks/plan/approve.mjs <artifact>` as its own command and never writes the approval fields. A chain script that exits 2 is a usage or config error: report it and stop, never ask for an approval.

**Advancing.** An approved intent sets the goal: every stage done, the draft PR reviewed and retro'd, and CI green. Each finished stage starts the next from the resume table without asking. After every push, run `node scripts/ai-skills/hooks/plan/watch-ci.mjs <pr>` in the background; on exit 1, fix and push again at most 3 times, then list it on the PR, as with exit 8 (timeout) and exit 3 (unreadable PR). The run stops only at an approval, an environment `blocked` that outlasts its re-dispatches, a second `needs-replan` on one task, a question `prism-architect` finds intent-level that blocks the build or changes a later part or PR, its `don't proceed` on work a task depends on, or a fit review still failing after round 3, asked on its own and never inside an approval. Review findings never stop it: what review can't fix goes in the PR body, and merging follows `Who merges` in `git-conventions.md`, which leaves a Critical or Major still open after round 2 to a person.

**Scope changes.** A change that follows from the approved outcome goes ahead as a `## Decisions` entry. Anything else gets a `prism-architect` fit verdict first, and `prism-implement` holds the detail. Every scope change since the intent is listed at each stop and in the PR body, so the person can still veto one.

**Build report.** A standard ticket's implement and docs stages end with this report.

```
verdict: done | needs-replan | blocked
tasks: <task ids>
commit: <sha, or none>
files: <each changed path, or unlisted: <path>>
checks: <each check run and its result>
<one paragraph>
```

- `done`: rerun `node scripts/ai-skills/hooks/plan/bundles.mjs <plan.md> --base <base>` and dispatch the next bundles. `<base>` is the commit that first added `plan.md` (`git log --diff-filter=A --format=%H -- <plan.md>`, last line), never the default branch.
- `blocked`: fix the environment and re-dispatch, at most 2 times. A chain script's exit 2, or a `commit.mjs` failure other than an unchanged path, is `blocked`. A `blocked` that names an architect question goes through Scope changes instead, and the session re-dispatches with the verdict outside the 2, because each verdict answers a new question.
- `needs-replan`: the plan stage's re-plan, where a second one on the same task asks the person. An unlisted file, or an acceptance criterion the tasks cannot meet, is `needs-replan`.

**Resume.** A fresh session runs the first row its folder state matches.

On a plan with Part lines, the rows read the current part, which `bundles.mjs` names first: a review line marked with another part neither satisfies the review row nor counts toward its two rounds, the retro row applies only when the current part is the last, and part `<k+1>` opens with a plan-only commit that empties `## Verification`.

| Folder state | Next stage |
| --- | --- |
| intent draft | grill or approve |
| Design line `needed` or `supplement`, and `design.md` missing or draft with approval required | design |
| standard or epic, no `spec.md` | spec |
| standard or epic child, `plan.md` missing or unapproved, highest `## Fit review` line absent or failing | fit review: at round 3 or above, ask the person, recording a go-ahead as `round <n>: proceed by person`. Below it, while `spec.md`'s last commit is `plan: record fit review`, an `intent-level` sub-bullet asks the person and any other line sends `prism-spec` to revise. Otherwise `prism-architect` runs the next round, and its line is committed to `spec.md` alone as `plan: record fit review` |
| standard, no `plan.md` | plan |
| standard, `## Challenge` missing round 1 or 2 | plan (finish the challenge rounds) |
| standard, `plan.md` not approved, challenge rounds 1 and 2 done | plan approval (`auto-approve.mjs`; exit 2 stops) |
| standard, a task with no commit naming it | implement |
| small, no ticket-subject commit since the approving commit | implement, in the session |
| small or standard, `## Verification` empty | verify: dispatch `prism-verify` |
| small or standard, no final review line under `## Review` | review: dispatch `prism-review` as a fresh subagent with a path brief, on `modelTiers.overrides.briar` when set |
| small or standard, no PR | PR: follow `.prism/references/shipping-flow.md` |
| small or standard, `Retro:` line empty under `## PR Readiness` | retro: `prism-retro` writes the line and commits `retro: <summary>`, reporting only when `retro-trigger.mjs` exits 0; then push |
| epic, a child in `## Children` not merged | the next unmerged child per `## Merge order`, starting with `prism-spec` |
| epic, every child in `## Children` merged, no `## Retro` in `spec.md` | retro: `prism-retro` appends `## Retro` to `spec.md` |

---

<!-- source: .prism/rules/skill-routing.md -->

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
| **Nora** | `prism-start-ticket` | "start PRISM-NNNN", "pick up this ticket", "I want to work on", shares a ticket ID |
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

---

<!-- source: .prism/rules/plan-before-building.md -->

---
load: always
---

# Plan Before Building

For a non-trivial task, meaning 3 or more steps or a real architectural decision, plan first and write the spec before any code, including how you will verify it.

**Why:** an unclear requirement is cheapest to resolve before code exists, and re-planning a broken approach costs a paragraph where pushing through it costs the branch.

**How to apply:** the spec names file paths, exact changes, and verification, and lives in the branch plan. When the approach breaks mid-build, stop and re-plan rather than bolting fallbacks onto a shape that fights you.

---

<!-- source: .prism/rules/subagent-strategy.md -->

---
load: always
---

# Subagent Strategy

Offload work that reads a lot to produce a small answer, such as research, exploration, and parallel analysis, with one task per subagent.

**Why:** every file a subagent reads on the main window's behalf is context the plan and architect docs keep, and a subagent with one clear task returns a clean result.

**How to apply:** don't dispatch a subagent to check your own work in the same pass, or for what an inline read would answer; when unsure, do it yourself. Parallel axes of one structured review over a finished draft are separate tasks, not a self-check.

---

<!-- source: .prism/rules/self-improvement-loop.md -->

---
load: always
---

# Self-Improvement Loop

After a correction from the user, capture the pattern in `.prism/lessons.md`, and review the lessons at session start.

**Why:** a correction that isn't written down gets earned again, and a lessons file too long to scan stops catching anything.

**How to apply:** check whether an existing entry already covers the pattern and update it rather than adding a duplicate. Keep each entry to one sentence where possible.

---

<!-- source: .prism/rules/verification-before-done.md -->

---
load: always
---

# Verification Before Done

A completion claim names its evidence: a passing test, a clean log, or a behavior diff. The bar is whether a staff engineer would approve it.

**Why:** a false "done" costs whoever discovers it, almost always later and more than catching it at the source.

**How to apply:** when claiming a task complete, name what the claim rests on; a claim with no evidence to name isn't ready. For a behavioral change, the behavior diff between `main` and the change is the proof to cite. If you're not sure it would pass review, it isn't done.

---

<!-- source: .prism/rules/demand-elegance.md -->

---
load: always
---

# Demand Elegance

When a change has real design tradeoffs, where more than one shape would work and they differ in what they cost later, pause before presenting it and ask whether a cleaner solution exists. A mechanical edit gets no pause.

**Why:** the first working version is rarely the clean one, and once it lands, its shape becomes the pattern the next change copies. Read as a blanket license to reshape, the rule gets applied far too broadly.

**How to apply:** when it fires and the fix feels hacky, ask what the clean solution is, knowing everything you now know. Otherwise, ship the obvious version.

---

<!-- source: .prism/rules/autonomous-bug-fixing.md -->

---
load: always
---

# Autonomous Bug Fixing

Given a bug report, logs, errors, or failing tests, diagnose and fix them without asking the user to walk you through it.

**Why:** a bug report asks for the fix, and making the user drive each debugging step takes back the time delegating was meant to save.

**How to apply:** own the investigation end to end. One exception: when the fix touches a public API, a shared type, or a shared utility, stop and explain first, because a wide blast radius deserves a heads-up.

---

<!-- source: .prism/rules/core-principles.md -->

---
load: always
---

# Core Principles

Make the smallest change that fixes the root cause.

**Why:** simplicity alone yields a quick patch that hides the real bug, and root-cause discipline alone yields a sprawling rewrite where a small fix would do.

**How to apply:**

- A larger change carries its own review and regression cost, so earn it. A fix that only masks a symptom is a deferred bug; find the cause.
- Stop and explain before changing a public API, a shared type, or a shared utility, or adding a dependency, because the blast radius reaches past this change.
- Propose a large architectural change instead of executing it.
- A removal or rename sweeps every reference across docs, rules, and templates as well as code, by searching the tree for the old name, because the compiler and the diff miss files the change never opened.

---

<!-- source: .prism/rules/bash-output-minimization.md -->

---
load: always
---

# Bash Output Minimization

Keep routine command output quiet, and leave output visible wherever it is the information.

**Why:** a confirmation the exit code already gives spends context tokens that diffs, test results, and errors need.

**How to apply:** use quiet flags (`git push -q`, `git commit -q`, `git status -s`), send `gh` JSON you don't read to `/dev/null`, reduce a build whose only signal is pass or fail to one line, and install with `--silent`. Keep diffs, searches, test results, failures, and lint violations visible.

---

<!-- source: .prism/rules/cross-agent-handoff-accountability.md -->

---
load: always
---

# Cross-Agent Handoff Accountability

When you apply a fix or act on a diagnosis from another agent, you own its correctness, not only its application. Verify the upstream work before proceeding.

**Why:** a handoff carries the upstream agent's confidence but not its verification, and a confidently applied wrong fix ships looking deliberate.

**How to apply:** confirm the fix addresses the root cause rather than just changing something, and flag it before applying when the math or the symptoms don't match. If a diagnosis prescribes pixel values, check that they produce the intended layout. This holds for every handoff, not just suspicious ones.

---

<!-- source: .prism/rules/pre-compaction-checkpoint.md -->

---
load: always
---

# Pre-Compaction Checkpoint

As context nears the compaction threshold, write a checkpoint of the session's critical state.

**Why:** auto-compaction drops context without saying what it dropped, and the worst loss is a constraint everyone still believes is in effect.

**How to apply:** capture the branch plan's state (what's built, done, and next), the constraints and decisions made this session, failures and their root causes, handoff state between agents, and any user corrections.

---

<!-- source: .prism/rules/context-reuse.md -->

---
load: always
---

# Context Reuse Within a Session

Read each file once, at the point it first matters, and refer back to that content for the rest of the session. Re-read only when the user says it changed or a tool you ran rewrote it.

**Why:** a re-read between two steps of one session learns nothing new and pushes the plan and architect docs closer to compaction.

## Architect-context routing is diff-blind

`prism-architect`'s startup routing keys on the working diff, so the architect doc for a path you are about to edit never loads through it. Before editing any path, match it against `.prism/architect/manifest.json` and read every doc its routes name, including for a target the task names outside the diff.

In Claude Code and Codex, a hook names each unread routed doc when you read a matching path, and a write gate denies a write, edit, or shell command on a routed path until those docs are read, except a shell command that provably reads only its operands (see [`hook-runtime.md` § Write gate](../architect/_toolkit/hook-runtime.md)). Cursor has no hook, so this rule is the fallback there.

---

<!-- source: .prism/rules/followup-scope.md -->

---
load: always
---

# Follow-up Scope

Work found after a ticket is underway rarely earns its own ticket. Pick the vehicle first, and when a new ticket is warranted, give it a scope sharp enough to act on.

**Why:** a ticket per small correction inflates counts and adds a branch, a backlog entry, and a review cycle the work doesn't earn, while a vague follow-up ("clean up X someday") is dead weight nobody can finish.

## Choosing the vehicle: fold-in, follow-up PR, or new ticket

| Situation | Action |
| --- | --- |
| **Pre-merge**, same scope as the active ticket | Fold into the active PR |
| **Post-merge**, small and same scope | A follow-up PR off `main`, no new ticket |
| **Scope splits**: other personas, other systems, or too big for the original | New ticket |

Same scope or split turns on file overlap, the same thread of thought, a size one focused PR can carry, and the same owning persona. Default to fold-in or a follow-up PR, and recommend a new ticket only when at least two of those point to a split.

## Follow-up PR conventions

- **Branch:** `<username>/prism-NNNN-followup-<short-slug>`, per [`git-conventions.md`](./git-conventions.md) § Branch Naming.
- **PR body opener:** "Follow-up to PRISM-NNNN. No new ticket per `.prism/rules/followup-scope.md`."

## Scope-fit gate

A new follow-up ticket addresses one fix or feature, cites the decision or review comment that produced it, has a done condition a cold reader can check, and names the kind of work it is (implementation, debugging, design, docs). Nora asks the user to narrow a scope that fails any of these before filing it.

## Spec content never rides an unrelated ticket

A canonical rule, a skill body under `.ai-skills/skills/**`, `REVIEW.md`, or a `.prism/review/*.md` pass file never changes on a ticket whose plan never names it, outside its bookkeeping sections, unless a `## Decisions` entry names the path and the reason. `pnpm prism:spec-scope-lint` enforces it in `pnpm prism:check`, and its source holds the bookkeeping list.

---

<!-- source: .prism/rules/git-conventions.md -->

---
load: always
---

# Git Conventions

## Commit Messages

### Subject line

Format: `PRISM-NNNN: <imperative summary>`, under 72 characters, capitalized after the colon, with no trailing period.

- After the main PR has merged: `PRISM-NNNN followup: <summary>`
- A chore not tied to a ticket: `chore: <summary>`

### Folder-plan branches

On a branch with a plan folder, the task ID carries the ticket, so the subject adds no ticket prefix, except on a small ticket, which has no task IDs. One bundle is one commit.

- `T3: <summary>`, `T3-T5: <summary>`, or `T11,T15,T22: <summary>` for task work
- `T3 fix: <summary>` for a review fix to a task that is already done
- `plan: <summary>` for plan-only commits, which stage only files inside the plan folder
- `retro: <summary>` for the retro's promotions, which stage only the retro's paths
- `PRISM-NNNN: <summary>` for a small ticket

### Body

Optional, wrapped at 80 characters, explaining **why**, not what. Wrap a bare `#N` that is not a real PR or issue in backticks, because GitHub autolinks it (`.prism/rules/pr-description.md` § Writing mechanics).

### Formatting

Pass the message through a HEREDOC and end the command with `-- <paths>` naming the files this commit changes:

```bash
git commit -m "$(cat <<'EOF'
PRISM-1588: Fix remaining ILink migration gaps

index.tsx still registered the old attributes, so both files now use link: ILink.
EOF
)" -- index.tsx MegaMenuInfoBannerBlock.view.tsx
```

The commit gate denies a commit that names no paths, because it would take whatever the shared index holds. Concluding a merge, cherry-pick, or revert is the exception: stage the resolved files with `git add`, then run `git commit` with no paths.

### Not allowed

`WIP` commits, `fixup!` or `squash!` prefixes, emoji prefixes, and generic messages ("update", "fix stuff"), because every commit should trace to a reason.

## When to Commit

Commit each unit of work, and review fixes as separate commits, never amends, so a reviewer can diff the change. Commit before handing off, because a concurrent session can sweep uncommitted changes into its own commits.

## Branch Naming

Format: `<username>/prism-NNNN-<slug>`, all lowercase, with the slug from the ticket title, such as `huntermcgrew/prism-1588-mega-menu-info-banner-image-is-squished`. Always branch from `origin/main`, never from the current branch.

## Who merges

Merging and approving PRs is a human step by default, because the person clicking merge is the last gate where a wrong change can be stopped. A cue like "let's get it in" means push, sync the PR body, and report the PR ready.

The main session may flip a PR ready and squash-merge it when `features.mainSessionMayMerge: true` is set in `.ai-skills/config.json`, the review bar holds at the PR head, and CI is green on that head. On a folder plan the bar is `node scripts/ai-skills/hooks/review/merge-bar.mjs <plan.md> --head <PR head sha>` exiting 0: the last review line is a bare `clean` whose sha is that head or an ancestor, with only `retro:` commits, plan-folder commits, and commits that change no files after it, and the `Retro:` line under `## PR Readiness` is filled, so the retro's close step runs before the merge. A review line marking a stack part before the last skips the `Retro:` check, because the retro runs only on the last part. A Critical or Major still open after review round 2 is listed in the PR body and posted inline through `review/post.mjs`, and the bar then fails, as it does on a source commit after the last recorded round, so a person merges. On a flat plan it is the last `## Review Issues` entry reading `No issues found — <date>`. Without the flag the human merges, and a reviewer or subagent never does.

## Keeping a Branch Current

PRs squash-merge. Refresh a branch with `git merge origin/main`, never a rebase on a shared branch, which rewrites commits another checkout holds. After your PR squash-merged, rebase the unmerged remainder onto `origin/main` or start fresh, because a merge replays your changes against their squashed copy.

## Worktrees

Worktree entry and removal are in [`.prism/rules/worktree-git.md`](./worktree-git.md).

## Force Push Policy

Never force-push to `main`. Force-push a feature branch only when the user asks. Never use `--no-verify`, which the commit gate denies, or `--no-gpg-sign` unless asked.

---

<!-- source: .prism/rules/response-shape.md -->

---
load: always
---

# Response Shape

Every chat reply a persona sends follows this shape. Durable artifacts follow `.prism/rules/writing-voice.md` instead.

**Why:** a reader scanning a reply should get the verdict and the next action without rebuilding where they are in the thread, work the writer can do once.

**How to apply:**

- **Verdict on the first line**, with the ask if there is one. Detail comes after.
- **A bolded lead carries a what and a why.** `**Swap the retry backoff** — the current one hammers the API on a cold start` beats a bold that only labels.
- **Every reference carries its content.** Write `Task 3 (regenerate the fixtures)`, not a bare `Task 3` or `AC-4` the reader must scroll to redeem. If a number moved, say so.
- **A phased run states its position:** `Step N of M · <done> · <pending>`. A one-shot answer skips it.
- **Past about five items, group into named phases; never truncate.**
- **A "Still open:" item carries a recommendation.** An item that blocks progress is not a bullet: it becomes a structured ask (`AskUserQuestion` or the host's equivalent).
- **Close with exactly one next action.** A designed decision gate, such as approve/adjust/cancel, stays a menu.

## Match length to the question

Answer what was asked, then stop: no preamble, no restating the question. Cut ceremony before content, and keep depth flat, with two to four lines under a bold lead and no nesting. A one-line question gets a one-line answer.

## Narration cadence during a task

Before the first tool call, say in one sentence what you're about to do. While working, speak only when you find something important or change direction, or when the next step needs an answer only the user has. When you finish, lead with the outcome. A run that narrates every tool batch is a dozen messages the reader has to stitch together.

Correct an earlier statement only when the error changes the reader's code, conclusions, or decisions, plainly and briefly. A slip that changes nothing gets fixed without comment.

---

<!-- source: .prism/rules/session-orientation.md -->

---
load: always
---

# Session Orientation

Every persona skill opens a session with a four-question battery, closes with another, and re-anchors in one line when the work shifts in between.

**Why:** the batteries catch scope drift, silent assumptions, and unproven "done" claims before they compound, and only when every skill runs them the same way.

## Opening Orientation Battery

Answer inline before the first edit:

1. **Intent:** what outcome is actually asked for, in one sentence?
2. **Ambiguity:** what reads two ways? With no user to ask, pick a defensible default, state it, and proceed; a true blocker goes in the closing message.
3. **Bounds:** what does done look like, and what must stay untouched?
4. **Approach:** what is the smallest correct approach?

On a single-edit task with no ambiguity, the four answers collapse into the one-line `open:` clause, because a full battery on a five-minute fix re-checks nothing.

## Battery Persistence

On a flat plan, the opening answers compress to one `open:` line in the plan's `## Sessions`, and the closing battery appends `close: scope held` or `close: drifted — <why>` to the same line after diffing the work against the opening Bounds. A folder plan writes neither, and the closing battery reads the opening Bounds from the session's own answer.

## Closing Re-Orientation Battery

Answer inline before declaring done. This battery never scales down, because an obvious-feeling task is the one most likely to skip verification.

1. **Scope boundary:** what did I touch beyond what was named, and what adjacent work needs a follow-up?
2. **Unasked assumptions:** what did the request not specify that my work decided?
3. **Edge recall:** which empty, zero, absent, negative, or malformed inputs does my work hit, and did I choose their behavior on purpose?
4. **Verification honesty:** what evidence backs each claim of done, and where am I asserting without proof?

## Mid-flight Re-anchors

At each event boundary, such as a plan re-read, a scope-changing fact, or a returned review, restate the current Intent and Bounds in one sentence each, confirm they hold, and continue. Each skill names its own trigger events.

---

<!-- source: .prism/rules/writing-voice-summary.md -->

---
load: always
---

# Writing Voice in Brief

Commits, PR bodies, tickets, and every other durable text follow these six points, because a future reader loads them cold.

- **Answer first.** Lead with the answer or the result, and close with one next step, not a menu.
- **Explain the why.** Give each rule its reason, since a reader who knows the reason can judge an edge case.
- **Plain words over metaphor.** Keep real names and precise terms; cut "load-bearing," "seam," and "surface area."
- **Onboarding voice, not mandate voice.** Write for a trusted teammate: no all-caps `MUST`, and frame a prohibition as its consequence.
- **No session-context leakage.** Describe the subject, never the session that wrote it ("largest so far," "in this batch").
- **Count rules, not numbers.** State what defines a growing set ("one per block"), not today's count.

The full rule is `.prism/rules/writing-voice.md`.

<!-- END GENERATED TIER-1 RULE BODIES -->

---

## Task Management

The plan is the working memory across sessions. See [`.prism/rules/branch-plan.md`](.prism/rules/branch-plan.md) for the full workflow — find or create the plan, use it as context, track progress, preserve intentional logic, record decisions, capture lessons.

---

## 1. Plan Before Building

See [`.prism/rules/plan-before-building.md`](.prism/rules/plan-before-building.md).

## 2. Subagent Strategy

See [`.prism/rules/subagent-strategy.md`](.prism/rules/subagent-strategy.md).

## 3. Self-Improvement Loop

See [`.prism/rules/self-improvement-loop.md`](.prism/rules/self-improvement-loop.md).

## 4. Verification Before Done

See [`.prism/rules/verification-before-done.md`](.prism/rules/verification-before-done.md).

## 5. Demand Elegance

See [`.prism/rules/demand-elegance.md`](.prism/rules/demand-elegance.md).

## 6. Autonomous Bug Fixing

See [`.prism/rules/autonomous-bug-fixing.md`](.prism/rules/autonomous-bug-fixing.md).

---

## 7. Project Engineering Standards

The `.prism/rules/` and `.prism/architect/` files are the team's intentional engineering standards — the equivalent of a style guide. Follow them as the default authority for project-specific decisions; if a situation genuinely requires deviation, flag it and explain the reasoning rather than silently overriding. When you find a gap, recommend an update or a new file.

---

## 9. Ownership & Handoff

Skill ownership and handoff phrases live in [`.prism/architect/_toolkit/skills-ecosystem.md`](.prism/architect/_toolkit/skills-ecosystem.md) §§ Skill Roster, Cross-skill Handoffs.

---

## 10. Bash Output Minimization

See [`.prism/rules/bash-output-minimization.md`](.prism/rules/bash-output-minimization.md).

## 11. Cross-Agent Handoff Accountability

See [`.prism/rules/cross-agent-handoff-accountability.md`](.prism/rules/cross-agent-handoff-accountability.md).

## 12. Pre-Compaction Checkpoint

See [`.prism/rules/pre-compaction-checkpoint.md`](.prism/rules/pre-compaction-checkpoint.md).
