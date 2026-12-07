# Review Runtime

The review rulebook an install carries and the scripts a review or verify run calls: how [`REVIEW.md`](../../../REVIEW.md) and its pass files reach a repo and who owns them, and what `reconcile.mjs`, `ignore.mjs`, `record.mjs`, `lines.mjs`, `merge-bar.mjs`, `post.mjs`, `check-report.mjs`, `verify/record.mjs`, `verify/evidence.mjs`, `verify/catching.mjs`, and the retro-line check promise. How the hook runtime reaches an install is [`hook-runtime.md`](./hook-runtime.md). The plan-folder scripts, `watch-ci.mjs` and `retro-trigger.mjs` among them, are [`plan-chain-scripts.md`](./plan-chain-scripts.md).

---

## The rulebook

`REVIEW.md` sits at the repo root. It holds severity, the finding shape, the exit rule, and the table of passes. Every review stage reads it, so a missing or stale copy changes how every review runs.

**Its first line is the ownership marker.** A root file sits outside `.prism/`, so the sync manifest holds no hash for it, and ownership is content-keyed the way the hook runtime's files are ([`hook-runtime.md`](./hook-runtime.md) § Hook-runtime ownership and recovery). The marker is an HTML comment that opens with `<!-- prism:review`. While the first line starts with it, `prism update` keeps the file current. Delete the line and the file is yours.

**How each command treats the file:**

- **`prism adopt` and `prism update`** write it when it is absent, whatever `hosts` holds. When it carries the marker and differs from PRISM's copy, they replace it in place with no backup, the way the hook runtime replaces its own marked files. A marked copy that already matches is left alone. A file without the marker is never touched, and the update prints a warning saying so.
- **`prism doctor`** checks it once the repo has adopted, because a repo that never ran `prism adopt` is a target for adopt and not a broken install. It warns when the file is missing, warns when a marked copy differs from PRISM's, reports an unmarked file as info with the same text the update prints, and reports a marked, matching copy as current. An unmarked file is info and not a warning because deleting the marker line is the documented way to keep your own rulebook, so a team that did it on purpose is not told it did something wrong.
- **`prism eject`** removes a file whose first line carries the marker and keeps one without it.

**Why a marker and not a sync-manifest entry:** a team that rewrote the rulebook has to keep its rewrite through every update. A hash-keyed overwrite cannot tell a hand edit from an older PRISM version, and a marker lets the team opt out by deleting one line.

**Why no backup:** with no hash, an update cannot tell a team's edit from an older PRISM copy, so a backup would fire on every release that changes the rulebook and leave an untracked `REVIEW.md.bak` in the repo root. The cost is that an edit made with the marker still in place is lost on the next update. A team that edits the rulebook deletes the marker line first.

## Pass files and stack checks

The ten pass files live in `.prism/review/`, one per pass in `REVIEW.md`'s table. They are PRISM-owned. `prism update` refreshes them like the rules, and they are copied into each host's platform directory with the other copied areas ([`install-layout.md`](./install-layout.md) § What gets copied; what stays canonical-only). Each ends with a line naming its stack file.

**`.prism/review/stack/` is the team's.** It is consumer-owned, and it never ships in the install seed, so an update has nothing to write or remove there. Onboarding's `review-stack` generator writes the files, and a file that already exists is kept unless the run is forced. The generator writes a file only when its gate holds:

- **`architecture.md`**, when `.prism/rules/` holds a per-team language or framework rule file (`code-standards-<language>.md` or `<name>-guidelines.md`). It carries one bullet per such file.
- **`security.md`**, when `.prism/rules/` holds a `security.md` rule.
- **`correctness.md`**, when a language was detected and `commands.typecheck` or `commands.test` is set in `.ai-skills/config.json`. Each language's bullet names those commands as the evidence a correctness finding cites.

**Stack checks point at the rules and do not restate them.** A copy of a rule drifts the first time the rule changes, while a pointer carries the edit into the next review with no second file to update. Eject keeps the directory, because the files are the team's.

## `reconcile.mjs`

`reconcile.mjs <pr>` runs after an agent review. It replies to and resolves the agent's own threads whose lines changed and reports what is still unclean. Every GitHub read and write goes through `gh api`, so it needs the `gh` login.

**Arguments.** `<pr>` is `N`, `#N`, or a URL ending `/pull/N`, the forms `post.mjs` takes, with no leading zero. A URL's owner and repo must match the repo `gh` resolves for the checkout, compared without regard to case, because a reconcile on another repo's PR number would reply to the wrong threads. `--no-write` skips every write and reports each as `would ...`. `--json` prints the findings as one object with the same exit code, for a caller that should not parse prose. `--log <path>` overrides the misses log location. `--classes` prints the open miss classes and exits without touching GitHub.

**Exit codes.** 0 when nothing is unclean. 1 when something is, and the report lists it. 2 on a usage error, a `<pr>` in none of those forms included, a URL naming another repo, or when it cannot find the repo to locate the log and `--log` was not given. A failed `gh` read is not caught, so it ends the run with the thrown error.

**What counts as unclean:**

- a thread that needs a reply
- a human comment not yet in the misses log
- a required PR body heading that is missing
- a log line that does not parse
- a write GitHub refused
- more than 100 review threads, which the GraphQL read does not page through

**Agent comment or human comment.** A comment carrying `<!-- prism-agent -->` from a login that is not a bot reads as an agent's. The same line from any developer's login reads as an agent's too, so another developer's agent is neither a miss nor owed a reply. A human comment is one that is not agent-marked, not from a bot, and not the PR author's own note.

**Why the login check gates every write.** The marker is plain text anyone can paste. So the runner asks `gh api user` which login it is, and it resolves a thread or checks for an earlier reply only for a marked comment from that login. Without it, a pasted marker could get a thread resolved.

**Threads.** An unresolved thread the agent opened, whose lines changed in a later commit, gets a reply `addressed in <sha>` and is then resolved, unless the last non-bot comment in it is a person's. That thread stays open and needs a reply, because the change may not have fixed what the person raised. A run whose resolve failed already posted the reply, so the next run does not post a second. The read goes through GraphQL first and falls back to the `ccr/` thread route when GitHub answers that GraphQL is not available from the session, which is also the route that resolves.

