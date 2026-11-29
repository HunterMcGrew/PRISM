---
title: Fix doc drift and process gaps from the 2026-11-28 audit
ticket: PRISM-597
stage: spec
status: draft
---

## Requirements

Each requirement names its part of the stack and the intent item it traces to. Part 1 can open now. Part 2 opens after PR #596 (PRISM-595) and PRISM-593's branch (`huntermcgrew/prism-593-write-gate-leaks`) merge. Part 3 opens after PR #600 (issue #584) merges. If #600 merges before both of the others, parts 2 and 3 swap.

**Part 1**

1. `.prism/rules/verification-commands.md` says the verify stage (`prism-verify`) runs every configured check, the build included, and drops the sentence that gives the build step to Briar and stops authoring personas at step 3. Its curated seed twin `templates/install/.prism/rules/verification-commands.md` gets the same fix by hand. (D1, AC-1)
2. The flat-plan merge bar in the Who merges section of `.prism/rules/git-conventions.md` names the last `## Review Issues` entry reading `No issues found — <date>`, the line `prism-review/shared.md` hands the session for a clean flat-plan pass. (D2, AC-2)
3. The Limits paragraph of `.prism/rules/workflow.md` says review runs at most 2 rounds, citing `REVIEW.md`, and other stages at most 3. (D3, AC-3)
4. `workflow.md` and the Who merges section of `git-conventions.md` each say, in one sentence, that a Critical or Major still open after review round 2 is listed in the PR body and posted inline through `review/post.mjs`, that `merge-bar.mjs` then fails, as it also does for a source commit made after the last recorded round, and that a person merges. (D3, AC-3)
5. The Clove and Eli rows of `.prism/architect/_toolkit/skills-ecosystem.md`, its curated twin under `templates/install/`, and the Clove and Eli entries in `docs/personas.md` say both only commit on a folder-plan branch, where the session's PR stage pushes and opens the PR, and ship their own PR on a flat plan. (D4, AC-4)
6. Step 1 of the Plan Lookup in `.prism/rules/branch-plan.md` and its curated twin spells the branch pattern as `${TICKET_PREFIX_LOWERCASE}-NNNN`, the token the same file uses two lines up. (D5, AC-5)
7. The README repo-shape tree lists `REVIEW.md` and `.githooks/`, and marks `.agents/` as generated and gitignored. (D6, AC-6)
8. `docs/what-prism-writes.md` lists `.prism/architect-route-state.<scope>.json` with its `.tmp` file and `.lock` directory, `.prism/git-gates-state.<scope>.json` with its `.tmp` file, and the four `.gitignore` lines in `HOOK_STATE_GITIGNORE_LINES`. It adds no persona output. (D7, AC-7)
9. `.ai-skills/docs/compatibility.md` and `docs/ai-skills/compatibility.md` name all three `roles.json` types, persona, utility, and agent, and say the `.codex/agents/<id>.toml` file is generated for every role except a utility one. (D8, AC-8)
10. The commit-gate table row and the would-be-tree bullet in `.prism/plans/prism-499/spec.md` each open with `Superseded by PRISM-544:` and the current behavior, with the original sentence kept after the marker. (D10, AC-11)
11. `.prism/lessons.md` revises the lesson "The approve guard and the write gate read a Bash command's whole text, heredoc bodies and grep patterns included" so that it scopes the approve-guard half to what PRISM-585 left, and adds "when a Decision says a list entry is gone, grep the base for the entry when writing it". Neither duplicates an existing entry. (P5, AC-15)
12. With `CI` set to a non-empty value, a failed `npm pack` fails `scripts/ai-skills/pack-adopt-doctor.test.ts` with the pack output in the message. With `CI` unset or empty, it still skips. (P4, AC-14)

**Part 2**

