# Retro — prism-593

**Target:** .prism/plans/prism-593/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 2d6630d2: 0 critical, 4 major, 2 minor, 2 nit
**Generated:** 2026-11-29
**Graded at:** c887aff6

## Charter coverage

Verify ran at `0406b616` and review round 2 came back clean at `0ab40b30`. The PR head `c887aff6` carries only plan-folder commits after verify (`git diff --stat 0406b616 c887aff6` touches `plan.md` alone), so the reviewed and verified code is the head's code. The review record holds one line per round, so the round 1 findings themselves are not in the plan. I read them from the fix commits' subjects and the plan's Decisions.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, with four deviations that are each recorded. AC-6, AC-8, and AC-9 were re-run at the head and hold: no raw `tool_input.command` read remains in `hook.mjs` or `git-gates.mjs`, `secrets-gate.test.ts` shows 16 added and 0 removed lines and `commit-gate.test.ts` is untouched, and AC-9's grep returns only the older-install fixture in `update.test.ts`. AC-7 holds for the settings files: `hook.mjs` matches `Write\|Edit\|NotebookEdit\|Bash\|PowerShell` and `git-gates.mjs` matches `Bash\|PowerShell`. AC-1 to AC-5 rest on the test diffs and verify's passing test run. | intent.md acceptance criteria, spec.md requirements, plan `## Decisions`, `git diff --numstat origin/main...HEAD`, `.claude/settings.json`, ADR-0072 and hook-runtime.md text at the head | I did not re-run the AC-1 to AC-5 cases myself, and took them from verify at `0406b616`. |
| 2. Were there issues or bottlenecks? | Yes, one review round of fixes. Round 1 recorded 4 Major, 2 Minor, and 2 Nit. Four fix commits followed (`36610bcb` PowerShell directory changes and the `Read` in its deny, `e4cdcd04` toolKinds and unwrap comments plus argv secrets cases, `a7f45f55` the git-gates matcher held to every shell `toolKinds` name, `0406b616` the gate reach claims and the PowerShell remedy). Round 2 was clean. Challenge ran two rounds, with round 1 blocking on a missing `behavior change:` line. | plan `## Challenge`, plan `## Review`, `git log 2d6630d2..0ab40b30` | The fix commits carry no body, so which finding was Major and which Minor is not recoverable from the plan. |
| 3. What improvements could we make? | Two action items below. | plan `## Decisions`, review round 2's known Minor | none |
| 4. Did we follow the code standards? | Yes. Each leak task wrote its failing cases first and recorded `proof fails on main: yes`, and the one change that removes test lines sits under T1's `behavior change:` line (two `hook-harnesses.test.ts` cases gain `dialect`). The numstat shows removed lines only in test files whose tasks carry that line (`hook-gate.test.ts` 3, `hook-harnesses.test.ts` 2, `hook-registrations.test.ts` 2, `doctor.test.ts` 3, `update.test.ts` 3). | plan tasks T1, T2, T4, `git diff --numstat origin/main...HEAD` | I did not diff each removed line against its task's stated change. |
| 5. Did we do anything wrong or could we have done better? | Partly. The first T5 docs pass claimed gate reach that the source did not support, and round 1 had the doc and the PowerShell deny corrected (`0406b616`, plus the reworded `docs/troubleshooting.md` row). The intent also said `MultiEdit` is not a current tool, and the spec's check of the installed Claude Code binary (2.1.332) found it still listed in the permission and display tables, which Hunter resolved with a follow-up PR. | commit subjects, plan Decisions on `MultiEdit` and on the round 1 scope, spec.md Unknowns | none |
| 6. Are the tests passing? | Locally yes. Verify at `0406b616` passed typecheck, test (3256 tests, 3255 pass, 0 fail, 1 skipped), lint, build, and spec, with no formatter configured, plus a T5 proof row. CI on `c887aff6`: `prism-check (ubuntu-latest)` passed, and `prism-check (windows-latest)` is `CI pending on c887aff6`. | plan `## Verification`, `/tmp/tmp.2NRYEBNxwK/verify-report.json`, `gh pr view 601` | The Windows leg had not finished. It matters here, because the PowerShell path handling rewrites backslashes and the write-gate tests are path-sensitive. |

