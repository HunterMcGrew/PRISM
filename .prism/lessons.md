# Lessons

Append-only working memory for the dogfood install. Captures patterns from corrections, mistakes, and confirmed-good calls during work on PRISM itself — anything a future session would want to pick up without re-litigating.

## Format

One entry per pattern. Lead with the rule, then a `**Why:**` line (the trigger — usually a date and a one-line summary of what happened), and a `**How to apply:**` line (when the rule kicks in). Keep entries short — one sentence per line where possible.

```markdown
## Don't reach for X when Y is available

**Why:** 2026-05-02 — used X for Z and lost an hour debugging when Y would have done the same job in three lines.

**How to apply:** Check for Y first. Reach for X only when Y demonstrably can't carry the case.
```

Group related entries under topical headings. Update existing entries before adding new ones — duplicate lessons defeat the purpose.

## Scope

This file is for the **PRISM toolkit's own evolution** — patterns about how the build works, how the canonical sources behave, how the dogfood interacts with consumers. Team-side lessons (lessons a consumer team learns about their own codebase) belong in their own `.prism/lessons.md`, generated during onboarding.

## Why this file is otherwise empty

PRISM was extracted from a personal install of Thrive's `.claude/` toolkit. The original `lessons.md` carried 200+ lines of Thrive-specific corrections that don't apply outside Thrive. Phase 1 prune cleared them out. New lessons accumulate from PRISM development going forward.

## `git merge -X ours origin/main` on a stacked branch can silently revert the lower PR's late review fixes

**Why:** 2026-10-17 — PR 3 of the PRISM-499 stack had absorbed PR 2 at an earlier head. PR 2 then took three more review fixes and squash-merged. Absorbing that squash with `-X ours` kept PR 3's older copies of four PR 2 files, which reverted the fixes. `prism:check` stayed green, because the old code and the old tests agreed. Self-review caught it by diffing the squash's files against `main`.

**How to apply:** Before a lower PR squashes, merge its final head into every branch above it. After any `-X ours` absorb, run `git diff origin/main HEAD -- <file>` for every file the squash touched, and confirm it shows only the branch's own edits. Resolve each conflict hunk by hunk, never with `git checkout --theirs <file>` or `--ours <file>`: those replace the whole file and drop the other side's non-conflicting edits. On 2026-10-18 that dropped PR 10's `docs/ai-skills/parker.md` rewrite while absorbing PR 9, and only PR review caught it.

## A claim about every skill's sections goes false when a thinning cuts the section

**Why:** 2026-10-18 (PRISM-499 PR 8) — `closing-messages.md` said every persona's `shared.md` has a `## Next persona` section that cites it. The thinning PRs cut that section from each skill, and no rename or symbol search flagged the doc, because it names a section heading and not a skill.

**How to apply:** When thinning or renaming a skill, grep the architect docs for claims about every skill's sections (for example `## Next persona`), and reword the claim in the same PR.

## `git add` after the Write tool rewrites a script's mode to 100644

**Why:** 2026-11-18 (PRISM-516) — the committed git hook shims were `100644` because the Write tool recreated each file, dropping the executable bit, before `git add`. Git ignores a hook that is not executable, so the hooks did not run until a test that checked the index mode caught it.

**How to apply:** After writing or rewriting a file git must execute, run `chmod +x` and then `git add`, and check `git ls-files -s <path>` prints `100755`. Pin the mode in a test.

## The config validator does not enforce `additionalProperties` or `minItems`

**Why:** 2026-11-18 (PRISM-516) — `validateOnDiskConfig` accepts a typo under a schema block that sets `additionalProperties: false`, so `config.schema.json` alone does not reject it. A new config block's strictness has to be pinned by a test on the schema keywords.

**How to apply:** When adding a config block, do not assume the schema's `additionalProperties` or `minItems` rejects bad input at write time. Pin the keywords in a test, and make the reader skip with a notice on a malformed block.

## A delivery path that refreshes an executable file must restore its mode on the no-op path too

**Why:** 2026-11-18 (PRISM-516) — `deliverGitHookShims` ran `chmod 0o755` only after a write, so a byte-identical shim that had lost its mode (a commit from a `core.fileMode=false` clone) was never repaired. Git skipped the hook silently while doctor and the push gate, which checked only the marker, reported it installed.

**How to apply:** In any copy step that owns an executable file, set the mode on every pass, including the no-op, and make every "is it installed" check require the executable bit off Windows. The authoring-side twin is the `git add` lesson above.

