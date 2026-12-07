# Changelog

PRISM uses semantic versioning; this file tracks evolution by phase and epic, most recent first.

---

## [1.0.0] — 2026-12-07

### Who this is for

PRISM 1.0.0 is a clean break. Run `npx @huntermcgrew/prism@1.0.0 update`, then `npx @huntermcgrew/prism@1.0.0 doctor`.

- Anyone on 0.10.0 or earlier should read this entry before updating.
- Left alone: flat plans, your own skills and plans, and a `core.hooksPath` that isn't PRISM's.
- **A skill or agent file of yours that an earlier PRISM already overwrote can't be recovered.** 0.10.0 and earlier, and the unpublished 1.0.0 tree before the fix below, wrote over a skill or agent of yours at a `prism-*` or `tdd` name with no `.bak`, and a later eject deleted it. 1.0.0 stops doing that, but it can't bring back a file an earlier adopt or update already replaced. Restore those from git or another copy.
- Upgrading from 0.10.0 may leave `.bak` copies of the four guides behind: `writing-a-plan.md`, `writing-a-rule.md`, `writing-a-skill.md`, and `writing-an-architect-doc.md`. `prism update` leaves them in `.prism/architect/guides/`, and its copy step then carries them, `.bak` files included, into `.claude/architect/guides/`, `.codex/architect/guides/`, and `.cursor/architect/guides/` for each host you use. If you never edited those guides, delete the `.bak` files in every one of those places.
- A repo that already ran `update` from the unpublished 1.0.0 tree: `prism update` removes `prism-self-review`, `prism-pr-review`, their agent files, the removed reconcile gate (backed up first as `.claude/hooks/reconcile-gate.mjs.bak`, which you can delete), and that gate's `SubagentStop` registration, and keeps your own `SubagentStop` entries. That tree's PR review also put a `<!-- prism-verdict -->` marker in its summary comment, and nothing writes or reads it now.
- Versions 0.7.0 to 0.10.0 are not recorded in this file.

### Adopt and eject leave a repo with its own AI tooling intact

