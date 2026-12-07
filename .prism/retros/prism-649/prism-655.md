# Retro — PRISM-655

**Target:** `.prism/plans/prism-655/plan.md` and `spec.md` (child A6 of epic-prism-649)
**Grain:** per-pr
**Trigger:** review: review round 1 at ced25ca6: 0 critical, 1 major, 0 minor, 0 nit; review: review round 2 at fed74304: 0 critical, 1 major, 0 minor, 0 nit
**Generated:** 2026-12-06
**Graded at:** `fca7d506`, the head of PR #686. Verification ran at `4c29a0a9`, and the one commit between them is a plan-only verification record.

## Charter coverage

Every source `.ai-skills/config.json#retroEvidence` declares was reached: git, the GitHub PR platform (`gh` signed in), and GitHub Actions CI. PR #686 has no reviews, no issue comments, and no inline review comments, so the execution record holds no human reading. CI is finished on the head: `prism-check (ubuntu-latest)` passed in 2m19s and `prism-check (windows-latest)` passed in 7m34s. No question is wholly unanswered, and one part of one is: the human walk of a `patterns` audit that AC-1 to AC-4 name as their run evidence has not happened.

| Charter question | Answer | Sources | Gap |
| --- | --- | --- | --- |
| Did we do what we said? | Yes, with one scope change and one unproven layer. The branch diff (`git diff --name-only origin/main...HEAD`) holds the skill source and its generated copies, `audit-workflow.md` and `skills-ecosystem.md` with their platform and seed copies, `crossref-lint.ts` with its test, and the plan folder, and lists no `.prism/rules/` file (AC-9). The `crossref-lint` change is outside the spec's Affected systems and is recorded as a `## Decisions` entry and in the PR body. The machine evidence for AC-5, AC-7, and AC-8 rests on verify's passing `test`, `build`, and `spec` rows at `4c29a0a9`. The doc's State file section now carries the `patterns`-only exemption (`audit-workflow.md` line 183), and the lane section says a `patterns`-only run leaves `lastRun` untouched (line 108). | `## Acceptance Criteria`, `## Decisions`, `## Verification`, `git diff`, PR #686 body | The human evidence for AC-1 to AC-4. Both review rounds ran `--report --json` on a scratch registry and checked that the skill text maps each value as the criteria expect, per the PR body, but no run followed the skill's text as Zoe would. I did not re-run the skill-text greps, because reading `shared.md` is gated by docs this run had not read. |
| Were there issues or bottlenecks? | Two kinds. The challenge raised 2 blocking and 7 non-blocking findings across 2 rounds, all fixed before approval, and none needed a third round. Review round 1 found 1 Major (the doc claimed each malformed-file stderr line names the entry and field, which `pattern-ratchet.md` § Validation does not say of every line), fixed in `65dc3758`. Round 2 found 1 Major (the State file section still said `lastRun` is set on every successful pass, which contradicted the new `patterns`-only rule), fixed in `4c29a0a9` after the final round. | `## Challenge`, `## Review`, `git log origin/main..HEAD` | No round has read `4c29a0a9`, so that fix stands on verify's green re-run and not on a review. |
| What improvements could we make? | Two. The round 2 Major is a class: a task adds an exception to a rule in one place while a sibling sentence states the rule without it. The spec's Design caught the `modes` sentence in the State file section for this reason and missed the `lastRun` sentence in the same section. T2's proof could have grepped for the unexcepted wording. See the Fidelity gap and Action Items. | `spec.md` Design (Architect doc paragraph), `## Review`, `4c29a0a9` | None. |
| Did we follow the code standards? | Yes. Verify passed typecheck, test, lint, build, and spec at `4c29a0a9`, with format `n/a: not configured`. Both review fixes landed as separate commits, never amends. The T2 doc edits followed `architect-doc-verification.md`, and round 1's finding came from that source-verification pass. The seed copy of `audit-workflow.md` names no `pnpm prism:*` script and no ticket ID, as the plan required. | `## Verification`, `## Review`, `git log` | None. |
| Did we do anything wrong, or could we have done better? | Three things. The spec's Requirement 5 and AC-4 carry the overclaim round 1 fixed in the doc ("naming the entry and field at fault"), so the shipped doc is now more careful than the criterion that graded it. The `hook-runtime.md` § Commit gate citation points at a section that, on `origin/main`, holds no mention of the ratchet. That was planned and is an open Decision, and A2 (#652) is still open. The review loop ended one fix short of a clean round, so the merge bar fails on a source commit after the last record and a person merges, as the PR body says. | `spec.md` Requirement 5, `plan.md` AC-4, `git show origin/main:.prism/architect/_toolkit/hook-runtime.md`, `gh issue view 652`, PR #686 body | None. |
| Are the tests passing? | Yes. Verify's `test` row passed at `4c29a0a9`, and CI on the PR head `fca7d506` passed on both the ubuntu and windows legs. | `## Verification`, `gh pr checks 686` | None. |

