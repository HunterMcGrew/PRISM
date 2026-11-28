---
load: always
---

# Bash Output Minimization

Keep routine command output quiet, and leave output visible wherever it is the information.

**Why:** a confirmation the exit code already gives spends context tokens that diffs, test results, and errors need.

**How to apply:** use quiet flags (`git push -q`, `git commit -q`, `git status -s`), send `gh` JSON you don't read to `/dev/null`, reduce a build whose only signal is pass or fail to one line, and install with `--silent`. Keep diffs, searches, test results, failures, and lint violations visible.
