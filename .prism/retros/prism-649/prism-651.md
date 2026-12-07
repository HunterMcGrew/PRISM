# Retro — PRISM-651

**Target:** `.prism/plans/prism-651/plan.md` and `spec.md` (child A1 of epic-prism-649)
**Grain:** per-pr
**Trigger:** review: review round 1 at fb036abe: 0 critical, 1 major, 2 minor, 3 nit
**Generated:** 2026-12-06
**Graded at:** `c474eb08`, the head of PR #678. Verification ran at `3335a56a`, and the one commit between them is a plan-only review record.

## Charter coverage

Every source `.ai-skills/config.json#retroEvidence` declares was reached: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. The PR has no reviews, no issue comments, and no inline review comments, so the execution record holds no human reading. CI on the Windows leg reads `CI pending on c474eb08`, and the session's watcher owns it. No question is wholly unanswered, and one is answered for Linux only.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, with one addition. AC-1 to AC-9 and AC-11 are met: the four test files run 72 tests with 0 failures at `c474eb08`, `git diff --name-only origin/main...HEAD` lists no `.prism/rules/` file, no `package.json` or lockfile, and no `patterns.json` or baseline file, and the engine's first line carries `@prism-hook-runtime` with only `node:` and relative imports. AC-10's grep checks print 3, 3, and 2 on the base manifest, the live manifest, and the stub (thresholds 3, 3, and 2), and `hook-runtime.md` names `patterns/` and `pattern-ratchet.md` in both the canonical and seed copies. Every changed path sits inside the spec's Affected systems. The addition is in Fidelity gap. | `## Acceptance Criteria`, `spec.md`, `git diff --stat origin/main...HEAD`, local `tsx --test` on the four files, the AC-10 greps | AC-10's human half, a source check of `pattern-ratchet.md`, stays with a person. This run spot-checked the marker, the `120000` and `160000` modes, the 8,000-byte NUL window, the integer count check, and the `RangeError` budget guard against the doc, and found no divergence. It did not walk every claim. |
| Were there issues or bottlenecks? | Two. Review round 1 found 1 Major, 2 Minor, and 3 nit, which cost two fix commits (`T1 fix`, `T3 fix`) and a second round that read `clean`. Challenge rounds 1 and 2 raised 1 blocking and 13 non-blocking findings, and all were absorbed before approval. The Windows leg of CI had not finished when this run read it. | `## Challenge`, `## Review`, `git log`, `gh pr checks 678` | The review's findings are not stored in the plan, so the Major itself is unread. The `T1 fix` subject, "Read a binary exemplar as missing and refuse symlinked ratchet files", names what it fixed but does not say which finding was the Major. |
| What improvements could we make? | The budget test removes its temp repo with a bare `rmSync(dir, { recursive, force })`. It runs a catastrophic regex whose child process is killed with `SIGKILL`, and `.prism/lessons.md` records that a killed `spawnSync` child can hold its directory open on Windows, so the cleanup can fail with `EBUSY`. See Action Items. | `scripts/ai-skills/pattern-ratchet-budget.test.ts`, `scripts/ai-skills/hooks/patterns/ratchet.mjs`, `.prism/lessons.md` | Not observed. It is a reading of the code against a lesson, and the Windows leg decides it. |
| Did we follow the code standards? | Yes. Verify passed typecheck, test, lint, build, and spec at `3335a56a`, with format `n/a: not configured`. Review round 2 read `clean` at `85b66f41` and round 1's fixes landed as separate commits, never amends. No `load: always` rule changed. The PR body lists the two Minors and the nit that round 2 left open. | `## Verification`, `## Review`, `git log`, PR #678 body | none |
| Did we do anything wrong, or could we have done better? | The plan's first draft left four gaps that the challenge caught before any code: a T3 proof that passed on the pre-change tree, a zero budget that turns the timeout off, a glob dialect that skips `src/a.ts`, and a missing rule for a new entry that times out. Each became a Decision or a test. The review then found a path-safety gap the spec did not state (see Fidelity gap). | `## Challenge`, `## Decisions`, `git log` | none |
| Are the tests passing? | Yes on Linux, and unanswered on Windows. `prism-check (ubuntu-latest)` passed in 1m54s at `c474eb08`, and the four files pass locally. `prism-check (windows-latest)` is `CI pending on c474eb08`. | `gh pr checks 678`, local `tsx --test` | The Windows result. |

