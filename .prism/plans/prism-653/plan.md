---
title: PRISM's own pattern registry, baseline, and CI scan
ticket: https://github.com/HunterMcGrew/PRISM/issues/653
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

## Tasks

Group 1: T1
Group 2: T2
Group 3: T3

### T1: Add the `load-bearing-metaphor` registry entry

- files: .prism/patterns.json
- proof: `node scripts/ai-skills/hooks/patterns/ratchet.mjs --report --json` exits 0 and prints exactly one entry, id `load-bearing-metaphor`, with `exemplar: "ok"`, `timedOut: false`, a numeric `count`, and `baseline: null`; a `node -e` read of `.prism/patterns.json` shows `flags: "i"`, the ten globs in spec.md's Design section, `exemplar: ".prism/rules/writing-voice.md"`, `regex` equal to the spec's source string, a non-empty `replacement` and `reason`, and no `lintRule`; the report's `count` equals `grep -oiP` with the same regex over `git ls-files` of the ten globs on the same tree
- proof fails on main: yes
- depends on: none

Starts only after A1 (#651) merges: run `git fetch -q origin main` and `git merge origin/main` first, report `blocked` if `scripts/ai-skills/hooks/patterns/ratchet.mjs` is still missing, and follow A1's merged usage text where it renamed a flag or path.
Read every match; a false positive is a match that is not the banned metaphor (a quotation of someone else's words, like the two in ADR-0055), and more than one in ten stops with `needs-replan`. The JSON source escapes the double quote and both backslashes.

### T2: Wire `prism:patterns` into `prism:check` and `commands.patterns`

- files: package.json, .ai-skills/config.json
- proof: a `node -e` check shows `scripts["prism:patterns"]` is `node scripts/ai-skills/hooks/patterns/ratchet.mjs`, `scripts["prism:check"]` equals the `origin/main` value with ` && pnpm run prism:patterns` appended, `commands.patterns` is `pnpm run prism:patterns`, and every other `commands` key equals its `origin/main` value; then `pnpm exec tsx --test scripts/ai-skills/plan-config-schema.test.ts` exits 0, which validates the live config against the schema
- proof fails on main: yes
- depends on: T1

Depends on T1 only so the one `git merge origin/main` that brings in A1 lands first. Push nothing between T2 and T3, because `prism:check` stays red until the baseline lands.
Change no other script, key, or dependency field, so the commit gate's dependency stop stays out of play.

### T3: Write the baseline after the last merge of origin/main, and prove the entry

- files: .prism/patterns-baseline.json
- proof: after `git fetch -q origin main`, `git merge origin/main`, and `node scripts/ai-skills/hooks/patterns/ratchet.mjs --update`, `pnpm run prism:patterns` exits 0, `--report --json` shows `count` equal to `baseline`, and `sha256sum .prism/patterns-baseline.json` is the same before and after a second `--update`; then the scratch probes in AC-5 and AC-6 behave as stated, and `git status --short -- .prism/references/cleanup-pass.md` is empty after them; then `pnpm prism:check` exits 0
- proof fails on main: yes
- depends on: T1, T2

Never edit the baseline by hand. After any later merge of origin/main, rerun `--update` and commit it as `T3 fix:` so the baseline matches the PR head.
The scratch run edits `.prism/references/cleanup-pass.md` in the working tree only; restore it with `git checkout --` after each step and commit nothing from it.

## Acceptance Criteria

Child A4 of the pattern ratchet epic (#649), from its `## Children` row A4 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`.

- [ ] **AC-1** `.prism/patterns.json` holds one entry, `load-bearing-metaphor`, shaped as spec.md's Design section says, drawn from the writing-voice rule's ban, with an exemplar the scan reports as `ok`. (REQ-1, REQ-2, REQ-3)
  - Evidence (machine): `node scripts/ai-skills/hooks/patterns/ratchet.mjs --report --json` exits 0 with one entry whose `id` is `load-bearing-metaphor`, `exemplar` is `"ok"`, and `timedOut` is `false`, and the T1 `node -e` field check passes · UNMET looks like: exit 2 naming a field, no entry, or `exemplar` of `"missing"` or `"matches-own-pattern"`.
  - Evidence (human): the entry's `reason` names `.prism/rules/writing-voice.md`, and its regex matches the word that file's Plain language over jargon section bans.
- [ ] **AC-2** `.prism/patterns-baseline.json` holds one count, for `load-bearing-metaphor`, written by `ratchet.mjs --update` after the branch's last merge of `origin/main`, and equal to the full scan's count at the PR head. (REQ-4)
  - Evidence (machine): `pnpm run prism:patterns` exits 0 at the PR head; on a clean checkout of the head, rerunning `ratchet.mjs --update` leaves `git status --short .prism/patterns-baseline.json` empty · UNMET looks like: the scan exits 1 on a rise or a looser baseline, or `--update` rewrites the file.
- [ ] **AC-3** `package.json` has a `prism:patterns` script that runs the engine, and `prism:check` ends with `&& pnpm run prism:patterns` with every earlier step unchanged, so CI runs the scan. (REQ-5)
  - Evidence (machine): T2's `node -e` check against `origin/main`'s `package.json` passes, and the PR head's `prism-check` CI log shows `prism:patterns` running after `prism:verify-pack` · UNMET looks like: a missing script, a reordered or dropped earlier step, or no `prism:patterns` line in the CI log.
- [ ] **AC-4** `.ai-skills/config.json` sets `commands.patterns` to `pnpm run prism:patterns`, keeps every other command, and still validates against `.ai-skills/config.schema.json`. (REQ-6)
  - Evidence (machine): T2's `node -e` check passes and `pnpm exec tsx --test scripts/ai-skills/plan-config-schema.test.ts` exits 0 · UNMET looks like: a missing or different `commands.patterns`, a changed other key, or a schema failure in that test.
- [ ] **AC-5** Given the baseline from T3, When one unquoted `load-bearing` is appended to `.prism/references/cleanup-pass.md` in the working tree and `pnpm run prism:patterns` runs, Then it exits 1 and names `load-bearing-metaphor`, its replacement, `.prism/rules/writing-voice.md`, and `.prism/references/cleanup-pass.md`. (REQ-7)
  - Evidence (machine): `printf '\nThis line is load-bearing.\n' >> .prism/references/cleanup-pass.md; grep -c 'is load-bearing\.' .prism/references/cleanup-pass.md; pnpm run prism:patterns; echo $?` prints `1` from the grep, all four names, and `1` from the scan, then `git checkout -- .prism/references/cleanup-pass.md` · UNMET looks like: exit 0, or output missing any of the four.
- [ ] **AC-6** Given the baseline from T3, When the same word is appended in backticks, or right after a double quote, Then `pnpm run prism:patterns` exits 0, and no scratch edit reaches a commit. (REQ-7)
  - Evidence (machine): appending each line with a single-quoted `printf`, first ``This names `load-bearing` as a word.`` and then, after a restore, `This quotes "load-bearing" as a word.`, `grep -c` finds the appended line before each scan and each scan exits 0; AC-5's exit 1 is the positive control that the probe works; `git status --short -- .prism/references/cleanup-pass.md` is empty after the last restore · UNMET looks like: exit 1 on either quoted form, a `grep -c` of 0, or a scratch line in the diff.
  - Evidence (human): the PR body reports the false positives found by reading every match, at most one in ten, and says this rate comes from a literal word with a known quotation shape, so it is no evidence for harder entries such as the rejected `seam`.
- [ ] **AC-7** A4 changes no file inside the entry's globs, no rule, skill, review file, or engine file. (REQ-8)
  - Evidence (machine): `git diff --name-only origin/main...HEAD` lists only `.prism/patterns.json`, `.prism/patterns-baseline.json`, `package.json`, `.ai-skills/config.json`, paths under `.prism/plans/prism-653/`, a retro report under `.prism/retros/`, and any doc a `retro:` commit promotes a Decision into, and the list does include `.prism/patterns.json` · UNMET looks like: any other path.
- [ ] **AC-8** `pnpm prism:check` passes at the PR head. (REQ-9)
  - Evidence (machine): `pnpm prism:check` exits 0 locally at the head, and the `prism-check` CI job is green on the same sha · UNMET looks like: a nonzero exit or a red CI job.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 2
  - T3 (blocking): the proof's second `--update` check and its final `git status --short` read an uncommitted baseline, so they cannot pass before the commit
  - AC-2 (blocking): the `git merge-base --is-ancestor` check fails after any later merge of origin/main that leaves the count unchanged, because `--update` then writes nothing to commit
  - T3 (non-blocking): the AC-6 probe can pass vacuously if the shell eats the backticks or quotes
  - T1 (non-blocking): no independent count check, no `regex` assertion, and no definition of a false positive for the one-in-ten stop
  - plan (non-blocking): CI on the head proves the baseline only at its last run, and main can move after it
  - T2 (non-blocking): the T2 commit leaves `prism:check` red until T3
  - plan (non-blocking): the epic-spec Decision and the `commands.patterns` row in `.prism/rules/verification-commands.md` have no owner
  - AC-7 (non-blocking): the evidence rejects a retro commit's `.prism/retros/` path
  - AC-6 (non-blocking): the 3% false-positive rate is the easiest case and says nothing about harder entries
  - plan (non-blocking): no Decision says why there is no docs task

round 2: resolved 2
  - plan (non-blocking): the merge-preview Decision never fetches, so `origin/main` can be stale and the check vacuous, and `git merge --abort` exits 128 when the preview says already up to date; fetch first and abort only when `.git/MERGE_HEAD` exists
  - AC-7 (non-blocking): a `retro:` commit that promotes an A4 Decision into a doc under `.prism/architect/` or `.prism/spec/adrs/` fails the path list, though the follow-on text Decision expects it

## Decisions

- **A4 builds only after A1 (#651) merges.** A4 can't write its baseline without `ratchet.mjs --update`, and `prism:patterns` would fail CI on a branch where the engine doesn't exist. Every task waits on it, and T1's first step merges `origin/main` and checks the engine is there. If A1 merges with a renamed flag, export, or path, A4 follows the merged `.d.mts` sidecar and usage text, because A1's spec lets its builder rename these.
  - → no promotion needed (build-order rule for this epic's children; A1 merged and A4 built against it with no rename to follow)
- **A4 and I2's B3 never build at the same time.** Both edit `.ai-skills/config.json`, and so does I2's B5 (the epic spec's Merge order, Files shared with the I2 epic). The coordinator starts them one after the other, and the second branch waits for the first's merge. A4's edit is one key under `commands`, so the later branch adds to it with no conflict.
  - → no promotion needed (ordering rule for two epics' children, already recorded in the epic spec's Merge order)
- **A4 edits no rule, skill, or other text in the globs, and fixes no existing copy.** That includes `spec-editing.md:13`. `pnpm prism:spec-scope-lint` fails a canonical rule or skill change on a ticket whose plan doesn't name it. The always-on rules sit at 4,993 of their 5,000 words. Lowering the count is A7's burn-down, one entry per PR. The baseline records today's debt as it stands.
  - → no promotion needed (scope limit for this ticket; the burn-down belongs to A7, and the diff shows no file changed inside the globs)
- **Text that names the entry quotes it.** After A4 merges, a bare `load-bearing` added under the globs fails CI, and fails the commit gate once A2 lands. So A1's and A2's `pattern-ratchet.md`, A3's `docs/pattern-ratchet.md` and changelog lines, A5's and A6's text, A7's skill and `refactor-workflow.md` text, and any I2 child's text in these globs write the word in backticks or right after a double quote, and the id as `` `load-bearing-metaphor` ``. The other direction fails too: a later child that rewrites or deletes an existing unquoted copy lowers the count, and the full scan fails on a looser baseline until that child runs `ratchet.mjs --update` and commits `.prism/patterns-baseline.json`, so its spec lists the baseline under Affected systems. Known overlaps today: A6 edits `.prism/architect/_toolkit/audit-workflow.md` (3 copies), and I2's spec lists `.prism/rules/pr-description.md` (1 copy) and the `prism-architect` skill (1 copy). A4 can't edit other specs, so the coordinator records both directions once as a Decision in `epic-prism-649/spec.md` and `epic-prism-650/spec.md`, which every child's spec stage reads, and adds the baseline path to the Affected systems of any in-flight child that touches a file holding a copy. A child brief is the wrong vehicle, because briefs are short, don't survive a handoff, and never reach a spec already written. A miss costs one CI round, because the failure prints the replacement and the fix.
  - → no promotion needed (the entry's `replacement` text in `.prism/patterns.json` states the quoting rule and prints on every failure; the record in both epic specs is the coordinator's, and the two epic specs do not hold it yet)
- **ADRs are in the globs.** The writing-voice rule covers ADRs by name, and they hold 39 of the 62 copies, the largest pile an agent reads when it writes the next ADR. The ratchet only stops a rise, so no existing ADR has to change, and the burn-down may skip ADRs. The view that ADRs are frozen records nobody rewrites doesn't match the history: 31 commits changed files under `.prism/spec/adrs/` from 2026-09-07 to 2026-12-06 (measured). The cost: the 2 quotations in ADR-0055 count, and a new ADR quoting a source that uses the word must paraphrase it or put the quote mark right before the word. The entry also can't reach zero until the ADR copies go.
  - → no promotion needed (it is the globs in `.prism/patterns.json`, which carry the ADR path; the measured 2 false positives in 62 matched the Decision's figure)
- **The baseline is written after the branch's last merge of `origin/main`.** A PR that merges in between and adds or removes a copy under the globs would leave the baseline wrong for main. A rise fails, and a fall fails as a looser baseline. The builder runs `git merge origin/main`, then `--update`, then commits, and CI on the PR head proves the count.
  - → no promotion needed (the pattern-ratchet architect doc already says a looser baseline fails and names `--update` as the fix, which is the general rule)
- **If the entry proves noisy, the text changes before the entry does.** The measured rate is 2 in 62. A deny on a mention or a quotation is fixed by putting the word in backticks or right after a double quote, which the replacement text says. If real denials keep landing on quotations or on precise uses, the next steps are narrowing the globs (dropping `.prism/spec/adrs/**` first, since it holds both quotations) and then retiring the entry. Each one is a registry change, so it takes a proposal the person approves and a commit the gate's loosening guard allows (epic Design, Commit gate). If the build itself measures more than one false positive in ten matches, the builder stops with `needs-replan` instead of shipping the entry.
  - → no promotion needed (contingency for this entry; the stop did not fire, since 2 of 62 matches were false positives, and the narrowing path stays here until a registry change needs it)
- **A sibling that merges after A4's last CI run can leave main red.** CI on the PR head proves the baseline only at that run, and a `pull_request` run does not repeat when main moves. Right before the merge, the session checks the scan against the merge preview (`git fetch -q origin main`, `git merge --no-commit --no-ff origin/main`, `pnpm run prism:patterns`, then `git merge --abort` only when `.git/MERGE_HEAD` exists). Only when that fails does it merge for real, rerun `--update`, and commit as `T3 fix:`, which costs another review round under `merge-bar.mjs`. A miss that still reaches main fails `prism:check` there naming `--update` as the fix, the same class as the epic's Decision that two shrinking PRs can leave main red, so A4 keeps its group-2 slot instead of merging last.
  - → no promotion needed (a pre-merge procedure for this PR; the general class is the epic spec's Decision on two shrinking PRs, and the failure on main names `--update`)
- **A4 owns no follow-on text.** The coordinator writes the quoting Decision into both epic specs. The `commands.patterns` row in the table of `.prism/rules/verification-commands.md`, which says to update that table by hand, goes to whichever child the coordinator names, A3 by default because it owns `commands.patterns` delivery; that child's plan names the rule so `prism:spec-scope-lint` allows it. A retro promotion into a doc under the globs quotes the word like any other text.
  - → no promotion needed (an ownership split for the epic; the `verification-commands.md` row stays owed to A3, which this retro records as a follow-up)
- **A4 has no docs task.** Requirement 8 keeps A4 out of `docs/**`, and A3 owns the user docs and the changelog section for the whole epic.
  - → no promotion needed (scope note for this ticket; requirement 8 and A3's ownership are in the epic spec)

## Verification

verdict: done
base: d062af51
head: e326e0e6

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.9aTehJcRiI/typecheck.log |
| test | pass | /tmp/tmp.9aTehJcRiI/test.log |
| lint | pass | /tmp/tmp.9aTehJcRiI/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.9aTehJcRiI/build.log |
| patterns | pass | /tmp/tmp.9aTehJcRiI/patterns.log |
| spec | pass | /tmp/tmp.9aTehJcRiI/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at aa014a02: clean
- review round 2 at c943d3aa: clean

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: none — no trigger
