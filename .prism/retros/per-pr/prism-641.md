# Retro — PRISM-641

**Target:** .prism/plans/prism-641/plan.md
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; review: review round 1 at af6e38e4: 0 critical, 2 major, 4 minor, 2 nit; review: review round 2 at cecb0cac: 0 critical, 1 major, 3 minor, 1 nit; amended: T10
**Generated:** 2026-12-06
**Graded at:** 27516ff3d07beb313c4eb79ced2a716e198d6ba3

## Charter coverage

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes, with one planned route change and two stale figures. AC-1 to AC-5 and AC-7 are met by `run-record.md`: 7 of 7 steps pass against skill sha a3b1e7cc, and no commit touches the skill or `refactor-workflow.md` after that sha, so the record still describes the shipped skill. AC-6 is met: `review-ignore.test.ts` holds `.prism/refactor/reports/x.md` as ignored and `.prism/refactor/candidates/x.md` and `.prism/refactor/index.json` as reviewed. AC-8 is met: the skill's Close offers `prism-architect` and then `prism-intent` with the candidate's path, and `refactor-workflow.md` Status sets `promoted` once an intent cites it. AC-10 is met: verify passed at c2f98e19 and both CI legs passed at 27516ff3. All 22 Decisions held. | `intent.md` criteria read against the diff, `run-record.md`, `refactor-workflow.md`, the skill source, `review-ignore.test.ts`, `## Verification`, PR #669 checks | AC-9 (Ren in the roster, named-invocation list, closing-messages table, and personas doc) was graded from the T5, T7, and T8 proofs passing in CI and the PR body, and this run did not re-read those four files. The run record is self-attested, as Decision 22 says |
| Were there issues or bottlenecks | Yes. T10's first fixture run failed 4 of 7 steps (1, 2, 5, 6) because the doc showed the report range as a code span and Ren copied the backticks, so the recipe's literal `full at <S8>` grep missed. That cost a re-plan (T11), challenge rounds 3 and 4, and a second fixture run. Review found issues in both rounds. Round 2 was the cap, and its five findings were fixed in 4d718e47 and a3b1e7cc with the fixture rerun at c2f98e19, so no round read them and `merge-bar.mjs` fails | `## Challenge`, `## Review`, `## Decisions` (the plain-text range entry), PR body Notes, `merge-bar.mjs` output | The session reported that the write gate resolved required docs against its primary cwd, `epic-prism-650`, and not the task worktree, forcing double reads in every subagent. No committed record holds it, so it is a report and not a finding. In this run, `hook-runtime.md` (220 lines) exceeds the Read tool's 25,000-token cap and returned lines 1 to 146 twice, so lines 147 to 220 were not read, and the gate credited the doc anyway |
| What improvements could we make | Check a recipe's literal phrases against the doc's own examples before the fixture run, and keep a gate's credit paths testable from a task worktree. See Action Items and Lesson candidates | `## Decisions`, `## Challenge` round 3 and 4, commit 0aed942b | none |
| Did we follow the code standards | Yes by the review's verdicts and checks: no finding cites a standards miss, verify's lint, spec, and build rows pass, and CI passes on both legs. Round 2's major was a doc-accuracy miss (`refactor-workflow.md` said reports are never reviewed, true only while `reviewIgnore` is unset), and round 1 found a stale `CONTEXT.md` line (its severity is not in the record) | `## Review`, `## Verification`, PR body Notes, PR #669 checks | The five round 2 fixes had no reviewer read, only verify and the fixture rerun |
| Did we do anything wrong or could we have done better | Four things. (1) The doc's Report example put the sha in a code span, which the fixture caught and a read of the doc would have too. (2) The skill's test-file exclusion was narrower than `DEFAULT_TEST_GLOBS`, and its quoting rule had no case for a `'` inside a scanned literal, both found in round 2. (3) Five skill clauses restated rules the doc owns. (4) `CONTEXT.md` kept the old cadence-persona wording until round 1 found it | `## Review`, PR body Notes, commits 0aed942b, a3b1e7cc, 4d718e47, 19cfdd8a | The review reports' per-finding text is not in the record beyond the PR body's summary |
| Are the tests passing | Yes. Verify passed typecheck, test, lint, build, and spec at c2f98e19, and the only later commit changes `plan.md`. `prism-check` passed on ubuntu and windows at 27516ff3 | `## Verification`, PR #669 check rollup | none |

