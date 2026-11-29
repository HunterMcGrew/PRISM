# Retro — PRISM-579

**Target:** `.prism/plans/prism-579/plan.md` and `spec.md`
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 1 at 1c7de885: 0 critical, 1 major, 1 minor, 3 nit
**Generated:** 2026-11-28
**Graded at:** `0505e9cd`, the head of draft PR #581, before merge, on `huntermcgrew/prism-579-release-refresh`.

## Charter coverage

This run reached every source `.ai-skills/config.json#retroEvidence` declares: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. No source reads `not configured for this team` or `unreachable this run`. CI on the head is still running, so the tests question is answered from verify and marked `CI pending on 0505e9cd`, which the session's watcher owns.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, AC-1 to AC-10 are met. This run re-ran the machine evidence at `0505e9cd`: the `1.0.0` extract prints 2 rename rows (AC-1), 11 matches on the AC-2 token list (at least 10 asked), and 0 relative links (AC-3). The AC-5 sweep over `docs` and `README.md` prints nothing. `docs/adopting-into-existing-repos.md` no longer holds "far larger than that" (AC-8). `closing-messages.md` routes a `size: small` intent to the session's build (AC-9). AC-10 rests on `## Release proof`: three consumers, each `prism doctor` exiting 0, and a 30,938-byte fresh `AGENTS.md`. | `plan.md` Acceptance Criteria, the tree at `0505e9cd`, `## Release proof`, `## Verification` | AC-10 was not re-run here; it is graded from the recorded proof. |
| Were there issues or bottlenecks? | Two. The plan challenge took 3 rounds, and review round 1 found 1 Major and 1 Minor, plus three false claims folded in as a scope change. | `## Challenge`, `## Review`, PR #581 body, `plan.md` `## Decisions` | none |
| What improvements could we make? | Re-check the unchanged half of every reworded table row, and sequence any claim that depends on a measurement after the task that measures it (see Action Items). | the T8 fix commit `1539445a`, the T1 fix commit `64be1ae3`, `## Release proof` | none |
| Did we follow the code standards? | Yes. Verify passed at `6f73329f` against base `c8b843dd`: typecheck, lint, test, build, spec, and every task proof, with format `n/a: not configured`. Review round 2 at `846e552d` was a bare `clean`. `merge-bar.mjs --head 0505e9cd` exits 0, since only `plan:` commits follow the reviewed sha. | `## Verification`, `## Review`, `merge-bar.mjs` | The plan holds one line per round, so round 1's findings were read from the #581 body and the fix commits. |
| Did we do anything wrong, or could we have done better? | Two things. T8 narrowed Mira's routing row to `size: standard`, dropping epic intents, and its proof checked only for the new `size: small` text. T1's changelog named two leftover `.bak` guides while the release proof, which ran after T1, recorded four. | review round 1, `1539445a`, `64be1ae3`, `## Release proof`, plan Decision "Fold in three false claims" | none |
| Are the tests passing? | Verify ran the full suite at `6f73329f` with 3,162 passing and 0 failing, per the #581 body. CI pending on `0505e9cd`: both `prism-check` legs were in progress when this ran. | `## Verification`, `gh pr view 581 --json statusCheckRollup` | CI not yet settled on the head. |

## Fidelity gap

- **Every requirement shipped, and scope moved only through recorded Decisions.** The plan's three Decisions (one PR, the line-88 fold-in, and the three review-surfaced claims) are each listed in the PR body as scope changes. The spec has no `## Decisions` section.
- **Challenge rounds 1 and 2 blocked on proof coverage, not on design.** Round 1 found AC-2 with no task proof and AC-5's sweep run by no task. Round 2 found `docs/what-prism-writes.md` line 96 failing T11's sweep, on a file T11 could not edit. Each fix moved a token into the owning task's proof. A repo-wide sweep in one task is only as strong as the proofs of the tasks that own the swept files.
- **The review Major was a regression the task's proof could not see.** T8 rewrote Mira's row in `closing-messages.md` to add the small route, and the rewrite read "for a `size: standard` intent", dropping epic intents. T8's proof grepped for `size: small`, which the regression still printed. Round 1 caught it, and `1539445a` restored `size: epic`. This is the class `.prism/lessons.md` § A reworded architect-doc sentence that fixes one half can narrow the other records from PRISM-522, now seen a second time.
- **One measured fact was written before it was measured.** T1 committed the changelog at `f760f248`, and T10 packed that same commit for the release proof, which found four `.bak` guides where the changelog said two. The plan sequenced T11 after T10, because the adopting page's size sentence needed the measurement, but it gave T1's upgrade-output line no such order. Review round 1 caught the mismatch, and `64be1ae3` corrected it.
- **The Decision "One PR, not a stack" held up.** Its reason was that the release notes and docs are checked together, and the review graded them in one pass with no finding that crossed the two halves. No review finding or CI result contradicts it.
- **Observation, no action item: the PR-body open items stand.** The changelog date may need changing at publish, `CONTEXT.md` and a `codex-project-doc.ts` header comment still carry stale mentions, and the `github.owner` row names Sage and Reese. Each is listed in the #581 body for the person.

