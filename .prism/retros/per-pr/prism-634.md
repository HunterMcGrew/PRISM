# Retro — PRISM-634

**Target:** `.prism/plans/prism-634/plan.md`
**Grain:** per-pr
**Trigger:** review: review round 1 at d1723774: 0 critical, 1 major, 2 minor, 1 nit
**Generated:** 2026-12-06
**Graded at:** e5c8d4e2 (PR #643 head; source last changed at c00f4148, and every commit after it touches only `plan.md`)

## Charter coverage

Git, `gh`, and the verify logs were all reachable, so none of the 6 questions is unanswered. Two are partial: the review's round 1 report was never written to the plan or the PR, and CI has not finished.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, with two recorded scope additions. All nine acceptance criteria are met against the diff, and the four `## Decisions` entries hold. | Intent AC-1 to AC-9 graded against `git diff origin/main...HEAD`, `roles.json` entry, generated adapters, `grep` for AC-7 and AC-8 with the `tdd` positive control, the skill body and template | AC-2 to AC-6 are human-evidence criteria, graded here by reading the skill and template. They stay on the PR's list for a person. |
| Were there issues or bottlenecks? | Two. The `small` sizing broke on the build's `.ai-skill-generated` markers (fixed separately in #638). Review round 1 found five items, fixed in one commit. | Plan Decision 2, `.prism/lessons.md` entry dated 2026-12-06, review lines, c00f4148 commit body | The round 1 report is not stored, so the five items below come from the fix commit's message and cannot be matched to the 1 major, 2 minor, 1 nit, and 1 decision item. |
| What improvements could we make? | The intent's Regression surface named only the lists of utility skills. Parker's handoff lists (`closing-messages.md`, `docs/ai-skills/parker.md`, his skill's next steps) were found by review instead. | Intent `## Regression surface`, Decision 3, c00f4148 | none |
| Did we follow the code standards? | Yes. Round 2 swept clean, and `pnpm prism:check` passed at c00f4148, spec-scope lint included. The skill and template state a reason with each rule and hold no counts of growing sets. | `## Review` round 2, `## Verification` (spec, lint, build rows), `.prism/rules/writing-voice.md` read against `shared.md` and the template | Round 2's per-pass sweep is a coverage line the session holds, not stored in the plan. |
| Did we do anything wrong or could we have done better? | The `small` call was made from file types and not from `size.mjs` output after the build. The first route sweep missed Parker's own handoff lists. | Lessons entry 2026-12-06, Decision 2, Decision 3 | none |
| Are the tests passing? | Locally yes: 3548 pass, 0 fail, 1 skipped at c00f4148. On the PR, CI pending on e5c8d4e2 for both `prism-check (ubuntu-latest)` and `prism-check (windows-latest)`. | `## Verification` row `test` and `/tmp/tmp.6Asz4MnRlL/test.log`, `gh pr view 643` check rollup | The session's watcher owns the CI result. The head differs from the verified sha by plan-only commits. |

## Fidelity gap

Shipped as approved, with two additions the plan already records.

- **Parker's handoff lists (implement stage, found by review).** The intent promised one offer line each in Parker's and Vera's skills plus a line in every list of utility skills. Review round 1 found that Parker's own route lists still sent a cut PRD straight to `prism-intent` for the whole PRD. The fix reworded his next steps and edited `closing-messages.md`, `docs/ai-skills/parker.md`, `docs/personas.md`, and the install twin. Decision 3 names those paths.
- **A cut with no PRD (review stage).** The intent let Vera start a cut from a strategy section, and `business-layer.md` § 3 says the bridge into engineering crosses `prism-prd`. The skill now offers `prism-prd` first when `prd: null`. Decision 4 records it, and the PR body lists it for Hunter's veto.
- **Slug and stakes (review stage).** The cut now takes a PRD-less slug from the initiative's or priority's name, and the skill says the PRD's `stakes` field sets review rigor and not the cut's dial. Neither is in the intent's text. Both are small clarifications inside the approved outcome.

Intent open question 2, that Parker offers the cut and does not auto-run it, held: the shipped line says "run none of them unasked".

## Action Items

- Observation only: when an intent adds a handoff offer to a persona, list that persona's other route tables in its Regression surface. This ticket's sweep found the utility-skill lists and missed Parker's own. If it recurs, propose the line for `prism-intent`'s regression prompt.
- Observation only: `closing-messages.md` has no Vera row, so Vera's new offer for a new-product priority is named in `docs/personas.md` and her skill but not in the one table that lists routes together. The table also omits Kora, Ellis, and the other business personas, so the omission may be deliberate. Pre-merge, a row would fold into PR #643 under `.prism/rules/followup-scope.md`, and the call is Hunter's.

## Lessons exits

none. No lesson's rule now lives in a file a Decision verdict names. The earliest entries, both dated 2026-09-07, are exactly 90 days old today and are not older than 90 days, so none is expirable yet. No two entries duplicate each other. The 2026-12-06 entry on sizing from `size.mjs` output is already in `.prism/lessons.md` from the build.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class, so no fix proposed and no resolve row appended.

## Citations

### Plan evidence

- `plan.md` `## Decisions`, four entries: spec paths named for the scope lint, the `size.mjs` split to #638, the route fixes to `closing-messages.md` and `parker.md`, and the `prd: null` handoff to `prism-prd`.
- `plan.md` `## Verification` (done at c00f4148, five rows pass and format n/a) and `## Review` (round 1 at d1723774, round 2 at 7a0afee7 clean).
- `intent.md` AC-1 to AC-9, `## Regression surface`, and open questions 2 to 4.

### Execution record

- Commits 47818643 (the skill, template, and lists), c00f4148 (route fixes and the `prd: null` handoff), and the plan-only commits between them.
- `.ai-skills/skills/prism-mvp-cut/shared.md`, `.prism/templates/mvp-cut.md`, and the `roles.json` entry (`type: "utility"`, `routing: "named-only"`).
- `.agents/skills/prism-mvp-cut/SKILL.md` exists locally and is gitignored as `/.agents/`, so AC-1's Codex-side check reads the local build and not a tracked file.
- PR #643 body and check rollup, read 2026-12-06. No inline threads, issue comments, or review objects exist on the PR.
- `business-layer.md` § 3 for the bridge-through-`prism-prd` rule Decision 4 applies.