## Fidelity gap

Shipped what the plan said, apart from these divergences, none refuting a Decision:

- **A measured figure in T11's note went stale.** It says T6's entry holds Ren at exactly 144 loaded lines. The review's fix 628c1da2 moved the entry to `max: 142`, and `measureSkillLoad` now prints 142. Observation only: the plan's task prose is not graded.
- **A budget figure in a Decision is wrong.** The skill-routing Decision says 4,993 of 5,000 words. The measure on this head is 4,998, which does leave the 2 words of slack the Decision states. Observation only.
- **No architect verdict is recorded on the no-stack call.** The PR body says the diff is past the split threshold (87 files, about 2,200 lines, most of them generated host copies) and that one PR is recorded as a Decision. The Decision gives the reason, "no part has value alone", and holds no `prism-architect` verdict on the cut. Standing instruction is that Winston approves the cut and the Decision records his verdict. The reason given matches the one exception to splitting, so the call looks sound, but the verdict is missing from the record.

## Action Items

- Record `prism-architect`'s verdict on the one-PR, no-stack cut as a Decision before merge, so the PR body's veto list carries it — proposed owner: session, with `prism-architect` giving the verdict
- Diagnose why a subagent working in the task worktree was gated on the session's `epic-prism-650` copies of the routed docs and had to read each doc twice, and fix the credit path if the cause is the hash test for differing copies — proposed owner: `prism-debug` → ticket proposal via Nora (debugging; done when a subagent whose cwd is a task worktree clears the gate with one read per doc)

## Promotion cautions

none. No `## Decisions` entry was refuted by the record.

## Lesson candidates

- **A recipe check that matches a phrase constrains the doc's own example.** When a fixture recipe greps a literal the skill must emit, write that literal in the doc as plain text, because a model copies a code span's backticks. T10's first run failed 4 of 7 steps on this, and T11 reworded one sentence to fix it. How to apply: before the first fixture run, read the doc's examples against the recipe's literal checks.
- **A plan note that quotes a measured number goes stale when a review fix moves it.** T11's "exactly 144" is 142 on the head. How to apply: cite the test entry that holds the number, not the number.

## Lessons exits

none. The oldest entries are dated 2026-09-07, which is 90 days ago and not older than that, and no entry's rule moved into a file a verdict names.

## Review-miss classes

no open class (`reconcile.mjs --classes`: no open class has 3 or more rows).

## Citations

### Plan evidence

- `plan.md` `## Decisions` (22 entries), `## Challenge` (round 1 blocking 1, round 2 resolved 1, round 3 blocking 1, round 4 resolved 1), `## Verification` (head c2f98e19), `## Review` (rounds 1 and 2), T10's `amended` line
- `intent.md` `## Acceptance criteria` AC-1 to AC-10 and the `Unknown` on the Approach
- `spec.md` `## Fit review` round 1 (`proceed with changes`) and the Decision list

### Execution record

- Draft PR #669 at 27516ff3: no comments or reviews, `prism-check` passed on ubuntu and windows. The PR body's Notes record the review rounds and the three out-of-scope follow-ups (`docs/publishing-prism.md`, `docs/what-prism-writes.md`, `closing-messages.md:17`)
- Commits c811fdd7 (T6 first entry), 0aed942b (T11), cd31c5f4 (T10 pass), 628c1da2 (T6 fix to 142), 4d718e47 and a3b1e7cc (round 2 fixes), c2f98e19 (fixture rerun)
- `scripts/ai-skills/__fixtures__/refactor-scout/run-record.md` (7 of 7 pass at skill sha a3b1e7cc), `.prism/architect/_toolkit/refactor-workflow.md`, `.prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md`, `.ai-skills/skills/prism-refactor-scout/shared.md`
- `retro-trigger.mjs` exit 0 with five reasons; `reconcile.mjs --classes`; `merge-bar.mjs --head 27516ff3` exit 1 (last line not a bare `clean`, `Retro:` empty, three source commits after cecb0cac); `measureSkillLoad` 142; always-on words 4,998