## Compare paths only when both sides come from the same source

**Why:** 2026-11-18 (PRISM-516) — `otherWorktreeHasShim` compared Node's `realpathSync(repoRoot)` with the paths in `git worktree list --porcelain`. Windows spells the same directory differently in Node and in git, so the current worktree counted as a sibling and `removeGitHooksPath` kept the value. Linux CI passed, and Windows CI failed on the unset test. Again 2026-12-06 (PRISM-658): `catching.mjs`'s test prefix-checked a temp-dir path through `realpathSync`, which keeps the 8.3 name `RUNNER~1` the Windows runner uses, against git's long `runneradmin` form. Again 2026-12-07 (PRISM-661, after review round 2): `record.mjs`'s carry took the plan-folder prefix from `realpathSync` while git printed the changed paths, so 7 Windows tests read every path as outside the folder; the retro proposes moving this rule into `hook-runtime.md`.

**How to apply:** Compare paths only when both sides come from one source, both from git or both from Node, and normalize both the same way. For "is this the current worktree", take self from `git rev-parse --show-toplevel`, as the list entries are, the way `classifyHooksPath` uses `resolveCommonDir`. Where Node supplies a path that will be compared with git's, resolve it with `realpathSync.native`, which expands 8.3 names that `realpathSync` keeps.

## A safety gate that reads config through a helper returning null on a parse failure fails open

**Why:** 2026-11-18 (PRISM-520) — `auto-approve.mjs` read `.ai-skills/config.json` through `readRepoConfig`, which returns null for an absent file and for one that does not parse. A trailing comma in a config that set `stopPaths.contract` resolved to the defaults, whose contract list is empty, so the plan approved. The architect doc and a comment both said an unreadable config exits 2, and only the PR review's probe showed otherwise.

**How to apply:** A gate that decides from config tells "file absent" from "file present but unreadable" itself, with an `existsSync` check beside the helper, and refuses on the second. A helper written never to throw for a git hook is the wrong default for a check that allows something.

## Check plan citations after writing plan text, before landing it

**Why:** 2026-11-18 (PRISM-522) — plan text with a section sign in a plan folder fails the plan-citations check in CI, and a local run catches it before the push.

**How to apply:** After writing plan text, run `pnpm run prism:plan-citations` (or the full `pnpm run prism:check`) before landing it. A section sign in a plan folder fails CI.

**Also:** 2026-11-29 (PRISM-598 retro): `prism-intent` let three section-sign citations into an intent the person then approved, so `prism:check` could never pass, and fixing them meant a fresh approval and two blocking challenge rounds. Run the check on an intent before asking for `approve`, because an approved intent can't be edited without approving it again.

**Also:** 2026-12-06 (PRISM-630 retro): a section sign reached both `intent.md` and `spec.md` of an approved plan again, and the fix cost a chat re-approval of the intent. Third incident, so run `pnpm run prism:plan-citations` on the intent before asking for `approve`.

## A reworded architect-doc sentence that fixes one half can narrow the other