13. `.prism/architect/_toolkit/hook-runtime.md` says the kill switches act when they are in the hook process's own environment, the one the host starts it with, so a switch set before the session starts takes effect, and an assignment inside an agent's command never reaches a hook for that call. It says this was read from `hook.mjs`, `git-gates.mjs`, `commit-gate.mjs`, and `brief-gate.mjs`, not run on a host, unless the plan adds a live probe. The curated twin's Switches paragraph gets the same fix. (D9a, AC-9)
14. The Git gates section of `hook-runtime.md` says `git push --delete` and `git push -d` skip the push gate on purpose, because a deleted ref has nothing to verify. (D9c, AC-9)
15. The Git gates section says each of `commands.lint` and `commands.format` gets the full `pushVerificationTimeoutMs` budget in sequence, so the worst case is twice the budget. With no `timeout` key on the git-gates registration, the host default governs. Claude Code and Codex both default to 600 seconds, per their hook documentation read on 2026-11-29. A budget above half the registration timeout, 300,000 ms today, lets the host kill the gate, and on `PreToolUse` a killed hook lets the push run. No `timeout` key is added. (D9d, AC-9)
16. `mergeHookEventEntries` in `scripts/ai-skills/update.ts` keeps a consumer hook that sits inside a PRISM-owned matcher group by moving it into a group of its own. That group keeps the old group's matcher and every other key the old group carried. Only PRISM's hooks are dropped, and PRISM's current entries are appended as today. (D9e, AC-10)
17. `hook-runtime.md`'s delivery paragraph, its Hook-runtime ownership and recovery section, and the curated twin's delivery paragraph state the split from requirement 16. (D9e, AC-9)
18. On a branch whose intent says `size: small`, a commit that removes or edits an existing test line passes the weakened-tests check when the folder's `plan.md` holds a `behavior change: <what and why>` line outside any HTML comment. With no such line, it is denied as today. (P3, AC-13)
19. The small-branch deny's remedy names both ways out: add the `behavior change:` line to `plan.md` in its own command before the commit, or go on as a standard ticket. The size check keeps `SMALL_TICKET_REMEDY` unchanged. (P3, AC-13)
20. `.prism/templates/plan-small.md`'s comment documents the line. The Weakened tests bullet in `hook-runtime.md` and its twin, the Templates paragraph in `.prism/architect/_toolkit/plan-chain-scripts.md`, the commit-gate row in `docs/troubleshooting.md`, and the Changing an existing test section of `.ai-skills/skills/tdd/shared.md` each name it. (P3)
21. `.prism/lessons.md` adds "when an intent Decision gives a reason for a fallback, check that the code's trigger condition matches the reason". It also widens "Review allows two recorded rounds, so a fix after round 2 forfeits the merge bar" from Minors after a clean round 2 to a Major still open after round 2. (P6, AC-15)

**Part 3**

22. `.ai-skills/skills/prism-challenge/shared.md` tells a challenger that a plan folder holds no section-sign citation and no `see Decision:` citation, so its round lines and findings name a file by its path and a ticket by its ID. (P2, AC-12)

**Every part**

23. Generated mirrors, `AGENTS.md`, and the auto-mirrored seed files are regenerated with `pnpm prism:build`, never hand-edited. The four curated twins named above are the build's exception, so they are edited by hand. (D1–D10)
24. `pnpm prism:check` exits 0 at the head of each part. (AC-17)
25. The PR body closes X1, X2, X3, and P1 with one line each, and lists every scope change since the intent and every entry the intent records as resolved by `prism-architect`. (AC-16)

## Design

### Doc edits (part 1)

Each doc edit is checked against the source it describes, and an architect-doc edit is sorted claim by claim as verified, diverged, or missing, per `.prism/rules/architect-doc-verification.md`. Rule edits follow `.prism/architect/guides/writing-a-rule.md`, and architect-doc edits follow `.prism/architect/guides/writing-an-architect-doc.md`.