## Fidelity gap

- **The roster row, lane section, and skill edit match the plan, but AC-4's wording does not match what the doc now says.** AC-4 asks the section to quote the command's full error "naming the entry and field". Round 1 showed the stderr's problem lines name different things per problem (`pattern-ratchet.md` § Validation), and the doc now cites that section instead of claiming a shape. The PR body already lists this as a known gap. Changing an AC is the person's call.
- **One change shipped that the spec's Affected systems does not list.** `crossref-lint.ts` and its test gained `.prism/patterns.json` and `.prism/patterns-baseline.json` as lazy targets, because the roster row and lane section name them in full and neither file exists until a team writes its first entry. It is a `## Decisions` entry, it was listed in the PR body for a veto, and A1's retro had recorded it as owed by A2 or A6.
- **The plan otherwise matches the shipped code.** No `## Decisions` entry is refuted by the record.

## Action Items

- Reword AC-4 and `spec.md` Requirement 5 so the criterion asks the section to quote the command's full stderr and stops promising that each line names the entry and field — proposed owner: person (acceptance criteria are theirs to change) → fold into PR #686, no new ticket per `.prism/rules/followup-scope.md`. Observation only if the person leaves the AC as is.
- Once A2 (#652) merges, confirm where it put the retire rule and retarget `audit-workflow.md`'s § Commit gate citation if it is not `hook-runtime.md` — proposed owner: Clove → a follow-up PR off `main`, no new ticket. The open `## Decisions` entry already names the fix, which is retargeting the citation to `pattern-ratchet.md`, Commit gate section.

## Lessons exits

none. No verdict promotes a Decision into a file that a lesson's rule now lives in. The oldest dated lesson is the format example dated 2026-05-02 inside the `## Format` code block, which is not an entry, and the next oldest is 2026-09-07, exactly 90 days old on this run's date and so not older than 90 days. No two lessons duplicate each other.

## Review-miss classes

`node scripts/ai-skills/hooks/review/reconcile.mjs --classes` printed "No open class has 3 or more rows." No open class. The PR holds no human comment to log.

## Citations

### Plan evidence

- `plan.md` `## Decisions` (3 entries), `## Challenge` (rounds 1 and 2), `## Verification` (head `4c29a0a9`), `## Review` (rounds 1 and 2), `## Acceptance Criteria` AC-1 to AC-9.
- `spec.md` Requirements 1 to 10, `## Design`, `## Affected systems`, `## Fit review` rounds 1 to 3.

### Execution record

- `retro-trigger.mjs .prism/plans/prism-655`: exit 0, two reasons, both review lines (round 1 at `ced25ca6` and round 2 at `fed74304`, each with 1 major).
- `git log origin/main..HEAD`: the two `fix` commits `65dc3758` and `4c29a0a9`, the review records `3058452d` and `1e369dfe`, and the verification records `ced25ca6` and `fca7d506`. `git diff --stat origin/main...HEAD`: 20 files, 440 insertions, 52 deletions.
- PR #686: draft, no reviews, no issue comments, no inline comments. `gh pr checks 686`: ubuntu pass, windows pass.
- `audit-workflow.md` lines 108 and 183 read directly, and `git show origin/main:.prism/architect/_toolkit/hook-runtime.md` searched for the ratchet inside its Commit gate section (0 mentions). `gh issue view 652`: open.
