---
title: Merge bar refuses a folder plan with an empty Retro line
ticket: PRISM-580
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-28
approved_via: chat
size: small
---

## Problem

`scripts/ai-skills/hooks/review/merge-bar.mjs` never reads a folder plan's `Retro:` line, so a PR can pass the merge bar and squash-merge before the retro's close step runs. PRISM-575's PR #577 merged with an empty `Retro:` line, and its close had to ship as a follow-up PR (#578). `pnpm prism:retro-line` (`scripts/ai-skills/plan-retro-line.ts`) can't catch it, because it only checks a plan that already has a `> Closed:` line, and the close step writes that line in the same commit as `Retro:`. `.prism/architect/_toolkit/review-runtime.md` (The retro-line check) names the gap: "`merge-bar.mjs` reads no `Retro:` line." Source: action item 1 of `.prism/retros/prism-499/prism-575.md`.

## Proposed outcome

- When a review line exists and the last `Retro:` line under `## PR Readiness` is empty or absent, `merge-bar.mjs` prints one reason naming the `Retro:` line and exits 1. The reason sits beside any other failing reasons, one per line, as today.
- The check is non-empty only. It does not port `plan-retro-line.ts`'s single-token file check, because the hook runtime ships no TypeScript and cannot import it, and a non-empty line is enough to show the close step ran.
- The check is skipped when the last review line carries `(part k of m)` with k < m. The retro runs only on a stack's last part, so checking an earlier part would block every stack merge.
- A plan with no review line still prints only the "no review record line" reason, as today.
- Because `retro:` commits after the reviewed sha are already exempt, the retro can run and fill the line before the merge with no new review round.
- `.prism/architect/_toolkit/review-runtime.md` (the merge-bar section's tests list, its part-marker paragraph, and the retro-line check's "What it can't see" paragraph) and `.prism/rules/git-conventions.md` (Who merges) describe the new condition. `docs/parameterization.md` and `docs/what-prism-writes.md`, which restate the bar, are swept too.

## Approach

Chosen: Read the section through `sectionBody` in `plan/frontmatter.mjs`, the reader `lines.mjs` already uses, so HTML comments are stripped and the template's placeholder comment never reads as content. Take the last `Retro:` line's text after the colon, trimmed, and fail on empty or absent unless the last review line marks a non-last part.
Rejected: Porting `plan-retro-line.ts`'s path check into the runtime. It lost because the runtime can't import TypeScript, so a port would be a second copy of the rule to keep in step, and the merge-time question is only whether the close step ran. Keying the part skip on the plan's `Part k of m:` task lines also lost: the review line is what the merge bar already reads, and each part's review records its part.
Unknown: Whether every review of a non-last stack part records the `(part k of m)` marker. `review/record.mjs` writes it only when the report carries `part`, so a non-last part reviewed without it would be blocked by this check. Also unchecked: `merge-bar.mjs` reads the plan from the working tree, not from `--head`, so a `Retro:` line filled locally but not pushed passes. That gap already applies to the review line and stays out of scope.

## Regression surface

- **Existing merge-bar suite.** `scripts/ai-skills/review-merge-bar.test.ts`'s `writePlan` fixture writes no `## PR Readiness`, so every case that expects exit 0 would start failing. The fixture gains a filled `Retro:` line by default, which keeps those cases' meaning.
- **Template end-to-end test.** `scripts/ai-skills/plan-templates.test.ts` asserts `merge-bar.mjs` exits 0 on a fresh `plan-small.md` whose `Retro:` line is empty. That assertion becomes exit 1, then exit 0 once the line is filled: a deliberate behavior change.
- **Stack merges.** A wrong part skip blocks every non-last part's merge, which AC-3 covers.
- **Docs that restate the bar.** `review-runtime.md`, `git-conventions.md` and its `.claude/`, `.codex/`, and `.cursor/` mirrors, `docs/parameterization.md`, and `docs/what-prism-writes.md`. A stale restatement is caught only by the sweep; `pnpm prism:build` regenerates the mirrors and its drift check catches a stale copy.

## Security surface

none — the script reads a local plan file and local git, as it does today. No new input from outside the repo, no auth, no secrets, no network.