- **D1.** Step 4's ownership sentence becomes: the verify stage runs every check `commands` configures, the build included, once per head after the build stage (`.ai-skills/skills/prism-verify/shared.md`), and CI runs `prism:check` on the PR. The curated twin carries an older form of the same sentence ("Briar (self-review) owns the build step … stop at step 4"), so its fix is a separate hand edit.
- **D2 and D3.** The flat-plan clause in Who merges names `## Review Issues` and its `No issues found — <date>` line, per `REVIEW.md` and the flat structure in `branch-plan.md`. The new D3 sentence reads against `review/record.mjs`, which accepts only rounds 1 and 2, and `review/merge-bar.mjs`, which fails a last line other than a bare `clean` and fails any commit after the reviewed sha that is not exempt. So a round-2 Major (the PRISM-585 case) and a fix after round 2 (the PRISM-595 case) both leave the merge to a person. Recommended Limits wording: "A stage runs at most 3 rounds, and review at most 2, per `REVIEW.md`." The challenge's confirm round, which `prism-plan` numbers 4 and up, is the one exception, and the open question below covers it. Both rules are always-on, and their total sits near the always-on word limit `scripts/ai-skills/rule-budget.ts` enforces, so the new sentences replace text where they can and the build check is the gate.
- **D4.** On a folder-plan branch, both only commit, per the Authors ship, reviewers review section of `.prism/rules/skill-routing.md`. On a flat plan, each ships its own draft PR. The Clove row keeps its clause about the main session flipping the PR ready.
- **D5.** The token is `${TICKET_PREFIX_LOWERCASE}`, so the rendered rule reads `prism-NNNN` here and a consumer's own prefix there.
- **D6.** Root-level entries only. `REVIEW.md` is the review rulebook, and `.githooks/` holds the git hook shims. The `.agents/` comment says it is generated and gitignored, matching `.gitignore` and the Direct-write tool outputs section of `install-layout.md`.
- **D7.** One row per path family in the hook-runtime part of the page, plus the `.gitignore` row. The `.lock` directory has no `.gitignore` line, so the row states only that it is created beside the state file and removed when the lock is released or a later hook prunes it (`withRouteStateLock` and the stale-file prune in `architect-route.mjs`). The missing ignore line itself stays out of scope, as the intent records.
- **D8.** The two pages are hand-written separately, not mirrored, so each is edited in its own words. Source: the three types in `roles.json`, and `generate-skills.ts`, which skips both agent files only for `type: "utility"`.
- **D10.** The table row's reason cell and the would-be-tree bullet each open with the marker. The current behavior: `commit-gate/checks.mjs` never judges a subject, and an unresolved `cd` or `git -C` makes `resolveGitDir` in `commit-gate/parse.mjs` return null, so the gate runs only its flag denies. No section sign is added, so `plan-folder-citations.ts` still passes.
- **P5.** Each candidate is checked against the entries around it first. The revision keeps the write-gate half, which still holds for interpreter heredocs, and narrows the approve-guard half to the same-piece rule PRISM-585 shipped. Lesson edits follow `.prism/architect/_toolkit/lesson-promotion.md`.

### Pack test (part 1)

`packRepo` returns either the tarball path or the failure text (the spawn error, or the exit status with stderr). On failure the test calls `assert.fail` with that text when `process.env.CI` is a non-empty string, and `t.skip` otherwise. GitHub Actions sets `CI=true`. A value of `false` counts as set, which is acceptable, because the CI image has npm and a local run leaves `CI` unset. Proof for AC-14 is a harness run with npm off `PATH`: it fails with `CI=1` and skips without it. Moving the choice into a small exported helper and testing it in-process is fine too, if the plan prefers that.

### Consumer hook split (part 2)

`mergeHookEventEntries` maps each target entry before appending the source entries:

- No PRISM hook in `entry.hooks`: keep the entry as it is.
- Every hook is PRISM's: drop the entry.
- A mix: keep `{ ...entry, hooks: <the non-PRISM hooks> }` in the entry's place, so the matcher and any other key survive.

PRISM's current entries are appended after them, as today. A second run finds no PRISM hook in the split group and keeps it unchanged, so the merge is still safe to run twice. `deliver: false` goes through the same map, so dropping a host keeps the consumer's hook too. `isPrismOwnedHookEntry` becomes a per-hook test, or gains a sibling that filters a group's hooks. Either way, the ownership pattern stays the one end-to-end match on each command. The JSDoc on both functions, and on `mergeHookRegistration`, is updated to match.