**Why:** 2026-11-18 (PRISM-522, PR #531) — Eric's first review found the Token bullet claimed too much about the prompt-event half, and the fix probed that half only. The same sentence's file-edit half was reworded to "whose target is the token file", which understated the Codex `apply_patch` case, where the target is the whole patch text. A second review caught it by probing the guard.

**How to apply:** When a fix rewords a sentence with two clauses, re-probe both before committing, including the clause the finding did not name. Rewording is a new claim and gets the same source check as the first draft.

## A changed route has to clear the new destination's gate for what that ticket type carries

**Why:** 2026-11-18 (PRISM-522, PR #532) — sending improvement and DX tickets to the intent stage was a one-word route fix. Briar's re-review found that the approval script refuses "none" criteria on a non-epic intent, and the DX docs said a DX ticket's criteria are always "None", so a ticket following both instructions would stall at approval.

**How to apply:** When a change reroutes a ticket type to another stage, read that stage's entry checks (the script or refusal that gates it) and compare them with what the type carries, not only with whether the stage exists.

## Reversing a retirement starts from the retiring commit's file list

**Why:** 2026-11-19 (PRISM-537, PR #542): bringing Sasha back fixed PRISM's own `AGENTS.md` but missed `templates/install/AGENTS.md.tmpl`, which 020859f7 had edited when it retired her. PR review round 1 caught it.

**How to apply:** Before reversing a removal, run `git show --stat <retiring commit>` and check every file it touched, beside the tree grep for the moved phrase.

## Check the folder-plan template before sending a handoff to a plan section

**Why:** 2026-11-19 (PRISM-537): self-review round 1 told Sasha's report to land in `## Debugged Issues`, which a folder `plan.md` does not have, so the Decision had to route around it.

**How to apply:** Before a handoff names a plan section, confirm `.prism/templates/plan.md` carries it, or route the content to a section the folder plan does have.

## A PR-review re-run PATCHes the marked summary comment and never POSTs a new one

**Why:** 2026-11-19 (PRISM-544): reconcile reads the verdict only from the latest comment that carries the `code-review-pr-summary` marker, so a second marked summary comment is read and the earlier one goes stale.

**How to apply:** On a re-run, find the marked comment and PATCH it in place; post a new comment only when none carries the marker.

## Linux-only verification lets Windows path failures reach the PR's CI

**Why:** 2026-11-20 (PRISM-544, PR #546): part 2's verify and three self-review rounds all ran on Linux, so the Windows failures in the path-sensitive gate tests first showed up on the PR's CI.

**How to apply:** Before opening a PR, check any test that builds, compares, or matches a path for Windows forms (backslashes, drive letters, `\\?\` prefixes, case-insensitive names), since neither verify nor self-review runs on Windows.

## Verify a tool's behavior for each case a prose exception lists before writing it as the reason

**Why:** 2026-11-20 (PRISM-544): the commit-naming exception in `git-conventions.md` said git refuses named paths during a merge, cherry-pick, or revert. A fixture run showed git accepts named paths while a revert is in progress, so the reason was false for one of the three.

**Why (again):** 2026-12-06 (PRISM-658, review round 3) — `review-runtime.md` said the 10-minute `spawnSync` kill ends the shell and so its children, reasoned from how a shell works and never run. The kill reaches only the process `spawnSync` started, which is the command itself when bash replaces itself with it, and review round 3 rated the claim Major.

**How to apply:** Before a rule gives a reason for each case in a list (merge, cherry-pick, revert), run the tool once per case in a scratch repo, and split the sentence where the reasons differ.

**How to apply (process signals):** a claim about which process a signal reaches, or what survives a kill, gets one probe in a scratch repo before it goes into an architect doc, because process trees differ by shell and by whether the shell forks.

## When a review finds one config-sensitive git read, audit every git read in the module at once

**Why:** 2026-11-20 (PRISM-544): the commit gate's diff and blame calls surfaced one git flag per review round (`--no-ext-diff`, then `--text` and `--inter-hunk-context`, then `--no-textconv`), because each round fixed the call it found and none listed the rest.

**How to apply:** When a finding shows a git call whose output a user's config can change, list every `runGit` call in the module and check each against color, external diff, textconv, ignore-revs, and attributes before the fix lands.

## A review's prescribed fix is spec, so state its boundary as precisely as the defect

**Why:** 2026-11-20 (PRISM-544, PR #547): round 1 prescribed "realpath the longest existing prefix of each path" and "pair only the lines next to the markers". The author applied both literally. The first also resolved a symlink leaf and left `repoRoot` unresolved, so the gate failed open on a committed outside link and 74 Windows tests went red. The second over-denied an ordinary insert. Each regression traced to the fix text, not to the author.

**How to apply:** When a finding's fix touches path canonicalization or diff pairing, name what stays untouched (the leaf, the other operand, the adjacent run) and the case the fix must still pass, so the fix carries its own regression test.

## `git mv` and `git rm` break `plan/commit.mjs`

2026-11-27 (PRISM-553 T2): `commit.mjs` runs `git add` on every path it is given, and after `git mv` the old path no longer exists in the tree, so `git add` fails and the commit aborts. Use plain `mv` or `rm` before `commit.mjs`, which stages the moves itself, or run `git reset -q -- <paths>` first.

## A spec sentence that promises a consumer override names the key that reads it

**Why:** 2026-11-27 (PRISM-557 retro): the epic spec said a consumer's per-persona pin still wins over `inherit` for the builder's model. No such pin exists. `CLAUDE_AGENT_MODEL_DEFAULTS` is a fixed map, and `modelTiers.overrides` is read only for `briar`. The sentence stood because no criterion graded it.

**How to apply:** When a spec says a consumer can override a default, cite the config key and the code that reads it in the same sentence, or cut the promise.

## The write gate reads a Bash command's whole text, heredoc bodies and grep patterns included

**Why:** 2026-11-28 (PRISM-572 part 2): a `git grep | grep -vE` filter naming `docs/changelog` and `.prism/lessons` tripped the write gate for those paths, and a `python3 - <<'EOF'` edit holding rule text with "approved intent" or "approving" was denied as an approval attempt. PRISM-585 (2026-11-29) narrowed the approve guard to its same-piece rule, so a heredoc mention of the word now passes unless it names `approve.mjs` or one whitespace-free piece holds both a glob character and `approve`. An interpreter heredoc's body still reaches the write gate as candidate paths.

**How to apply:** Keep path strings out of grep exclusion patterns and out of interpreter heredocs; put that text in a file with Write or Edit, or in a scratch script run by path. A line such as `print('**approve** the plan')` still trips the approve guard.

## Cutting a rule drops its "only when" and "any other" sentences without anything failing

**Why:** 2026-11-28 (PRISM-572 part 2): the always-on cut kept every cited heading and pinned string green, yet review round 1 found `workflow.md` had lost the sentence that re-asks for any other edit to an accepted file and the scope-change stop, which nothing cited by heading.

**How to apply:** When cutting a rule, list each "only when" or "any other" sentence the cut removes and name where it lives afterward; heading and pinned-string checks miss rules nothing cites.

## Scope a false-deny fix from recorded commands, testing each arm on its own

**Why:** 2026-11-28 (PRISM-585): the intent narrowed the approve guard's top-level unreadable fallback, which no recorded deny ever reached; the recorded heredoc denies came from two arms at once (the readable glob test and the nested catch in `namesApprove`), so narrowing either alone changed no verdict, and a single replay that stopped at the first arm to fire named only one of them.

**How to apply:** Before scoping a fix, replay the recorded failing commands verbatim and rerun each one with every candidate arm disabled in turn; a test made unreadable by an artificial unbalanced quote proves the arm you picked, not the one users hit.

## When a Decision says a list entry is gone, grep the base for the entry when writing it

**Why:** 2026-11-29 (PRISM-585): a plan Decision said the approve guard's `approve.m*` known miss "is gone", but the header on `origin/main` never listed that miss. Challenge round 4 corrected the task text and the Decision kept the false sentence.

**How to apply:** Before a Decision or task says an entry was removed from a list, run `git show origin/main:<file>` and grep it for the entry; when it isn't there, say the entry never existed instead.

## When a Decision gives a reason for a fallback, check that the code's trigger condition matches the reason

**Why:** 2026-11-29 (PRISM-595 retro): the intent gave "no remote" as the reason the commit gate reads a plan's Closed line from HEAD, but the code fell back on "no remote-tracking ref", so a repo with a remote and no fetched ref also read closure from the branch.

**How to apply:** When code implements a fallback a Decision justifies, name the condition the code tests and compare it with the condition the reason names; when they differ, change the trigger or the reason before the review does.

## A plan proof that compares grep output text depends on which grep runs

**Why:** 2026-11-29 (PRISM-593 retro): `grep` resolved to ugrep in the session's shell, and ugrep omits the leading `./` GNU grep prints on a recursive search from `.`, so a proof that matched or filtered output lines by their path spelling gave a different answer than it would in CI.

**How to apply:** In a proof that reads grep's output as text, call `/usr/bin/grep` or `command grep`, or match on something other than the path's spelling, such as an anchored suffix or `grep -l` over explicit paths.

## When a fix narrows the condition for an allowance, narrow the condition that picks the deny's remedy too

**Why:** 2026-12-01 (PRISM-597 part 2): review round 1 narrowed the commit gate's small-plan `behavior change:` allowance to a taskless plan, but the deny still named that line as its remedy whenever the intent was small, so round 2 found a second Major on the same guard. The fix (08ad3572) made both read one shared flag. Same family as the reworded-sentence lesson above: a fix to one half of a pair has to re-check the other half.

**How to apply:** When a fix changes when a guard allows something, find every other place that reads the old condition, the deny message's remedy first, and point them all at one shared value in the same commit.

**Also:** 2026-12-01 (PRISM-599 part 2 retro): the union's child flag gained a second reader, the secrets gate's trust of the parent's `env-keys.mjs`, and review round 2 found the commit gate's deny reason and two doc lists still naming only the approve guard's trust. When a change adds a reader of a flag, grep for every list of what the flag controls, deny reasons and architect docs included, and update them in the same commit.

## When a guard's loosening is gated on a value the same commit can write, test the gate with that value flipped inside the commit

**Why:** 2026-12-01 (PRISM-597 part 2): the small-plan allowance keyed on `size: small` in the would-be tree, so a commit that set `size: small` on a standard plan turned every task's `behavior change:` field into an allowance for any test file. Review round 1 caught it (fix c6d0446b), and no test had tried the flip.

**How to apply:** For each value a loosened guard reads, ask whether the commit being judged can change it. When it can, add a case where that same commit flips it, and gate on something the commit can't fake, such as the parsed task list.

## In a worktree, an absolute path without the worktree folder edits the main checkout

**Why:** 2026-12-01 (PRISM-597 part 3 session): an absolute path written as the repo root plus the file, with the `.claude/worktrees/<name>/` part left out, pointed at the main checkout, so the edit landed there instead of in the worktree.

**How to apply:** In a worktree session, build absolute paths from `git rev-parse --show-toplevel` run inside the worktree, and after an edit check `git status -s` in both the worktree and the main checkout.

## A gate exemption keyed to the copy's own script has to accept the union parent's script too

**Why:** 2026-12-01 (PRISM-599 part 2, review round 1): main's secrets gate denied a read of `.env` and named its own `env-keys.mjs` as the remedy. The worktree copy ran as the union child, saw that script as a copy elsewhere, and denied it, so the remedy could never clear.

**How to apply:** When a gate exempts one script by its own path, and the gate can also run as a union child, make the child accept the parent's script as well, and test the remedy through both copies.

## Handing an event to a branch copy also hands off the side effects main's own arm had on shared state

**Why:** 2026-12-01 (PRISM-599 part 2, review round 1): `hook.mjs` handed `PostCompact` to the worktree's copy only. A branch copy from before PRISM-598 resets only `<worktree>/.prism/`, so main's read credit in the git common dir survived a compaction and a branch copy loosened main's write-gate verdict.

**How to apply:** When an event goes to a branch copy instead of main's arm, list what main's arm writes to state the two checkouts share, and keep main's write when a copy older than the state's current location could skip it.

## Never run a package manager in an export whose `node_modules` is a symlink to the main checkout

**Why:** 2026-12-01 (PRISM-599 part 2): a review subagent ran `pnpm` in an export where `node_modules` linked to the main checkout's, and pnpm relinked the packages there. The session repaired it with `pnpm install --frozen-lockfile`.

**How to apply:** In an export or scratch tree that borrows the main checkout's `node_modules`, call `node` and the installed binaries directly, and run no `pnpm` command there.

## When a flow's step order changes in a skill, the persisted resume step list changes with it

**Why:** 2026-12-01 (PRISM-490 part 2 retro): the onboarding skill now writes the config before it generates rules, so the review-stack check can read `commands`. `ONBOARDING_STEPS` in `scripts/ai-skills/lib/onboarding-state.ts` still lists `rule-generation` and `anchor-substitution` ahead of `config-write`, and the skill prints the same old order. A review fix added a Mode clause that runs the write first on a resume, which patches one case and leaves two sources disagreeing.

**How to apply:** When a change reorders steps in a skill, find the list the resume state walks, reorder it in the same change, and test a resume that lands on each moved step. A prose search for the old order cannot find it, because the list is data and not a sentence.

## When a fix scopes a removal path, scope the matching write path

**Why:** 2026-12-06 (PRISM-630 retro): part 1 limited what the consumer prune may remove to `prism-*` IDs, but `generatePlatformSkills` still wrote to every roster ID with no marker check, no `.bak`, and no record entry, so a host file at `prism-review` or `tdd` was overwritten and later deleted by eject. Two review rounds of parts 1 and 2 did not raise it, and it surfaced when part 3's docs were checked against the code. `consumer-sync-flow.md` had said a consumer's own skills are never written, and no test sent a host file at a roster ID through the adopt or update render, so the claim read as verified.

**How to apply:** When a change narrows what a sweep may delete, or makes a write keep a host's file, grep for every pass that writes, deletes, scans, or checks the same paths (render, orphan prune, dropped-host sweep, eject, output guards, doctor) and give each the same ownership test, or record the gap as a Decision. Give the fixture a host file at a shipped ID, because a fixture with no collision passes every criterion while the unsafe case exists. When an architect doc says PRISM never writes or deletes something, name the test that proves it, or write one.

## Size a ticket from `size.mjs` output after the build, not from the file types you plan to edit

**Why:** 2026-12-06 (PRISM-634): the intent sized a new utility skill `small` because every hand-edited file was markdown or JSON, but `pnpm prism:build` also wrote an extensionless `.ai-skill-generated` marker beside each new `SKILL.md`, and `size.mjs` counted those as two new product files in two areas. #638 taught `size.mjs` to skip the marker by exact name.

**How to apply:** When an intent proposes `small` for work that runs the build, run the build and `size.mjs origin/main` on a scratch copy first, because generated files the author never edits still count.

## A nested `node --test` inherits `NODE_TEST_CONTEXT` and exits 0 on a failing file

**Why:** 2026-12-06 (PRISM-658, challenge round 1) — a `node --test` or `node --import tsx --test` run spawned from inside a test inherits `NODE_TEST_CONTEXT=child-v8` from the outer runner, and on node v24.22.3 a failing file exited 0 until the variable was removed, so a check reading the exit code saw every failing file pass.

**How to apply:** delete `NODE_TEST_CONTEXT` from the env of any child that runs a test runner from inside a test, and add one case where a failing file reads non-zero so a vacuous pass can't hide.

## `review/record.mjs` has no path for a round past 2 that a person authorizes

**Why:** 2026-12-06 (PRISM-658) — Hunter chose to fix a review decision on the PR and have a third round read the fix. `record.mjs` accepts only round 1 or 2, so the round 3 line was written by hand under `## Review`, where `lines.mjs`, `retro-trigger.mjs`, and `merge-bar.mjs` read it like any recorded line and nothing validates its shape.

**How to apply:** when a person authorizes a round past 2, hand-write the line in the exact `record.mjs` form, say in a plan Decision that it is hand-recorded, and let the retro list a `record.mjs` path for a person-authorized round as an action item until one exists.

## A whole-file read gate on a doc longer than the Read tool's cap clears only through `cat`

**Why:** 2026-12-06 (PRISM-660 retro): the write gate named `hook-runtime.md` (about 32k tokens) as a doc to read in full, and `Read` with `allow_large: true` still returned a truncated page that earned no credit; a lone `cat <doc>` in its own command did.

**How to apply:** When a gate names a doc over the Read tool's per-call cap, run `cat <doc>` as its own Bash command and expect a persisted-output preview, because the credit keys on the command shape and not on what comes back.

**Also:** 2026-12-07 (PRISM-692 retro): `Read` of `hook-runtime.md` came back truncated again, with and without `allow_large`, and earned no credit. A redirected or piped `cat` earned none either, and a lone `cat <doc>` in its own command cleared the gate.

## A filesystem probe added to a gate that fails open has to catch every error, not only ENOENT

**Why:** 2026-12-07 (PRISM-692, review round 1): `statSync(path, { throwIfNoEntry: false })` still throws ENAMETOOLONG, EACCES, and ELOOP. The write gate's deny arm allows a call that throws, so a routed word over 255 characters let a write through.

**How to apply:** Send every probe in a deny path through one helper that returns false on any error, and add a case with an over-long word and one with a symlink loop.

## A "skip what is already placed" set has to match where placement actually happens

**Why:** 2026-12-07 (PRISM-692, review round 2): the value-base scan's `seen` set started with every directory a `cd` had placed, so a directory the shell later left (`cd src; cd ..; git -C src checkout -- index.ts`) never became a base, though the later argument resolves under it. The fix started `seen` from the working directory alone.

**How to apply:** When a pass skips what an earlier pass already handled, build the skip set from the places the earlier pass really covers, and add a case that names a placed directory again after leaving it.

## The review and verify skills' heredoc report steps fail under the worktree-isolation guard

**Why:** 2026-12-07 (PRISM-692 run, reported by the session and not reproduced here): the report-writing steps of the review and verify skills write through a heredoc, and the worktree-isolation guard denied them.

**How to apply:** In a worktree session, write those reports with `printf` or `node -e` instead of a heredoc.

## Fourteen `approve-guard.test.ts` cases fail in a worktree whose path contains `+`

**Why:** 2026-12-07 (PRISM-692): the test, build, and spec checks failed on `scripts/ai-skills/approve-guard.test.ts` alone, in a branch that doesn't touch the guard, and the architect ruling and PR body attribute the failures to the `+` in the worktree's path. Nobody has run the file from a path with no `+`, so the cause is unconfirmed. The retro listed it as a proposal.

**How to apply:** When a worktree branch that leaves the guard alone fails `approve-guard.test.ts`, check the worktree path for a `+` and rerun the file from a path with none before diagnosing the guard.
