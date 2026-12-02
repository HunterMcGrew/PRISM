# Retro — prism-606

**Target:** `.prism/plans/prism-606/plan.md`
**Grain:** per-pr
**Trigger:** review: review round 1 at 042ca4b8: 0 critical, 1 major, 5 minor, 1 nit
**Generated:** 2026-12-02
**Graded at:** 202425f0

## Charter coverage

No PR exists for the branch yet (`gh pr list --head` returned none), so PR comments, reviews, and the check rollup were not read, and CI reads as `unreachable this run: no PR head to read` (GitHub Actions is configured, `gh` is signed in). Round 1 and round 2 findings come from the plan's record lines and the session's execution facts. 1 of 6 is unanswered.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, with one wording gap. All 3 Decisions match the diff. AC-8 and AC-9 graded by command at 202425f0: `two hook state-file globs` count 0, `AGENTS.md. last` count 0 in both flow docs, `pnpm prism:build` count 0 and `prism update` count 12 in the guide. AC-1 to AC-7 rest on round 2's `clean` and the passing test run at e3b2c55f. | plan `## Decisions`, `## Review`, `## Verification`; `git diff 098e9b6c..HEAD` | The human-evidence clauses of AC-1 and AC-7 (a run against the packed tarball) have no record in the plan. The docs state the manifest-rewrite condition as "version or a file hash differs"; the code (`recordsSameContent` in `update.ts`) also rewrites when the file count differs. |
| Issues or bottlenecks? | One Major in round 1: the consumer twin paraphrased a new canonical sentence. Round 2 was clean. | `## Review` lines, session facts | none |
| Improvements? | See Lesson candidates. | `## Review`, session facts | none |
| Followed code standards? | Yes after round 2. The Major broke the minimum-edit rule for curated twins in `consumer-sync-flow.md` § Curated seed twins. | `## Review`, `.prism/architect/_toolkit/consumer-sync-flow.md` | Round 2's Minor and nit detail are from the session, not from a report the plan keeps. |
| Anything wrong, or better? | Yes. The Minor fix landed at 202425f0 after round 2 and was never re-reviewed. `merge-bar.mjs` now fails on it, so a person merges or another round runs. | `merge-bar.mjs` at HEAD, `git log 3980bab5..HEAD` | none |
| Tests passing? | Partly. typecheck, test, lint, build, and spec passed at e3b2c55f. 202425f0 changed one doc file after that, and nothing re-ran at it. | `## Verification` | `CI pending`: not applicable, no PR. `pnpm prism:check` was not re-run at 202425f0 and is unanswered at the head. |

## Fidelity gap

Shipped matches the three Decisions, with one wording gap. `docs/what-prism-writes.md` now says the manifest is "rewritten by an `update` when the PRISM version or a shipped file's hash differs from the recorded one". The code skips the rewrite only when the version matches, the file count matches, and every recorded hash matches (`recordsSameContent`, `scripts/ai-skills/update.ts`), so an added or removed file also rewrites it, and `update.test.ts` has a test for the added case. The Decision 3 sentence in both `consumer-sync-flow.md` copies reads "the version and every file hash match the previous manifest", which covers it. The Minor's fix reworded a sentence about a code condition and stated it more narrowly than the code, and no round saw the result.

## Action Items

- Before the merge, either run review round 3 at 202425f0 or have a person merge, because `merge-bar.mjs` exits 1 on that commit. If the commit is touched again, state the rewrite condition in `docs/what-prism-writes.md` as the code has it: version differs, a file added or removed, or a hash differs. — proposed owner: session → fold into the active PR per `.prism/rules/followup-scope.md`

## Lessons exits

Five entries expire, each older than 90 days with no reference from a plan, rule, ADR, or architect doc in that time, and all five move to `.prism/archived/lessons-archive.md`:

- `A control arm that receives an always-on instruction doing the same job is not a control` (2026-08-02): last cited by `writing-voice-port.md` on 2026-08-14.
- `A refactor that moves an existing check under a new condition narrows its reach silently` (2026-09-02): no reference found.
- `A site with no opt-in object cannot be found by grepping the name of the site that has one` (2026-09-02): no reference found.
- `A bug report's inventory is a snapshot of where the reporter looked, not a boundary on the defect` (2026-09-02): no reference found.
- `Prose naming who performs a step goes stale when a refactor moves the step, and no symbol search finds it` (2026-09-02): no reference found.

`AC evidence commands are code` stays, because `prism-565/plan.md` cited it on 2026-11-27. No entry promoted and none merged.

## Review-miss classes

`reconcile.mjs --classes` printed `No open class has 3 or more rows.` No open class. No PR exists, so the session has logged no human comment.

## Lesson candidates

Proposed only. Nothing is appended.

- **Extend `A reworded architect-doc sentence that fixes one half can narrow the other` (2026-11-18)** with this ticket's case: a review fix rewrote prose about a code condition and still stated it more narrowly than the code. Rule: when a fix rewrites prose about a condition in code, quote the condition from the source (`recordsSameContent`'s three tests) in place of summarizing its effect. This is the third time the family has shown up, so it meets the bar as an update to the existing entry.
- **A curated twin of a sentence written in the same diff keeps canonical verbatim minus unreachable names** does not meet the bar. `consumer-sync-flow.md` § Curated seed twins already owns it ("keep it to the minimum edit that removes the unreachable reference"), and the write gate loaded that doc for the edit. This was a miss of a rule that was in front of the author, which review caught. Hold it until a second occurrence.

## Citations

### Plan evidence

- `.prism/plans/prism-606/plan.md` `## Decisions`: the `what-prism-writes.md` seeding order, both `consumer-sync-flow.md` second-adopt quotes, the manifest no-op sentence in both Idempotency paragraphs.
- `.prism/plans/prism-606/plan.md` `## Review`: round 1 at 042ca4b8 (0 critical, 1 major, 5 minor, 1 nit), round 2 at 3980bab5 (clean).
- `.prism/plans/prism-606/plan.md` `## Verification`: all checks pass at e3b2c55f.
- `.prism/plans/prism-606/intent.md` AC-1 to AC-10 and its `size: small` bound.

### Execution record

- `git diff 098e9b6c..HEAD` for `docs/what-prism-writes.md`, both `consumer-sync-flow.md` copies, the consumer `install-layout.md`, `scripts/ai-skills/update.ts`, and `update.test.ts`.
- 202425f0 changed `docs/what-prism-writes.md` only, after round 2.
- `node scripts/ai-skills/hooks/review/merge-bar.mjs` at HEAD: exit 1, naming 202425f0.
- `size.mjs origin/main`: `small`.
- Out-of-scope doc items filed as #627 (session fact, not read from the tracker this run).