## Design

not needed — no UI. The change is one hook-runtime script, its tests, and docs.

## Acceptance criteria

- [ ] **AC-1** Given a plan whose last review line is a bare `clean` at the head and whose `Retro:` line under `## PR Readiness` is empty, When the merge bar runs, Then it exits 1 and prints one reason naming the `Retro:` line; When the line is then filled, Then it exits 0 with nothing printed. (REQ-1)
  - Evidence (machine): new `review-merge-bar.test.ts` case runs the script on both versions of the plan → exit 1 with exactly one stdout line matching `Retro`, then exit 0 with empty stdout · UNMET looks like: the empty-line run exits 0, prints more than one reason, or the filled run still fails.
- [ ] **AC-2** Given a plan with a clean review line and no `Retro:` line, or no `## PR Readiness` section, When the merge bar runs, Then it exits 1 with the `Retro:` reason; and a `Retro:` value that sits only inside an HTML comment counts as absent. (REQ-1)
  - Evidence (machine): new test cases for the absent line, the absent section, and a commented-out `Retro: x` → each exits 1 with the `Retro` reason · UNMET looks like: any of them exits 0.
- [ ] **AC-3** Given a last review line marked `(part 1 of 2)` and an empty `Retro:` line, When the merge bar runs, Then it exits 0; and with `(part 2 of 2)` it exits 1 with the `Retro:` reason. (REQ-2)
  - Evidence (machine): two new test cases → part 1 of 2 exits 0 with empty stdout (the positive control that the skip fires), part 2 of 2 exits 1 matching `Retro` · UNMET looks like: part 1 fails, or part 2 passes.
- [ ] **AC-4** Given a plan with no review record line and an empty `Retro:` line, When the merge bar runs, Then it prints only the "no review record line" reason; and a review-line failure plus an empty `Retro:` line prints both reasons. (REQ-1)
  - Evidence (machine): a new case with prose only under `## Review` and an empty `Retro:` prints exactly one line matching `no review record line`; a new case with a `1 major` line at the head and an empty `Retro:` prints exactly two lines, one matching `1 major` and one matching `Retro` · UNMET looks like: the first case prints a second line, or the second drops a reason.
- [ ] **AC-5** The existing merge-bar and template tests keep their meaning: every `review-merge-bar.test.ts` case that passed before still passes with a filled `Retro:` fixture default, and `plan-templates.test.ts` shows exit 1 on the fresh template and exit 0 after the line is filled. (REQ-1)
  - Evidence (machine): `pnpm prism:test` exits 0, and `git diff main -- scripts/ai-skills/review-merge-bar.test.ts` changes no existing case's expected status or stdout match · UNMET looks like: a suite fails, or an existing case's expectation changed.
- [ ] **AC-6** Every restatement of the merge bar names the `Retro:` condition: `review-runtime.md` no longer says `merge-bar.mjs` reads no `Retro:` line and describes the part skip, and `git-conventions.md` (Who merges), `docs/parameterization.md`, and `docs/what-prism-writes.md` include the condition. (REQ-3)
  - Evidence (machine): `git grep -n "reads no .Retro:" .prism/architect/_toolkit/review-runtime.md` prints nothing, while `git grep -n "Retro:" .prism/architect/_toolkit/review-runtime.md` still prints the retro-line check's lines (positive control); `git grep -n "Retro" .prism/rules/git-conventions.md docs/parameterization.md docs/what-prism-writes.md` prints a hit in each file; `pnpm prism:check` exits 0 · UNMET looks like: the old sentence remains, a file lacks the condition, or the build's drift check fails.

## Open questions

none

<!--
Requirement sources for the AC citations:
- REQ-1: issue #580's proposed fix and done-when (fail on an empty Retro line, pass once filled).
- REQ-2: architect ruling (prism-architect, 2026-11-28): skip the check on a non-last part, because the retro runs only on the last part.
- REQ-3: architect ruling (prism-architect, 2026-11-28): update review-runtime.md and git-conventions.md Who merges to match.
Size: small. Product code is one existing file (merge-bar.mjs); tests, .md docs, and .prism/ paths are not product under size.mjs, and no default stop path is touched.
-->
