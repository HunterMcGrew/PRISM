# Retro — prism-599

**Target:** .prism/plans/prism-599/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 1 at b13dae2d (part 1 of 2): 0 critical, 1 major, 3 minor, 1 nit; review: review round 1 at a5a7e8b6 (part 2 of 2): 0 critical, 3 major, 3 minor, 6 nit; review: review round 2 at e3ba4a79 (part 2 of 2): 0 critical, 1 major, 1 minor, 0 nit; amended: T7
**Generated:** 2026-12-01
**Graded at:** d091af53 (the PR head of #618; the local `b12105a4` adds only plan-folder records)

## Charter coverage

The ticket shipped as two PRs: part 1 as #617 (merged 2026-12-01, squash `47c844d5`, CI green on ubuntu and windows) and part 2 as #618 (open, draft, head `d091af53`). Neither PR has an issue comment, a review object, or an inline thread, so no human reviewer evidence exists. Review evidence is the plan's `## Review` lines and the PR body. Three facts below come from the session that ran the work and are not in the plan record: the two Windows fixes in part 1, the `pnpm` relink, and the stale-list cause. `retroEvidence` in `.ai-skills/config.json` configures GitHub Actions CI, `gh`, and `pnpm run prism:test`, and `gh` was reachable this run.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with one criterion waiting on a person. AC-1 to AC-6 are pinned by a table over all six entry points in `hook-worktree-union.test.ts`, AC-10 by the push-once and replaced-allow cases in `git-gates.test.ts`, AC-11 to AC-13 by the event and `PostToolUse` cases in `hook-gate.test.ts`, and AC-18 holds because `git diff origin/main..HEAD` removes no test line. AC-7, AC-8, AC-9, AC-14, AC-15, and AC-16 shipped in part 1, which reviewed clean in round 2 and merged green. AC-17 (a human read of `### Worktree union`) is waiting on Hunter. I read the tests by name and the Verification record; I did not re-run them. | `plan.md` (Challenge, Decisions, Verification, Review); `intent.md` AC-1 to AC-18; `git diff 47c844d5..d091af53`; `.prism/architect/_toolkit/hook-runtime.md` | AC-17 ungraded by design; tests not re-run by this retro |
| 2. Were there issues or bottlenecks? | Yes. Challenge ran a third round. T7 went back to the plan stage on `needs-replan`, because the union's checkout test added two 5 s `git` waits and `commit-gate.test.ts`'s hung-git case took 15.1 s against its 9 s limit. Part 1 needed two post-review Windows fixes for 8.3 short names and backslashes in the approval reply, a PRISM-522 bug the union exposed. Part 2 review read 3 Majors in round 1 and 1 Major plus 1 Minor in round 2. A review subagent ran `pnpm` in an export whose `node_modules` linked to the main checkout and relinked its packages, repaired with `pnpm install --frozen-lockfile`. | `plan.md` Challenge round 3, T7 `amended`, Decision on the checkout test's timeout, Review lines; PR #618 body | The Windows fixes and the `pnpm` relink have no commit or plan entry to cite |
| 3. What improvements could we make? | Two action items below and three lessons added, plus one reader sweep folded into an existing lesson. | the Majors in rounds 1 and 2 | none |
| 4. Did we follow the code standards? | Mostly. Task and fix commits use `T<n>:` and `T<n> fix:`, review fixes are separate commits, and part 2's two new Decisions are in `plan.md` and the PR body. One gap: the T7 re-plan commit `f84a5988` ran no challenge round, which the PR body says openly. Two fix commits (`03295a95`, `d091af53`) came after the last recorded review line, so the merge bar cannot pass on this head. | `git log 47c844d5..HEAD`; PR #618 body | none |
| 5. Did we do anything wrong or could we have done better? | Yes, on shared state and sweeps. Round 1's `PostCompact` Major was a side effect lost in the hand-off: main's reset of read credit in the git common dir. Round 1's secrets-gate Major was a remedy loop: main named its own `env-keys.mjs` and the child denied it. The fix for that loop added a second reader of the child flag, and round 2's Major found the commit gate's deny reason and two doc lists still naming only the approve guard's trust. `03295a95` fixed them. | `plan.md` Review lines; PR #618 body "Fixed after review round 1/2"; commits `fa62b890`, `cf9bd43f`, `03295a95` | The round 2 finding text is not in the plan, only its count; I read it from the PR body's account |
| 6. Are the tests passing? | Yes at `d091af53`, with Windows pending. `## Verification` records pass for typecheck, test, lint, build, and spec at that head, and format is not configured. `prism-check (ubuntu-latest)` succeeded. `prism-check (windows-latest)`: CI pending on `d091af53`, owned by the session's watcher. Part 1's merged head passed on both legs. | `gh pr view 618` check rollup; `gh pr view 617`; `plan.md` Verification | Windows leg unfinished; this skill never starts the watcher |

## Fidelity gap

- **T7's re-plan skipped the challenge the plan stage runs.** The plan says every plan goes through rounds 1 and 2, and `f84a5988` changed T7's files and proof with no round. The Decision records the session's ruling and the PR body discloses it, so it is a recorded call, not drift. The shipped code held: the hung-git case passes as written.
- **Part 2 shipped two scope additions the plan did not start with**, both recorded as Decisions and listed for Hunter's veto: the checkout test's own `git` timeout, and main's `PostCompact` reset after the hand-off. Neither contradicts the approved outcome. The second follows it ("a branch copy can't loosen main's verdict").
- **Otherwise none.** Every outcome line in the intent maps to a shipped behavior documented in `### Worktree union`.

## Action Items

- Run one challenge round on a re-plan that follows `needs-replan` and changes a task's files or proof, or record in a Decision why none ran. Observation only: one occurrence, and the ruling is already in the plan.
- Grade AC-17 by reading `### Worktree union` in `.prism/architect/_toolkit/hook-runtime.md` before merge — proposed owner: Hunter. The review cannot close it, and `merge-bar.mjs` will not pass on this head, so a person merges.

## Lessons exits

- **Promoted:** none. No lesson's rule now lives in a file a verdict names.
- **Expired:** none. The two entries older than 90 days stay. "AC evidence commands are code" (2026-07-22) is cited by `.prism/plans/prism-565/plan.md`, last changed 2026-11-27. "A control arm that receives an always-on instruction doing the same job is not a control" (2026-08-02) is cited in `.prism/rules/writing-voice.md`.
- **Merged:** the reviewers' proposal that a new reader of an env flag means sweeping every list of what it controls went into the existing "narrow the remedy too" entry as an `**Also:**` line, because it is the same family: a change to one reader of a condition has to reach every other reader.

The caller asked for the reviewers' four lessons to be appended if they met the bar, so three new entries were added to `.prism/lessons.md`: a gate exemption keyed to the copy's own script must accept the union parent's, handing an event to a branch copy hands off main's side effects on shared state, and never run a package manager in an export whose `node_modules` is a symlink. This skill otherwise proposes candidates without appending them.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." `.prism/metrics/review-misses.jsonl` does not exist, and no human comment exists on either PR to log. No open class, and no resolve row was appended.

## Citations

### Plan evidence

- `.prism/plans/prism-599/intent.md`: Proposed outcome, Approach, Regression surface, AC-1 to AC-18.
- `.prism/plans/prism-599/plan.md`: Part lines, T7 `amended` line, Challenge rounds 1 to 3, the thirteen Decisions, Verification at `d091af53`, four Review lines.

### Execution record

- Part 1, #617: squash `47c844d5`, review round 1 at `b13dae2d` (1 major), round 2 at `d33382a3` clean, `prism-check` green on both legs.
- Part 2, #618, `huntermcgrew/prism-599-worktree-gate-copies-part-2`: T5 to T8 at `cff209be`, `5bedbdff`, `6ad8d674`, `0d99a40f`; T7 re-plan `f84a5988`; round 1 at `a5a7e8b6` (3 major), fixes `fa62b890`, `cf9bd43f`, `96a4f8a2`, `d15c4c79`, `1c72c347`; round 2 at `e3ba4a79` (1 major, 1 minor), fixes `03295a95`, `d091af53`.
- CI on `d091af53`: ubuntu success, windows in progress when read.
- `git diff 47c844d5..d091af53 --stat`: 19 files, 1181 insertions, 82 deletions.