Tests go in `scripts/ai-skills/update.test.ts`: a mixed group under the old `Bash` matcher (the consumer hook ends up once, alone, under `Bash`, and each PRISM hook once under the template's matcher), a second run that changes nothing, and a `deliver: false` run that keeps the consumer hook. The positive control runs the mixed fixture against the base `mergeHookEventEntries` and shows the consumer hook lost. The existing hook-registration cases pass unchanged. This is a shared installer path, so the PR body names it.

### Small-ticket test-line record (part 2)

`loadContext` in `commit-gate/checks.mjs` already reads `plan.md` from the working copy (`readPlanText`). It gains `smallBehaviorChange: boolean`, true when a small folder's plan text, with HTML comments removed, holds a line matching `behavior change:` followed by text, with an optional leading `- `. `checkWeakenedTests` in `test-guard.mjs` skips the deny when `ctx.smallIntent && ctx.smallBehaviorChange`. Otherwise its small-branch remedy becomes a new constant that names the plan line and the standard-ticket route, while the size check keeps `SMALL_TICKET_REMEDY`. The line is reserved for the small plan, so a standard plan's `behavior change:` stays a task field and nothing changes on that path. `checks.d.mts` and `test-guard.d.mts` gain the new field and export.

The line covers every test file the branch changes, not one file, because a small ticket is one area in one commit range and the line is the record a reviewer reads. A per-file form is the alternative. It was not chosen because the template and the parser would both grow, for a ticket size capped at about 100 product lines.

New cases go in `scripts/ai-skills/commit-gate-test-guard.test.ts`: an edited line on a small branch with the line present (allow), the same edit without it (deny), an unrecorded deletion (deny), and the line written only inside an HTML comment (deny). Ruling out the comment case matters because the template's own example sits in a comment. The existing case "on a small branch, a removed test line's deny names going on as a standard ticket as its remedy" asserts the remedy does not mention `behavior change`, so that one assertion changes with the new remedy. The plan task that edits it carries `behavior change:`. Every standard-ticket case stays unchanged. A `loadContext` case in `commit-gate-checks.test.ts` covers the new field.

### Hook-runtime claims (part 2)

- **D9a.** `hook.mjs`, `git-gates.mjs` (`main` and `runGitGatesArm`), `commit-gate.mjs`, and `brief-gate.mjs` all read `process.env`, which the host sets when it spawns the hook process. Rewrite the Switches sentence to say the session-start setting takes effect. The commit gate's deny on a command that assigns or exports a switch still stops a process the command starts from inheriting it, such as a nested agent session. That reading is unprobed, so the doc marks it unprobed unless the plan adds a headless probe.
- **D9c.** Cite `git-gates.mjs`'s segment reader, which counts a `push` only without `--delete` or `-d`.
- **D9d.** Both host defaults are 600 seconds, above the 240-second worst case, so no registration changes and `hook-registrations.test.ts` stays as it is. Claude Code's hooks reference gives "Defaults: 600 for `command`" and says a timed-out `PreToolUse` command hook does not block the tool call. Codex's hooks page gives "If timeout is omitted, Codex uses 600 seconds for most hooks" and says a `PreToolUse` timeout can let the tool run. Both were read on 2026-11-29. The doc cites both pages with that date.
- **D9e.** Replace "a consumer's own entries on the same event survive every update" with the split behavior. The ownership section says ownership is decided per hook command, and that a group holding both kinds is split.

### Re-checks after each in-flight branch merges

- **After PR #596 merges.** Re-read `commit-gate/test-guard.mjs`, `commit-gate/checks.mjs` and `.d.mts`, and `commit-gate-test-guard.test.ts`, which #596 changes for the closed-plan skip, before writing P3, and confirm `loadContext` still reads `plan.md` the same way. Re-read the Commit gate section of `hook-runtime.md` and its twin. Take P6's first candidate from `.prism/retros/per-pr/prism-595.md` as it lands on `main`.
- **After PRISM-593 merges.** Re-read the Git gates and Switches parts of `hook-runtime.md` and its twin, which 593 rewrites (Claude matcher `Bash|PowerShell`, Codex still `^Bash$`, the command read through `readShellCall`). Re-read `git-gates.mjs` and `hook.mjs` for where the switches and the delete skip now sit, and re-read `update.test.ts`'s hook-registration cases before adding the split cases. Confirm X3 against the merged branch. It changes only the Claude template's matcher, so the X3 closure line names `Bash|PowerShell` on Claude Code and `^Bash$` on Codex.
- **After PR #600 merges.** Re-read `prism-challenge/shared.md`, which #600 rewrites, and place the citation line in the merged text. Check the skill's loaded-line count in `scripts/ai-skills/skill-loaded-lines.test.ts` stays within its cap.
- **Before each part opens.** Compare its file list with every open PR and every branch with a review record, as the intent's ship-shape entry says. Part 1's list touches no file that #596, #600, or the 593 branch changes, including `CHANGELOG.md`, which #600 changes.

### Architect docs behind the design

`.prism/architect/_toolkit/hook-runtime.md`, `plan-chain-scripts.md`, `review-runtime.md`, `consumer-sync-flow.md`, `install-layout.md` (curated twins, the seed, and the generated mirrors), `skills-ecosystem.md`, `lesson-promotion.md`, `documentation.md`, `token-substitution.md`, and the guides for rules, architect docs, skills, and plans.

## Affected systems

```text
.prism/rules/verification-commands.md
templates/install/.prism/rules/verification-commands.md
.claude/rules/verification-commands.md
.codex/rules/verification-commands.md
.cursor/rules/verification-commands.mdc
.prism/rules/git-conventions.md
templates/install/.prism/rules/git-conventions.md
.claude/rules/git-conventions.md
.codex/rules/git-conventions.md
.cursor/rules/git-conventions.mdc
.prism/rules/workflow.md
templates/install/.prism/rules/workflow.md
.claude/rules/workflow.md
.codex/rules/workflow.md
.cursor/rules/workflow.mdc
.prism/rules/branch-plan.md
templates/install/.prism/rules/branch-plan.md
.claude/rules/branch-plan.md
.codex/rules/branch-plan.md
.cursor/rules/branch-plan.mdc
AGENTS.md
.prism/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
docs/personas.md
README.md
docs/what-prism-writes.md
.ai-skills/docs/compatibility.md
docs/ai-skills/compatibility.md
.prism/plans/prism-499/spec.md
.prism/lessons.md
scripts/ai-skills/pack-adopt-doctor.test.ts
.prism/architect/_toolkit/hook-runtime.md
templates/install/.prism/architect/_toolkit/hook-runtime.md
.claude/architect/_toolkit/hook-runtime.md
.codex/architect/_toolkit/hook-runtime.md
.cursor/architect/_toolkit/hook-runtime.md
scripts/ai-skills/update.ts
scripts/ai-skills/update.test.ts
scripts/ai-skills/hooks/commit-gate/test-guard.mjs
scripts/ai-skills/hooks/commit-gate/test-guard.d.mts
scripts/ai-skills/hooks/commit-gate/checks.mjs
scripts/ai-skills/hooks/commit-gate/checks.d.mts
scripts/ai-skills/commit-gate-test-guard.test.ts
scripts/ai-skills/commit-gate-checks.test.ts
.prism/templates/plan-small.md
templates/install/.prism/templates/plan-small.md
.claude/templates/plan-small.md
.codex/templates/plan-small.md
.cursor/templates/plan-small.md
.prism/architect/_toolkit/plan-chain-scripts.md
templates/install/.prism/architect/_toolkit/plan-chain-scripts.md
.claude/architect/_toolkit/plan-chain-scripts.md
.codex/architect/_toolkit/plan-chain-scripts.md
.cursor/architect/_toolkit/plan-chain-scripts.md
docs/troubleshooting.md
.ai-skills/skills/tdd/shared.md
.claude/skills/tdd/SKILL.md
.cursor/skills/tdd/SKILL.md
.ai-skills/skills/prism-challenge/shared.md
.claude/skills/prism-challenge/SKILL.md
.cursor/skills/prism-challenge/SKILL.md
.claude/agents/prism-challenge.md
.codex/agents/prism-challenge.toml
```