## Fidelity gap

- **`readShellCall` changed shape beyond the unwrap the intent named.** It gained a `dialect` field and now reads any tool `toolKinds` lists as `shell`, so Cursor's `Shell` is readable. The spec flagged it and `prism-architect` ruled it a fit, so it rides as the plan's first Decision. Shipped as ruled.
- **AC-9's text and the shipped state differ by one hit.** The intent's AC-9 says its grep returns no hits. One hit remains, the older-PRISM fixture in `update.test.ts`, by the architect's second Decision. The approved intent was not edited, so a reader of the intent alone would read AC-9 as unmet. The Decision is the record.
- **Round 1 fixes touched two paths outside the spec's Affected systems.** `docs/troubleshooting.md` and `secrets-gate.test.ts` ride on a Decision and stay off the task file lists. This is the one way past the plan's file lists the plan names.
- **A claim "no gate allows a call it denies today" is slightly false in the good direction.** An argv `["bash","-lc","ls '.env*'"]` now passes the secrets gate, where the string form `bash -c "ls '.env*'"` still denies. I replayed both through `secrets-gate.mjs` at the head to confirm. The plan records it as a Decision, so it is known and not a defect.
- **No other divergence found.** The five agent veto points in the PR (the argv unwrap, PowerShell's no-proof gating, `NotebookEdit` in scope, the `git-gates.mjs` widening, and doctor gaining no matcher check) have no reply or veto on the PR, and the shipped code follows each default.

## Action Items

- After PRISM-593 merges, one follow-up PR off `main`: add `MultiEdit: "write"` to Claude's `toolKinds` and the hook.mjs matcher, handle the PowerShell `cd` parameter spellings review round 2 left as a Minor, and reword the `commit-gate.mjs` header sentence that still names Cursor as a host with no shell call to read — proposed owner: Clove → follow-up PR, no new ticket per `.prism/rules/followup-scope.md`
- Read CI on `c887aff6`, the Windows leg especially, before Hunter merges — observation only (the session's `watch-ci.mjs` owns it)

## Promotion cautions

none. No Decision was refuted by the execution record. The one claim I tested, that the unwrap lets a quoted glob through for argv, held.

## Lessons exits

none. Two entries are older than 90 days, "AC evidence commands are code" (2026-07-22) and "A control arm that receives an always-on instruction doing the same job is not a control" (2026-08-02). Both were cited inside the window, as the previous retro found: the first by `.prism/plans/prism-565/plan.md` (2026-11-27), the second by `.prism/rules/writing-voice.md` until its 2026-11-28 cut. This PR's plan also leaned on the first, since its T5 proof and AC-9 grep were dry-run against the tree. No verdict names a file that now holds a lesson's rule, and there are no duplicates to merge.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." `reconcile.mjs 601 --json` reported `clean: true` with no unlogged human comment, because the five inline comments on the PR are agent-marked veto points and the reviews carry no human text. No miss row was appended, so `.prism/metrics/review-misses.jsonl` still does not exist, and no resolve row was appended. No open class.

## Citations

### Plan evidence

- intent.md: acceptance criteria AC-1 to AC-9, the six open Decisions (each with a default, none vetoed), Regression surface
- spec.md: requirements 1 to 13, Unknowns (`notebook_path` verified, `MultiEdit` inconclusive), Pending architect verdicts
- plan.md: `## Challenge` rounds 1 and 2, `## Decisions` (nine entries, each now with a verdict), `## Verification` at `0406b616`, `## Review` rounds 1 and 2

### Execution record

- Commits `600d170c` to `0ab40b30` and `c887aff6`, from `git log` and `git diff --stat 0406b616 c887aff6`
- PR #601: head `c887aff6`, draft, `prism-check (ubuntu-latest)` passed and `prism-check (windows-latest)` in progress, five agent-marked inline comments, no human comment
- `git diff --numstat origin/main...HEAD` on the test files, `grep` of `tool_input.command` in `hook.mjs` and `git-gates.mjs`, `grep -rn 'Write|Edit|Bash"'` over the tree, and `secrets-gate.mjs` replays of the argv and string quoted-glob commands
