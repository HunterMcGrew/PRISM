# Retro — prism-633

**Target:** `.prism/plans/prism-633/plan.md`
**Grain:** per-pr
**Trigger:** challenge: round 3; challenge: round 4; challenge: round 5; challenge: round 6; challenge: round 7; review: review round 1 at 7ca7ee53: 0 critical, 4 major, 7 minor, 4 nit; review: review round 2 at 5378965f: 0 critical, 1 major, 7 minor, 3 nit; amended: T6; amended: T14
**Generated:** 2026-12-06
**Graded at:** 8be7f93f

## Charter coverage

Sources: git and the worktree (reachable), `gh` (reachable, signed in), CI (`ci.present`, github-actions). Both `prism-check` legs of PR #646 were still running when read, so item 6 rests on the verify stage's local run.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Mostly. Every task shipped, and the PR body lists each Decision-level scope change for Hunter's veto. One Decision no longer matches the shipped code (the lockfile Decision, below). | `## Decisions`, `## Tasks`, intent AC list, the diff against `origin/main` (49 commits, 70 files) | AC-1, AC-2, AC-3, AC-5, AC-6, AC-12 graded from the titles of the tests that cover them (init, adopt, and update tests), not re-run here. AC-9 read from `.ai-skills/config.json`. AC-11 grep over `.prism/rules` and `.prism/architect` has no hit. AC-10 (onboarding skill), the `docs/` half of AC-11, and AC-4 were not re-read, because route gates held those paths. They rest on `## Verification` and each task's proof. |
| Were there issues or bottlenecks? | Yes. Seven challenge rounds (rounds 1 and 2 are the standard pair), two review rounds (4 major then 1 major), two amended tasks, and a stall of T4 and T5 behind T6. | `## Challenge`, `## Review`, T6 and T14 `amended:` lines, Decisions on the import edge and on PRISM-630 part 2 | None. |
| What improvements could we make? | Seven proofs passed on `main` before their change (round 1 hit T2 to T6 and T11, round 6 hit T14). A post-build smoke run found the lockfile problem that no earlier stage named. See the action items. | `## Challenge` rounds 1, 6, 7; `## Verification` smoke notes | None. |
| Did we follow the code standards? | Yes by the review record. Round 1 and round 2 raised no standards Major. Open at the head, per the PR body: a misspelled-key fill, a symlinked config, an untested adopt dry run, and two nits. | `## Review`, PR #646 body (Review and Follow-ups sections), 3 inline veto comments | The round findings' text is in the session, not the plan, so the open minors are read from the PR body. |
| Did we do anything wrong or could we have done better? | Two things. The lockfile Decision says the Biome half was dropped and the code and `git-hooks.md` keep it, on a Biome claim nobody could confirm. Subagent `pnpm` runs broke the install twice (below). | Decisions, `detect-git-hooks.ts` line 106, `git-hooks.md`, `## Verification` smoke notes, session report | The `node_modules` repair is the session's report to Iris and is not in the plan record. |
| Are the tests passing? | Locally yes. Verify recorded typecheck, lint, test, build, and spec as pass at `93066fce`, and the head `8be7f93f` differs only by a `plan:` commit. CI pending on `8be7f93f`: `prism-check (ubuntu-latest)` and `prism-check (windows-latest)` both `IN_PROGRESS`. | `## Verification`, `gh pr view 646` check rollup | The Windows leg is the one that has caught path failures before (lessons: Linux-only verification). It had not settled. |

0 of 6 unanswered, 2 partly answered (items 1 and 6).

## Fidelity gap

**Lockfile Decision against shipped code (plan stage, review stage).** The Decision "Detected formatter entries also exclude package-manager lockfiles" says challenge round 5 "dropped that half as a no-op" for Biome, and T13 says "The Biome and lint entries stay as they are". Commit `a747e527` ("T2 fix: Run detected tools as binaries and exclude lockfiles from Biome") then put `LOCKFILE_EXCLUDES` back on the Biome entry (`scripts/ai-skills/lib/detect-git-hooks.ts` line 106), and `git-hooks.md` says "Biome's entry needs them too, because Biome's docs say a stdin path bypasses its ignore checks". The PR body lists that claim under Unverified, because the round 2 reviewer could not confirm it, and round 5 of the challenge cited Biome's configure guide for the opposite reading (it never reports on those lockfiles). The excludes are harmless, so this is a documentation fidelity gap and not a behavior bug. A doc sentence that attributes a behavior to Biome's docs, with no source read behind it, is a claim `architect-doc-verification.md` treats as unverified.