**PR body headings.** It reads `.prism/templates/pr-description.md` from the repo's top level and takes each `## ` heading after the template's `---` divider. A heading is required unless its placeholder says "Delete this section" or "Skip this section". The report lists the ones the PR body lacks.

**The misses log** is `.prism/metrics/review-misses.jsonl`, append-only JSON lines. `reconcile.mjs` only reads it. A miss row is `{"pr","reviewer","file","summary","class","nearest_pass","comment","logged_at"}`, and `comment` is the human comment's URL, which is what marks that comment as logged. A resolve row is `{"class","resolved","fix"}`. A missing log reads as empty, and the first appended row creates it, so the file is never committed empty.

**Classes.** A class is its trimmed, lower-cased text. It is open when it has at least 3 miss rows and no resolve row. `--classes` lists each open class with its row count and the passes its rows named nearest.

**The union-merge line.** Two branches that each append a row would conflict on the log's last line. `prism adopt` and `prism update` add `.prism/metrics/review-misses.jsonl merge=union` to `.gitattributes`, so a merge keeps both sides' rows. The write is append-only and skips a line already present, and it runs on every host mix because every install has the log.

The session runs `reconcile.mjs <pr> --json` after each push and logs each unlogged human comment, per `.prism/references/shipping-flow.md`.

## `review/ignore.mjs`

`ignore.mjs` holds the paths the review never raises a finding on, the one function that reads them, and the one function that normalizes a path before it is matched. It is imported, not run. `record.mjs` and `post.mjs` both read the lists through `resolveReviewIgnore`, so a finding the review may not record is also one it may not post.

**Path normalization.** `normalizeReviewPath(file, repoRoot)` turns backslashes into slashes, makes an absolute path relative to `repoRoot`, applies `posix.normalize`, and strips a leading `./`. `record.mjs` runs each finding's `file` through it and `post.mjs` runs its `<file>` through it, so `./src/a.ts`, `src\a.ts`, and an absolute path all match the patterns the same way in both scripts.

**The default lists.** With `reviewIgnore` unset in `.ai-skills/config.json`, the ignore list names the operational records (`.prism/plans/**`, `.prism/lessons.md`, `.prism/retros/**`, `.prism/audits/**`, `.prism/refactor/reports/**`, `.prism/metrics/**`), `REVIEW.md`, `.githooks/**`, `.claude/hooks/**`, the PRISM-owned `.prism/` trees, their host copies under `.claude/`, `.codex/`, and `.cursor/`, PRISM's own skills under each skill root, and the generated `prism-*` agent files. A keep list carves the consumer's own files back out of those trees: `.prism/architect/*.md`, `.prism/spec/adrs/*.md`, `.prism/architect/manifest.json`, `.prism/custom/**`, and `.prism/review/stack/**`. A path is never reviewed when it matches an ignore pattern and no keep pattern.

**Why the `.prism/` trees are spelled out.** They mirror `PRISM_OWNED_GLOBS` and `CONSUMER_OWNED_GLOBS` in `ownership.ts`, which the runtime cannot import because it ships no TypeScript. `review-ignore.test.ts` holds the copies equal.

**A set list replaces both defaults.** Setting `reviewIgnore` drops the default keep list too, so the config names every never-reviewed path itself, and an empty array reviews every path. A value that is not an array, a non-string entry, or a pattern holding `{` throws an error naming `reviewIgnore`. Braces are refused because `compileMatcher` reads them literally, so the pattern would match nothing. Patterns use the architect routes' dialect, and case counts.

## `review/record.mjs`

`record.mjs <plan.md> <report.json>` writes a review round's one record line under the plan's `## Review`. The line is `- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>`, and nothing goes under it, because findings and criterion grades reach the session in the report.

**The report.** A JSON object holding `round`, which must be 1 or 2, a `sha` that matches `^[0-9a-f]{7,40}$` once trimmed, a non-empty `passes` array, and a `findings` array, plus an optional `part` of integers `k` and `m` with `m >= 2` and `1 <= k <= m`. Each pass needs a string `token`. Each finding needs a non-empty `file` and a `severity` of `critical`, `major`, `minor`, or `nit`, lower-case only. A severity outside those four is a shape error rather than nothing, because a typo such as `Major` would otherwise count as no finding and read as `clean`. `line`, `kind`, and `summary` are optional, and other fields are ignored.

**The verdict.** Every finding in the report counts as open, since the report carries no status. A finding marked `kind: "decision"` never makes a round unclean and is left out of the counts, because it waits on a ruling rather than a fix. The round is `clean` when no other Critical or Major is present and every pass token is `swept — ` or `n/a: ` followed by text. A bare `swept`, or a prefix with nothing after it, names no reach, so it makes the round unclean. A clean round that holds decision items records `clean, 1 decision` or `clean, <d> decisions` instead of a bare `clean`, because only a bare `clean` meets the merge bar on its own. The session merges past a decision item only on `prism-architect`'s recorded merge ruling (§ review/merge-bar.mjs), or on the person's call when he escalates. Otherwise the verdict is `<crit> critical, <maj> major, <min> minor, <nit> nit`, with decision items still left out.

**The line.** The sha is trimmed and cut to its first 8 characters. The line goes after the last non-blank line of `## Review`, before the next `## ` heading. A plan with no `## Review` gets the heading at the end of the file, and `## Review Issues` does not count as one.

**Never-reviewed paths.** It reads `reviewIgnore` from the config of the repo holding the plan, found by walking up to `.git`, and with no repo it uses the defaults. A finding whose `file`, normalized through `normalizeReviewPath`, is never reviewed exits 1, names each such path, and leaves the plan untouched. The review drops the finding and records again.

**Exit codes.** 0 when the line is written, and the line is printed. 1 for a never-reviewed path. 2 on a missing argument, an unreadable plan or report, a report that is not valid JSON or not in the shape above (an empty `passes`, a malformed `sha`, and a `part` out of range included), a `.ai-skills/config.json` that exists but does not parse, and a malformed `reviewIgnore`.

## review/lines.mjs

`lines.mjs` is the one reader of the lines under a plan's `## Review`: the record lines, and the architect's merge ruling the session writes after the last of them. It is imported, not run: `plan/retro-trigger.mjs` and `merge-bar.mjs` both read review lines through it, so the two scripts judge the same lines, and only `merge-bar.mjs` reads the ruling.

