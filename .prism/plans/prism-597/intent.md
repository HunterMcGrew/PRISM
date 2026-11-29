---
title: Fix doc drift and process gaps from the 2026-11-28 audit
ticket: PRISM-597
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
size: standard
---

## Problem

The 2026-11-28 audit found rules, architect docs, and user docs that state something the code no longer does, plus a handful of small process gaps. Issue #597 tracks them. Every item was re-checked against `main` at d2af0122 before this intent was written. Results:

**Already resolved, closed with a reason:**

- **X1. `prism:check` misses stale generated skill mirrors.** It doesn't. `prism:check` opens with `tsx scripts/ai-skills/build.ts --check` (`package.json`), which regenerates every committed mirror and fails on any change, and CI runs it (`.github/workflows/prism-check.yml`). The only output it skips is the gitignored `.agents/skills` and `.codex/codex-config.toml` (`build.ts` sets `codex: !checkMode`), which are local build output, not repo content.
- **X2. Stray empty folders at the main checkout root.** They exist (`approve-guard.mjs/`, `git-gates.mjs/`, `plan/*.mjs/`, `review/*.mjs/`, `verify/`, and others, all empty, all created 2026-11-27), but git can't track an empty directory, so no repo change can fix them. See the resolved entry under Approach.
- **X3. `hook-runtime.md` never says the git gates register on `Bash` only.** PRISM-593's branch (`huntermcgrew/prism-593-write-gate-leaks`) changes the git-gates matcher to `Bash|PowerShell` in both registration templates, has `git-gates.mjs` read the shell call for either tool, and names the change in the Git gates section of `hook-runtime.md`. Closed as fixed by PRISM-593, to be confirmed after it merges.

**Doc drift, still live:**

- **D1.** `.prism/rules/verification-commands.md` says Briar owns the build step, and authoring personas stop at step 3. The verify stage (`.ai-skills/skills/prism-verify/shared.md`) runs every configured check, the build included, and Briar runs none.
- **D2.** The flat-plan merge bar in the Who merges section of `.prism/rules/git-conventions.md` reads "the last `## Review` line reading `clean`". A flat plan records under `## Review Issues` with a `No issues found — <date>` line (`REVIEW.md`, the flat structure in `.prism/rules/branch-plan.md`), so that line can never exist.
- **D3.** `.prism/rules/workflow.md` says "A stage runs at most 3 rounds." Review runs at most 2: the Rounds and range section of `REVIEW.md`, `prism-review`, and `review/record.mjs`, which rejects any round but 1 or 2. Nothing in the workflow rule says what a Critical or Major left open after round 2 does to the merge. In the code, `review/merge-bar.mjs` fails any last line that is not a bare `clean`, so the session cannot merge and a person must. This bit twice. On PRISM-585, an unrecordable round 3 found a Major after two clean rounds. On PRISM-595, a round-2 Major was fixed after the last recorded round. Both PRs ended "Merge is Hunter's" with no rule saying so.
- **D4.** `.prism/architect/_toolkit/skills-ecosystem.md` (Clove and Eli rows) and `docs/personas.md` say Clove and Eli ship their own PRs. On a folder-plan branch the session's PR stage pushes, and both only commit (the Authors ship, reviewers review section of `.prism/rules/skill-routing.md`).
- **D5.** `.prism/rules/branch-plan.md` looks a plan up by "branch name (`thr-NNNN` pattern)", while the same file already spells the prefix `${TICKET_PREFIX_LOWERCASE}` two lines up. It is the only lookup-pattern use of `thr-` left in the repo.
- **D6.** The README tree lists neither `REVIEW.md` nor `.githooks/`, and lists `.agents/`, which is gitignored build output.
- **D7.** `docs/what-prism-writes.md` omits runtime writes: `.prism/architect-route-state.<scope>.json` with its `.tmp` and `.lock`, `.prism/git-gates-state.<scope>.json` with its `.tmp`, and the `.gitignore` lines `refreshHookRuntime` appends (`HOOK_STATE_GITIGNORE_LINES` in `scripts/ai-skills/update.ts`).
- **D8.** `.ai-skills/docs/compatibility.md` and `docs/ai-skills/compatibility.md` name only the persona and utility skill types. `roles.json` also declares `type: "agent"` (`prism-spec`, `prism-verify`, `prism-challenge`). One sentence is false as well: the `.codex/agents/<id>.toml` row "applies to persona skills only", but agent roles get one too (`generate-skills.ts` excludes only `utility`).
- **D9.** `.prism/architect/_toolkit/hook-runtime.md`:
  - (a) The kill-switch wording treats a switch assigned inside an agent's command as a live threat and one set before the session as a miss. Every entry point reads the hook process's own environment, so the session-start setting is the one that takes effect. This is `suspected`: it was read from the code, not run against a host.
  - (c) The doc never says `git push --delete` and `-d` skip the push gate on purpose (`git-gates.mjs`).
  - (d) The git-gates registrations carry no `timeout` key, while `git-gates.mjs` gives each of lint and format a 120 s budget in sequence. The doc says only "120 s by default".
  - (e) The doc says a consumer's own hook entries survive every update. `isPrismOwnedHookEntry` in `update.ts` marks a whole matcher group as PRISM's when any hook inside it matches, and `mergeHookEventEntries` drops the group, so a consumer hook added inside PRISM's group is lost. Root cause: `verified` by reading both functions.
