# Retro — prism-656

**Target:** `.prism/plans/prism-656/plan.md` (child A3 of `epic-prism-649`, PR #693)
**Grain:** per-pr
**Trigger:** challenge: round 3; review: review round 1 at 97008a40: 0 critical, 1 major, 1 minor, 1 nit
**Generated:** 2026-12-07
**Graded at:** e29433e9

## Charter coverage

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes. AC-1 to AC-12 are met at the head, and AC-13 waits on the Windows CI leg. The one addition past the spec is `.prism/architect/onboarding.md`, admitted as a scope change after review round 1. | `## Tasks`, `## Acceptance Criteria`, the branch diff (39 files), the criterion greps rerun at e29433e9, `## Verification` at 421d0faa | AC-1 to AC-6 are graded from verify's passing test run at head. Their "fails on base" half was not rerun here. AC-12's always-on word total was not measured here. |
| Were there issues or bottlenecks? | Yes. The plan took three challenge rounds and the spec three fit-review rounds, and review round 1 raised one Major. | `## Challenge`, spec.md `## Fit review`, `## Review` | none |
| What improvements could we make? | An architect doc that the change makes false should be blocking at challenge time, not left for review. See Fidelity gap. | `## Challenge` round 1, `## Decisions` (onboarding.md entry) | none |
| Did we follow the code standards? | Yes. Typecheck, lint, build, patterns, and spec checks pass, and review round 2 is `clean`. Three Minors from round 2 stay open in the PR body. | `## Verification`, `## Review`, the PR body's Notes | none |
| Did we do anything wrong or could we have done better? | Challenge rounds 1 to 3 each found one more test that asserts a config byte for byte or as a whole, one file at a time. Listing every such assert up front would have saved two rounds. | `## Challenge` rounds 1, 2, and 3 | none |
| Are the tests passing? | At 421d0faa, verify's test run passes. On the PR head, `prism-check (ubuntu-latest)` passes and `prism-check (windows-latest)` is still running: CI pending on e29433e9. | `## Verification`, `gh pr checks 693` | The Windows result is owned by the session's CI watcher. |

## Fidelity gap

Challenge round 1 flagged `.prism/architect/onboarding.md` as non-blocking: the doc said `init` writes `commands` only when `package.json` fills a slot, which the config fill makes false. Because the doc was outside the epic's Affected systems, the round marked it for a follow-up PR or a scope verdict, and the plan took neither path. Review round 1 then rated the same drift Major. The fix landed as `8f28f3e4` after a `prism-architect` scope verdict, recorded in the `## Decisions` onboarding.md entry. Challenge round 2 already treats a diverged architect-doc claim as Major for T7, so the rule exists, but round 1 deferred the claim because of where the file sits, not how wrong it was.

## Action Items

- Fix the three Minors left open after review round 2 (the "confirm or correct each slot" line in `verification-commands.md` and its seed copy, the plan-task exemption wording in `CHANGELOG.md`, and "no persona writes the registry" in `docs/pattern-ratchet.md` and `CHANGELOG.md`), plus the "cover" overstatement at `docs/adopt-prism.md:144`. — proposed owner: `prism-implement` → a follow-up PR off `main` after #693 merges, no new ticket, per `.prism/rules/followup-scope.md`
- Make a challenge finding blocking when the plan's change makes an architect-doc claim false, wherever the doc sits, so it lands as a task or a scope verdict before the build. — proposed owner: `prism-challenge` → ticket proposal via Nora

## Lessons exits

- Expired: "A `spawnSync` child killed on timeout can hold its cwd open on Windows past the call's return" (2026-09-07). It moved to `.prism/archived/lessons-archive.md`, because no plan, rule, ADR, or architect doc has named `EBUSY`, `maxRetries`, or `retryDelay` since 2026-09-08.
- Kept: "Under `shell: true`, a missing command is never `ENOENT`" (2026-09-07). `prism-516/plan.md` applies it in `isCommandNotFound`, in a commit dated 2026-11-18.
- Promoted and merged: none.

## Review-miss classes

`reconcile.mjs --classes`: "No open class has 3 or more rows." No open class. `reconcile.mjs 693 --json` reports clean, with no unlogged human comment, so no miss row was logged.

## Citations

### Plan evidence

- `## Challenge` round 1 (blocking 2), round 2 (blocking 1), round 3 (resolved 1). The plan-level non-blocking item in round 1 names `.prism/architect/onboarding.md`.
- `## Decisions`: the onboarding.md scope change (review round 1 Major, `proceed with changes`), the declined `PATTERNS_SLOT` nit, the `eject.test.ts` scope change, and the one-PR cut.
- spec.md `## Fit review`: round 1 and round 2 `proceed with changes`, round 3 `proceed`.
- `## Verification`: verdict done, head 421d0faa, every configured check passing, format not configured.
- `## Review`: round 1 at 97008a40 with 1 Major, round 2 at 39e10098 `clean`.

### Execution record

- Commits `origin/main..e29433e9`: T1 to T10 each have a commit, plus `8f28f3e4` (T3 fix, onboarding seeding rule) and `421d0faa` (T8 fix).
- PR #693: draft, open, no issue comments, no reviews, no inline comments.
- `gh pr checks 693`: ubuntu pass, windows pending.
- Rerun at e29433e9: all seven `docs/*.md` pages link `pattern-ratchet.md`, `four default keys` 0, `four keys` 0 in the canonical and seed `consumer-sync-flow.md`, the canonical `patterns` row 1, `pnpm prism:` 0 in the seed copy, the Iris clause 1 and its old wording 0, the changelog section under `## [Unreleased]` with the absolute page URL, and no `package.json` or lockfile in the diff.
