# Retro — PRISM-635

**Target:** .prism/plans/prism-635/plan.md
**Grain:** per-pr
**Trigger:** review: review round 1 at e0b56138 (part 1 of 2): 0 critical, 1 major, 2 minor, 2 nit; review: review round 1 at f3722548 (part 2 of 2): 0 critical, 1 major, 3 minor, 5 nit; amended: T9; amended: T11
**Generated:** 2026-12-06
**Graded at:** b19834de

## Charter coverage

Verification and review round 2 ran at 35beb683 and d35c9404, and the two commits after the verified sha (`d35c9404`, `b19834de`) touch only the plan folder, so that evidence holds at the PR head. This report covers the last part (part 2 of 2). Part 1 merged earlier, so `origin/main..HEAD` holds part 2's commits only. GitHub was reachable this run. PR #647 has no issue comments, no review objects, and no inline threads, so the PR threads add nothing.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said | Yes in substance. Every task T6 to T11 has a commit, and no Decision's rationale was contradicted. Machine criteria hold at the head: the roadmap path is cited once in each of `prism-product`, `prism-intent`, `prism-prd`, `prism-strategy` and the strategy template, and `prism-start-ticket`'s `shared.md` is `1 0` against `origin/main`, one line added and none removed. The roadmap template is 18 lines with its four horizon and release headings. Part 1's criteria stand on the same verification and review lines. | `## Decisions`, `## Tasks`, intent AC-9 and AC-14, `git diff --numstat origin/main`, `git log origin/main..HEAD` | The human-graded criteria that need a scratch-repo run (AC-3 to AC-7, AC-10 to AC-12, and AC-8's scratch-repo half) have no recorded run: unanswered |
| Issues or bottlenecks | Each part's review round 1 found a Major and smaller findings, and round 2 came back clean for both. The challenge ran two rounds and resolved all five blocking points. | `## Review`, `## Challenge`, the `T6`, `T8`, `T9`, `T11 fix:` commits | The review's finding text is not in the plan, which holds counts only, so causes come from the fix commit subjects: partial |
| Improvements | Two, both below: `files` lists that miss a doc the change makes false, and a list-size default that recurred in a sibling mode. | Fix commits `8e102a42`, `35beb683`, plan commits `52545447`, `d820ad50` | none |
| Code standards followed | Lint, typecheck, build, and the spec check all pass at the verified sha, and review round 2 recorded `clean`. | `## Verification`, `## Review` | Verification evidence logs live under `/tmp` and were not reopened this run, so the pass results are read from the plan's table |
| Anything wrong or better | The plan's `files` for T11 omitted `docs/ai-skills/parker.md` and `docs/workflow.md`, found by review round 1. T9's roster check first matched the whole file, which passed with the roster row deleted. | `amended:` lines on T9 and T11, `behavior change:` line on T9, commits `e06474ac`, `35beb683` | none |
| Tests passing | Verification: typecheck, test, lint, build, and spec pass at 35beb683. The PR's `prism-check` on ubuntu-latest and windows-latest is `CI pending on b19834de`, owned by the session's watcher. | `## Verification`, `gh pr view 647` check rollup | Windows-leg result: unanswered until CI finishes |

No charter question is wholly unanswered. Three carry a gap no source reached: the criteria that need a live run, the review's finding text, and the CI result.

## Fidelity gap

Shipped as planned, with three plan-versus-record differences, none of which refutes a Decision:

- **The stack went from three PRs to two.** The intent proposed three. The Decision on the cut merged parts 2 and 3 before any code, and part 2 shipped everything that Decision names.
- **T11 grew after review round 1.** Its `files` named `docs/personas.md` only. Round 1 found `docs/ai-skills/parker.md` still described Parker's handoff as an optional Linear initiative and `docs/workflow.md` listed Nora only as `prism-start-ticket`, so the plan was widened (`52545447`) and fixed (`35beb683`). The Decision to run the docs tasks beside the skill task held: the review's source-verify pass caught the gap before the PR left draft.
- **The default-limit trap the Decision named for the duplicate check recurred.** Review round 1 found the release-scope candidate list carried `gh issue list`'s default of 30 results, and the same fix (`--limit 1000`) went in with `8e102a42`. The Decision's reason held and applied one mode wider than it named.

## Action Items

- Before a task adds a persona lane or renames a doc's claim, grep the docs tree for the persona's old description and list every hit in the task's `files`, because T11's list missed two docs until review — observation only

## Lessons exits

none. The oldest entries in `.prism/lessons.md` are dated 2026-09-07, exactly 90 days before today, so none is older than 90 days, and no entry's rule now lives in a file a verdict names.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed `No open class has 3 or more rows.`, so there is no open class.

## Citations

### Plan evidence

- `.prism/plans/prism-635/plan.md`: `## Decisions` (thirteen entries), `## Challenge` (round 1 blocking 5, round 2 resolved 5), `## Review` (rounds 1 and 2 for each part), `## Verification` (verdict done, head 35beb683), the `amended:` lines on T9 and T11, and the `behavior change:` line on T9.
- `.prism/plans/prism-635/intent.md`: acceptance criteria AC-1 to AC-15.

### Execution record

- `node scripts/ai-skills/hooks/plan/retro-trigger.mjs .prism/plans/prism-635` exited 0 with the four reasons on the Trigger line.
- Commits: `78f999dd` T6, `cdccfbb9` T7, `7b1a2280` T8, `f1bb13f8` T9, `2f611f32` T10, `b995b3d4` T11, fixes `8e102a42`, `a1fe7f68`, `e06474ac`, `35beb683`, plan commits `46c5317e`, `52545447`, `d820ad50`.
- PR #647: draft, head b19834de, 0 comments, 0 reviews, `prism-check` pending on both legs.
