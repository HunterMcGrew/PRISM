# Retro — prism-598

**Target:** .prism/plans/prism-598/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4
**Generated:** 2026-11-29
**Graded at:** 9456485d

## Charter coverage

Verify ran at `0685bfd3` and review round 2 came back clean at `080fe098`. The PR head `9456485d` carries only `plan:` commits after the last source change (`0409c4b8`, `080fe098`), so the verified source is the head's source. CI on the PR head is `CI pending on 9456485d`: both `prism-check` jobs (ubuntu-latest, windows-latest) were still running when this was read.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| 1. Did we do what we said? | Yes, against the revised intent. The state moved to the git common dir with root-and-hash credit, the fallback and shared `PostCompact` reset shipped, and `hook-runtime.md` and its install twin describe them. AC-7 holds: `hook.mjs` hunks fall at the import block and inside `runPostCompactArm` and its JSDoc, and `git-gates.mjs` has no diff. AC-9 holds: no removed `it(` or `test(` line across the four test files. AC-8's grep returns no hit outside the allowed paths. AC-6 was withdrawn mid-plan. AC-1 to AC-5 and AC-10 have a named case each in the diff (12 new cases in `hook-gate-read-credit.test.ts` and `architect-route.test.ts`). | plan `## Decisions`, `intent.md` Acceptance criteria, `git diff` against the merge base, commit bodies of `8c03412a` and `0409c4b8`, `## Verification` | The retro read the new cases by name and did not re-read their bodies or re-run them. The pass on AC-1 to AC-5 and AC-10 rests on `## Verification` (test: pass) and the two clean review rounds. |
| 2. Were there issues or bottlenecks? | Yes. The plan stage took four challenge rounds, two of them blocking, because the approved intent was wrong in two ways: three section-sign citations that made `pnpm run prism:plan-citations` fail for good, and an AC-6 that claimed new installs could stop receiving the `.gitignore` lines when the `<root>/.prism/` fallback still writes those files. Both needed a `prism-architect` verdict and a fresh approval from Hunter before T4 could start. Review round 1 also found that the `PostCompact` reset cleared only the directory its own process resolved, fixed in `0409c4b8`. | plan `## Challenge` rounds 2 to 4, Decisions on AC-6 and the intent's citations, `0409c4b8` | none |
| 3. What improvements could we make? | Two action items below. | plan `## Challenge`, `.prism/lessons.md` | none |
| 4. Did we follow the code standards? | Yes on the evidence read. Verify passed typecheck, lint, test, build, and spec, with no formatter configured. The new tests carry deny controls, T2 recorded `proof fails on main: yes`, and the two review rounds recorded `clean`. The one process miss was the intent reaching approval with citations the repo's own check rejects. | `## Verification`, `## Review`, plan T2 and T3 fields | The review passes' own notes are not in the record, since each round leaves one line, so which passes ran is not visible here. |
| 5. Did we do anything wrong or could we have done better? | Partly. The intent was approved before `prism:plan-citations` ran on it, which cost the re-approval and two blocking rounds (see Fidelity gap). Decision 3 (spawn cost) set a default that a material rise goes to `prism-architect`; the T2 commit body records a 4 to 5 ms rise on a 19 ms hook call (roughly a fifth to a quarter), and nothing in the record says whether anyone judged that material. | plan Decisions, `8c03412a` commit body | The materiality call on the spawn cost is not in any source. |
| 6. Are the tests passing? | Locally yes: `## Verification` reports test pass at `0685bfd3`, and no source changed after it. CI on the PR is `CI pending on 9456485d`. | `## Verification`, `gh pr view 604` status check rollup | CI result on the head is unread, so this answer is local only. |

## Fidelity gap

Shipped as the revised intent said, with three divergences between said and shipped, each recorded in the plan:

- **The approved intent was wrong before the build.** Its AC-6 and sixth outcome bullet promised the `.gitignore` lines could go, and three section-sign citations made `pnpm prism:check` unpassable. The plan stage's challenge rounds 2 and 3 caught both, `prism-architect` ruled, and Hunter re-approved the reworded `intent.md` on 2026-11-29. The build never ran on the wrong intent, so the cost was rounds and an approval, not rework.
- **Three gaps ship open and are listed for the PR body.** Whether a Landlock- or Seatbelt-style sandbox can report `.git` writable and still refuse the write is unprobed (Decision 4). A `PostCompact` reset whose own `git` lookup fails leaves the common-dir credit until the 24-hour sweep (Decision 10). The benefit to subagents is unmeasured, and credit stays per scope, so a subagent in its own worktree gains nothing from this change (Decision 7); the retro's three sources hold no measurement of it.
- **The spawn-cost call has no recorded verdict.** The number is recorded (a median over 41 runs per arm), the judgment on whether it is material is not.

## Action Items

- Run `pnpm run prism:plan-citations` on `intent.md` before asking for `approve`, so a citation the repo rejects never reaches an approved file — proposed owner: `prism-intent` → ticket proposal via Nora
- Probe a sandboxed host (Codex workspace-write, or a Seatbelt or Landlock profile) for a `.git` that reports writable and refuses the write, and switch to the `mkdir` and `rmdir` probe if it does — observation only until a live session shows credit never sticking

## Lessons exits

none — no entry was promoted by this plan's verdicts, none was older than 90 days without a reference (the two entries dated 2026-07-22 and 2026-08-02 are cited by plans and architect docs since 2026-08-31), and no two entries duplicate each other.

Two existing entries were extended and none added, per the file's own "update before adding" rule: "Check plan citations after writing plan text, before landing it" now covers an intent before its approval, and "The approve guard and the write gate read a Bash command's whole text, heredoc bodies and grep patterns included" now records that the write gate also read identifiers in a heredoc body as routed paths.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed `No open class has 3 or more rows.` No open class, so no fix proposed and no resolve row appended.

## Citations

### Plan evidence
- `plan.md` `## Challenge` rounds 1 to 4, `## Decisions` (11 entries), `## Verification`, `## Review`
- `intent.md` Acceptance criteria AC-1 to AC-10 (AC-6 withdrawn) and its Decisions
- `spec.md` requirements 6, 9, 10, 12, 13

### Execution record
- Commits `8c03412a` (T2), `87daaf85` (T3), `fa4b8f6c` (T4), `0409c4b8` (T2 fix), `080fe098` (T4 fix), `ee142d96` (reword intent citations and withdraw AC-6)
- `git diff` from the merge base to `9456485d`: 15 files, of which 12 are outside the plan folder
- `gh pr view 604`: draft, open, no reviews or comments, `prism-check` on ubuntu-latest and windows-latest in progress
- `node scripts/ai-skills/hooks/plan/retro-trigger.mjs .prism/plans/prism-598/`: exit 0, reasons `challenge: round 3` and `challenge: round 4`