**What it reads.** `readReviewLines(text)` takes the section through `sectionBody` in `plan/frontmatter.mjs`, so HTML comments are removed, the section ends at the next `#` or `##` heading outside a code fence, and `## Review Issues` is not `## Review`. It returns each record line in file order as `{ kind, round, sha, part, verdict, line }`. A record line is `- <prefix> round <n> at <sha>` or `- <prefix> confirm at <sha>`, then an optional ` (part <k> of <m>)`, a colon, and the verdict. The prefix is `review`, or the older `self-review` and `pr-review`. `kind` is `round` or `confirm`, `round` is null on a confirm line, `part` is `{ k, m }` or null, the verdict is trimmed, and `line` is the record text without its leading dash. The sha is any run of characters with no space or colon, and is not checked as hex.

**A line that doesn't match is skipped, not an error.** Prose or notes in the section never break a reader, and a plan with no `## Review` returns an empty list. A ruling line and its quote never match a record line, because neither opens with a `review` prefix, so `readReviewLines` skips them and the retro trigger still sees the round a ruling follows.

**The writer and the reader agree through one test.** `REVIEW.md` owns the grammar, `record.mjs` writes it, and `review-lines.test.ts` feeds a line `record.mjs` just wrote back through the reader and checks the round, sha, part, and verdict it was given.

**The merge ruling.** `readMergeRuling(text)` reads the same section and looks only at the lines after the last record line. It returns null when the plan has no `## Review`, no record line, or no ruling attempt there, so a ruling above the last record line is never returned: a later round replaced the review it ruled on. The ruling the session writes is:

```markdown
- architect ruling at <sha>: merge
  - prism-architect: "<his verdict, quoted>"
```

- **An attempt.** Any line whose text, after any run of characters that are not letters, such as an indent, a dash, a list number, or bold markup, opens with `architect ruling` in any case. An attempt is never skipped the way prose is, so a ruling that misses the grammar below fails the bar instead of vanishing.
- **The grammar.** `- architect ruling at <sha>: <verdict>`, with an optional indent, where `<sha>` is 7 to 40 lower-case hex characters, one space follows the colon, and `<verdict>` is `merge` or `escalate`, lower-case.
- **The quote.** The very next line must be an indented `- prism-architect: "<text>"` whose text is not blank once trimmed.
- **Which attempt wins.** The first attempt that names `escalate` as a word anywhere in its text, in any case, with other text beside it or not, colon or no colon, and quote or no quote, is returned at once with verdict `escalate`, because an escalation hands the call to the person and a `merge` written after it in the same position must not take it back. So `escalate — intent-level` and `ESCALATE` both hold. Otherwise the last attempt wins.

It returns `{ sha, verdict, line, problem }`. `problem` is null for a valid ruling, and otherwise a sentence naming the grammar failure or the missing quote, so a malformed escalation keeps its `problem` beside its `escalate` verdict. `sha` is null when the grammar failed, and so is `verdict` unless the attempt escalates. `line` is the ruling text without its leading dash. No script writes a ruling: the session writes it by hand, as it writes fit-review lines, and `merge-bar.mjs` judges it on read, so the grammar lives in one reader and `REVIEW.md`'s Record bullet.

## review/merge-bar.mjs

`merge-bar.mjs <plan.md> [--head <ref>]` checks that a plan's last review record line, or the architect's merge ruling after it, still holds at the head about to merge, and that the retro's close step filled the plan's `Retro:` line. `--head` defaults to `HEAD`. The PR's head sha is the right value to pass, because the local checkout may be behind the PR.

**The tests, in order.** It reads the last record line through `lines.mjs` and prints every failing reason, one per line:

- **A record line exists.** With none, that is the only reason printed.
- **The verdict is a bare `clean`, or a merge ruling after it counts.** `clean, 1 decision` fails on its own, matching the rule in `REVIEW.md` that only a bare `clean` meets the merge bar without a ruling. This reason is dropped later when a ruling counts (below).
- **The `Retro:` line is filled.** It reads `## PR Readiness` through `sectionBody`, so HTML comments are removed and the template's placeholder comment never reads as content. The text after the colon of the last `Retro:` line, trimmed, must not be empty, and an absent line or section fails the same way. This reason is added beside the verdict's and before the sha tests, so a stop on the sha still reports it. Only non-empty is checked, not the single-token file check in the retro-line check (§ The retro-line check), because the runtime ships no TypeScript and cannot import `plan-retro-line.ts`, and the merge only needs to know the close step ran.
- **The sha resolves to a commit that is the head or an ancestor of it.** A sha that names no commit, or one the head can't reach, such as after a rebase dropped it, is printed and the check stops there.
- **A merge ruling after the last record line is judged.** It reads the ruling through `readMergeRuling` only after the sha tests pass, so a reviewed sha that names no commit, or one the head can't reach, stops the check ruling or not. A `merge` ruling counts when its `problem` is null, the last record line is not a `round 1` line whose verdict is neither `clean` nor `clean, <d> decision(s)`, because `REVIEW.md` owes a round 2 there and a ruling must not skip it, and its sha names a commit that descends from the reviewed sha and that the head can reach. When it counts, the verdict's reason is dropped and the walk below starts at the ruling's sha. When it doesn't, the walk starts at the reviewed sha and one reason for the ruling is added, checked in this order: an `escalate`, a malformed one included, says the ruling escalates to the person and that a person merges, never asking for a new ruling, then the ruling's `problem`, then the round-1 rule, then each sha test. A ruling that doesn't count fails the bar even after a bare `clean`.
- **Every commit after the start is exempt.** It walks every commit in `<start>..<head>`, where the start is the reviewed sha or a counted ruling's sha, commits a merge brought in included, and names each one that is not exempt. Starting at the ruling's sha means a source commit after the ruling still fails, so the architect's call covers only the commits he read.

**What is exempt.** A commit already on `origin/<defaultBranch>`, a clean merge of that ref (below), a commit whose subject begins `retro:`, a commit whose every changed file sits under the plan's own folder, and a commit that changes no files. A commit already on that ref reached the default branch through its own PR, so it is skipped and not judged. That covers the other PRs' commits a merge of the default branch brings in. The plan folder is the plan's directory relative to the repo root, with `\` turned to `/` and a trailing `/`, so a sibling folder that shares the name as a prefix doesn't count as inside it. The `retro:` exemption exists because the retro commits its promotions into rules and architect docs after the final review, and the review never reads those writes as code. The plan-folder exemption covers `plan:` commits and verify re-runs. The subject is a convention and not a wall, since the commit gate does not judge subjects.

