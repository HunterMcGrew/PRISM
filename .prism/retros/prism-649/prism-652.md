# Retro — PRISM-652

**Target:** `.prism/plans/prism-652/plan.md` and `spec.md` (child A2 of epic-prism-649)
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 2 at 3beb0075: 0 critical, 1 major, 1 minor, 0 nit
**Generated:** 2026-12-06
**Graded at:** `706a3260`, the head of PR #689. Verification ran at `9608c091`, and the one commit between them is a plan-only verification record.

## Charter coverage

Every source `.ai-skills/config.json#retroEvidence` declares was reached: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. PR #689 has no reviews, no issue comments, and no inline review comments, so the execution record holds no human reading. CI is finished on the PR head: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` both read SUCCESS at `706a3260`. No question is wholly unanswered.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes. All 15 acceptance criteria are met by the machine evidence the plan names. Each of AC-1 to AC-13 has a test in one of the five new test files whose title states the case (the CLI, ratchet, and count files declare 4, 22, and 15 tests, `commit-gate-tree-run-git.test.ts` 4, and `config-patterns-key.test.ts` 5), and Verification passed typecheck, test, lint, build, and spec at `9608c091`. AC-14's grep proofs hold: `five checks` appears in both `hook-runtime.md` copies and `four checks` in neither, and `RATCHET_BUDGET_MS` and `pure rename` both appear in `pattern-ratchet.md`. AC-15 holds: `git diff --name-only origin/main...HEAD` over `.prism/rules`, `package.json`, `pnpm-lock.yaml`, and the two registry files prints nothing, while the gate files are listed. The one Decision, ship as one PR, held: the branch is 21 non-plan files plus the plan folder, as the Decision said. | `## Acceptance Criteria`, `## Verification`, `spec.md`, `git diff --stat origin/main...HEAD`, the new test files' titles, the AC-14 and AC-15 commands run by this run, CI on `706a3260` | AC-14's human half, a source check of both docs, stays with the review. This run re-checked only the sentence the review's Major named (see the next row) and the doc's claim about skipping a side that covers no file, which matches `checks.mjs` (the budget comment at lines 680-683 and the `countFiles` call at line 715). It did not walk every claim. AC-1's order clause (ratchet after size, weakened-tests, and stops) is proven in the CLI test only against the config check, which is all the plan's own evidence line asked for. |
| Were there issues or bottlenecks? | Three. (1) The plan's challenge needed three rounds: round 1 raised 2 blocking, round 2 raised 3 blocking, and round 3 resolved. Rounds 1 and 2 raised the same defect class on T1 and T4, a `proof fails on main: yes` proof that exited 0 on the unchanged tree because the test runner skips a missing file when another operand exists, and round 2 added abbreviated SHAs in `git diff --raw` that would have made AC-12's "blob SHA appears in no stdin" pass on nothing. (2) The spec's fit review ran four rounds, and round 4 reads `proceed by person`. Round 3 found round 2's remedy for the budget incomplete, since the first even share falls under the 200 ms floor at 13 covered entries, which produced the `RATCHET_MIN_SHARE_MS` floor now in the code. (3) Review round 2 found 1 Major and 1 Minor, and the Major's fix landed as `9608c091` after the round, so no review read it. | `## Challenge`, `spec.md` `## Fit review`, `## Review`, `git log b69773df..HEAD` | Between the round 1 line (`clean` at `b69773df`) and round 2 (`3beb0075`) three `fix` commits landed (`7ed97d18`, `6a7b2d7e`, `18b2d850`). The plan records no finding that prompted them, and the review's findings are not stored in the plan, so what they fixed is read only from their subjects: the timeout line's wording, the loosening remedy checks, and which branch allows which detector-change commit. The Major and Minor below come from the dispatching session's brief and were not read from a posted comment, since the review posts nothing here. |
| What improvements could we make? | Two. The spec's per-entry-per-side counting and the 200 ms floor both came from challenge and fit review rounds, so a first draft that did the arithmetic once (shares over `2N` calls, and the floor against the first share) would have saved a round of each. And the doc sentence the review's Major named said each covered entry is counted with `countFiles` "twice", where the code skips a side that covers no file, so an added file makes one call per entry and not two. See Fidelity gap. | `spec.md` `## Fit review` rounds 2 and 3, `git diff 3beb0075..9608c091`, `checks.mjs` | none |
| Did we follow the code standards? | Yes. Verification passed typecheck, test, lint (`crossref-lint`), build, and spec at `9608c091`, with format `n/a: not configured`. Every post-review fix landed as a separate commit, never an amend. No `load: always` rule changed and no package was added. The one standards finding was the architect-doc class: a claim that diverged from the source, graded Major under `architect-doc-verification.md`, fixed at `9608c091`. | `## Verification`, `## Review`, `git log`, AC-15 command | none |
| Did we do anything wrong, or could we have done better? | The Major was the doc claim above, written from the spec's earlier wording after the spec's own Rejected bullet had refined it. The Minor is open: the manifest routes `scripts/ai-skills/hooks/**` to `hook-runtime.md` alone, and no route sends an edit to `commit-gate/checks.mjs` to `pattern-ratchet.md`, where the ratchet's commit-gate section now lives, so a future edit to the check will not announce the doc that describes it. The manifest routes only `scripts/ai-skills/hooks/patterns/**` and the two registry files to `pattern-ratchet.md`. | `git diff 3beb0075..9608c091`, `.prism/architect/manifest.json` lines 76 and 95-97, `## Review` | none |
| Are the tests passing? | Yes. `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` both passed at `706a3260`, and Verification's `test` row passed at `9608c091`. Tests that depend on a recording `git` shim carry `skip: process.platform === "win32"` by design, so the Windows leg does not run them. The final child's main-branch CI is approximated by its PR CI. | `gh pr view 689` check rollup, `## Verification`, `SKIP_SHIM` in the two count and ratchet test files | The skipped shim cases (AC-3, AC-11's slow-git case, AC-12) are proven on Linux only. |

## Fidelity gap

- **One divergence between a shipped claim and the code, found by review and fixed.** `pattern-ratchet.md` said each covered entry is counted "twice" with `countFiles`, but the code makes one call per entry per side and none for a side that covers no file. `9608c091` reworded it in all five copies to "once over the HEAD texts it covers and once over the would-be texts, skipping a side that covers no file". No review round read that commit. The sentence now matches `checks.mjs` and the spec's Budget section.
- **One Minor deferred, not fixed.** The missing manifest route from `commit-gate/checks.mjs` to `pattern-ratchet.md` is outside the plan's Affected systems, since the manifest is not listed, so it goes to a follow-up PR (see Action Items).
- **The plan otherwise matches the shipped code.** The single Decision (one PR, no stack) is not refuted: the branch carries 10 build-copy files of the two docs, as the Decision said, and T5's `commands.patterns` slot shipped inside it with its own test. The guidance A1's retro handed to this child was followed: the doc names the registry and baseline by basename, and the budget divides the time over the entries with a covered file. One A1 item stays open for A6 (#655): adding the two registry paths to `crossref-lint`'s lazy-target list, which this child left alone because `crossref-lint.ts` is outside its Affected systems.

## Action Items

- Add a manifest route from `scripts/ai-skills/hooks/commit-gate/**` to `_toolkit/pattern-ratchet.md` beside the existing `hook-runtime.md` route, so an edit to the ratchet check names the doc that describes it — proposed owner: session → follow-up PR off `main` for PRISM-652, no new ticket per `.prism/rules/followup-scope.md`. Check the manifest stub under `templates/install/` for the same route.
- The review bar will fail at the head, because `9608c091` changes architect-doc files outside the plan folder after the last recorded round and is not a `retro:` commit, so a person merges rather than the session — observation only.

## Promotion cautions

None. The single Decision is not refuted by the record.

## Lessons exits

none. No lesson's rule now lives in a file a verdict names, since the one verdict is "no promotion needed". The oldest dated lesson is 2026-09-07, which is exactly 90 days old on this run's date and so not older than 90 days. No two lessons duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class. PR #689 holds no human comment, so nothing was logged and no resolve row was appended.

## Citations

### Plan evidence

- `plan.md` `## Decisions` (one entry), `## Challenge` (rounds 1 to 3), `## Verification` (head `9608c091`), `## Review` (rounds 1 and 2), `## Acceptance Criteria` AC-1 to AC-15.
- `spec.md` Requirements 1 to 14, `## Options considered`, `## Design`, `## Fit review` rounds 1 to 4.

### Execution record

- `retro-trigger.mjs .prism/plans/prism-652`: exit 0, two reasons, `challenge: round 3` and `review: review round 2 at 3beb0075: 0 critical, 1 major, 1 minor, 0 nit`.
- `git log b69773df..HEAD` and `git diff --stat origin/main...HEAD`: 23 files, 2265 insertions and 42 deletions, including the plan folder; the fix commits `7ed97d18`, `6a7b2d7e`, `18b2d850`, and `9608c091`.
- PR #689: draft, no reviews, no issue comments, no inline comments. Check rollup at `706a3260`: ubuntu SUCCESS, windows SUCCESS.
- The AC-14 greps and the AC-15 diff, run from the worktree root. `.prism/architect/_toolkit/pattern-ratchet.md` read against `scripts/ai-skills/hooks/commit-gate/checks.mjs` for the budget and per-side counting claims, and `.prism/architect/manifest.json` for the routes.
- The review's Major and Minor as relayed by the dispatching session, since the plan stores only the count line.
