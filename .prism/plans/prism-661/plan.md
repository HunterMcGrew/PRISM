---
title: Verify collects evidence and runs the catching-test check
ticket: https://github.com/HunterMcGrew/PRISM/issues/661
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-07

## Acceptance Criteria

Child B3 of the I2 epic (#650), from its `## Children` B3 row and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** Given a catching file in which an enforced file misses its mode, When `record.mjs` writes the report, Then the `catching` row reads `fail` with one Failures line per missed file, a `blocked` catching file or an exit-2 error file makes the row `n/a: blocked` with a `blocked: catching: <why>` line, and a catching file whose `head` differs from the report's head is refused with exit 2 and neither file written (REQ-1, REQ-2)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/verify-record.test.ts` passes, with one case per outcome named here, each asserting the row text, the Failures or `blocked:` line, and for the head mismatch that `plan.md` and `evidence.md` keep their bytes · UNMET looks like: a missed enforced file with a `pass` row, or a stale catching file that fills the row.
- [ ] **AC-2** Given a report with `records`, When `record.mjs` runs once, Then it writes `## Verification` and `evidence.md` together, every row it fills and the file's `head:` line carry the report's head, a second run at the same head leaves one row per criterion, and a report either file refuses writes neither (REQ-3, REQ-4)
  - Evidence (machine, test): `scripts/ai-skills/verify-record.test.ts` holds a case for each clause, including a refused record that leaves both files byte-identical, and passes · UNMET looks like: `plan.md` written while `evidence.md` was refused, or two rows for one criterion.
- [ ] **AC-3** Given a `test`-kind record whose artifact the catching output lists with an outcome, When `record.mjs` composes it, Then its result follows the spec's Test records table for `catch`, `preserve`, and unenforced files, a `result` given for it is refused, and a `test` record with no outcome is refused when it says `pass` (REQ-5)
  - Evidence (machine, test): `scripts/ai-skills/verify-record.test.ts` covers every cell of the table and both refusals, and passes · UNMET looks like: a `passes-on-base` file on an unenforced task recorded `pass`.
- [ ] **AC-4** Given an old `evidence.md`, When the change since its `head:` touches only the plan folder, Then rows of unchanged kind carry with note `carried` and their own head, and When any path outside the plan folder changed, or a row's kind changed, Then nothing carries, and When the plan's enforcement markers changed, Then a report without a `catching` file is refused and no `test`-kind row carries, and a report with a `catching` file never carries a `test`-kind row (REQ-6)
  - Evidence (machine, test): `scripts/ai-skills/verify-record.test.ts` builds a temp git repo per case, commits the changes named here, and passes, including a case where a verify-style commit changes `plan.md` outside the markers and every row still carries · UNMET looks like: a carried row after a source change, or a refused report after a plan-only commit that left the markers alone.
- [ ] **AC-5** Given `catching.mjs`, When `readMarkers(planText)` runs, Then it returns the sorted `catch <file>` and `preserve <file>` entries from each task's `files` and `amended` paths, or `catch *` and `preserve *` for a small plan's lines outside HTML comments, and `readEnforcement` builds its map from that list, filtering to listed files before the both-modes check (REQ-6; fit review round 2)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts` passes, with `readMarkers` cases for tasks, amended paths, and small-plan lines, and the existing case where a file marked both ways that the diff doesn't touch is not a usage error · UNMET looks like: that file raising the both-modes error.
- [ ] **AC-6** Given a plan with no markers in its tasks or small-plan lines, When `catching.mjs` runs and `record.mjs` writes its output, Then `catching.mjs` exits 0 and the section reads `done` and passes `checkReport` (REQ-8)
  - Evidence (machine, test): an unmarked-fixture case in `scripts/ai-skills/verify-record.test.ts` runs both scripts on a temp repo and passes · UNMET looks like: a non-zero exit or a `checkReport` problem.
- [ ] **AC-7** Given a folder with `## Verification` and no `evidence.md`, When verify records, Then `evidence.md` is written, and a legacy kind-`none` record reads `pass` or `fail`, never `missing` (REQ-9)
  - Evidence (machine, test): a case in `scripts/ai-skills/verify-record.test.ts` passes · UNMET looks like: a legacy criterion recorded `missing`.
- [ ] **AC-8** Given `prism update`, When it delivers the hook runtime, Then `verify/catching.mjs` and `verify/evidence.mjs` land in `.claude/hooks/verify/` (REQ-10)
  - Evidence (machine, test): the record's artifact is `scripts/ai-skills/update.test.ts`; `pnpm exec tsx --test scripts/ai-skills/update.test.ts scripts/ai-skills/plan-runtime-delivery.test.ts` passes, and both files name both paths · UNMET looks like: either path missing from `HOOK_RUNTIME_FILES`.
- [ ] **AC-9** Given an artifact path with a `.git` segment at any depth, in any case, or a symlink into `.git`, When `composeEvidence` checks it, Then it is refused, artifact `.` no longer reads as escaping the root, a machine criterion with a null kind or evidence is refused naming its ID, and each `parseEvidence` refusal, a CRLF file, a numbered item ending a scope, and an `http://` artifact have a test matching the writer's own message (REQ-17, REQ-18, REQ-19)
  - Evidence (machine, test): `pnpm exec tsx --test scripts/ai-skills/verify-evidence.test.ts` passes, and on the base commit the same file fails · UNMET looks like: `vendor/lib/.git/config` accepted as an artifact.
- [ ] **AC-10** `prism-verify` runs `catching.mjs` once per head with no time cap, runs each machine criterion's Evidence procedure, hands `record.mjs` one report with `records` and `catching`, follows the spec's re-run rules, and commits `plan.md`, `evidence.md`, and the plan-folder artifacts it created or changed in one `plan: record verification` commit, and its Definition of Done names that file set (REQ-1, REQ-3, REQ-6, REQ-7)
  - Evidence (machine, log): `grep` over `.ai-skills/skills/prism-verify/shared.md` finds `verify/catching.mjs`, `"records"`, `"catching"`, `evidence.md` in the commit step and the Definition of Done, and the marker-change re-run line, and no longer finds "The only file this run commits is `plan.md`"; `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` passes · UNMET looks like: a commit line naming `plan.md` alone.
- [ ] **AC-11** `review-runtime.md` has an `evidence.mjs` section that cites the module header for the format, documents `record.mjs`'s `records` and `catching` fields, the carry, and its local git read, and no longer says `catching.mjs` runs from PRISM's tree only (REQ-11)
  - Evidence (machine, log): `grep -c "PRISM's tree only" .prism/architect/_toolkit/review-runtime.md` prints 0 where it prints at least 1 on the base commit, `grep -q '^## verify/evidence.mjs'` holds, and every mirror matches the source · UNMET looks like: a restated column list for `evidence.md`.
- [ ] **AC-12** `.ai-skills/config.json` gains a top-level `testFileCommand` of `node --import tsx --test` and nothing else (REQ-12)
  - Evidence (machine, log): `git diff --numstat` against the merge base prints `1	0	.ai-skills/config.json` and the parsed key equals the value · UNMET looks like: any removed or second added line.
- [ ] **AC-13** `docs/parameterization.md` documents `testFileCommand`, saying that unset it leaves every `test` criterion `weak` or `fail` and unmet under review and blocks a run that enforces a file, and `docs/what-prism-writes.md` lists `verify/catching.mjs`, `verify/evidence.mjs`, `evidence.md`, the `.prism-catching/` run directory, and the `/.prism-catching/` line in `.git/info/exclude` (REQ-13)
  - Evidence (machine, log): `grep` finds each named item in its file, and `pnpm prism:crossref-lint` exits 0 · UNMET looks like: a `testFileCommand` row with no unset behavior.
- [ ] **AC-14** `prism-onboard` proposes `testFileCommand` beside `commands.test` for the person to confirm, says that without it every `test` criterion grades unmet, and merges it into the config after the write as it does `retroEvidence` (REQ-14)
  - Evidence (machine, log): `grep` over `.ai-skills/skills/prism-onboard/shared.md` finds `testFileCommand` in the Commands question and in the Write step beside `retroEvidence` · UNMET looks like: `testFileCommand` added to the answers file.
- [ ] **AC-15** `prism-plan`'s bug-task line carries `proof fails on main: yes` and the `preserves behavior: yes` condition, `.prism/templates/plan.md`'s sentence names `preserves behavior` with the same condition, `prism-implement`'s small-ticket line writes either marker above `## Verification`, `plan-small.md` documents both inside its comment beside `behavior change:`, and `prism-plan` still loads at most 118 lines (REQ-15, REQ-16)
  - Evidence (machine, measurement): `measureSkillLoad(repoRoot, "prism-plan").totalLines` is at most 118 before and after, `grep -c ''` on `.ai-skills/skills/prism-plan/shared.md` and `.prism/templates/plan.md` matches the base commit, and `pnpm exec tsx --test scripts/ai-skills/plan-templates.test.ts` passes · UNMET looks like: a new line in either file, or a live marker line outside the `plan-small.md` comment.
- [ ] **AC-16** The change adds no package, edits no `load: always` rule, and adds no bare copy of the phrase the `load-bearing-metaphor` registry entry counts (REQ-20)
  - Evidence (machine, log): `git diff --name-only` against the merge base lists no `package.json`, lockfile, or `.prism/rules/` file, and `pnpm prism:patterns` exits 0 · UNMET looks like: a pattern ratchet failure.

## Tasks

Group 1: T1, T2
Group 2: T4
Group 3: T5
Group 4: T7
Group 5: T8
Group 6: T3, after T1 and T2
Group 7: T6, T9, T10, T11, after T3

### T1: Refuse `.git` at any depth, null-kind machine criteria, and test every parser refusal in `evidence.mjs`

- files: scripts/ai-skills/hooks/verify/evidence.mjs, scripts/ai-skills/verify-evidence.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-evidence.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none
- behavior change: the class-only refusal assertions such as `assert.throws(() => parseEvidence(edited), EvidenceShapeError)` are rewritten to match the writer's own message, per REQ-19, so each one fails on the wrong error

The `.git` test walks the relative path from the realpath of the repo root to the artifact's realpath, so containment and the segment check share one path; skip only the symlink case where the platform can't make one.

### T2: Export `readMarkers` from `catching.mjs` and build `readEnforcement` from it

- files: scripts/ai-skills/hooks/verify/catching.mjs, scripts/ai-skills/hooks/verify/catching.d.mts, scripts/ai-skills/verify-catching.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-catching.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: none

`readMarkers` lists every marked path, listed or not; `readEnforcement` keeps filtering to listed files before its both-modes check (fit review round 2), so the existing out-of-diff both-ways case keeps passing.

### T3: Write `evidence.md` and the `catching` row from `record.mjs`, with the carry and the marker check

- files: scripts/ai-skills/hooks/verify/record.mjs, scripts/ai-skills/hooks/verify/record.d.mts, scripts/ai-skills/verify-record.test.ts, scripts/ai-skills/plan-templates.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/verify-record.test.ts scripts/ai-skills/plan-templates.test.ts && pnpm run prism:check-types
- proof fails on main: yes
- depends on: T1, T2
- behavior change: `records` becomes required and a report needs a `catching` file or a carried `catching` row, so `DONE_REPORT`, `makeScratch`'s exit-0 cases in `verify-record.test.ts`, and the small-plan verify report in `plan-templates.test.ts` gain both fields

`catching.mjs` prints the full `git rev-parse HEAD`, while a report head may be 7 to 40 characters, so the head check passes only when the catching head starts with the trimmed report head.
Compose and check both files before writing either; the old plan for the marker check is `git show <old head>:<plan path>` through `runGit`, and a failed read or a `parseTasks` throw counts as changed.

### T4: Deliver `verify/catching.mjs` and `verify/evidence.mjs` with the hook runtime

- files: scripts/ai-skills/update.ts, scripts/ai-skills/update.test.ts, scripts/ai-skills/plan-runtime-delivery.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/update.test.ts scripts/ai-skills/plan-runtime-delivery.test.ts
- proof fails on main: yes
- depends on: none

Add both names to `update.test.ts`'s `HOOK_RUNTIME_RELATIVE_PATHS` fixture list, because `refreshHookRuntime` skips a fixture file not in `HOOK_RUNTIME_FILES`, so only that addition fails on base.

### T5: Set PRISM's `testFileCommand`

- files: .ai-skills/config.json
- proof: node -e 'if (require("./.ai-skills/config.json").testFileCommand !== "node --import tsx --test") process.exit(1)' && test "$(git diff --numstat "$(git merge-base origin/main HEAD)" -- .ai-skills/config.json)" = "$(printf '1\t0\t.ai-skills/config.json')"
- depends on: none

Add it as its own line with a trailing comma above an existing key, so the diff is one added line and no comma moves.

### T6: Add both markers to `prism-plan`'s bug line and the plan templates

- files: .ai-skills/skills/prism-plan/shared.md, .claude/skills/prism-plan/SKILL.md, .cursor/skills/prism-plan/SKILL.md, .prism/templates/plan.md, .claude/templates/plan.md, .codex/templates/plan.md, .cursor/templates/plan.md, templates/install/.prism/templates/plan.md, .prism/templates/plan-small.md, .claude/templates/plan-small.md, .codex/templates/plan-small.md, .cursor/templates/plan-small.md, templates/install/.prism/templates/plan-small.md, scripts/ai-skills/plan-templates.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/plan-templates.test.ts scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx -e 'import("./scripts/ai-skills/lib/skill-loaded-lines.ts").then((m) => { if (m.measureSkillLoad(process.cwd(), "prism-plan").totalLines > 118) process.exit(1) })' && b="$(git merge-base origin/main HEAD)" && for f in .ai-skills/skills/prism-plan/shared.md .prism/templates/plan.md; do test "$(grep -c '' "$f")" = "$(git show "$b:$f" | grep -c '')" || exit 1; done && grep -q 'proof fails on main: yes' .ai-skills/skills/prism-plan/shared.md && grep -q 'preserves behavior' .ai-skills/skills/prism-plan/shared.md .prism/templates/plan.md && node -e 'const t = require("fs").readFileSync(".prism/templates/plan-small.md", "utf8"); const live = t.replace(/<!--[\s\S]*?-->/g, ""); if (/^(- )?(proof fails on main|preserves behavior):/m.test(live) || !t.includes("proof fails on main: yes") || !t.includes("preserves behavior: yes")) process.exit(1)'
- proof fails on main: yes
- depends on: T3

Extend the existing lines only: `prism-plan` with its template loads 118 of 120. In `plan-small.md` both marker lines go inside the opening HTML comment, because `catching.mjs` enforces any such line outside a comment on every small plan.
Add a `plan-templates.test.ts` assertion that `plan-small.md` names both markers inside its comment and none outside it, because that assertion is what makes the test file fail on base, so it reads `catches` for T3's and T6's marker.

### T7: Write the small-ticket marker lines from `prism-implement`

- files: .ai-skills/skills/prism-implement/shared.md, .claude/skills/prism-implement/SKILL.md, .cursor/skills/prism-implement/SKILL.md, .claude/agents/prism-implement.md, .codex/agents/prism-implement.toml
- proof: grep -q 'proof fails on main: yes' .ai-skills/skills/prism-implement/shared.md && grep -q 'preserves behavior: yes' .ai-skills/skills/prism-implement/shared.md && grep -q 'preserves behavior: yes' .claude/skills/prism-implement/SKILL.md .cursor/skills/prism-implement/SKILL.md .claude/agents/prism-implement.md .codex/agents/prism-implement.toml && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

The line goes above `## Verification` in its own command before the commit, because `record.mjs` rewrites that section.

### T8: Propose `testFileCommand` in onboarding

- files: .ai-skills/skills/prism-onboard/shared.md, .claude/skills/prism-onboard/SKILL.md, .cursor/skills/prism-onboard/SKILL.md, .claude/agents/prism-onboard.md, .codex/agents/prism-onboard.toml
- proof: test "$(grep -c 'testFileCommand' .ai-skills/skills/prism-onboard/shared.md)" -ge 2 && grep 'retroEvidence' .ai-skills/skills/prism-onboard/shared.md | grep -q 'testFileCommand' && grep -q 'testFileCommand' .claude/skills/prism-onboard/SKILL.md .cursor/skills/prism-onboard/SKILL.md .claude/agents/prism-onboard.md .codex/agents/prism-onboard.toml && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: none

The answers file has no `testFileCommand` field, so the key is merged after the write beside `retroEvidence`, never added to the answers.

### T9: Run the catching check and record evidence in `prism-verify`

- files: .ai-skills/skills/prism-verify/shared.md, .claude/skills/prism-verify/SKILL.md, .cursor/skills/prism-verify/SKILL.md, .claude/agents/prism-verify.md, .codex/agents/prism-verify.toml
- proof: f=.ai-skills/skills/prism-verify/shared.md && grep -q 'verify/catching.mjs' "$f" && grep -q '"records"' "$f" && grep -q '"catching"' "$f" && grep -q 'preserves behavior' "$f" && grep 'plan: record verification' "$f" | grep -q 'evidence.md' && grep '^- \[ \]' "$f" | grep -q 'evidence.md' && ! grep -q 'The only file this run commits is' "$f" && grep -q 'verify/catching.mjs' .claude/skills/prism-verify/SKILL.md .cursor/skills/prism-verify/SKILL.md .claude/agents/prism-verify.md .codex/agents/prism-verify.toml && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: T3

The report's `head` is the full `git rev-parse HEAD`, and the catching run is backgrounded or uncapped, because its worst case is (1 + 2 × files) × 10 minutes.

### T10: Document `evidence.mjs` and `record.mjs`'s new fields in `review-runtime.md`

- files: .prism/architect/_toolkit/review-runtime.md, .claude/architect/_toolkit/review-runtime.md, .codex/architect/_toolkit/review-runtime.md, .cursor/architect/_toolkit/review-runtime.md, templates/install/.prism/architect/_toolkit/review-runtime.md
- proof: f=.prism/architect/_toolkit/review-runtime.md && test "$(grep -c "PRISM's tree only" "$f")" -eq 0 && grep -q '^## verify/evidence.mjs' "$f" && grep -q '"records"' "$f" && grep -q '"catching"' "$f" && grep -q 'carried' "$f" && ! grep -q '| criterion | kind | artifact' "$f" && ! grep -Fq 'verify/record.mjs`, and `check-report.mjs` read only local files' "$f" && cmp "$f" templates/install/.prism/architect/_toolkit/review-runtime.md && pnpm prism:crossref-lint
- depends on: T2, T3, T4

Walk every claim against the source per `.prism/rules/architect-doc-verification.md`; the format stays cited to the `evidence.mjs` header, not restated.

### T11: Document `testFileCommand` and the new runtime files in `docs/`

- files: docs/parameterization.md, docs/what-prism-writes.md
- proof: grep 'testFileCommand' docs/parameterization.md | grep -q 'weak' && grep 'testFileCommand' docs/parameterization.md | grep -q 'blocked' && for s in verify/catching.mjs verify/evidence.mjs evidence.md .prism-catching info/exclude; do grep -q "$s" docs/what-prism-writes.md || exit 1; done && pnpm prism:crossref-lint && pnpm prism:patterns && ! git diff --name-only "$(git merge-base origin/main HEAD)" | grep -Eq '(^|/)package\.json$|pnpm-lock\.yaml$|^\.prism/rules/'
- depends on: T3, T4, T5

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 3
  - T3 (blocking): making `records` required and refusing a report with neither a `catching` file nor a carried `catching` row breaks the existing small-plan test in scripts/ai-skills/plan-templates.test.ts, which runs verify/record.mjs on an old-shape report and asserts exit 0; T3 doesn't list that file, and T6, which does, has no dependency on T3. List it on T3 and make T6 depend on T3, or move that edit into T6 with `depends on: T3`
  - T3 (blocking): the same contract change rewrites existing lines that pin the old report shape in scripts/ai-skills/verify-record.test.ts (DONE_REPORT, makeScratch, the exit-0 cases) and in plan-templates.test.ts, so the commit gate's weakened-tests check needs `behavior change:` on the task that lists each file
  - plan (blocking): no task's proof covers AC-16; add `pnpm prism:patterns` to the proof of T10 or T11, the tasks that write prose where the counted phrase could land
  - T3 (non-blocking): AC-8 names two test files, but a `test` record holds one artifact, so the plan should say which file AC-8's record points at
  - T3 (non-blocking): writing evidence.md and then plan.md leaves evidence.md written if the plan.md write fails; REQ-3 covers refusals only, so this is acceptable, but the test for an unwritable plan should assert what happens to evidence.md

round 2: blocking 2
  - T1 (blocking): REQ-19's "every refusal assertion matches on the writer's own message wording" comes from PR #676's note 6, which says to re-anchor the existing refusal regexes, and scripts/ai-skills/verify-evidence.test.ts already holds class-only refusal assertions (`assert.throws(() => parseEvidence(edited), EvidenceShapeError)` and two more); rewriting them removes existing test lines, so the commit gate's weakened-tests check denies T1's commit unless T1 carries `behavior change:`
  - T6 (blocking): no proof covers AC-15's clause that plan-small.md documents both markers inside its comment with no live marker line, and T3 and T6 both enforce `catch` on scripts/ai-skills/plan-templates.test.ts while the base record.mjs ignores the new `records` and `catching` fields, so without a new assertion that fails on base, verify's `catching` row reads `fail` (`passes-on-base`) for that file; have T6 add a plan-templates.test.ts assertion on plan-small.md's two marker lines and name it in the proof

round 3: resolved 2
  - T4 (non-blocking): `update.test.ts` fails on base only if the two names go into its `HOOK_RUNTIME_RELATIVE_PATHS` fixture list, because `refreshHookRuntime` then skips them under base `HOOK_RUNTIME_FILES`; a name added anywhere else reads `passes-on-base` and fails the `catching` row
  - T10 (non-blocking): the proof doesn't check line 284's "read only local files" claim for `verify/record.mjs`, which AC-11's local-git-read clause changes

## Decisions

- **B3 ships as one PR.** It crosses the 10-file and 500-line lines, but `record.mjs`, the verify skill, and the `HOOK_RUNTIME_FILES` lines have no value apart: the epic's Decision on `HOOK_RUNTIME_FILES` keeps any merge on main from delivering a skill that names an undelivered script. A stack lost because no part works without the others.
  - → no promotion needed (a shipping call for this PR only; the PR body lists it for veto)
- **The build merges `origin/main` before T1.** This branch starts at 9ac61296, before B2a (#659, e1473ed3) added the Evidence kinds to the acceptance-criteria template; these criteria use those kinds, which `evidence.mjs` already reads. Building on the older base lost because verify on this branch would record against a template that doesn't define the kinds.
  - → no promotion needed (a one-time base choice, carried out by the merge before T1; the acceptance-criteria template now on main defines the kinds)
- **`docs/what-prism-writes.md` is shared with I1's A3 (#656), which hasn't merged.** Per the epic's Files shared with I1 rule, whichever child starts second waits for the other's merge. Default path: B3 builds now, and the coordinator merges A3 or B3 first and the other merges `origin/main` before its PR leaves draft.
  - → no promotion needed (the epic spec's Files shared with I1 rule already holds it; A3 merged first as #693 at de01d8a5 on 2026-12-07, so B3 merges `origin/main` before its PR leaves draft)
- **A failed `plan.md` write after `evidence.md` was written leaves `evidence.md` in place.** REQ-3 covers refusals, which are all found before either write; a filesystem failure on the second write is rare, and the next verify run rewrites both files. Rolling `evidence.md` back lost because it adds a restore path for a failure the spec doesn't name (challenge round 1, non-blocking).
  - → promoted to `.prism/architect/_toolkit/review-runtime.md`, under verify/record.mjs's "One copy of the rules" paragraph (both files composed and checked before either write, and a failed `plan.md` write leaves `evidence.md` in place)
- **The catching head check matches by prefix.** `catching.mjs` prints a full sha and `record.mjs` accepts 7 to 40 characters, so an exact comparison would refuse every short report head. Requiring a full report head in `record.mjs` lost because it would break existing reports that pass short shas.
  - → promoted to `.prism/architect/_toolkit/review-runtime.md`, under verify/record.mjs's "The `catching` row" paragraph (the file's trimmed `head` must start with the report's head)

- **Fixes after review round 2 merge under Hunter's ruling "Record and merge, and do the same for any later PR in this exact situation".** The Windows CI fix 6d904281 (the carry compares plan folders through `realpathSync.native`, because the runner's tmpdir is an 8.3 short path git prints long) landed after the last allowed round. The merge of `origin/main` at 3045b4b1 had no textual conflict but left two `testFileCommand` keys in `.ai-skills/config.json`, and c560eed3 drops main's so this ticket's `node --import tsx --test` holds, since this ticket owns the key. A fresh review of 6d904281 and the merge found only that duplicate, and a second review of c560eed3 was clean, so the round 3 line is written by hand because `review/record.mjs` refuses a round past 2.
  - → no promotion needed (a ruling on this PR)

## Verification

verdict: done
base: 796aa24527e75dbdb5ca5be3e16415d591918e13
head: 6d9042818a3259492bb3900b126c3ab9e21a68b2

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/typecheck.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/test.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/lint.log |
| format | n/a: not configured | .ai-skills/config.json |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/build.log |
| patterns | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/patterns.log |
| spec | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.jIHW/spec.log |
| catching | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/verify.KUkm/catching.json |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at e70cd18e: clean
- review round 2 at 5d70f358: clean
- review round 3 at c560eed3: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/prism-650/prism-661.md