- **D10.** Two sentences in the closed spec `.prism/plans/prism-499/spec.md` no longer hold. Both were written on 2026-11-17 and 2026-11-18, before PRISM-544 added the commit gate on 2026-11-20, so they were the design at the time and were superseded when the gate was built differently. Its commit-gate table says the gate denies a subject that is not a task form, but `commit-gate/checks.mjs` never judges a subject, per the ruling recorded in PRISM-544's spec. It also says an unresolved `cd` or `git -C` falls back to the session directory, but `resolveGitDir` returns null and the gate runs only the flag denies. `hook-runtime.md` already matches the code.

**Process gaps, still live:**

- **P1. The review-misses log has never existed.** The loop is wired: `reconcile.mjs` reads `.prism/metrics/review-misses.jsonl`, and `.prism/references/shipping-flow.md` has the session append a row per human PR comment. But rows come only from human comments, and PRISM's PRs get none, so the miss, class, fix loop has no input and never will under today's definition.
- **P2. Challengers write `§` into plan-folder files**, which `scripts/ai-skills/plan-folder-citations.ts` fails in `prism:check` and CI. `prism-plan` carries the plan-folder citation rule, and `.ai-skills/skills/prism-challenge/` does not.
- **P3. On a small ticket, editing an existing test line counts as a removed test line.** `readRemovedLines` in `scripts/ai-skills/hooks/commit-gate/test-guard.mjs` records every `-` line older than the branch, and a modified line diffs as `-old`/`+new`. A small plan has no task to carry `behavior change:`, so the only remedy is `SMALL_TICKET_REMEDY` ("go on as a standard ticket"). PR #596 kept two duplicate test copies because of it.
- **P4. The PR #589 pack-test nit.** `scripts/ai-skills/pack-adopt-doctor.test.ts` skips when `npm pack` fails, so a broken pack in CI shows as a skip, not a failure. The #589 PR body raised it and left it.
- **P5. PRISM-585 retro lesson candidates** (`.prism/retros/per-pr/prism-585.md`), neither applied. (a) Revise the lesson that the approve guard and the write gate read a Bash command's whole text: the approve-guard half is fixed, and the write-gate half still holds for interpreter heredocs. (b) Add "when a Decision says a list entry is gone, grep the base for the entry when writing it."
- **P6. PRISM-595 retro lesson candidates** (`.prism/retros/per-pr/prism-595.md` on PR #596's branch, not yet on `main`). (a) "When an intent Decision gives a reason for a fallback, check that the code's trigger condition matches the reason's." There, the reason was "no remote" and the trigger was "no remote-tracking ref". (b) Widen the lesson "Review allows two recorded rounds" in `.prism/lessons.md` from Minors after a clean round 2 to a Major left after round 2. (b) is the lesson-side half of D3.

Each drift item is durable agent context that tells a future session something false, and the process gaps each cost a retry, a red CI run, or a duplicated test.

## Proposed outcome

- Every live item above is fixed, or closed in the PR body with a one-line reason, and X1, X2, and X3 are closed there with the reasons above.
- **D1–D10.** Each named doc states what the code does. D9's four remaining claims, D8's agent type, and D10's two sentences are each checked against the source they describe. Generated mirrors, `templates/install/` copies, and `AGENTS.md` are regenerated by `pnpm prism:build`, never hand-edited.
- **D3, the round cap.** `workflow.md` says a stage runs at most 3 rounds, and review at most 2 per `REVIEW.md`. It also says that a Critical or Major open after review round 2 is listed in the PR body and posted inline, that `merge-bar.mjs` then fails, and that a person merges. The Who merges section of `git-conventions.md` says the same in one sentence, so a session reading either file learns that it cannot merge.
- **D9(e).** A `prism update` keeps a consumer hook that sits inside a PRISM-owned matcher group by moving it into its own group under the old matcher, and the doc's promise holds. See the resolved entry under Approach.
- **P2.** The challenge skill carries the plan-folder citation rule, so a challenge round line holds no `§` and no `see Decision:`.
- **P3.** A small ticket can record why it edited an existing test line, and the commit gate accepts that record the way it accepts a task's `behavior change:` line. Deleting a test line without a record is still denied.
- **P4.** In CI (`process.env.CI` set), a failed `npm pack` fails the pack test. Locally it still skips.
- **P5, P6.** `.prism/lessons.md` holds the four lesson changes, each checked against existing entries first so none is a duplicate.
- **P1.** Closed in the PR body as working as designed, with the definition gap named. See the resolved entry under Approach.

**Ordering.** The work ships as a stack cut by collision with in-flight branches (see the ship-shape entry under Approach). Issue #584 (open, work in progress on `huntermcgrew/prism-584-plan-time-test-checks`, no PR yet) edits `.ai-skills/skills/prism-challenge/`, so P2 lands after #584 merges. PR #596 (PRISM-595) and PRISM-593's branch touch the commit gate, `update.test.ts`, the registration templates, and `hook-runtime.md`, so the items that touch those files land after both merge.

## Approach

Chosen: Fix each doc against its source as a doc edit, and make only the code changes the drift exposes: the consumer-hook drop in `update.ts` (D9e), the git-gates registration timeout (D9d), the small-ticket test-line record (P3), and the pack test's CI fail (P4). Regenerate every mirror with `pnpm prism:build`, and close X1, X2, and P1 with reasons rather than changes.
Rejected: Raising review's cap to 3 or recording a confirm round, so the session could merge after a round-2 Major. It lost because that changes the review design `REVIEW.md` owns, `record.mjs` enforces, and lessons.md records, which is more than a drift ticket should carry. Documenting the human merge removes the surprise for no new machinery. Also rejected: exempting a modified test line from the weakened-tests check (P3), because an edited assertion can weaken a test as surely as a deleted one.
Unknown: The host's default hook timeout for an unset `timeout` key, on Claude Code and on Codex. Claude Code's may be 60 s (not verified), against up to 240 s of lint plus format, so D9(d) is likely a real kill risk. Whether D9(a)'s kill-switch reading holds on a real host, since it was read from the code and not run. When #584, #596, and PRISM-593 merge, which decides when parts 2 and 3 can open.

prism-architect ruled on 2026-11-29 that none of these questions is intent-level. Each entry below records the default he accepted or set. The PR body lists every one so Hunter can still veto it.

- **Resolved by prism-architect (2026-11-29): ship as a stack cut by collision with in-flight branches**, not by docs versus code.
  - **Part 1, can start now:** D1–D8, D10, D3, and P5. P4 may join, since nothing blocks it. Part 1 does not touch `hook-runtime.md`, the commit gate, the challenge or plan skills, or `CHANGELOG`.
  - **Part 2, after PR #596 (PRISM-595) and PRISM-593 merge.** P3 and P6 wait for #596, because #596 edits `commit-gate/test-guard.mjs` and P6's source retro file exists only on #596's branch. D9(a), (c), (d), and (e), with their code, wait for PRISM-593, which edits `update.test.ts`, the registration templates, and `hook-runtime.md`. P4 goes here if part 1 didn't take it.
  - **Part 3, after #584 merges:** P2. If #584 merges before both #596 and PRISM-593, parts 2 and 3 swap.
  - **Why:** suppose a part of this ticket merges first and touches a file that an already-reviewed branch also touches. That branch has to merge `main`, and the merge commit fails its review line against the merge bar.
  - **How to apply:** before each part opens, compare its file list with every open PR and with any branch that has a review record.
- **Resolved by prism-architect (2026-11-29): D9(e) is fixed in code.** `update.ts` moves a consumer's hooks out of a PRISM-owned matcher group into a group of their own that keeps the old matcher, and drops only PRISM's hooks.
  - **Why:** PRISM-593 widens PRISM's matcher to `Bash|PowerShell`, so a consumer hook left inside PRISM's group would start firing on PowerShell without anyone asking. A doc that says an update may delete your hook is also a worse contract than a small merge fix.
  - It touches a shared installer path, so the PR body names it.
- **Resolved by prism-architect (2026-11-29): D9(d) is decided by the host defaults.** The spec stage reads both hosts' hook documentation for the default timeout.
  - If a default is shorter than the gate's worst case (lint and format at 120 s each), add a `timeout` that covers the full budget to both registration templates. Since Claude Code's default may be 60 s, a real timeout key is the likely outcome.
  - Either way, `hook-runtime.md` documents that raising `pushVerificationTimeoutMs` past half the registration timeout lets the host kill the gate, because lint and format each get the full budget in sequence.
- **Resolved by prism-architect (2026-11-29): D10 is corrected in place, marked superseded.** Each sentence opens with "Superseded by PRISM-544:" and the current behavior. Git history shows both sentences were the design when PRISM-499 wrote them, so the original wording is kept after the marker rather than rewritten. A closed spec is still a record a future session loads, and the marker at the start of the sentence is what a skimming reader sees first.
- **Resolved by prism-architect (2026-11-29): P1 is closed as working as designed,** with the gap named in the PR body. Rows come only from human PR comments, and PRISM's PRs get none. Counting agent-found misses, such as a Major a later round finds after a clean one, changes what the log measures, so it gets its own ticket if Hunter wants it.
- **Resolved by prism-architect (2026-11-29): P3 uses a `behavior change: <reason>` line in the small `plan.md`.** The commit gate reads it in place of a task's field. It reuses the field name the gate already knows, so the template comment and the remedy text change, and the deny logic barely does.
- **Resolved by prism-architect (2026-11-29): X2 needs no repo change.** The PR body lists the empty folders for Hunter to remove, because they sit in his checkout and nothing here created them on purpose. Their cause, most likely a `mkdir` against the wrong root, is out of scope.
- **Resolved by prism-architect (2026-11-29): D7 covers only what PRISM installs.** The page adds the files `prism adopt`, `prism update`, and the hook runtime write: the two state files and the `.gitignore` lines. Persona outputs such as `.prism/audit-state.json` and `.prism/retros/` stay out, because they appear when a persona runs, not when PRISM installs.

## Regression surface

- **Rules and AGENTS.md.** D1, D2, D3, and D5 edit always-on and path rules every session loads. A wrong word changes how every later run merges or counts rounds. The always-on word ceiling in the build check catches growth, and `pnpm prism:build --check` catches a mirror that wasn't regenerated.
- **Merge bar.** D2 and D3 change what the merge rules say, not `merge-bar.mjs`. A rule that drifts from the script is the bug being fixed here, so each sentence is checked against `merge-bar.mjs` and `record.mjs`.
- **`update.ts` hook merge (D9e).** A wrong split could keep a stale PRISM hook, drop a PRISM one, or move a consumer hook under PRISM's widened matcher. Existing update tests for hook registration must pass unchanged, and a new test covers the mixed group.
- **In-flight branches.** A part that merges before #596, PRISM-593, or #584 and touches a file one of them touches costs that branch its review line. The stack cut above keeps the overlaps apart, and each part checks its file list against open PRs before it opens.
- **Git-gates registration (D9d).** A timeout set too short kills a push gate mid-lint. The value is set from the gate's budget, not guessed.
- **Commit gate's weakened-tests check (P3).** Loosening it is a guard change. An unrecorded deletion on a small ticket still denies, and the standard-ticket path through a task's `behavior change:` is unchanged.
- **Pack test (P4).** A CI run where `npm pack` really is unavailable now fails instead of skipping. That is the intended change, and the CI image has npm.
- **Closed spec (D10).** `plan-folder-citations.ts` and the retro-line check read plan folders. The edit must keep the spec passing both.
- **Architect docs.** `hook-runtime.md` and `skills-ecosystem.md` are routed agent context, so a claim that diverges from the code is Major per `.prism/rules/architect-doc-verification.md`.

## Security surface

- **P3** loosens the commit gate's weakened-tests check for small tickets, a backstop against silently weakening tests. It loosens only through an explicit written record a reviewer reads, and a deletion with no record still denies.
- **D9(e)** changes how `prism update` rewrites a consumer's hook registrations. Keeping a consumer's hook can't widen PRISM's own gates. The risk runs the other way, an update that keeps a stale PRISM hook, and the regression tests cover it.
- Every other item is a doc, a lesson, or a test, and exposes no input, auth, secret, or endpoint.

## Design

not needed — no UI. The change is rules, docs, lessons, one installer function, one commit-gate check, one test, and hook registration templates.

## Acceptance criteria

- [ ] **AC-1** `verification-commands.md` says the verify stage runs every configured check, the build included, and no longer says Briar owns the build. (D1)
  - Evidence (machine): `grep -n "owned by Briar" .prism/rules/verification-commands.md` prints nothing, and the step-4 text names `prism-verify` · UNMET looks like: the Briar sentence remains, or the new text names a check `prism-verify/shared.md` does not run.
- [ ] **AC-2** The flat-plan merge bar in `git-conventions.md` names the last `## Review Issues` entry reading `No issues found — <date>`, matching `REVIEW.md` and the flat structure in `branch-plan.md`. (D2)
  - Evidence (human): read the Who merges section against the Rounds and range section of `REVIEW.md` and `prism-review/shared.md` → the flat-plan sentence names the section and line those files write · UNMET looks like: it still names `## Review` or a `clean` line for a flat plan.
- [ ] **AC-3** `workflow.md` gives review a 2-round cap, citing `REVIEW.md`, and keeps 3 for other stages. Both `workflow.md` and the Who merges section of `git-conventions.md` say that a Critical or Major open after review round 2 goes to the PR body and inline, that `merge-bar.mjs` then fails, and that a person merges. (D3)
  - Evidence (human): read both rules against `merge-bar.mjs` and `review/record.mjs` → each sentence matches, and no rule text in the repo still implies 3 review rounds (`grep -rn "at most 3 rounds" .prism/rules`) · UNMET looks like: the review cap still reads 3, or a rule implies the session may merge with a round-2 Major open.
- [ ] **AC-4** `skills-ecosystem.md` and `docs/personas.md` say Clove and Eli only commit on a folder-plan branch, where the session's PR stage ships, and ship their own PR on a flat plan. (D4)
  - Evidence (human): read the Clove and Eli rows and the two `docs/personas.md` lines against the Authors ship, reviewers review section of `skill-routing.md` → they agree · UNMET looks like: either file still says Clove or Eli ships on a folder plan.
- [ ] **AC-5** `branch-plan.md` spells the branch lookup pattern with the configured prefix, and no rule, skill, or architect doc uses `thr-NNNN` as a lookup pattern. (D5)
  - Evidence (machine): `grep -rn "thr-NNNN" .prism .ai-skills AGENTS.md` prints nothing outside `.prism/archived`, `.prism/retros`, and `.prism/audits` · UNMET looks like: any match in a rule, skill, or architect doc.
- [ ] **AC-6** The README tree lists `REVIEW.md` and `.githooks/`, and marks `.agents/` as generated and gitignored, or drops it. (D6)
  - Evidence (human): compare the README tree with `ls -a` at the repo root and `.gitignore` → every listed root entry exists or is marked generated, and `REVIEW.md` and `.githooks/` appear · UNMET looks like: either is missing, or `.agents/` is listed as a committed directory.
- [ ] **AC-7** `what-prism-writes.md` lists both hook state files with their `.tmp` (and `.lock` for the architect-route state) and the `.gitignore` lines from `HOOK_STATE_GITIGNORE_LINES`. (D7)
  - Evidence (human): read the page against `architect-route.mjs`, `git-gates.mjs`, and `HOOK_STATE_GITIGNORE_LINES` in `update.ts` → every runtime path those write appears · UNMET looks like: a written path is missing, or the page lists a path no code writes.
- [ ] **AC-8** Both `compatibility.md` files name the `agent` skill type, and neither says the Codex agent file applies to persona skills only. (D8)
  - Evidence (human): read both against `roles.json` types and the `utility` exclusion in `generate-skills.ts` → the type list and the Codex row match the build · UNMET looks like: `agent` is missing, or the persona-only sentence remains.
- [ ] **AC-9** `hook-runtime.md` states D9's four remaining behaviors as the code does: when the kill switch takes effect, the `push --delete` skip, the per-command budget with the registration's timeout and the `pushVerificationTimeoutMs` limit, and how `prism update` treats a consumer hook in a PRISM matcher group. (D9)
  - Evidence (human): walk each of the four claims against `hook.mjs`, `git-gates.mjs`, the registration templates (`templates/install/.claude/settings.json`, `.codex/hooks.json`), and `update.ts`, sorting each as verified, diverged, or missing → all verified · UNMET looks like: any claim diverged or missing.
- [ ] **AC-10** Given a consumer `settings.json` whose PRISM-owned matcher group also holds a consumer hook, When `prism update` runs, Then the consumer hook sits in a group of its own under the matcher it had before, and PRISM's hooks are current. (D9e)
  - Evidence (machine): a new case in the update test suite → after the update the consumer hook's command is present once, in a group whose matcher equals its old one, and each PRISM hook is present once; a positive control run against today's `mergeHookEventEntries` loses the consumer hook · UNMET looks like: the consumer hook is gone, sits under PRISM's matcher, a PRISM hook is duplicated, or the control keeps the hook (meaning the test never reproduced the drop).
- [ ] **AC-11** Each of the two sentences in `.prism/plans/prism-499/spec.md` opens with "Superseded by PRISM-544:" and states what `commit-gate/checks.mjs` and `resolveGitDir` do now, keeping the original wording after the marker. (D10)
  - Evidence (machine): `grep -c "Superseded by PRISM-544:" .prism/plans/prism-499/spec.md` prints 2, each marker sits on the line holding one of the two sentences, and `pnpm prism:check` passes the plan-folder lints · UNMET looks like: a sentence without the marker, a marker on another line, or a plan lint failing.
- [ ] **AC-12** The challenge skill tells a challenger to write no section-sign citation and no `see Decision:` citation in a plan folder, and this lands after #584 merges. (P2)
  - Evidence (machine): `grep -n "see Decision" .ai-skills/skills/prism-challenge/shared.md` finds the rule, and `git merge-base --is-ancestor <#584 merge commit> <P2 commit>` exits 0 · UNMET looks like: no rule in the skill, or P2 lands before #584.
- [ ] **AC-13** Given a small ticket whose `plan.md` carries the recorded reason, When a commit edits an existing test line, Then the commit gate allows it; and given no record, Then it still denies. A standard ticket's task `behavior change:` path is unchanged. (P3)
  - Evidence (machine): new cases in the commit-gate test-guard tests → the recorded edit allows, the unrecorded edit and an unrecorded deletion deny, and the existing standard-ticket cases pass unchanged (`git diff origin/main` on those cases shows no removed line) · UNMET looks like: an unrecorded edit allows, a recorded edit denies, or an existing case changed.
- [ ] **AC-14** With `CI` set, a failed `npm pack` fails `pack-adopt-doctor.test.ts`. Without it, the test still skips. (P4)
  - Evidence (machine): a case or harness run with `npm pack` forced to fail → it fails with `CI=1` and skips without it · UNMET looks like: it skips under `CI=1`, or it fails locally without `CI`.
- [ ] **AC-15** `.prism/lessons.md` carries the PRISM-585 revision and new entry, the PRISM-595 fallback-trigger entry, and the widened two-rounds lesson, with no duplicate of an existing entry. (P5, P6)
  - Evidence (human): read the four entries against the two retro reports and the entries around them → each candidate is applied once and none restates an existing lesson · UNMET looks like: a candidate missing, or two entries saying the same thing.
- [ ] **AC-16** The PR body closes X1, X2, X3, and P1 with a one-line reason each, X3's confirmed against PRISM-593 as merged. It also lists every entry under Approach that prism-architect resolved, so Hunter can veto one. (X1, X2, X3, P1)
  - Evidence (human): read the PR body → four closure lines and the list of resolved entries are present · UNMET looks like: an item from issue #597 is neither fixed nor closed, or a resolved entry is missing from the list.
- [ ] **AC-17** The full check passes. (all)
  - Evidence (machine): `pnpm prism:check` exits 0 · UNMET looks like: any step fails.

## Open questions

none — every question the grilling would have asked is recorded under Approach with the default prism-architect accepted, and the PR body lists them for Hunter's veto.

<!--
Size: standard. The work spans rules, architect docs, user docs, lessons, and four code changes across scripts/ai-skills (update.ts, commit-gate/test-guard.mjs, a test, and registration templates), so it crosses the one-area limit before any line count. P3 changes a commit-gate check and D9e an installer merge, both of which earn the plan stage's challenge rounds.

Out of scope, named so the spec stage doesn't absorb them:
- No .gitignore line covers the architect-route `.json.lock` directory. Found during the D7 re-check and not in issue #597.
- The cause of the empty folders at the main checkout root (X2).
- Redefining a review miss so the misses log gets rows (P1).
-->