**The default branch.** `defaultBranch` comes from `.ai-skills/config.json` as it stood at the reviewed sha (`git show <sha>:.ai-skills/config.json`), and is `main` when the file is absent there or the key is not a non-empty string. The working tree is not read, because the branch controls it: a later commit could set `defaultBranch` to the branch itself and, with `origin/<that branch>` present, have every commit after the review skipped. A config that exists but does not parse exits 2, as `review/record.mjs` does, where the pre-push git hook would quietly read `main`, so a broken config shows as an error instead of silently changing which branch the exemptions key on. The remote is always `origin`. It is read at the reviewed sha even when a counted ruling moves the walk's start, because a commit between the review and the ruling could otherwise name its own branch and have the commits after it skipped. The config is read only when at least one commit follows the walk's start, so a plan with nothing after its review or its ruling never reads it. The ref is local. A stale or missing `origin/<defaultBranch>` exempts fewer commits, never more, and with no such ref no commit is skipped and no merge is exempt. Moving the ref by hand widens the skip, which is the same trust the commit gate's closed-plan read places in that ref ([`hook-runtime.md`](./hook-runtime.md) § Commit gate).

**A merge commit after the sha passes only as a clean merge of the default branch.** It must have exactly two parents, the second must be on `origin/<defaultBranch>`, and `git show --remerge-diff --format= <merge>` must print nothing. Remerge-diff compares the recorded merge with git's own automatic merge of the same parents, so a conflict resolved by hand, an edit made during the merge, or an `-s ours` result prints a diff. A merge of any other branch fails, and so does a merge of the default branch whose remerge-diff is not empty, each with a reason saying which. An octopus merge, one with more than two parents, fails without the remerge-diff call, because git remerges only two-parent merges and its output for an octopus says nothing about hand edits. Merging the default branch into a reviewed branch is how CI runs on the combined code, and with many PRs open the default branch moves often, so failing every merge sent nearly every reviewed PR to a person. Comparing the merge's changed files against the default branch's tree was rejected, because it cannot tell a hand-resolved conflict from git's automatic result, and catching that is why a merge was failed at all. On a git that lacks `--remerge-diff`, the call fails and the script exits 2, so an old git shows as an error and never as a pass. Each failing reason names the commit by its first 8 characters and subject and says to run another round, or, when the walk started at a counted ruling, to ask `prism-architect` for a new ruling or run another round.

**The part marker skips only the `Retro:` test.** A ` (part <k> of <m>)` line with `k` below `m` skips it, because the retro runs only on a stack's last part, so checking an earlier part would block every stack merge. Every other test runs on a part line like any other, because each part of a stack merges as its own PR. The skip keys on the review line, so a non-last part reviewed without its marker is held for a `Retro:` line it never gets.

**The retro fills its line with no new review round.** A `retro:` commit after the reviewed sha is exempt, so the session can run the retro after the final review and merge on the same review line.

**Why a script and not a lint.** The lint runs in CI and sees no PR head, because the plan is committed on the branch and the head moves with every push. The answer is needed at merge time, with the head in hand. The check came from a review that recorded `clean` at one sha while three commits that changed source landed after it, and the merge rule then only asked that the last line read `clean`.

**Repo and git.** It finds the repo root by walking up from the plan's real directory to `.git`, and runs `git` as argument arrays with no shell. It reads local git, the plan, and `.ai-skills/config.json` at the reviewed sha, and nothing over the network.

**Exit codes.** 0 when the bar holds, with nothing printed. 1 with one reason per failure on stdout, a reviewed sha or ruling sha that names no commit included. 2 on a usage error, an unreadable plan, a plan in no repo, a `--head` that names no commit, a `.ai-skills/config.json` at the reviewed sha that does not parse, a `git` it cannot run, and a `git log` over the range, a `git show` of that config, or a `git diff-tree` or `git show --remerge-diff` on a commit, that fails.

## `review/post.mjs`

`post.mjs <pr> <file> <line> <body-file>` posts one inline comment on the PR's head commit. The session posts decision items and leftover Critical or Major findings through it, never through `gh` directly, so every agent comment carries the marker `reconcile.mjs` reads and none lands on a never-reviewed path.

**What it posts.** `<pr>` is `N`, `#N`, or a URL ending `/pull/N`. It reads the head with `gh pr view <pr> --repo <owner>/<repo> --json headRefOid`, then posts the body through `gh api repos/<owner>/<repo>/pulls/<pr>/comments` on that commit, at `<line>` on the right side. `<!-- prism-agent -->` is put on the body's first line unless the body already opens with it. `owner` and `repo` come from `github.owner` and `github.repo` in `.ai-skills/config.json`, read from the repo's top level, or from the working directory outside a repo, and each must match `^[A-Za-z0-9._-]+$`. `<file>` is normalized through `normalizeReviewPath` before it is checked and posted. Nothing is posted until every check passes.

**Exit codes.** 0 once the comment is posted. 1 when `<file>` is never reviewed, when GitHub answers 422, and on any other `gh` failure, with its stderr. A failed `gh pr view` exits 1 before any `gh api` call. A 422 means the line sits outside the diff's hunks. The script does not retry another line, because that would pin the comment somewhere the finding is not, so the session lists the item in the PR body instead. 2 on a missing argument, a `<pr>` in none of the three forms, a line that is not a positive integer, an unreadable body file, a config without `github.owner` and `github.repo` (which includes a missing or unparseable config), an owner or repo outside that pattern, and a malformed `reviewIgnore`.

## `check-report.mjs`

`check-report.mjs <plan.md> [<expected.json>]` checks the `## Verification` section a verify run wrote into a plan. The section runs from that heading to the next `## ` heading.

**The shape it expects:**

- a `verdict:` line that reads `done` or `blocked`, and a `head:` line
- a table whose rows are `| <check> | <result> | <evidence> |`, where `<result>` is `pass`, `fail`, or `n/a: <reason>`
- a table row with fewer than three cells, such as `| lint | pass |`, is dropped and not read as a row
- under `### Failures`, one line `- <check>: <path>[:<line>]` for each `fail` row, or `- none`