## Action Items

- **Re-check the unchanged half of a reworded routing or table row.** When a task rewrites a row to add a case, its proof also checks that the cases the row already named are still there. Done when the epic prism-499 retro either promotes the PRISM-522 lesson into `prism-plan`'s proof guidance or `prism-review`'s pass files, or rejects it with a reason. Traces to review round 1's Major and the T8 fix `1539445a`, and to the lesson's second occurrence. — proposed owner: the epic prism-499 retro, which weighs lesson promotions → ticket proposal via Nora
- **Order a claim that depends on a measurement after the task that measures it.** The plan stage gives any task whose text states measured output a `depends on` the measuring task. Done when `prism-plan` says so in its task guidance, or the epic retro rejects it with a reason. Traces to T1's `.bak` count and `64be1ae3`. — proposed owner: the epic prism-499 retro, beside the PRISM-565, PRISM-572, and PRISM-575 proof items → ticket proposal via Nora

## Lessons exits

The 90-day window opens 2026-08-30.

**Promoted (0).** No verdict this run names a promotion target, so no lesson's rule moved into a named file.

**Expired (0).** Three entries are dated before 2026-08-30, and each is still cited. "Epic plans are preserved, not deleted" is cited by ADR-0047's Context and its references list. "AC evidence commands are code" is cited by `.prism/plans/opus5-port.md`, `.prism/plans/prism-565/plan.md`, and `.prism/plans/reviewer-scope-bookkeeping.md`. "A control arm that receives an always-on instruction" is cited by `.prism/rules/writing-voice.md` and `.prism/plans/writing-voice-port.md`.

**Merged (0).** No two entries record the same rule.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." So there is no open class, no proposal, and no resolve row to append. PR #581 has no human comment, review, or inline thread, and `.prism/metrics/review-misses.jsonl` does not exist in this tree.

## Citations

### Plan evidence

- `plan.md` `## Decisions`: 3 entries, verdicts this run (3 `no promotion needed`). No Decision was refuted, so there are no promotion cautions.
- `plan.md` `## Challenge`: round 1 `blocking 2`, round 2 `blocking 1`, round 3 `resolved 1` with four non-blocking proof notes. `## Review`: round 1 at `1c7de885` with 1 Major, 1 Minor, 3 nits; round 2 at `846e552d` `clean`. `## Verification`: verdict `done` at `6f73329f`.
- `spec.md` Requirements 1 to 23 and its Design paragraphs on source of truth, the sweep, and the release proof.

### Execution record

- PR #581: draft, open, head `0505e9cd`, both `prism-check` legs in progress, with no comments, reviews, or inline threads. The body lists the round 1 findings, the scope changes, and the open items.
- `git log origin/main..HEAD`: `plan:` commits for the spec, three challenge rounds, and the auto-approval; `T1` to `T11`; six fix commits after review round 1 (`T1`, `T2`, `T3`, `T4`, `T6`, `T8`); and `plan:` commits for the fold-in Decision, both review records, and both verify records.
- Local runs: `retro-trigger.mjs` exit 0 with the two reasons above, `merge-bar.mjs --head 0505e9cd` exit 0, `reconcile.mjs --classes` with no open class, and the AC-1, AC-2, AC-3, AC-5, AC-8, and AC-9 greps at `0505e9cd`.
