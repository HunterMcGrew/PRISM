# Retro — PRISM-671

**Target:** .prism/plans/prism-671/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at 7ee7bc9c: 0 critical, 2 major, 1 minor, 0 nit; review: review round 2 at a1aac457: 0 critical, 1 major, 0 minor, 0 nit
**Generated:** 2026-12-06
**Graded at:** 90e8e6f9866ff14b89d3c7a3c7982911c70e964f

## Charter coverage

CI is configured for this team (GitHub Actions) and was reachable this run. Every check on the PR head had finished, so no check reads `CI pending`.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Mostly. AC-1, AC-2, AC-3, AC-5, and AC-6 are met. AC-4 is unmet as written, and one Decision proposes the evidence change for Hunter. The rule shipped narrower than the intent's "after a literal `cd`" wording, a scope change Winston ruled a fit. | `intent.md` AC-1 to AC-6, `plan.md` `## Decisions`, diff against `origin/main`, PR body | I read the new test cases and the doc diff, not `hook.mjs` line by line. I did not re-run the failing-before-fix check the plan credits to `prism-debug`. |
| Were there issues or bottlenecks? | Yes. Round 1 found 2 Majors and a Minor, fixed in `ed6e42e7`. Round 2 found one Major (F4, an under-deny) after the last allowed round, so it stayed open. | `## Review` record lines, PR #679 inline comment on `hook.mjs:2115`, PR body Notes | The record lines hold counts only, so I cannot quote round 1's findings. The subject of `ed6e42e7` suggests redirect-first targets and later directory changes, and that is an inference. |
| What improvements could we make? | Close F4 with more guards. Have the review read an architect-doc gap claim against every shape the gate can reach, since the doc's own "list is not complete" sentence was added after the round that found the shapes. | PR comment, `d7c85519` | none |
| Did we follow the code standards? | Partly answered. Both review rounds ran against `REVIEW.md`, no standards finding is recorded in the record lines, and lint passes. | `## Review`, `## Verification` lint row | Round 1's finding text is not in any source I can read, so I cannot say whether its Minor was a standards finding. |
| Did we do anything wrong or could we have done better? | One process slip: `d7c85519` changed the four architect-doc copies and the install template after round 2's reviewed sha `a1aac457`, so no round read it. It only names F4's gap, and the merge bar fails on this PR for the open Major regardless. The ticket stayed small, and `size.mjs origin/main` prints `small`. | `git log`, `git show --stat d7c85519`, `size.mjs` | none |
| Are the tests passing? | Yes. Verification at `d7c85519` passes typecheck, test, lint, build, and spec, and `format` is not configured. `prism-check` is green on ubuntu and windows at PR head `90e8e6f9`, which differs from `d7c85519` by one plan-only commit. | `## Verification`, `gh pr view 679` check rollup, `git diff --stat d7c85519 90e8e6f9` | I read the rollup and did not open run 47737038242's logs. |

## Fidelity gap

- **AC-1 met.** The first new case in `hook-gate.test.ts` runs three `cd <B> &&` commands from checkout A and asserts the deny includes B's architect prefix and excludes A's.
- **AC-2 met.** The same case credits only B's doc with an absolute `cat`, and every command then passes.
- **AC-3 met.** The third new case runs each command shape that can write without the `cd`, among them `;`, `||`, newline, `&`, a subshell, an unbalanced quote, and later `cd`, `pushd`, `popd`, `.`, `source`. Each one still names A's copy.
- **AC-4 unmet as written, proposal pending.** The criterion says `hook-gate-read-credit.test.ts` passes unchanged, and the diff edits two tests in it, 7 insertions and 14 deletions. The PRISM-585 control that asserted the removed `cwd` twin now asserts a pass, and its sibling's remedy loop takes one read. Every other case in the file is untouched. The Decision "Proposed AC adjustment" waits for Hunter's yes or no, and this retro does not decide it.
- **AC-5 met on the record.** The Write gate section changed in all four host copies and the install template. I did not walk each claim against the source myself. The architect-doc claim check ran in review, and its late find is the F4 sentence.
- **AC-6 met on the record.** The verify rows and CI above pass, and I did not run `pnpm prism:check` here.
- **The intent's Unknown resolved in the small direction.** `walkCommand`'s segments gained no state. `resolveLeadingCdBase` reads the top-level operators from `tokenize` instead.
- **The intent named F4's family as its first regression risk.** It said dropping the `cwd` reading "could let a write through unread". The cases the author enumerated all pass, and F4 is a shape outside that list.

## Action Items

- Close F4 with guards for a program's directory flag, an expanded command word, a `trap`, and an interpreter `chdir`, if Hunter picks the follow-up path — proposed owner: Clove → ticket proposal via Nora
- A doc-only commit landed after the last reviewed sha with no round to read it — observation only

## Promotion cautions

One call is left to Hunter, and it is a question, not a ruling.

- Decision "Only a leading `cd <dir> &&` drops the `cwd` reading" says: "Under those conditions nothing runs without the `cd`."
- Review round 2 F4 says: "a later step can return to the session checkout without a shell `cd` the walk reads, and the write then goes through with A's docs unread."
- The Decision's stated reason is that the `cd` must run first, and F4 does not deny that. F4 shows the `cd` is not enough to prove the write lands in `<dir>`. The record does not say whether Hunter reads F4 as refuting the Decision or as a gap inside it.
- Either way, the promoted doc text already carries the correction ("The list is not complete..."), so the Decision is promoted as corrected and not unchanged.

## Lessons exits

none. The oldest entries are dated 2026-09-07, which is 90 days ago and not older than 90. No entry's rule now lives in `hook-runtime.md`, and no two entries duplicate each other.

## Review-miss classes

`reconcile.mjs --classes` printed `No open class has 3 or more rows.` No class to fix and no resolve row appended.

## Citations

### Plan evidence

- `.prism/plans/prism-671/intent.md`: Outcome, Approach, Regression surface, AC-1 to AC-6
- `.prism/plans/prism-671/plan.md`: `## Decisions` (four entries), `## Verification`, `## Review`

### Execution record

- Commits `b8b90c9a`, `ed6e42e7`, and `d7c85519` against `origin/main`: `hook.mjs`, `hook-gate.test.ts`, `hook-gate-read-credit.test.ts`, the four architect-doc copies, the install template
- `retro-trigger.mjs` output: both review lines above, exit 0
- PR #679 (draft): body, the inline comment on `scripts/ai-skills/hooks/hook.mjs`, check rollup at head `90e8e6f9`
- `size.mjs origin/main`: `small`
- Seen during this close step: the write gate named the main checkout's copies of `hook-runtime.md` and `skills-ecosystem.md` first and the worktree's copies on the next try, and the two skills-ecosystem copies differ. That is the double read this ticket removes. I did not check which hook copy answered.