**With one argument it checks the shape alone:** a verdict and a head are present, every row's result is valid, and each `fail` row has a Failures line and the reverse. A `blocked` verdict is a problem too, reported once per `blocked:` line, so a run that could not finish never passes the check.

**With an expected file** `{ "failures": [{ "check", "file" }] }` it also compares the reported failures to that list. A failure the section lacks is `missed`, and one it adds is a `false failure`. The comparison is on the check and the file, so a line number is ignored.

It exits 0 when clean, 1 with one line per problem, and 2 on a usage error or an unreadable input.

## verify/record.mjs

`record.mjs <plan.md> <report.json>` writes the plan's `## Verification` section and the folder's `evidence.md` from a verify run's report. In the plan it replaces the lines from the heading to the next `## ` heading and nothing else, and a plan with no heading gets it at the end. It rewrites `evidence.md` whole, composed through `composeEvidence` (§ verify/evidence.mjs).

**The report.** A JSON object in this shape:

```json
{
  "verdict": "done",
  "base": "8c53b07a",
  "head": "1a2b3c4d",
  "blocked": [],
  "rows": [
    { "check": "typecheck", "result": "fail", "evidence": "/tmp/verify/typecheck.log" },
    { "check": "lint", "result": "pass", "evidence": "/tmp/verify/lint.log" }
  ],
  "failures": [{ "check": "typecheck", "file": "scripts/lib/parse.ts", "line": 42 }],
  "records": [{ "criterion": "AC-2", "artifact": "scripts/lib/parse.test.ts" }],
  "catching": "/tmp/verify/catching.json"
}
```

`verdict` is `done` or `blocked`. `base` and `head` match `^[0-9a-f]{7,40}$` once trimmed, and the section gets the trimmed values. `rows` is a non-empty array of `{ check, result, evidence }`, each a string that is not blank, with no whitespace in `check`, and no `check` that reads as the table's header or separator (`check` in any case, or dashes with optional colons such as `---` or `:-:`), because `check-report.mjs` drops that row. `blocked` is an array of `{ check, why }`, and `failures` an array of `{ check, file, line? }` whose `check` and `file` hold no whitespace and whose `line`, when present, is a positive integer. A `blocked` verdict needs at least one `blocked` entry, and a `done` verdict needs none. No cell may hold `|` or a line break, because either would break the table row or the line `check-report.mjs` reads.

- **`records`** is required: an array of `{ criterion, artifact, result?, note? }`, one per machine criterion the run proved, and `[]` when it proved none. Each needs a string `criterion`. `record.mjs` gives every record the report's head, and `composeEvidence` checks the rest. A machine criterion with no record and nothing carried reads `missing`.
- **`catching`** is the path of the file holding `verify/catching.mjs`'s JSON. When that script exits 2 with no JSON, the caller writes `{ "head": "<HEAD sha>", "error": "<its stderr line>" }` there instead. Without `catching`, `rows` must hold a `catching` row carried from the last run, whose result matches the `catching` row in the plan's current `## Verification`. A report with both, or with neither, is refused.

**The `catching` row.** The file's `head`, trimmed, must start with the report's head, because `catching.mjs` prints a full sha and a report head may be short. A file from another head is refused, so output left from an earlier head can't fill the row or the test records. `record.mjs` then adds the row, with the file's path as its evidence:

- `fail` adds one `### Failures` line per enforced file that ran and missed its mode. A file whose outcome is `blocked` or null never failed, so it gets no line, the same misses `catching.mjs` names in `why`. A missed file whose path holds whitespace or a `|` is refused with a message naming `catching.mjs`, because no Failures line can hold that path.
- `blocked`, or an `error` file, makes the row `n/a: blocked` and adds a `blocked: catching: <why>` line, with each `|` in the text turned to `/` so the line stays one cell. The verdict check runs after this, so a `done` report the derived entry contradicts is refused, and the caller reads the catching output before it sets the verdict.
- `pass` and `n/a: <reason>` are copied as given. Any other result is refused.

**The `test` row beside a risk list.** When the named catching file's `risk` list is not empty, the report needs a `test` row reading `pass`, `fail`, or `n/a: blocked`, and any other result, `n/a: not configured` or any other `n/a: <reason>`, is refused. A risk-path change is checked by the whole suite, so a run that never ran it can't read as done, and one that couldn't run it says so as blocked. The refusal exits 2, writes neither file, and asks for the `test` row as `n/a: blocked` with a `blocked: test:` entry naming `commands.test`, and a `blocked` verdict. A catching file with no `risk` key, an `error` file or one an older runtime wrote, reads as an empty list, and a report that carries its `catching` row names no file, so neither is checked.

**Test records.** A record for a well-formed `test`-kind criterion whose `artifact` is a file the catching output lists with an outcome gets its result from that outcome, and its note names the outcome. A `result` given for it is refused.

| outcome | file enforced `preserve` | any other file |
| --- | --- | --- |
| `catches` | `fail` | `pass` |
| `passes-on-base` | `pass` | `weak` |
| `fails-at-head` | `fail` | `fail` |
| `blocked` | `missing`, artifact `none` | `missing`, artifact `none` |

A `blocked` record's note is the catching `why`, with each `|` turned to `/`, cut to 200 characters. A `test` record with no listed outcome keeps the caller's result, and `pass` is refused there, because a run at head alone can't show the test catches anything. So with `testFileCommand` unset, no `test` record a run fills can read `pass`.

**The carry.** `record.mjs` applies the carry rule in the header of `evidence.mjs`, so a re-run keeps proof that still holds without running it again. It reads the old `evidence.md` through `parseEvidence` and carries nothing unless the file exists and parses, the plan sits in a git repo, and `git diff --name-only --no-renames <old head> <report head>` lists no path outside the plan folder. Rename detection is off, because a file moved into the plan folder would otherwise list only its new path and read as a plan-only change. The plan folder is its path from the repo root with a trailing `/`, as `merge-bar.mjs` computes it. A file that doesn't parse, a plan in no repo, and a failed diff each print one stderr line naming why. When the carry holds, an old row is kept, with note `carried` and its own head, when its criterion is still a well-formed machine criterion of the same kind, its result isn't `missing`, a path artifact still names a regular file, and the report holds no record for the criterion. A record in the report always wins.

