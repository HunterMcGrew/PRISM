# Shipping Flow — The PR Stage

The session runs this flow on a folder-plan branch, after the build commits are made, for code and docs together. `prism-implement` and `prism-docs` commit their bundles and never push. Sage and Reese keep their own flows, and a flat-plan branch ships through `prism-implement` and `prism-docs` instead.

Pushing a completed branch is reversible, predictable, and in-lane, so it is an action and not a question.

## Per-push invariant

This flow runs on every `git push`, not once per session. A fix-up commit after a review finding, a regeneration, a `lessons.md` append, and any other follow-up commit re-enters it at step 1, because each commit is a separate diff worth reviewing. A branch that has already pushed once doesn't treat the earlier steps as done.

## The flow

1. **Verify.** Re-dispatch `prism-verify` on the new head first whenever step 1 of the After a fix part of `REVIEW.md` would re-run verify, on the first push as well as a later one. That is a commit since `## Verification` that touches a file those checks cover, and, when the plan folder holds `evidence.md`, the `evidence.md` trigger that step names, checked at HEAD. A push that skips it ships checks and proof that describe the tree before the fix. When neither trigger fires, run nothing beyond the verify row: the verify stage already ran every check on the committed tree.
2. **Commit** anything still uncommitted, except `.prism/metrics/review-misses.jsonl`, which the retro's close step carries in its `retro:` commit. The close step runs on every folder plan, and the retro report only on a trigger. Once `Retro:` is filled, commit the log alone with `node ${HOOK_RUNTIME_DIR}/plan/commit.mjs "retro: log review misses" .prism/metrics/review-misses.jsonl`. Commit per `.prism/rules/git-conventions.md`, with the subject form for the work, a body that explains why, and HEREDOC formatting.
3. **Find the PR.** Check whether one exists for the branch:

   ```bash
   gh pr list --head <branch> --json number -q '.[0].number'
   ```

4. **Sync the body.** When step 3 returned a number and the commits the push carries (`origin/<branch>..HEAD`), or a scope change or `**PROPOSAL —**` entry recorded in the Decisions of `spec.md` or `plan.md`, add something the body doesn't describe, or when the push carries a change to `evidence.md`, rewrite the templated sections before the push and preserve every other section, per `.prism/rules/pr-description.md`, under "Keeping the PR in sync with scope". The templated sections include `## Evidence`, rebuilt from the plan folder as step 6 describes, so the body matches the record the push carries. Skip it when the user opted out for the session, and when step 3 returned nothing, because step 6 writes the first body.
5. **Push.** Name the remote branch, because `prism-start-ticket` creates the branch from `origin/${DEFAULT_BRANCH}`, which makes that its upstream. A bare `git push` then refuses on the first push, and git's hint points at the default branch. This form is safe on the first push and every later one.

   ```bash
   git push -q -u origin HEAD
   ```

6. **Open the PR as a draft** when step 3 returned nothing. The title is `${TICKET_PREFIX}-NNNN: <imperative subject>`, and on a stacked ticket it ends `(part <k> of <m>)` for the current part `bundles.mjs` names, because `tasks.mjs` reads that ending on the squash-merge subject to count the part merged. The body follows `.prism/rules/pr-description.md` on the `.github/pull_request_template.md` scaffold. The body lists every `OPEN` Decision, every scope change, every architect ruling since the intent, and every `**PROPOSAL —**` entry with its issue link, or its draft intent when it was not filed, so the person can still veto one. Its `## Evidence` section comes first, because the proof is what the person judges first, and the PR stage builds it from the plan folder:

   - **With `evidence.md`,** the section holds a lead line naming the evidence head, "Proof from `evidence.md` at `<evidence head>`, written by verify.", then `evidence.md`'s table copied as it stands, never a subset of its columns, then the awaiting list. When the stale test in the Grading a criterion section of `.prism/review/intent-scope.md` fails against the pushed head, the lead line adds "Stale: this proof is from `<evidence head>`. Re-run verify at `<pushed head>`." A header-only table, which verify writes for a folder with no machine criterion, becomes the line "No machine-checkable criteria."
   - **The awaiting list** opens "Awaiting a person:" and gives one line per `human` Evidence line, as its criterion ID and the Evidence text `humanEvidence` returns, per the Grading a criterion section's bullet on human lines. It is left out when there are no human lines.
   - **With no `evidence.md`,** a folder verified before the record existed, the section holds the awaiting list alone, with no lead line and no table. With no human lines either, delete the section.

   ```bash
   gh pr create --draft --title "<title>" --body-file <body file>
   ```

7. **Update the PR** when step 3 returned a number: skip `gh pr create`, because the push updates it. This is the common path after a review finding is fixed.
8. **Post veto points inline.** For each Decision entry the push carries for the first time, the same trigger step 4 uses, that records a local intent-level question built on `prism-architect`'s default, post it once with `node ${HOOK_RUNTIME_DIR}/review/post.mjs <pr> <file> <line> <body-file>`. Pin it to a changed line in a file the default touched, because `post.mjs` refuses a never-reviewed path such as the plan folder. On any exit 1, or with no such line, the PR body's listing carries it alone. A later push never posts it again.
9. **Watch CI.** Start `node ${HOOK_RUNTIME_DIR}/plan/watch-ci.mjs <pr>` in the background, and read a failed job with `gh run view <run-id> --log-failed`.

Detecting the PR first matters, because `gh pr create` on a branch with an open PR is an error. Branching on presence keeps the first ship and the later pushes clean.

## Draft by default

Every agent PR opens as a draft and stays one. GitHub blocks merging a draft, so nothing reaches the merge button until a person or the main session flips it ready, per "Who merges" in `.prism/rules/git-conventions.md`. A reviewer never flips it.

When `merge-bar.mjs` fails on what review left open and `prism-architect` rules it safe to merge, the ruling takes this order: write it under `## Review` in the grammar of the Record bullet in `REVIEW.md`, commit it as `plan: record architect ruling`, push, which re-enters this flow and syncs the body, then run `node ${HOOK_RUNTIME_DIR}/review/merge-bar.mjs <plan.md> --head <new PR head sha>`. A bar run before the push would pass on a ruling the PR head doesn't hold, and that head is what GitHub squash-merges.

## Close

After the push, say one line: "PR #<number> is open as a draft." Include the number from step 3 or from `gh pr create`. If step 4 synced the body, add "PR #<number> body synced to current scope." before it.

Then run `node ${HOOK_RUNTIME_DIR}/review/reconcile.mjs <pr> --json`. For each human comment it reports as not yet logged, append one miss row to `.prism/metrics/review-misses.jsonl` in the shape `.prism/architect/_toolkit/review-runtime.md` gives under "The misses log", naming the nearest pass. The log is committed by the retro's close step, per step 2.
