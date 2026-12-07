---
load: always
---

# Git Conventions

## Commit Messages

### Subject line

Format: `${TICKET_PREFIX}-NNNN: <imperative summary>`, under 72 characters, capitalized after the colon, with no trailing period.

- After the main PR has merged: `${TICKET_PREFIX}-NNNN followup: <summary>`
- A chore not tied to a ticket: `chore: <summary>`

### Folder-plan branches

On a branch with a plan folder, the task ID carries the ticket, so the subject adds no ticket prefix, except on a small ticket, which has no task IDs. One bundle is one commit.

- `T3: <summary>`, `T3-T5: <summary>`, or `T11,T15,T22: <summary>` for task work
- `T3 fix: <summary>` for a review fix to a task that is already done
- `plan: <summary>` for plan-only commits, which stage only files inside the plan folder
- `retro: <summary>` for the retro's promotions, which stage only the retro's paths
- `${TICKET_PREFIX}-NNNN: <summary>` for a small ticket

### Body

Optional, wrapped at 80 characters, explaining **why**, not what. Wrap a bare `#N` that is not a real PR or issue in backticks, because GitHub autolinks it (`.prism/rules/pr-description.md` § Writing mechanics).

### Formatting

Pass the message through a HEREDOC and end the command with `-- <paths>` naming the files this commit changes:

```bash
git commit -m "$(cat <<'EOF'
${TICKET_PREFIX}-1588: Fix remaining ILink migration gaps

index.tsx still registered the old attributes, so both files now use link: ILink.
EOF
)" -- index.tsx MegaMenuInfoBannerBlock.view.tsx
```

The commit gate denies a commit that names no paths, because it would take whatever the shared index holds. Concluding a merge, cherry-pick, or revert is the exception: stage the resolved files with `git add`, then run `git commit` with no paths.

### Not allowed

`WIP` commits, `fixup!` or `squash!` prefixes, emoji prefixes, and generic messages ("update", "fix stuff"), because every commit should trace to a reason.

## When to Commit

Commit each unit of work, and review fixes as separate commits, never amends, so a reviewer can diff the change. Commit before handing off, because a concurrent session can sweep uncommitted changes into its own commits.

## Branch Naming

Format: `<username>/${TICKET_PREFIX_LOWERCASE}-NNNN-<slug>`, all lowercase, with the slug from the ticket title, such as `${GITHUB_OWNER_LOWERCASE}/${TICKET_PREFIX_LOWERCASE}-1588-mega-menu-info-banner-image-is-squished`. Always branch from `origin/main`, never from the current branch.

## Who merges

Approving a PR is a human step, because an approval is a person's judgment that no agent can stand in for. A cue like "let's get it in" means push, sync the PR body, and report the PR ready.

The main session may flip a PR ready and squash-merge it when the review bar holds and CI is green at the PR head, because those checks, not a person's read, carry the risk. On a folder plan the bar is `node ${HOOK_RUNTIME_DIR}/review/merge-bar.mjs <plan.md> --head <PR head sha>` exiting 0: the last review line is a bare `clean` whose sha is that head or an ancestor, after which each commit is a `retro:` or plan-folder commit, one changing no files, one already on `origin/<defaultBranch>`, or a two-parent merge of it with an empty `git show --remerge-diff`, meaning no hand edits, and the `Retro:` line under `## PR Readiness` is filled, so the retro's close step runs first. An earlier stack part's review line skips the `Retro:` check, because the retro runs only on the last part. A Critical or Major open after review round 2 is listed in the PR body and posted inline through `review/post.mjs`, and the bar fails until the session pushes a `prism-architect` ruling to merge, per `REVIEW.md`. On his escalation, a person merges. On a flat plan it is the last `## Review Issues` entry reading `No issues found — <date>`. A reviewer or subagent never merges.

## Keeping a Branch Current

PRs squash-merge. Refresh a branch with `git merge origin/main`, never a rebase on a shared branch, which rewrites commits another checkout holds. After your PR squash-merged, rebase the unmerged remainder onto `origin/main` or start fresh, because a merge replays your changes against their squashed copy.

## Worktrees

Worktree entry and removal are in [`.prism/rules/worktree-git.md`](./worktree-git.md).

## Force Push Policy

Never force-push to `main`. Force-push a feature branch only when the user asks. Never use `--no-verify`, which the commit gate denies, or `--no-gpg-sign` unless asked.