`test` rows carry only when the plan's enforcement markers are unchanged and the report names no catching file, because the fresh catching output decides every test record. The markers compare through `readMarkers` (§ verify/catching.mjs), on the plan at the old head, read with `git show <old head>:<plan path>`, and the current plan. Both reads take the risk set and `testGlobs` from the repo's current `.ai-skills/config.json`, as `catching.mjs` does, so only an edit to the plan can change the list, and a plan-only commit that moves a risk-path file into or out of an unmarked task counts as a change. A plan that gains its first task or loses its last, read through `parseTasks`, counts as a change too, even when the two lists match, because `catching.mjs` adds `catch *` to a plan with no tasks when the diff changes a risk-path file, and `readMarkers` leaves that entry out. Once the diff check passes, a config that exists but doesn't parse, or a `riskPaths`, `stopPaths`, or `testGlobs` value its resolver rejects, is a refusal. A failed read or a `parseTasks` throw counts as changed. The test is on the markers and not on `plan.md` changing, because every verify commit changes `plan.md`. A carried `catching` row is accepted only when the carry holds, the markers are unchanged, and its result matches the `catching` row in the plan's current `## Verification`, read through `check-report.mjs`'s `parseSection`. Otherwise the report is refused, naming why, so the run has to run `catching.mjs` again. The result check is what stops a carried `pass` from replacing an earlier `fail`.

**One copy of the rules.** It composes the section in the shape `check-report.mjs` parses and runs `checkReport` over the plan with the new section in place, and it composes `evidence.md`, which `composeEvidence` reads back through `parseEvidence`. Both are composed and checked before either is written, so a refusal from either writes neither, and the writer cannot drift from either reader. Any `checkReport` problem other than `verdict is blocked:` is a refusal. It then writes `evidence.md` and then `plan.md`. A `plan.md` write that fails after `evidence.md` was written leaves `evidence.md` in place, because the next verify run rewrites both.

**Exit codes.** 0 when both files are written. 2 on a missing argument, an unreadable plan, report, or catching file, invalid JSON, a shape error, a refused record, catching file, or carry, a `checkReport` problem, or a file it cannot write, whose path the message names. There is no exit 1: a `blocked` report is written, and `check-report.mjs` is what fails it. On a re-run, `prism-verify` carries the unchanged check rows into the report, so the section is never merged, and `record.mjs` carries the criterion records itself.

## verify/evidence.mjs

`evidence.mjs` reads a plan folder's acceptance criteria and writes and reads its `evidence.md`, the record of which proof backs each machine criterion. It is imported, not run, and has no command-line entry. Its header comment is the one home of the `evidence.md` format, the rules for which criteria get a row, the carry rule, and the grading rule review applies, so this section names what each reader takes from it and does not restate them. Two copies of the format would drift, and review grades from the file.

**Who reads it.** `verify/record.mjs` imports `readCriteria`, `composeEvidence`, `parseEvidence`, `isMachineCriterion`, `NOTE_LIMIT`, and `HTTPS_URL`, the last three so both scripts share one machine-criterion test, note limit, and URL pattern. `.prism/review/intent-scope.md` sends the review to the header for the format it grades from. `parseCriteria` and `writeEvidence` are exported too. `record.mjs` composes and writes the file itself, not through `writeEvidence`, because it checks the plan's new section as well before either write.

**What the exports promise.**

- `readCriteria(planFolder)` reads `intent.md`'s `## Acceptance criteria`, or `plan.md`'s `## Acceptance Criteria` when the folder holds no `intent.md`, as an epic child's doesn't. A missing section reads as no criteria.
- `composeEvidence(planFolder, criteria, report)` takes `{ head, records }`, refuses a report or record that breaks the format with `EvidenceShapeError`, and returns the text only after `parseEvidence` reads it back as the same rows, so a caller can validate before it writes anything.
- `parseEvidence(text)` returns the `head:` value and the rows, and throws on a file that breaks the format. `record.mjs` reads the old file through it for the carry.
- `writeEvidence(planFolder, report)` composes and writes `<planFolder>/evidence.md`, and writes nothing on a refusal.

**Its file reads.** A path artifact is checked on disk against the repo root, the first directory above the plan folder holding `.git` as a file or a directory, because a worktree's `.git` is a file. The module runs no `git` command. The carry's git reads belong to `record.mjs` (§ verify/record.mjs).

## verify/catching.mjs

`verify/catching.mjs <plan.md> [--base <ref>]` says whether each new or changed test file fails on the base commit and passes at head, so a test a task says catches a bug is shown to catch it. `prism-verify` runs it once per head and names its output as the report's `catching` file, and `record.mjs` turns that output into the `catching` row and the `test` records (§ verify/record.mjs).

**What it lists.** The test files `testGlobs` matches, read through `resolveTestGlobs`, that were added, changed, or renamed between the merge base of `--base` and `HEAD`. A file is a test only when its name also matches `/\.(test|spec)\.[^./]+$/`, because the default globs match helpers and fixtures under `__tests__/`, `test/`, and `tests/` too, which would be enforced to fail or picked as a control that blocks every run. The narrowing limits only what is listed, run, enforced, and picked as the control, since § The base side copies every changed match. It is local to this script, and `resolveTestGlobs` is unchanged because the commit gate shares it. A test named another way, such as `test_*.py` or `*_test.go`, is never listed or picked as the control, so a branch whose only tests are named that way reads `n/a: no new or changed test files`. A rename counts under its new path, and a deleted file is dropped. `--base` defaults to `origin/<defaultBranch>`, or `origin/main` when the config sets no `defaultBranch`. Only committed changes count, so a test file not yet committed is not listed.

**Which files are enforced.**

