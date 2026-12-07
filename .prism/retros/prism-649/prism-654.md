# Retro — PRISM-654

**Target:** `.prism/plans/prism-654/plan.md` and `spec.md` (child A5 of epic-prism-649)
**Grain:** per-pr
**Trigger:** review: review round 1 at a23dfcb1: 0 critical, 1 major, 2 minor, 2 nit
**Generated:** 2026-12-06
**Graded at:** `1b5377f2`, the head of PR #685. Verification ran at `1f0c4d9a`, and the two commits after it are plan-only records (`plan: record verification`, `plan: review record`).

## Charter coverage

Every source `.ai-skills/config.json#retroEvidence` declares was reached: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. PR #685 has no reviews, no issue comments, and no inline review comments, so the execution record holds no human reading. The Windows leg of CI reads `CI pending on 1b5377f2`, and the session's watcher owns it. No question is wholly unanswered, and one is answered for Linux only.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, with additions. AC-1 to AC-4 and AC-6 to AC-8 are met on their machine evidence at `1b5377f2`. `grep -n 'patterns.json'` on the skill prints one line, numbered 2, and that line holds each of the eight required strings once (`#N`, `/pull/N`, `lower-cased`, `ratchet.mjs --update`, the rung order, the resolve-row span, `retro-report.md`, `With no person present`). The template holds `exemplar` on 2 lines, each naming all eight field names, at 82 lines and 18 headings (18 on `origin/main`). `measureSkillLoad` prints `"bodyLines":35`, `"totalLines":117`, and the template as the only counted file, with no `prism-retro` hit in `skill-loaded-lines.test.ts`. `git diff --name-only origin/main...HEAD -- .prism/rules scripts/ai-skills/hooks` prints nothing. AC-5's machine half is met: the `## Review-miss fix ladder` section sits after `## Lessons`, and the seed copy holds 2 `](./pattern-ratchet.md)` links. AC-9 rests on CI: `prism-check (ubuntu-latest)` passed at `1b5377f2`, and verify passed typecheck, lint, test, build, and spec at `1f0c4d9a`. | `## Acceptance Criteria`, `spec.md`, the AC greps and `measureSkillLoad` run at `1b5377f2`, `gh pr checks 685`, `## Verification` | AC-5's human half stays with a person. A source check of `lesson-promotion.md` against `reconcile.mjs` and `pattern-ratchet.md` found no divergence in the claims it spot-checked: the open-class test (`OPEN_CLASS_THRESHOLD`, no resolve row, class trimmed and lower-cased in `openClasses`), the exemplar failing when untracked or when it matches its own regex (§ Counting), and the field rules (§ Validation). It did not walk every sentence. AC-9's Windows half is pending. |
| Were there issues or bottlenecks? | Two. Review round 1 found 1 Major, 2 Minor, and 2 nit, which cost three fix commits (`T1 fix`, `T2 fix`, `T3 fix`) and a decision item that became the `prism-retro` route Decision, and round 2 read `clean`. Challenge round 1 raised 1 blocking and 5 non-blocking findings and round 2 raised 6 more non-blocking, all absorbed before auto-approval. | `## Challenge`, `## Review`, `git log origin/main..HEAD` | The review's findings are not stored in the plan, so the Major itself is unread. The `T1 fix` body says round 1 found the never-write rule and the two-PR test stated without reasons, and it does not say which finding was the Major. |
| What improvements could we make? | `docs/ai-skills/iris.md` line 15 still says Iris "logs it resolved only when a person approves". For a registry proposal the retro logs nothing and the follow-up appends the resolve row, so the sentence now reads as if approval resolves every class. See Action Items. | `docs/ai-skills/iris.md`, `shared.md` step 2, `lesson-promotion.md` § How an approved entry lands | Not a defect the plan's Decision names wrongly: approval is still a necessary condition, so the sentence is true and incomplete. |
| Did we follow the code standards? | Yes. Verify passed at `1f0c4d9a` with format `n/a: not configured`. Review round 2 read `clean` at `268e8f83`, and round 1's fixes landed as separate commits, never amends. No `load: always` rule and no module under `scripts/ai-skills/hooks/` changed. None of the added lines outside the plan folder holds the word `load-bearing`, which the plan's A4 Decision asks for. `prism-check` passed on ubuntu, and AC-9 names mirror drift among the failures that check would raise. | `## Verification`, `## Review`, `git log`, `git diff origin/main...HEAD`, `gh pr checks 685` | none |
| Did we do anything wrong, or could we have done better? | Two plan gaps the challenge caught before any code: a T3 proof run with plain `node --test` that fails with `ERR_MODULE_NOT_FOUND` (it became the `tsx` form and a Decision), and a build that could start before A1 merged (it became the Decision that the build waits for A1 and a merge of `origin/main`). Review then found step 2's rules stated with no reasons, which the first T1 draft should have carried, since the rule that explains the why is in `.prism/rules/writing-voice.md`. | `## Challenge`, `## Decisions`, `git log` | none |
| Are the tests passing? | Yes on Linux, and unanswered on Windows. `prism-check (ubuntu-latest)` passed in 2m46s at `1b5377f2`, and verify's test check passed at `1f0c4d9a`. `prism-check (windows-latest)` is `CI pending on 1b5377f2`. | `gh pr checks 685`, `## Verification` | The Windows result. |

