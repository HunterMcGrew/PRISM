---
title: Merge bar accepts a clean merge of the default branch
ticket: PRISM-681
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
size: small
---

## Problem

`scripts/ai-skills/hooks/review/merge-bar.mjs` walks every commit in `<reviewed sha>..<head>`, and it fails the bar on two kinds of commit there that nobody changed after review:

- **Any merge commit**, whatever it brought in. The script cannot tell a clean refresh from a hand-resolved conflict, so it fails both (`review-runtime.md`, review/merge-bar.mjs section).
- **Every commit the merge brought in from `main`.** Those are other PRs' squash commits, so they change files outside the plan folder and fail the non-exempt test.

Many PRs run in parallel, so `main` moves often, and merging `origin/main` into a reviewed branch is how CI runs on the combined code. So nearly every reviewed PR is sent to a person, which defeats the main session's merge authority under `git-conventions.md`, Who merges section.

Seen on PR #675: merge `bb20c198` brought in main commit `1d6c11ab`, and the bar printed `commit 1d6c11ab ... changes files outside .prism/plans/prism-670/ after the reviewed sha` and `merge commit bb20c198 ... follows the reviewed sha`. `git show --remerge-diff bb20c198` prints no diff, so that merge kept git's automatic result.

## Proposed outcome

The direction is Hunter's ruling of 2026-12-06.

- **A clean merge of the default branch passes.** A merge commit after the reviewed sha is exempt when every parent but the first is an ancestor of `origin/<defaultBranch>` and `git show --remerge-diff <merge>` prints no diff, meaning git's automatic merge result was committed with no hand edits.
- **What that merge brought in is ignored.** A commit after the reviewed sha that is already an ancestor of `origin/<defaultBranch>` is not judged, because it reached `main` through its own PR.
- **Everything else still fails as today.** A merge with a non-empty remerge-diff (conflicts resolved by hand, or edits made during the merge) fails. So does a merge of any branch other than the default branch, a merge when `origin/<defaultBranch>` does not resolve, and any non-merge commit after the reviewed sha that changes files outside the plan folder and is not a `retro:` commit.
- **The default branch** is `defaultBranch` from `.ai-skills/config.json` at the repo root, or `main` when the key or the file is absent, as the pre-push git hook reads it. The remote is `origin`.
- **The docs that state the bar** describe the exception: the `merge-bar.mjs` header, `review-runtime.md`, review/merge-bar.mjs section, "Who merges" in `git-conventions.md` (source and install template), and the `merge-bar.mjs` row in `docs/what-prism-writes.md`, which says the script reads only the plan and local git.

## Approach

Chosen: In `checkMergeBar`, resolve `origin/<defaultBranch>` once. While walking `<reviewed>..<head>`, skip a commit that is an ancestor of that ref. For a merge commit, check that every parent but the first is an ancestor of that ref and that `git show --remerge-diff --format= <merge>` prints nothing. When both hold, the merge is exempt. Otherwise it fails with today's reason, worded to say why: not from the default branch, or the merge changed the result by hand. Read `defaultBranch` from the config with the same fallback the pre-push hook uses. A config that does not parse exits 2, as `review/record.mjs` does. Add tests to `scripts/ai-skills/review-merge-bar.test.ts` that set `refs/remotes/origin/<branch>` with `git update-ref`, so no network or bare repo is needed.
Rejected: Exempting every merge whose changed files are all on `main` already, compared by tree and not by remerge-diff. A tree comparison can't tell a conflict resolved by hand from git's automatic result, and catching that is the whole reason the merge was failing. Re-reviewing after each refresh, which is today's behavior, was rejected by Hunter's ruling, because it sends nearly every PR to a person.
Unknown: none — `--remerge-diff` runs on the local git (2.56.1), and it printed an empty diff for `bb20c198`, the clean merge on PR #675. Older git versions: from memory, `--remerge-diff` arrived in git 2.36 (not checked). On a git without it, the call fails, and the script exits 2 the way it does today when `git diff-tree` fails, rather than passing the merge.

## Regression surface

- **Merges that should still fail.** An existing test merges a non-default branch after the reviewed sha. It stays unchanged and must still fail. New cases cover a hand-edited merge of the default branch and a source commit after a clean merge.
- **Stale or missing `origin/<defaultBranch>`.** A local ref that is behind leaves the merge's second parent outside it, so the merge fails as today and nothing passes by mistake. With no `origin` remote, no merge is exempt.
- **A new config read.** The script now reads `.ai-skills/config.json`. A consumer's config that does not parse makes the bar exit 2, where today it would not. An absent file or key falls back to `main`, so a consumer whose default branch is not `main` and whose config omits the key gets today's strict behavior.
- **Exit-2 cases.** A failed `--remerge-diff` call exits 2 like a failed `diff-tree`, so an old git surfaces as an error and not as a pass.
- **Generated copies.** `AGENTS.md` and the `.claude/`, `.codex/`, and `.cursor/` copies regenerate from the source rule and architect doc. `prism:build --check` catches a copy that drifted.

## Security surface