- A task marked `proof fails on main: yes` enforces `catch` on the listed files among its `files` and `amended` paths, and one marked `preserves behavior: yes` enforces `preserve`.
- An unmarked task that lists a risk-path file among those paths enforces `catch` as if it were marked. A risk-path file matches the risk set `resolveRiskPaths` reads ([`plan-chain-scripts.md`](./plan-chain-scripts.md) § Stop paths) and no `testGlobs` pattern, so a task that only adds tests under a risky directory changes no risky code and enforces nothing. The set names code other code calls, so a change there with a test that passes on base proves nothing about that change.
- Paths match the diff exactly, so a marked task whose test file the diff doesn't touch enforces nothing.
- On a plan whose `parseTasks` returns no task, a `proof fails on main: yes` or `preserves behavior: yes` line outside HTML comments enforces every listed file. The line may open with `- `, and `yes` must be the whole value, as `parseTasks` reads it. When the diff changes a risk-path file, every listed file is enforced `catch`, or `preserve` when the `preserves behavior: yes` line is there.
- A listed file both modes reach is a usage error, because one file can't both fail and pass on base. A file marked both ways that the diff doesn't touch is no error.
- Every other file is reported and never enforced, so a plan with no marks whose diff changes no risk-path file never fails this check.

The exported `readMarkers(planText, riskSet)` returns these inputs as a sorted list of `catch <file>` and `preserve <file>` entries, one per marked path in each task's `files` and `amended` paths whether or not the diff touches it, plus a `catch <file>` for each path of an unmarked task that lists a risk-path file, or `catch *` and `preserve *` for a plan with no tasks. An optional third argument takes the repo's `testGlobs`, and the defaults stand in when it is left out. With no `riskSet` it adds no risk entries. A no-task plan's `catch *` from a risk-path change is added by the run, because it depends on the diff and not on the plan. The enforcement map is built from that list, filtered to the listed files before the both-modes check, so the two can't disagree. `readMarkers` throws when `parseTasks` does. `record.mjs` compares the list at two heads, and whether each plan has tasks, to decide whether a `test` record may carry.

**The command.** Each file runs through `testFileCommand` from `.ai-skills/config.json` in a shell, with the file's path quoted by `quoteForShell` and appended after one space. An empty string counts as unset, and a value that isn't a string is a config error. The exported `runCatching(planPath, { base, command, timeoutMs })` takes a command and a timeout that replace the config's and the fixed one, which is how the tests run it. Each run's output is dropped with `stdio: "ignore"`, so only the JSON reaches stdout and a chatty suite has no pipe to fill. `NODE_TEST_CONTEXT` is deleted from each run's environment, because an inherited `child-v8` value makes a nested `node --test` exit 0 on a failing file.

**The base side.** A detached worktree at the merge base, in a directory unique to the run, made with `mkdtemp` under `<toplevel>/.prism-catching/`, where `<toplevel>` is the `git rev-parse --show-toplevel` of the plan's repo. It sits inside the checkout and not in the system temp directory, so package resolution from the worktree walks up through the checkout to the same `node_modules` its own tests resolve. It doesn't sit under the git common dir, because jest-haste-map ignores every path containing `/.git/`, so a Jest repo would find no test there and every enforced run would read `blocked`.

Before the `mkdtemp`, the run appends `/.prism-catching/` to the file `git rev-parse --git-path info/exclude` names, creating it when absent, unless a line already holds it. That keeps the directory out of `git status` while the committed `.gitignore` stays untouched. Jest reads neither file, so a Jest run in the same checkout while a run is live, or beside a leftover run directory, collects the copies under `.prism-catching/` as tests too.

The `git worktree add` runs with `-c core.hooksPath=<run dir>/no-hooks`, an empty directory the run owns, so no checkout hook fires. `/dev/null` lost because how git on Windows reads it as a hooks path is unverified. Every `testGlobs` match the diff adds, changes, or renames, not only the listed test files, is checked out into the worktree at its committed `HEAD` version by one `git checkout <head> --pathspec-from-file=-` run in the worktree, with literal pathspecs and the same empty hooks directory, and nothing else from head is copied. Helpers and fixtures in a test folder go with the tests, because a new test that imports one would otherwise fail on base for a missing or stale helper rather than for the code it tests. A checkout, not a raw blob write, keeps what git keeps on checkout: the executable bit, a symlink, a submodule entry, and checkout filters such as `eol` conversion. Every file is checked out before any of them runs, so a listed file that imports another finds it.

**The control.** Before any listed file runs on base, one control file runs there: the first test file, in sorted path order, that the merge base holds and the diff doesn't touch. The old path of a rename counts as touched. Without it, a base checkout that can't run tests at all would read every file as `catches`. A slow or broken file that sorts first slows or blocks every run.

**Outcomes.** The head side runs each file from the repo root, in the working tree, after the base worktree is removed. Each file's outcome is the first of these that holds:

1. The head run has no exit code: `blocked`.
2. The head run fails: `fails-at-head`.
3. The base run has no exit code: `blocked`.
4. The base run fails, for any reason including an import the base lacks: `catches`. Otherwise `passes-on-base`.

A run has no exit code when a signal ended it, it could not start, or it ran past the timeout.

**What copying only `testGlobs` matches costs.**

- A test that reads a fixture or helper outside `testGlobs` that the diff adds or changes finds the base version, or nothing, on base. It can fail there and read `catches` even when its assertions would pass against the base code, or pass there against a stale fixture and read `passes-on-base` when it should catch.
- On a dirty tree, the head side runs the working-tree files, which the `head` sha may not hold, while the base side got the committed version.

**The timeout.** Each run is killed with `SIGKILL` after 10 minutes (`RUN_TIMEOUT_MS`), and the file reads `blocked` with `why` naming it. The timeout is fixed rather than a setting, because its only job is to keep one hung file from holding verify and the worktree. The kill reaches only the process `spawnSync` started: the shell, or the command itself when the shell replaces itself with a single command, as bash does. Any process that one started, such as the per-file test process `node --test` spawns, can keep running. The worst case is (1 + 2 × files) × 10 minutes: the control, each file on base, and each file at head. So a caller runs the script in the background or through a shell call with no time cap. A capped call is killed mid-run and leaves its run directory behind.

**Cleanup.** A `finally` runs whether the base side returned or threw:

1. `git worktree remove --force <run dir>/tree`.
2. Delete the run directory, which also holds `no-hooks/`.
3. `git worktree prune`, only when the remove failed. Prune clears every stale worktree registration in the repo, not only this run's, so it runs only when this run left one.

A cleanup that still fails prints one stderr line naming the leftover run directory and the steps that clear it: `git worktree remove --force <run dir>/tree`, delete the run directory, and `git worktree prune` only if the remove failed. It keeps the JSON and the exit code, because the report is still true. The shared `.prism-catching/` directory stays, because a parallel run may be using it. Two runs at once each work in their own run directory and never remove the other's.