## Fidelity gap

- **Two rules shipped in step 2 that no requirement, acceptance criterion, or Decision states.** A class whose entry already sits in the registry, or whose follow-up is already open, gets no new proposal, and its line names that follow-up. A class line and its proposal JSON go in the `retro:` commit body when no report is written. Review round 1's fixes (`T1 fix` and `T3 fix`) added both, and `lesson-promotion.md` § How an approved entry lands and § What a proposal holds state them. The no-report home follows Decision 7's reason, and the duplicate rule follows the approved outcome, since a second proposal would file a second follow-up for one fix. Both are inside scope, and the commit subjects and bodies are the only plan-side record. Observation only.
- **One scope change went through a Decision.** The `prism-retro` route to `lesson-promotion.md` sits in three manifests outside the spec's Affected systems, with a `prism-architect` fit verdict of "follows from the approved outcome", and the PR body lists it. Review round 1 raised it as a decision item, and the route Decision records the verdict that resolved it.
- **The plan otherwise matches the shipped code.** No `## Decisions` entry is refuted by the record.

## Action Items

- Reword `docs/ai-skills/iris.md` line 15 so a registry proposal's resolve row is the follow-up's, for example "and logs a resolved class only when its fix lands" — proposed owner: A3 (#656), which owns the user docs → its Tasks. The plan's Decision keeps the line in A5 because it is not wrong, so this needs no ticket.

## Lessons exits

none. No lesson's rule now lives in a file a verdict names, since none concerns the review-miss ladder or the retro's report shape. The oldest dated lessons are 2026-09-07, which is exactly 90 days before 2026-12-06 and so not older than 90 days. No two lessons duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class, so the registry rung had nothing to propose and no resolve row is appended. `reconcile.mjs 685 --json` was clean, and the PR holds no human comment to log.

## Citations

### Plan evidence

- `plan.md` `## Decisions` (10 entries), `## Challenge` (rounds 1 and 2), `## Verification` (head `1f0c4d9a`), `## Review` (rounds 1 and 2), `## Acceptance Criteria` AC-1 to AC-9.
- `spec.md` Requirements 1 to 9.

### Execution record

- `retro-trigger.mjs .prism/plans/prism-654`: exit 0, one reason, `review: review round 1 at a23dfcb1: 0 critical, 1 major, 2 minor, 2 nit`.
- `git log origin/main..HEAD`: the three `fix` commits `73c9ddc1`, `2bb1b99d`, and `d1af22cb`, and the route Decision `1f0c4d9a`. `git diff --stat origin/main...HEAD`: 26 files.
- PR #685: draft, no reviews, no issue comments, no inline comments. `gh pr checks 685`: ubuntu pass, windows pending.
- `.ai-skills/skills/prism-retro/shared.md` step 2 and step 5, `.prism/templates/retro-report.md`, and `.prism/architect/_toolkit/lesson-promotion.md` read at `1b5377f2`, with `pattern-ratchet.md` and `reconcile.mjs` for the AC-5 spot check.