## Fidelity gap

- **Two behaviors shipped that no requirement, acceptance criterion, or Decision states.** Review round 1's fix made a binary exemplar read as missing (a file the counter skips can't be an example of the fix), and made every mode exit 2 when the registry or baseline is reached through a symlink, `.prism/` included. REQ-9 covers an untracked or symlinked exemplar and says the registry and baseline are never scanned, and nothing in it covers either behavior. Both are tested (`pattern-ratchet-scan.test.ts` grew by 81 lines), documented in `pattern-ratchet.md` § Files and § Exemplar, and listed in the PR body. Both follow the spec's path-safety intent, so this is an addition inside scope and not a refuted Decision. The `T1 fix` commit subject is the only plan-side record.
- **The plan otherwise matches the shipped code.** No `## Decisions` entry is refuted by the record. The six that set engine behavior (per-entry budget, NUL skip on given text, positive-integer budget, glob dialect, `--update` with a bad exemplar, `--update` with a new timed-out entry) are each stated in `pattern-ratchet.md`, and the source guards that this run read agree.

## Action Items

- Windows contingency: if `prism-check (windows-latest)` fails in `pattern-ratchet-budget.test.ts` with `EBUSY` on temp-dir removal, pass `maxRetries` and `retryDelay` to the `rmSync` cleanup, as the lesson on killed `spawnSync` children says. `pattern-ratchet-delivery.test.ts` already does — proposed owner: session CI watcher → PRISM-651, Tasks (a `T1 fix`). Observation only if the leg passes.
- Add `.prism/patterns.json` and `.prism/patterns-baseline.json` to `crossref-lint`'s lazy-target list when a doc names them in full — proposed owner: A2 (#652) or A6 (#655) → their Tasks. The Decision on `pattern-ratchet.md`'s basename wording already carries it, so it needs no ticket.

## Lessons exits

none. No lesson's rule now lives in a file a verdict names, since none concerns the pattern ratchet. The oldest dated lesson is 2026-09-07, which is exactly 90 days old on this run's date and so not older than 90 days. No two lessons duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class. The misses log does not exist in this checkout, and the PR holds no human comment to log.

## Citations

### Plan evidence

- `plan.md` `## Decisions`, `## Challenge` (rounds 1 and 2), `## Verification` (head `3335a56a`), `## Review` (rounds 1 and 2), `## Acceptance Criteria` AC-1 to AC-11.
- `spec.md` Requirements 1 to 15, `## Design`, `## Affected systems`, `## Fit review` rounds 1 and 2.

### Execution record

- `retro-trigger.mjs .prism/plans/prism-651`: exit 0, one reason, `review: review round 1 at fb036abe: 0 critical, 1 major, 2 minor, 3 nit`.
- `git log origin/main..HEAD` and `git diff --stat origin/main...HEAD`: 29 files, with the two `fix` commits `3f352956` and `3335a56a`.
- PR #678: draft, no reviews, no issue comments, no inline comments. `gh pr checks 678`: ubuntu pass, windows pending.
- Local `node_modules/.bin/tsx --test` on `pattern-ratchet-validate`, `-scan`, `-budget`, and `-delivery`: 72 pass, 0 fail.
- `.prism/architect/_toolkit/pattern-ratchet.md` read against `scripts/ai-skills/hooks/patterns/ratchet.mjs` for the claims listed under the first charter row.