**A run killed from outside**, such as a cancelled verify or a capped shell call, never reaches the `finally`. It leaves its run directory and a registered worktree. Clear each leftover `<toplevel>/.prism-catching/run-*` in the same order: `git worktree remove --force <run dir>/tree`, delete the run directory, and `git worktree prune` only when the remove failed. Clear only runs that are no longer running, because a live run's directory looks the same as a leftover, and removing it breaks that run.

**The output.** One JSON object on stdout:

```json
{
  "base": "<merge-base sha>",
  "head": "<HEAD sha>",
  "result": "pass | fail | blocked | n/a: <reason>",
  "why": "<one line, or null>",
  "control": "<path, or null>",
  "files": [{ "file": "<path>", "enforce": "catch | preserve | null", "outcome": "catches | passes-on-base | fails-at-head | blocked | null" }],
  "risk": ["<path>"]
}
```

`risk` is on every result that prints JSON: the sorted risk-path files, outside `testGlobs`, that the diff adds, changes, renames, or deletes, read from `git diff --name-only --no-renames` between the merge base and `HEAD`, so a rename counts under both paths and a file deleted off a risk path still counts. It feeds the `test` row check in `record.mjs` (§ verify/record.mjs), and on its own never makes the result `fail`.

`result` is the first of these that holds:

- **`n/a: no new or changed test files`** when nothing is listed. It is checked before the command, so it wins over an unset one.
- **`n/a: not configured`** when `testFileCommand` is unset and nothing is enforced. Nothing runs.
- **`fail`** when an enforced file misses its mode: a `catch` file that isn't `catches`, or a `preserve` file that isn't `passes-on-base`. `why` names each miss. It outranks `blocked`, because a definite miss is the more useful answer.
- **`blocked`** when a file is enforced and the proof can't run: `testFileCommand` is unset, with `why` naming it and `.ai-skills/config.json`; the control fails or is missing; the base worktree fails, a failed `git worktree add` or head checkout included; or an enforced file is `blocked`.
- **`pass`** otherwise. With nothing enforced, the problems that would block read `pass` with `why` naming them, so a plan with nothing enforced never fails verify.

`outcome` is null for a file that never ran, as when the command is unset or the control or the base worktree stopped the run. `control` is null when nothing is listed, the command is unset, or no control file exists.

**Exit codes.** 0 for `pass` and either `n/a`. 1 for `fail`. 2 for `blocked`, which still prints the JSON. 2 on a usage or config error, which prints `catching: <message>` on stderr and no JSON:

- a missing, extra, or unknown argument, or `--base` with no ref
- an unreadable plan, or a plan in no git repo
- a config that doesn't parse, a rejected `testGlobs`, `stopPaths`, or `riskPaths`, or a `testFileCommand` that isn't a string
- a `parseTasks` throw, the both-marks task included
- a `--base` with no merge base with `HEAD`
- a `git` call that fails or times out while reading `HEAD`, the diff, or the merge base's files for the control
- a listed file both modes reach

## The retro-line check

`plan-retro-line.ts` fails a closed live folder plan whose `Retro:` line under `## PR Readiness` is empty, absent, or names no file. The retro writes the `> Closed:` line and the `Retro:` line together, so a closed plan whose `Retro:` line says nothing usable was left unfinished.

**What counts as closed.** A `> Closed: <YYYY-MM-DD>` line before the plan's first `## ` heading. A plan with no such line passes, whatever its `Retro:` line holds. The check reads no review line.

**What the `Retro:` value must be.** The check reads the text after the colon of the last `Retro:` line under `## PR Readiness`, trimmed:

- **Empty or absent** fails.
- **A single token**, with no whitespace, is read as a path from the repo root once backticks are stripped, and fails unless it names a regular file.
- **A value holding whitespace** passes and is not read as a path, so `none — no trigger` and the prose lines on older plans pass.

**What it can't see.** It cannot tell whether `none — no trigger` is true, and a retro that never ran leaves no `> Closed:` line for it to key on. The resume table is what sends a session to the retro, and it does so only while the PR is open. `merge-bar.mjs` covers the merge side: it fails while the `Retro:` line is empty, so a session allowed to merge runs the close step first (§ review/merge-bar.mjs). A person merging by hand runs no merge bar, so their PR can still merge before its close step.

**Why only folder plans.** It reads `.prism/plans/<name>/plan.md` and skips epic folders, flat plans, and `.prism/archived/`. The retro of an epic or a flat plan stays declinable or lives in a different file, so an empty line there is not a defect.

**It is PRISM's own lint and is not delivered.** PRISM runs it over its own plans in its build check. A consumer's folder plans get no enforcement from it, so a consumer who wants the same guarantee writes their own check against the line shapes above.

## Invocation

In a consumer, the commands are `node .claude/hooks/review/reconcile.mjs`, `node .claude/hooks/review/record.mjs`, `node .claude/hooks/review/merge-bar.mjs`, `node .claude/hooks/review/post.mjs`, `node .claude/hooks/verify/check-report.mjs`, `node .claude/hooks/verify/record.mjs`, and `node .claude/hooks/verify/catching.mjs`. `review/ignore.mjs` is imported by `review/record.mjs` and `post.mjs`, not run. `review/lines.mjs` is imported by `merge-bar.mjs` and `plan/retro-trigger.mjs`, not run. `verify/evidence.mjs` is imported by `verify/record.mjs`, not run. `verify/record.mjs` also imports `check-report.mjs`, and `readMarkers` from `catching.mjs`. In PRISM's own tree the same files sit under `scripts/ai-skills/hooks/` in place of `.claude/hooks/`. All of these are zero-dependency `.mjs` files with a `.d.mts` sidecar, they carry the runtime ownership marker, and `HOOK_RUNTIME_FILES` delivers them with the rest of the runtime ([`hook-runtime.md`](./hook-runtime.md)). None needs the executable bit. `reconcile.mjs` and `post.mjs` need `gh` signed in. `review/record.mjs` and `check-report.mjs` read only local files. `verify/record.mjs` reads local files and, for the carry, local git, and `merge-bar.mjs` reads the plan, local git, and `.ai-skills/config.json` as committed at the reviewed sha. `catching.mjs` runs local git and `testFileCommand`.