Everything else shipped as planned. The nine scope changes the PR body lists each match a `## Decisions` entry, and T12, T13, and T14 entered through `prism-architect` rulings recorded there.

## Action Items

- Settle the Biome lockfile claim: read Biome's docs for its stdin path handling and either keep the sentence with the source named, or drop the Biome excludes and the clause (plus the Decision's stale text) — proposed owner: the session, folded into PRISM-633 as a `T13 fix:` before merge, per `.prism/rules/followup-scope.md` (same files, same thread)
- A brief cannot hold a package manager off a subagent: the smoke run's `pnpm` fetched packages despite a no-download brief, and a review subagent's `pnpm run` corrupted `node_modules` in the main and worktree checkouts. This is the second incident under the 2026-12-01 lesson, which names only the symlink case, so a hook that denies a package-manager command from a dispatched stage is cheaper than a third reminder — proposed owner: ticket proposal via Nora (a scope-fit gate check would need the evidence: the `## Verification` smoke note and the 2026-12-01 lesson)

## Promotion cautions

- **The lockfile Decision** is promoted as corrected, not as written: its text says Biome is excluded from the change, the shipped sentence in `git-hooks.md` includes Biome. The causal link between review round 1's re-add and a Biome stdin behavior is not stated in the record. Quoting both entries: the Decision, "The ruling also named the Biome entry, but Biome's own docs list these lockfiles as files it never reports on and its globs never match the YAML one, so challenge round 5's finding dropped that half as a no-op"; `git-hooks.md`, "Biome's entry needs them too, because Biome's docs say a stdin path bypasses its ignore checks." Both cite Biome's docs and neither names a page, so only a read of the docs settles it (first action item).
- **The "clone with no install" claim** in the AC-7 and AC-8 Decision ("`pnpm exec prettier` exits 1 and fails the commit, per `git-hooks.md`") held offline on pnpm 9 and 12 but not online on pnpm 12, where `pnpm exec` installed the dependencies inside the commit and it passed. Offline, the failure message listed the file as not formatted instead of naming the missing tool. I did not find the online pnpm 12 case in `git-hooks.md`; this is an adjacent behavior and does not contradict the Decision's rationale, so it is logged here and not as a refutation.

## Lessons exits

none. No `.prism/lessons.md` entry is older than 90 days today (the oldest, 2026-09-07, is exactly 90), no entry's rule now lives in a file this plan's verdicts name, and the two entries in the same family (a reworded sentence narrowing the other half, and a narrowed allowance leaving the deny's remedy) are distinct patterns, so none merged.

## Review-miss classes

no open class (`reconcile.mjs --classes`: "No open class has 3 or more rows.").

## Citations

### Plan evidence

- `plan.md` `## Challenge`: round 1 (blocking 7), round 2 (blocking 1), rounds 3 to 7, with round 6 blocking 1 on T14's proof.
- `plan.md` `## Decisions`: the lockfile, push-gate skip, excludes, runner-form, and eject Decisions.
- `plan.md` `## Verification`: verdict `done` at `93066fce`, and the smoke notes for AC-7 and AC-8.
- `plan.md` T6 and T14 `amended:` and `behavior change:` lines; `intent.md` acceptance criteria AC-1 to AC-12.

### Execution record

- PR #646 (draft), head `8be7f93f`, check rollup: both `prism-check` legs `IN_PROGRESS` when read.
- PR #646 body: Notes (nine scope changes), Review, Unverified, Follow-ups; three inline comments marked `<!-- prism-agent -->`, no human review text.
- `scripts/ai-skills/lib/detect-git-hooks.ts` line 106; commit `a747e527`; `.prism/architect/_toolkit/git-hooks.md` (Excludes, Who writes the block, Relationship to the agent gates) and `consumer-sync-flow.md` (The config fill).
- `.ai-skills/config.json` `gitHooks.prePush` (`globs: ["**/*"]`); `reconcile.mjs --classes`.