- `prism adopt` writes `.prism/.install-record.json`: the files it created, the files it replaced and their `.bak` backups, every edit to a shared file, and your `core.hooksPath` before adopt. `prism update` keeps the record current.
- `prism eject` reverses that record. It removes what adopt created, puts replaced files back from their backups, and takes out only PRISM's hook entries, ignore lines, and `paths.json` keys, so your own stay. It restores `core.hooksPath`, keeps anything you changed since, and names each kept file or `.bak` it made.
- An install from before the record ejects by PRISM's markers and command patterns, and lists under "Unattributed" what it could not attribute instead of deleting it. Eject no longer removes a `codex-config.toml` on its generated header alone, because another generator can write the same header.
- **`prism doctor` can now exit non-zero on an install it called healthy.** It reports an error when a host in `hosts` is missing a PRISM skill or agent file, which happens when another generator that writes `.ai-skill-generated` removes them. Run `prism update` to restore them. A CI step that runs `prism doctor` fails until you do. See the [install layout doc](https://github.com/HunterMcGrew/PRISM/blob/main/templates/install/.prism/architect/_toolkit/install-layout.md).
- **A skill or agent of yours at a name PRISM ships is left alone.** Adopt and update no longer write over your own `tdd/` skill, `prism-implement.md` agent, or anything else of yours at a `prism-*` or `tdd` name in a skill or agent directory. Each run prints a line saying PRISM's skill of that name is not installed for that host until you rename yours. With an install record, eject removes a skill or agent only when the record lists it as one PRISM created, and so do the cleanup of a skill PRISM stops shipping and of a host dropped from `hosts`. On an install with no record, such as one adopted with 0.10.0, a skill directory that carries `.ai-skill-generated` or an agent file with PRISM's header line still counts as PRISM's and is rewritten. Earlier versions overwrote such a file with no `.bak`, and a later eject deleted it. PRISM cannot recover those bytes, so restore them from git or another copy.
- The install record now lists a `.prism/` file of yours that adopt backed up before writing PRISM's, and eject moves your `.bak` back. An install adopted before this keeps your bytes at `<file>.bak`, which eject does not name, so move it back by hand.
- Update no longer copies a `.bak` under `.prism/` into `.claude/`, `.codex/`, and `.cursor/`. A copied one could take the place of the backup of your own platform file at the same name, so eject put the wrong bytes back. A `.bak` an earlier version copied there stays until you delete it.
- Adopt and update no longer fail on a skill or agent of yours that uses a braced shell variable, such as the one for your home directory. The check for unsubstituted tokens now reads only the files PRISM wrote in that run.

### New hooks stop agents on day one

Claude Code and Codex get the agent hooks on `prism update`. Codex runs them only once you trust the project's `.codex/` layer. Cursor gets no agent hooks, so none of them deny there. The git hooks below run under any tool.

- The commit gate denies a commit with `-a`, `--no-verify`, or no paths named, and more than one commit in a command. On a branch whose intent says `size: small`, it also denies a commit that takes the branch past the small limits.
- The commit gate skips its size, weakened-tests, and stop-path checks when the plan is already closed on `origin`'s default branch, so a `PRISM-NNNN followup:` commit isn't judged against a finished plan. A ticket branch keeps those checks until its closing retro merges. A repo with no `origin` remote reads closure from its own HEAD.
- On a small plan with no tasks, a `behavior change:` line in `plan.md` lets a commit edit or remove a test line.
- The commit gate denies a commit it can't build an index for when `git commit` itself would succeed, such as one that names a force-staged ignored file. Before this, that commit went through unchecked.
- `size.mjs` counts a Cursor `.mdc` rule mirror as a doc, like its `.md` source, so a mirror edit no longer pushes a small ticket to standard. It also reads a generated skill's `.ai-skill-generated` marker as build metadata, so a ticket that adds one skill can stay small.
- The secrets gate denies reading a `.env` file other than `.env.example`, a `.pem` or `.key` file, or anything under a `secrets` folder. Its remedy is `node .claude/hooks/env-keys.mjs <file>`, which prints the key names without values.
- The brief gate denies a subagent brief to a workflow stage over 15 non-blank lines. On Codex it only logs.
- The approve guard denies an agent editing a chain file's approval lines, and running the approval script. The one exception: after the person approves in chat, the agent may run the approval command once, as a bare `node <repo's approve.mjs> <path>` with nothing else on the line.
- The write gate, which holds an edit to a path the architect manifest routes until the agent has read that path's docs, also judges Claude's `PowerShell`, `NotebookEdit`, and `MultiEdit` calls and Codex shell commands sent as an argv array, so none of them reaches a routed path unseen. Its `cat` remedy is spelled with an absolute path, so a `cd` into a nested worktree no longer credits the wrong checkout.
- A shell write that opens with `cd <worktree> &&` is judged against that worktree's architect docs, and one read of each clears it, where before the gate also asked for the session checkout's copies. When a later step could get back to the session checkout, the gate judges the command under both.
- The approve guard no longer denies a command that only mentions `approve.mjs` in a heredoc or a quoted message, and the write gate no longer denies a read-only command with `|`, `;`, `&`, `<`, `>`, `(`, or `)` inside quotes. A real run of the approval script still denies.
- A doc read in one worktree clears the write gate in another worktree of the same repo when that worktree's copy has the same text. The read credit moves to the git common dir, with `.prism/` as the fallback.
- In a worktree, the approve guard, `hook.mjs`, the push gate, and the commit, secrets, and brief gates also run the worktree's own copy beside main's, and a deny from either wins. Only main's copy can allow, so the approval script to run is main's. The commit gate denies a command that sets `PRISM_HOOK_UNION_PARENT`, and `PRISM_HOOK_UNION_DEADLINE_MS` lowers the deadline for the worktree's copy, never raises it.
- A gate that can't fully parse a long command now finds its readable lines in linear time. A 10,000-line command took about 790 ms per tool call and takes about 1 ms.
- `PRISM_HOOK_DENY_DISABLE=1` turns off every deny except the secrets gate's and the approve guard's. `PRISM_HOOK_DISABLE=1` stops every hook except those two. The secrets gate and the approve guard ignore both switches. The git hooks read neither.
- The review labels are removed: nothing writes or reads `effort:*`, `confidence:*`, or `review:has-minors`. Labels already on your PRs stay until you delete them.

A deny message names what clears it. The [troubleshooting page](https://github.com/HunterMcGrew/PRISM/blob/main/docs/troubleshooting.md#a-prism-hook-denied-an-agents-command) lists what clears each one.

### Git hooks

- `prism adopt`, `prism update`, and the agent's session start set `core.hooksPath` to `.githooks`, which holds PRISM's `pre-commit` and `pre-push` shims. They are delivered when `claude` or `codex` is in `hosts`.
- A `core.hooksPath` that isn't PRISM's, or hooks already in `.git/hooks`, are left alone, and `prism doctor` reports it as info.
- A hook with no command in the `gitHooks` key of `.ai-skills/config.json` skips with a notice and exits 0.

### Git gates and git hooks are on by default

- **`prism update` turns on the git gates and git hooks.** It adds the `hooks` and `gitHooks` keys your `.ai-skills/config.json` lacks. Set a key to `false`, or a hook's `command` to `""`, before updating to keep that one off.
- `prism init` writes `gitHooks.preCommit` when `package.json` declares Prettier or Biome, and `gitHooks.prePush` when it declares ESLint or Biome, or the repo configures Ruff. `prism adopt` and every `prism update` add an entry your config lacks. A repo that declares neither tool gets no entry.
- A detected command runs the tool's own binary, never a `package.json` script of the same name: `pnpm exec` with pnpm, `yarn run --binaries-only` with Yarn 2 or later, and `npx --no --` with npm, Yarn 1, and Bun, which fails instead of downloading a missing tool.
- `prism init` writes `hooks.commitCleanupPass` and `hooks.pushVerification` as `true`, and `prism adopt` and `prism update` add either one that is absent, so the agent's cleanup-pass hold and push verification are on after the update. Adopt and update print one line per key they add, `--dry-run` only lists them, and a config with nothing to add isn't rewritten.
- To keep a gate off, set its `hooks` key to `false`. To keep a git hook off, set its `command` to `""`. A deleted key comes back at the next update, and a key that is there is never changed. `prism eject` leaves the added keys in your config.
- A glob that starts with `!` excludes the files it matches. Detected entries end with excludes for the files PRISM writes, such as `!.claude/**`, `!.prism/**`, `!REVIEW.md`, and `!AGENTS.md`, and the formatter entry also excludes `pnpm-lock.yaml`, `package-lock.json`, and `npm-shrinkwrap.json`.
- A hook with no command, no globs, or only `!` globs skips with a notice and exits 0. The hooks still match their globs when a commit runs with `GIT_LITERAL_PATHSPECS=1` set, as PRISM's own commit script does.
- The agent's push gate skips `commands.lint` or `commands.format` only when PRISM's pre-push hook runs that same lint command, or its pre-commit hook that same format command, so a broader lint command still runs at push.

### Skill renames and removals

`prism update` removes the old skill directories, and the persona names still route to their new skills.

| Old skill                | Now                  | Persona               |
| ------------------------ | -------------------- | --------------------- |
| `devils-advocate`        | `prism-challenge`    | none                  |
| `prism-code-dev`         | `prism-implement`    | Clove                 |
| `prism-code-review-pr`   | `prism-review`       | Briar (Eric routes here) |
| `prism-code-review-self` | `prism-review`       | Briar                 |
| `prism-data`             | `prism-metrics`      | Tess                  |
| `prism-debugger`         | `prism-debug`        | Sasha                 |
| `prism-documentation`    | `prism-docs`         | Eli                   |
| `prism-founder`          | `prism-strategy`     | Vera                  |
| `prism-onboarding`       | `prism-onboard`      | Atlas                 |
| `prism-qa-test-plan`     | `prism-qa-plan`      | Reese                 |
| `prism-skill-forge`      | `prism-forge-skill`  | none                  |
| `prism-standup-summary`  | `prism-standup`      | Lilac                 |
| `prism-surface-audit`    | `prism-audit`        | Zoe                   |
| `prism-ticket-start`     | `prism-start-ticket` | Nora                  |
| `prism-user-stories`     | `prism-intent`       | Mira                  |

- One review skill replaces both 0.10.0 reviewers. `prism-pr-review` is retired: its source sits in `.ai-skills/deprecated/`, which the build does not read, and "Eric", "review pr", and a PR URL all route to `prism-review`.
- Retired with no replacement: `prism-conductor` (Sol), `prism-doc-walker` (Theo), and `prism-review-loop`. Sol and Theo no longer route.
- New with no predecessor: `prism-plan`, `prism-spec`, `prism-verify`, `prism-product`, and `prism-mvp-cut`.
- `prism-product` is Nora's second skill. It turns a PRD or an MVP cut into an epic and stories cut for parallel work, keeps the roadmap at `.prism/roadmap.md`, prioritizes and grooms the backlog, triages new tickets, and scopes a release. Every tracker and roadmap write waits for a yes, and a bare "Nora" still routes to `prism-start-ticket`. Its Claude agent runs on Sonnet at high effort.
- `prism-mvp-cut` is a utility skill with no persona. It cuts the MVP for an initiative into now, later, and never, and writes `.prism/prds/<slug>-mvp.md` for you to rule on. Parker offers it after a greenfield PRD, and Vera for a priority that bets on a new product.
- Ren (`prism-refactor-scout`) is rebuilt as a named-only scout. He scans the default branch's tip for logic written more than once, applies the Rule of Three with the review's duplication thresholds, and keeps a ledger under `.prism/refactor/` that remembers what you declined. He changes no source and files no ticket.
- Winston (`prism-architect`) planned work at 0.10.0 and is now a consult that answers approach questions. "Plan this out" now routes to `prism-plan`.

### The new workflow

Work runs through a plan folder at `.prism/plans/<ticket>/`: intent, design when needed, spec, an architect fit review of the spec, plan, two challenge rounds, implement, verify, review, draft PR, and retro.

- A ticket runs one of three sizes. Standard is the default. A small ticket is code-only work within the limits `size.mjs` checks, and it skips the spec, fit review, plan, and challenge stages. An epic splits work into child folders under one tracker parent.
- You usually touch it twice: approve the intent, then read the PR. Approval is `approve` in chat, or the approval script run in a terminal.
- A few things add a touch: a design marked for approval, a plan that fails auto-approve, a `blocked` report or a second `needs-replan` on one task, a change the architect confirms is intent-level, a fit review the architect can't settle, and a review that would add a dependency or need destructive git.
- On a standard ticket and each epic child, `prism-architect` reviews `spec.md` before the plan is written: whether every named option was weighed, whether each rejected one carries evidence, and whether existing code already does the job. Each round leaves a line under the spec's `## Fit review`, and `auto-approve.mjs` refuses the plan until the last one passes.
- A question after the intent goes to `prism-architect` first. Only one the architect finds would change the approved intent reaches you.
- Stages commit their own work. The session pushes and opens the PR.
- Each challenge round runs each open task's own proof on the pre-change tree, skipping aggregate commands such as `pnpm test`. It flags a proof that already passes there, and a task that rewrites an existing test line with no `behavior change:`.
- Flat plans keep working and are not migrated.

Plans are leaner:

- A new folder plan has no `## History` or `## Sessions` section. A task is its field list plus at most two gotcha lines, and `## Decisions` holds only scope changes and open questions.
- The intent carries three Approach lines, Chosen, Rejected, and Unknown, and the approval script refuses to stamp an intent without them.
- A plan cut into a stack of PRs lists `Part <k> of <m>` lines under `## Tasks`, and `bundles.mjs` builds one part at a time.

Stages run lighter:

- Each stage skill declares its tool list. On Claude Code, verify and review get no `Edit` or `Write`, so `verify/record.mjs` writes `## Verification`.
- `prism-implement` runs on the session's model.
- `prism-review`, `prism-spec`, and `prism-intent` run on Opus, joining `prism-architect`, because each one sets or checks what every later stage is bound by.
- The always-on rules are cut to at most 5,000 words, which PRISM's own build checks. `branch-plan.md`, `code-comments.md`, `code-standards.md`, `lazy-artifacts.md`, and `writing-voice.md` moved to path loading, a short always-on `writing-voice-summary.md` stands in for the last, and `AGENTS.md` is smaller.

[`docs/workflow.md`](https://github.com/HunterMcGrew/PRISM/blob/main/docs/workflow.md) walks through each stage.

### Review and verify

- One review replaces the 0.10.0 self-review and PR review. The session dispatches `prism-review` as a fresh subagent after verify and before the draft PR opens. It runs at most two rounds and exits at zero Critical and zero Major findings. What's left after round 2 goes in the PR body.
- The review writes each round's one line under `## Review` through `review/record.mjs`. The session posts a decision item, or a Critical or Major still open, as a marked inline comment through `review/post.mjs`.
- `reviewIgnore` names paths the review never raises a finding on. Unset, it skips PRISM's own files and the operational records, such as plans and lessons.
- `REVIEW.md` sits at the repo root and is the rulebook every review reads. While its first line starts with `<!-- prism:review`, `prism update` keeps it current. Delete that line and the file is yours.
- After each push, the session runs `reconcile.mjs` and logs each human comment the agent review missed in `.prism/metrics/review-misses.jsonl`. `prism adopt` and `prism update` add `.prism/metrics/review-misses.jsonl merge=union` to `.gitattributes`, so two branches that each append a row merge cleanly.
- `prism-verify` runs every automated check the repo configures and records the results under `## Verification` in the plan.
- The retro (`prism-retro`) is a fixed last stage of a plan folder. Its close step always runs, and the full report runs only when `retro-trigger.mjs` finds a trigger: a review line that isn't a bare `clean`, a third challenge round, or an amended task.
- `merge-bar.mjs` holds a folder plan whose `Retro:` line under `## PR Readiness` is empty or missing, so the retro's close step runs before a merge. On a stack of PRs it checks only the last part.

### Review grades acceptance criteria from recorded proof, not from reading the code

- **After `prism update`, verify writes `evidence.md` beside a plan folder's `plan.md`, and review grades each machine-checked criterion from it.** One `verify/record.mjs` call writes `## Verification` and `evidence.md`, or neither, and the verify commit stages both. Each row names the criterion, its proof kind, the artifact, the commit the proof ran at, and a result of `pass`, `fail`, `weak`, or `missing`. A criterion is met only on a `pass` row. `fail`, `weak`, `missing`, and a record written at a different head than the one reviewed all grade unmet, and the review never reads the code to change a grade a row sets. A plan folder verified before this has no `evidence.md` and is graded as before, until its next verify run writes the file.
- **An Evidence line now names its kind of proof: `Evidence (machine, <kind>)` or `Evidence (human, capture)`.** The kinds are `test`, `measurement`, `capture` (a saved screenshot or video), and `log`, so a `human` line asks a person to look at a captured artifact, never to read the code. A line written before the kinds, such as `Evidence (machine)`, is graded on its result with kind `none` and never reads as missing. The [acceptance criteria template](https://github.com/HunterMcGrew/PRISM/blob/main/templates/install/.prism/templates/acceptance-criteria.md) defines each kind and maps older evidence onto them.
- **Verify runs a catching-test check, `verify/catching.mjs`, on every run.** It runs each new or changed test file once on the base commit and once at head, one call per file. A test listed by a task marked `proof fails on main: yes` must fail on base and pass at head, and one listed by a task marked `preserves behavior: yes` must pass on both. Every other new test is reported and never fails verify, so an unmarked plan whose diff touches no risk path passes as before. A test that fails on base only because the code it imports doesn't exist yet counts as catching. An unchanged control test runs on base first, and the run is `blocked` when it fails.
- The base side is a git worktree under `.prism-catching/` at the repo root, added with git hooks off. Each run removes its own directory, and the first run adds a `/.prism-catching/` line to `.git/info/exclude` so the directory stays out of `git status`. See [what PRISM writes](https://github.com/HunterMcGrew/PRISM/blob/main/docs/what-prism-writes.md) for clearing a run killed partway.
- **Set `testFileCommand` in `.ai-skills/config.json` yourself, because `prism update` doesn't add it.** It is the command one test file runs through, with the file's path appended, such as `node --import tsx --test`. `prism-onboard` proposes it beside `commands.test`. While it is unset, a verify run that enforces a test file is `blocked` with a reason naming the key, and every `test` criterion records `weak`, or `fail` when its test fails at head, so review grades it unmet. See the [parameterization reference](https://github.com/HunterMcGrew/PRISM/blob/main/docs/parameterization.md).
- `prism-plan` marks a bug's failing-test task `proof fails on main: yes`, and marks `preserves behavior: yes` on a task that changes no behavior and whose tests call only names that exist on base. A small ticket's `plan.md` carries the same lines above `## Verification`. A task that carries both marks is a parse error.
- **A new `riskPaths` key makes verify enforce the tests on risky code, whatever the task's mark.** An unmarked task that lists a risk-path file has its new or changed tests enforced to fail on base, as if it were marked `proof fails on main: yes`, and a task marked `preserves behavior: yes` keeps its pass-on-both check. On a plan with no tasks, a diff that changes a risk-path file enforces every new or changed test the same way, unless the plan carries the `preserves behavior: yes` line, which keeps its pass-on-both check. The catching output lists the risk-path files the diff changed as `risk`, and while that list holds a file, verify's `test` row reads `n/a: blocked` when `commands.test` is unset, instead of `n/a: not configured`.
- The default `riskPaths` covers `hooks`, `shared`, `common`, `utils`, and `util` directories at the root and at any depth, plus `.githooks` and `.husky` at the root only. It also matches a React app's `src/hooks/`, so new tests a task adds there must fail on base; mark a refactor's task `preserves behavior: yes` instead. A list you set replaces the default, `[]` turns it off, and `stopPaths.contract` always joins the set. A test file never counts as a risk-path file, and a match never sends a plan to a person.
- **Agents no longer stop to explain before changing a public API, a shared type, or a shared utility.** The check-in is gone from `core-principles.md`, `autonomous-bug-fixing.md`, `code-standards.md`, `REVIEW.md`, `prism-implement`, and `prism-architect`, and the risk-path checks above stand in for it. Adding a dependency and destructive git still pause for you, and a contract change the approved intent doesn't call for still goes to you as an intent change. A `stopPaths.contract` match still sends a plan to you at approval, unless the spec's Affected systems names that exact path.
- **The PR body opens with an `## Evidence` section.** On a plan-folder branch, every body sync rebuilds its table from `evidence.md` and lists each `human` criterion with its capture, awaiting you. A branch with no plan folder deletes the section, and `reconcile.mjs` never reports it missing. When `evidence.md` is stale at the reviewed head, review and the PR stage re-run verify first. See the [workflow guide](https://github.com/HunterMcGrew/PRISM/blob/main/docs/workflow.md).

### The architect's ruling closes calls that used to wait on a person

- **After `prism update`, the main session can merge on a recorded architect ruling.** When review leaves a Critical or Major open after round 2, leaves a decision item, or a commit lands after the reviewed sha, `prism-architect` rules on it. A ruling that the PR is safe to merge goes under the plan's `## Review`, and `review/merge-bar.mjs` passes on it. A ruling covers commits up to its own sha only, so a source commit after it still fails the bar, and with no ruling the bar fails as before.
- **A fit review past round 3 closes on the architect's ruling.** `round 4: proceed by architect` now passes `auto-approve.mjs`, beside `proceed by person`, and a bare `proceed` past round 3 still fails. The person is asked only when the architect escalates.
- The architect also accepts or rejects a `proposed` AC adjustment. Every ruling is listed in the PR body with the scope changes, so you can veto it, and every intent still needs your approval.

### The merge bar passes a clean merge of the default branch

- **Merging `origin/<defaultBranch>` into a reviewed branch no longer sends the PR to a person.** `review/merge-bar.mjs` passes a two-parent merge after the reviewed sha when its second parent is on `origin/<defaultBranch>` and `git show --remerge-diff` prints nothing, meaning git's automatic merge was committed with no hand edits. The commits that merge brings in are skipped, because each reached the default branch through its own PR.
- A merge with a conflict resolved by hand, an edit made during the merge, or a merge of any other branch still fails and asks for another review round. So does a merge when the local `origin/<defaultBranch>` ref is missing.
- The script now reads `defaultBranch` from `.ai-skills/config.json` as committed at the reviewed sha, falling back to `main`, once a commit follows that sha, so a later commit cannot point it at the branch itself. A config that does not parse makes it exit 2. A git without `--remerge-diff` also exits 2 on such a merge instead of passing it.

### The main session merges on the review bar, with no flag

- **`features.mainSessionMayMerge` is removed, and the main session now merges in your repo too.** After `prism update`, the main session may flip a PR ready and squash-merge it once the merge bar holds at the PR head and CI is green on that head, whether or not your config ever set the flag. Before, a config without the flag left every merge to a person. The rule is "Who merges" in `.prism/rules/git-conventions.md`, and ADR-0091 records why.
- A person still merges when the bar fails: a source commit after the last review round, or a Critical or Major still open after review round 2. A reviewer or subagent never merges, and approving a PR stays yours. Branch protection you set on GitHub is untouched.
- A `features.mainSessionMayMerge` key left in `.ai-skills/config.json` still validates, and nothing reads it, so you can delete it or leave it.

### Found work goes ahead or becomes a proposal, without asking

- **After `prism update`, a session files out-of-scope work it finds as a `proposal`-labeled tracker issue, with no yes from you.** The issue body holds a draft intent, the PR body lists it with its link, and the run never stops for it. Nothing is built from it until you approve its intent, and `prism-intent` removes the label then. Filing one creates only that issue: it edits, closes, assigns, or links no other issue, and never creates the label.
- **A repo without the `proposal` label gets the proposal in the plan instead.** The session records it as a `PROPOSAL` entry in the plan's `## Decisions`, holding the draft intent, and the PR body lists it and says how to add the label. On GitHub, add it once with `gh label create proposal`, and later proposals are filed as issues. A repo with no reachable tracker works the same way.
- Found work that serves the approved outcome and stays close to the ticket's scope folds into the open PR, or after merge goes in a follow-up PR with no new ticket, without asking, and the PR body lists each one. Work that only improves nearby code counts as out of scope however small, and becomes a proposal or a `## Cleanup Items` entry. See [`followup-scope.md`](https://github.com/HunterMcGrew/PRISM/blob/main/templates/install/.prism/rules/followup-scope.md).

### The pattern ratchet holds a known bad pattern at its count

- **`prism update` adds `commands.patterns` to `.ai-skills/config.json` and delivers the ratchet, and neither checks anything until you write a registry.** When the key is absent, `prism init`, `prism onboard write-config`, `prism adopt`, and `prism update` set it to `node .claude/hooks/patterns/ratchet.mjs`, and adopt and update print a line saying so. A value you set is kept, so set it to `""` before updating to keep the scan off. Deleting the key doesn't keep it off, because the next update adds it back. The verify stage runs the slot like every other set slot, and with no registry the scan prints one line and exits 0. `prism doctor`'s warning that the verify stage will check nothing ignores this slot. `prism eject` leaves the key in your config, so delete it after an eject.
- `.prism/patterns.json`, the registry, names each pattern by a regex and globs, with a replacement, an exemplar file that already shows the fix, and a reason. `.prism/patterns-baseline.json` holds the accepted count per entry. Both are yours: no install and no persona writes either one, so the ratchet starts with your first entry.
- `node .claude/hooks/patterns/ratchet.mjs` runs the full scan, which fails when a count rises above its baseline or falls below it, and on a missing or self-matching exemplar. `--update` records a count that fell or is new and never raises one, and `--report --json` prints each entry's count for another tool to read. Every failure names the entry's replacement, exemplar, and reason. PRISM writes no CI file, so add the scan to CI yourself.
- The commit gate on Claude Code and Codex now runs a ratchet check. It counts each changed file a registry entry covers and denies an agent's commit that raises a count, naming the fix. It also denies a registry or baseline that doesn't validate, a baseline count raised by hand, and a commit that removes an entry or changes its `regex`, `flags`, or `globs`, unless a plan task lists the registry or, on a branch with no plan tasks, the commit holds only the registry and the baseline. A repo with no registry gets the gate it had before. Cursor has no commit gate, so there only the full scan catches a new copy.
- At plan close, the retro's fix ladder puts a registry entry first. For a review-miss class whose misses come from two or more PRs and that one regex over a set of globs can catch, the retro proposes the entry as JSON for you to approve, and never writes the registry itself.
- Zoe's audit gains a pattern registry lane, which her `patterns` mode runs alone. It reads `ratchet.mjs --report --json`, lists each entry's count beside its baseline, flags a missing or self-matching exemplar and an entry that timed out, and names each zero-count entry as a keep-or-retire call for you. She never edits the registry or the baseline.
- Ren's scan report gains a `## Registry proposals` section. Each duplicate candidate at its threshold gets a registry entry written as JSON, when one regex matches every copy and no other file and a tracked exemplar exists, or a line naming why not, including `declined` and `registered`. A new `burn-down` pass proposes one PR that rewrites one entry's copies, with each file's count and a `size: small` intent holding `burn-down: <id>`, and skips an entry another pushed branch is already burning down. A scan's close offers `burn-down` for each entry above 0 with no burn-down in flight. Ren still writes no registry, baseline, or source, so you take a proposal to `prism-architect` and `prism-intent`.

The [pattern ratchet page](https://github.com/HunterMcGrew/PRISM/blob/main/docs/pattern-ratchet.md) walks through a first entry, the baseline, reading a deny or a scan failure, CI, and retiring an entry.

### New optional config keys

`stopPaths`, `testGlobs`, `secretPaths`, `importAliases`, `reviewIgnore`, `ci.requiredCheck`, `riskPaths`, `testFileCommand`, `gitHooks`, `hooks`, and `commands.patterns` are new in `.ai-skills/config.json`. None of them were in the schema at 0.10.0, and an existing config stays valid. `prism update` adds `gitHooks`, `hooks`, and `commands.patterns` when they're absent, as the sections above describe.

Three keys changed:

- `features.conductorMayMerge` is gone, and nothing reads it. The main session merges on the merge bar with no flag, as "The main session merges on the review bar, with no flag" above describes.
- `modelTiers.top` and `modelTiers.worker` are gone and can be deleted.
- `modelTiers.overrides` reads only its `briar` entry, for the `prism-review` dispatch. A 0.10.0 `eric` entry does nothing now, and `prism update` does not migrate it, so rename it to `modelTiers.overrides.briar` by hand to keep the setting.

### Codex

`prism update` sets `project_doc_max_bytes` in `.codex/config.toml` so Codex reads past the default 32 KiB of `AGENTS.md`. It writes the key only when `AGENTS.md` is over that limit or `.codex/config.toml` already exists, and keeps a larger value you set. The repo-level key is not yet verified in a live Codex run. `prism doctor` warns when `AGENTS.md` is over the limit.

### Also since 0.10.0

- On Claude Code, compaction keeps its place: a summary template runs before a compact, and a note after it sends the session back to its plan. Codex gets neither. After a compact, a folder plan also keeps a bug root cause confirmed mid-ticket as a `## Decisions` entry.
- An umbrella speed bump denies, once, a new heading in a doc on the manifest's `umbrellas` list, so a section about one subsystem gets its own routed doc. New installs get a list that names the rule files too. `prism update` never rewrites `.prism/architect/manifest.json`, so an existing install adds an `umbrellas` key by hand, and lists the rule files in it to cover them. Copy the other new routes from `templates/install/.prism/architect/manifest.stub.json` in the same pass, such as `REVIEW.md`, `.prism/review/**`, and `.githooks/**`. Replace the `prism-qa-test-plan` route with `prism-qa-plan`, and drop `.prism/skills/**`, which routes nothing now. Drop a `.claude/skills/prism-pr-review/**` route if your manifest has one, because its target, `_toolkit/eric-review-modes.md`, no longer ships.
- The `<project>.pauseBeforeCommit` git config preference is removed, so the authoring skills never pause before a commit. You can unset it.
- Atlas offers to draft architect docs for the main areas of your code during onboarding, and you can decline.
- `prism onboard` refuses to run outside a git repo, with the same message `prism adopt` and `prism update` print, and writes nothing there.
- Skill, agent, and Codex config headers that `prism adopt` and `prism update` write now say `Regenerate with: prism update`, where they named `pnpm prism:build`, a script only PRISM's own checkout has.
- `prism doctor` runs more checks than it did at 0.10.0. [`docs/adopt-prism.md`](https://github.com/HunterMcGrew/PRISM/blob/main/docs/adopt-prism.md#check-install-health-with-prism-doctor) lists them in run order.
- `prism doctor` warns when the secrets, commit, or brief gate is on disk but not registered, as it already did for the hook and the approve guard, and warns when no `commands` slot is set.
- `prism update` keeps a hook of yours that sits in the same matcher group as a PRISM hook, moving it to a group of its own under the old matcher. Before this, update deleted it.
- `prism init` proposes `commands` (`typecheck`, `test`, `lint`, `format`, and `build`) from your `package.json` scripts as `<package manager> run <script>`, with the manager picked from the lockfile, writes them, and prints each one. `format` comes only from a check-mode script such as `format:check`, a `lint` or `format` script that runs `--fix` or `--write` is skipped, and npm's default `test` placeholder is never proposed. `prism detect` reports the proposal under `commands`.
- `prism init` no longer fails on Next.js, SvelteKit, and the other stacks `prism detect` reports, and `techStack` in the config schema accepts all of them.
- With `hooks.pushVerification` on, the push gate now runs the `lint` and `format` commands `init` wrote, so it can deny a push, and `prism-verify` records real results for each slot `init` filled, where it recorded `n/a: not configured`.
- `prism onboard` (`write-config`, `generate-rules`, and `state`) lets Atlas finish in a repo that installed PRISM from npm. Atlas confirms each `commands` slot, and writes the config before it generates rules so the generated review pass reads your commands.
- A missing `.ai-skills/config.json` makes `adopt`, `update`, and `doctor` print a message that names `npx @huntermcgrew/prism init`.
- `prism adopt --seed-agents-md` writes `AGENTS.md` before the sync, so one run fills its rules block. Adopt's notices, summary line, and second-adopt refusal name `--seed-agents-md`, `prism update`, and absolute guide URLs, where they named `pnpm prism:build`, `pnpm prism:update`, and relative `docs/` paths.
- A `prism update` that changes nothing leaves `.prism/.sync-manifest.json` as it was, so a healthy install no longer shows a modified file.

---

## [Epic C — First-Contact Reconciliation] — 2026-06-16

Epic tracking issue: #195

- Added `pnpm prism:adopt` install entry — seeds `.prism/` from `templates/install/.prism/`, then runs the first sync to establish the steady-state baseline manifest (#196)
- Added first-contact onboarding mode to Atlas — detects established repos, surveys existing skills/architect-docs/ADRs/rules/docs (and their paths), runs a discovery sweep, and adopts-or-leaves per asset class without overwriting existing work (#197)
- Added ADR-0059 (first-contact adopts via seed-and-sync), updated install-layout doc with first-contact section, and closed the epic (#198)

---

## [Epic A — Docs Overhaul] — 2026-06-16

Epic tracking issue: #180

- Added Atlas documentation onboarding question set with established-repo detection (#186)
- Made the documentation kit config-driven and removed Thrive-specific references from operational docs (#185)
- Flattened the `docs/` tree and de-Thrived the taxonomy — `content/dev/` moved to top-level `docs/` (#183)
- Retired the paired-dev-doc convention from spec surfaces; added ADR-0058 (#182, #184)
- Added documentation config block to `.ai-skills/config.schema.json` (#181)
- Wrote timeless user guides (`docs/overview.md`, `docs/getting-started.md`, `docs/workflow.md`, `docs/personas.md`) and slimmed the README (#187)

---

## [#171 — prism:migrate-skill CLI] — 2026-06-16

- Added `pnpm prism:migrate-skill` command for migrate-mode automation when renaming or moving skill sources (#177)

---

## [#170 — prism:update hardening] — 2026-06-16

- Hardened `prism:update` source handling and deduplicated platform-dir resolution (#176)

---

## [#163, #164 — check and cleanup] — 2026-06-15 to 2026-06-16

- Added prose cross-reference lint to `pnpm prism:check` — broken internal links now fail CI (#175)
- Deleted the orphaned `.generated/cursor-skills/` tree (#174)

---

## [#154 — prism:update epic] — 2026-06-15

Epic: distribution-pull and consumer sync tooling

- Phase 1: `_toolkit` namespace separation — moved architect docs and ADRs to underscore-prefixed subdirs (#156)
- Phase 2: hash manifest (`.sync-manifest.json`) for drift detection (#165)
- Phase 3: `pnpm prism:update` command — three-way merge into consumer repos (#167)
- Phase 4: `.prism/custom` overlay model for consumer overrides (#168)
- Phase 5: path-based ownership classifier (#166)
- Phase 7: `prism-skill-forge` utility skill for creating new skills from within PRISM (#169)
- ADR-0057 promotion and install-layout doc update on epic close (#172)

---

## [Sol conductor — #115, #127, #131, #138] — 2026-06-13 to 2026-06-14

Epic: Sol multi-agent orchestration conductor

- Phase A: self-growing conductor v1 — scaffold, goal-state, agent definitions, report-back protocol, fleet management (#126)
- Phase B: hierarchy decomposition and greenfield decompose mode (#144)
- Phase C: teams, cross-team seam, and integration gate (#145)
- Phase D: scale — batching and partitioning (#146)
- ADR-0048, ecosystem registration, and dev doc on epic close (#106)
- Added seed-sync enforcement and CI workflow (#151)
- Added idempotency marker to Eric's PR-review summary template (#149)
- Inlined Tier-1 rule bodies into AGENTS.md so Codex honors the tier model (#153)

---

## [Wave 4 — Thrive backports] — 2026-06-04 to 2026-06-05

Backport wave 4 from Thrive's `.claude/` toolkit:

- Wave 4.1: governance and git-workflow rule ports (#76)
- Wave 4.2: utility-skill support (`/prism-handoff`) (#78)
- Wave 4.3: `prism-review-loop` utility skill (#85)
- Cross-runtime rule-tier honoring: Cursor `.mdc` globs and Codex AGENTS.md block (#102)
- Slimmed AGENTS.md — externalized behavioral norms to Tier 1 rules (#100)
- Three-tier follow-up-scope model ported from Thrive (#114)
- Added CONTEXT.md ubiquitous-language glossary (#89)

---

## [Wave 3 — writing and AC rules] — 2026-06-04

- Wave 3.1: writing voice and acceptance-criteria rule refinements (#72)

---

## [Wave 2 — persona upgrades] — 2026-05-24

- Wave 2 PR 1: Foundation rules and closing-messages doc (#41)
- Wave 2 PR 2: Sasha six-phase debug workflow, evidence grading, case file (#42)
- Wave 2 PR 3: Eric two-axis review restructure (#43)
- Wave 2 PR 4: Winston re-plan mode, vertical slicing, AFK/HITL, mode banners (#44)
- Wave 2 PR 5: Iris persona and Parker/Atlas STOP conventions (#45)
- Backport from Thrive PR 2028: shipping-flow agent hygiene (#47)
- Backport from Thrive PR 2039: structural-leverage review concepts (#69)

---

## [Phase 3 — Parker PRD persona] — 2026-05-23

- PRISM-3.1: Scaffolded Parker with greenfield mode (#27)
- PRISM-3.2: Brownfield mode step files (#28)
- PRISM-3.3: Reviewer rubric dispatch (#29)
- PRISM-3.4: Linear initiative handoff (#30)
- PRISM-3.5: ADR-0043 and paired dev doc (#31)

---

## [Phase 2.6 — Ren refactor scout] — 2026-05-23

- PRISM-2.6.1: Scaffolded Ren skill source and registered role (#23)
- PRISM-2.6.2: Step files for the 8-phase scout workflow (#24)
- PRISM-2.6.3: State lib doc and gitignore (#25)
- PRISM-2.6.4: ADR-0042 and paired dev doc (#26)

---

## [Phase 2.5 — Theo architect-doc walker] — 2026-05-22 to 2026-05-23

- PRISM-2.5.1: Scaffolded Theo skill source and registered role (#19)
- PRISM-2.5.2: Step files for the 8-phase workflow (#20)
- PRISM-2.5.3: State lib doc, scenarios, gitignore (#21)
- PRISM-2.5.4: ADR-0041 and paired dev doc (#22)
- Dogfooded Atlas against this repo — smoke test, anchor warning fix, docs (#18)

---

## [Phase 2 — Atlas onboarding skill] — 2026-05-22

- PRISM-2.1: Atlas skill scaffold, interactive flow, config writing (#14)
- PRISM-2.2: Stack detection subsystem (#15)
- PRISM-2.3: Per-team rule generators (#16)
- PRISM-2.4: Stub-anchor population mechanism (#17)

---

## [Phase 1.5 — bridge work] — 2026-05-22 to 2026-05-23

Five sub-phases (1.5a through 1.5f) consolidating the bifurcated install layout and closing gaps from Phase 1:

- PRISM-1.5c.1: Universal rule backports (#6)
- PRISM-1.5c.2: Sasha upgrade (#7)
- PRISM-1.5c.3: Nora upgrade (#8)
- PRISM-1.5c.4: Eric dual-mode (#9)
- PRISM-1.5c.5: Three-tier rule loading model (#10)
- PRISM-1.5c.6: Zoe persona (#11)
- PRISM-1.5d: Tokenization and content cleanup (#12)
- PRISM-1.5e: Deletion test added to Winston, Eric, Briar (#13)
- Phase 1.5f: Collapsed `.generated/`, committed `.cursor/skills/`, decisions verdict pattern, draft-PR-by-default, ADR-0044 (#34–#38)
- Replaced manifest catch-all with explicit globs and shipped ADR-0035 (#49)
- Codified implementation task detail bar; routed Pixel through Winston (#3)

---

## [Phase 1 — Foundation] — 2026-05-02 to 2026-05-04

- Initial extraction from Thrive's `.claude/` toolkit (2026-05-02)
- Phase 1: skill generator, canonical sources for every named persona, dogfood prefix migration (#1)
- Bifurcated install layout — `.prism/` canonical with build-time copies into platform dirs (#2)