The bar decides whether an agent may squash-merge to the default branch without a person. This change widens what passes by one case. The risk is code changed during a merge that the review never read. The remerge-diff check exists to catch that, and it compares the recorded merge against git's own automatic remerge of the same parents, so a hand edit, a resolved conflict, or an `-s ours` result shows as a diff. Commits are skipped only when they are already on `origin/<defaultBranch>`, which only reaches there through its own PR, so code that bypasses review on the branch is not skipped. The ref is local, so a person or agent could move `refs/remotes/origin/<defaultBranch>` by hand to widen the skip. That is the same trust level as the commit gate's closed-plan read in `hook-runtime.md`, Commit gate section. Required CI and branch protection still apply. No input handling, endpoint, or secret changes.

## Design

not needed — no UI. The change is a script, its tests, and doc text.

## Acceptance criteria

- [ ] **AC-1** Given a plan whose last review line is a bare `clean` at sha S, When `origin/main` is merged in after S with no conflicts and no hand edits, and the merge brings in a commit that changes files outside the plan folder, Then the merge bar passes (REQ-1, REQ-2)
  - Evidence (machine): a new case in `scripts/ai-skills/review-merge-bar.test.ts` passes under `pnpm prism:test`. It sets `origin/main` with `git update-ref`, commits on main, merges it into the reviewed branch, and asserts exit 0 with empty stdout. The case fails when the merge exemption or the brought-in skip is removed from `merge-bar.mjs` · UNMET looks like: exit 1 naming the merge or the brought-in commit.
- [ ] **AC-2** Given the same reviewed plan, When the default branch is merged in and the merge commit carries a hand-resolved conflict or a hand edit, Then the merge bar fails and names the merge commit (REQ-3)
  - Evidence (machine): a new case builds a conflicting change on each side, resolves it by hand, and commits the merge. It asserts exit 1 and stdout naming the merge's short sha and "another review round". Positive control: `git show --remerge-diff` on that merge prints a non-empty diff inside the test · UNMET looks like: exit 0.
- [ ] **AC-3** Given a reviewed plan and a clean merge of the default branch after the reviewed sha, When a later non-merge commit changes files outside the plan folder, Then the merge bar fails and names only that commit (REQ-4)
  - Evidence (machine): a new case asserts exit 1, stdout naming the later commit's short sha, and stdout naming neither the merge nor the brought-in commit · UNMET looks like: exit 0, or a reason line for the merge or the brought-in commit.
- [ ] **AC-4** Given a merge after the reviewed sha whose merged-in parent is not on `origin/<defaultBranch>`, or a repo with no `origin/<defaultBranch>` ref, When the bar runs, Then it fails and names the merge, and a config whose `defaultBranch` names another branch moves the exemption to that branch (REQ-3, REQ-5)
  - Evidence (machine): the existing case "fails a merge commit after the reviewed sha even when it changes only plan files" still passes unchanged. A new case with no `origin` ref fails on a clean merge of `main`. A new case with `"defaultBranch": "trunk"` passes a clean merge of `origin/trunk` and fails the same merge of `main` · UNMET looks like: any of those cases exits the other way.
- [ ] **AC-5** The places that state the bar describe the clean-merge exception and no longer say a merge after the reviewed sha always fails (REQ-6)
  - Evidence (machine): `git grep -n "remerge-diff"` hits `scripts/ai-skills/hooks/review/merge-bar.mjs`, `.prism/architect/_toolkit/review-runtime.md`, `.prism/rules/git-conventions.md`, and `templates/install/.prism/rules/git-conventions.md`. `git grep -n -e "merge commit after the sha always fails" -e "reads only the plan and local git" -e "reads only local git and the plan"` prints nothing outside `.prism/plans`, `.prism/retros`, and `CHANGELOG.md`. Positive control: the same grep run against `origin/main` lists `docs/what-prism-writes.md` and `.prism/architect/_toolkit/review-runtime.md` · UNMET looks like: a file missing from the first list, or a hit on either stale phrase.
- [ ] **AC-6** The build and checks pass with no generated drift (REQ-6)
  - Evidence (machine): after `pnpm prism:build`, `git status --porcelain` is empty, and `pnpm prism:check` exits 0 · UNMET looks like: a drift report or a non-zero exit.

## Open questions

none blocking. Defaults taken without a grilling, for the approver to confirm or override:

1. **No new ADR.** The "merge always fails" reasoning lives in `review-runtime.md`, not an ADR, so the rewrite of that paragraph carries the new reason. ADR-0091 names `merge-bar.mjs` as the bar without restating its rules, so it stays as written.
2. **The default branch comes from config**, falling back to `main`, rather than being hard-coded, because consumers may use another name and the pre-push hook already reads the key this way.
3. **A CHANGELOG entry** under Unreleased says the bar now accepts a clean merge of the default branch, because consumers receive the script on `prism update`.

<!--
Size: small, estimated against the template's limits. The only product file is `scripts/ai-skills/hooks/review/merge-bar.mjs` (one area, no new file, an expected 40 to 70 added lines). The `.d.mts` sidecar keeps its signature. Everything else is a test, markdown, or under .prism/, and no file is on a stop path (the config sets no `stopPaths`, so the defaults apply). `size.mjs origin/main` reports `small` on the empty branch today. Confirm it once the diff exists.

REQ-1 is the ticket: a clean merge of the default branch after the reviewed sha passes. REQ-2 skips the commits that merge brought in. REQ-3 keeps a hand-edited merge, and a merge of another branch, failing. REQ-4 keeps a source commit after the reviewed sha failing. REQ-5 reads the default branch from config. REQ-6 updates the docs that state the bar.
-->
