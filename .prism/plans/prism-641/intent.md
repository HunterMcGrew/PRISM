---
title: Add Ren, a refactor scout that applies the Rule of Three across the codebase
ticket: PRISM-641
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: standard
---

<!--
Copy this file to .prism/plans/<ticket>/intent.md as is, then fill each section. Only a script changes status.

Frontmatter:
- title: a short name for the work.
- ticket: the ticket ID or URL from your tracker. Plan lookup reads this line.
- size: small, standard, or epic. Use small only for code-only work with no design whose diff fits the small limits: at most 100 added product lines, one new product file, one area, and no stop path. Use epic only inside an epic-<id>/ folder, for work split into several stories under one tracker parent.
- Leave status at draft. Only the approval script changes it, after the person approves.

The approval script reads the section headings below by name, so keep them exactly as written.
-->

## Problem

Duplicated logic is caught only one diff at a time, so a third copy written in a separate PR goes unseen. Each claim below was checked against the source at `d70814a6`.

- **The review sees one diff.** `.prism/review/architecture.md` flags identical logic over shared state at 2 sites and similar code at 3 or more, and its reuse check searches the repo only for a helper the diff adds. A copy that landed in an earlier PR is outside every check.
- **Nothing scans the whole codebase.** The cadence personas, `prism-audit` (Zoe) and `prism-retro` (Iris), walk `.prism/`, not source.
- **The interim tool keeps no memory.** The user-level `p-ren` agent is interactive and keeps no ledger, so every run starts over and a candidate the person declined comes back.

Thrive traced seven live bugs to one concept, whether a link is external, written ten near-identical ways.

## Proposed outcome

A new cadence skill, Ren (`prism-refactor-scout`), finds repeated logic across the codebase, keeps a memory of what it found, and hands a picked candidate to the normal flow.

- **Rule of Three.** Two copies are fine, and the third should become one shared piece. Identical logic over shared state flags at two copies, the same threshold as `.prism/review/architecture.md`, because two copies of one business rule already drift.
- **Concept-keyed ledger.** Each candidate is `.prism/refactor/candidates/<concept>.md`, keyed by what the code means ("is this link external?"), not by matching text, so near-twins a copy-paste detector misses still group. Each records its files, copy count, status (`open`, `declined`, or `promoted`), first-seen date, and a decline reason when declined.
- **A declined candidate stays declined.** A later run that finds the same concept leaves it declined and reports it only when its copy count grew past what was declined.
- **Incremental runs.** `.prism/refactor/index.json`, rebuilt from the candidate files each run, holds `last_scanned_sha` and which candidates list which files. A run scans only files changed since that commit plus the candidates that list them, so cost follows what changed. A first run, or an unreachable `last_scanned_sha`, scans the whole tree and says so in the report.
- **A dated report.** Each run writes `.prism/refactor/reports/<YYYY-MM-DD>.md` with what is new or grown since the last run. The reports folder joins the review ignore list, as `.prism/audits/**` already is.
- **Hands off, never acts.** Ren changes no source, files no tickets, and commits nothing, the same posture as Zoe. A candidate the person picks goes to `prism-architect` for a fit verdict, then into `prism-intent`, and its status becomes `promoted` once an intent names it.
- **Explicit invocation.** Ren routes only on its name or a trigger phrase, like Zoe, and joins the cadence-persona roster, the named-invocation list, the closing-messages table, and the personas doc.

## Approach

Chosen: A named-only cadence persona skill modeled on `prism-audit`, with candidate files under `.prism/refactor/` as the ledger, `index.json` as a cache rebuilt from them, and the duplication thresholds taken from `.prism/review/architecture.md`.
Rejected: Porting `p-ren` as written — it ranks shallow modules, pass-through layers, and dead code by deletion-test strength and grills one candidate through five passes into a refactor plan. That is a wider job than this issue's repeated-logic scan, it writes a plan that `prism-intent` and the spec stage now own, and it keeps no ledger, which is the gap the issue names. Its duplication heuristics are reused as reference, not its loop.
Unknown: Whether a model can group near-twins by concept reliably enough that two runs over the same tree produce the same candidate set. No run has been measured, so a fixture repo with planted near-twins is the evidence this ticket needs.

## Regression surface

- **Review ignore list.** `.prism/refactor/reports/**` joins `DEFAULT_REVIEW_IGNORE` in `scripts/ai-skills/hooks/review/ignore.mjs` and PRISM's own `reviewIgnore` in `.ai-skills/config.json`. The new path sits with the operational paths at the top of that list, apart from the `.prism/` trees `review-ignore.test.ts` holds equal to the ownership globs, so it must not disturb that comparison. Candidate files and `index.json` stay reviewable, because they make claims about the code that can be wrong.
- **Skill routing.** A new named-only trigger set could steal phrases another skill routes on, such as "refactor" from `prism-implement`'s "fix this" family. Ren's triggers stay distinctive to avoid that.
- **Cadence-persona state convention.** `.prism/architect/_toolkit/skills-ecosystem.md` says a cadence persona that keeps state owns `.prism/<persona>-state.json`. Ren's state lives in its folder instead, so that sentence changes and any check that relies on it must still pass.
- **Skill line cap.** `scripts/ai-skills/skill-loaded-lines.test.ts` measures the new skill against the 120-line cap.
- **Install surface.** The skill, its generated host copies, the routing rule, and the ignore default ship to consumers through `prism update`, and a consumer's existing `reviewIgnore` is not rewritten.

## Security surface

none — Ren reads the repo and writes markdown and JSON under `.prism/refactor/`. It takes no user input beyond the invocation, touches no secret, and opens no endpoint. It writes no source and files no ticket, so a wrong candidate costs a person's read and nothing more.

## Design

not needed — no UI change. The output is markdown and JSON files.

## Acceptance criteria

Each criterion cites `REQ-N`: REQ-1 to REQ-7 are the bold bullets under Proposed outcome in order (Rule of Three, concept-keyed ledger, declined stays declined, incremental runs, dated report, hands off, explicit invocation), and REQ-8 is the build and checks passing.

- [ ] **AC-1** Given a fixture repo with three near-identical copies of one concept written differently, When Ren runs, Then one `open` candidate file names that concept and lists all three files with a copy count of 3. (REQ-1, REQ-2)
  - Evidence (human): run Ren on the fixture → `.prism/refactor/candidates/` holds exactly one file for the concept, listing the three planted files · UNMET looks like: three candidates, one per spelling, or a missing file.
- [ ] **AC-2** Given the same fixture with only two copies of a non-shared-state pattern, When Ren runs, Then no candidate is opened for it, and given two copies of one business rule over the same storage, Then a candidate is opened. (REQ-1)
  - Evidence (human): run Ren on both fixture variants → no candidate for the first, one for the second. The second is the positive control for the first · UNMET looks like: a candidate at two copies of a plain pattern, or none for the shared-state pair.
- [ ] **AC-3** Given a candidate the person marked `declined` with a reason, When Ren runs again with no new copy, Then the candidate stays `declined`, keeps its reason, and the report does not list it as new. (REQ-3)
  - Evidence (human): mark the AC-1 candidate declined, rerun → the file's status and reason are unchanged and the new report omits it · UNMET looks like: the status reset to `open`, or the candidate listed as new.
- [ ] **AC-4** Given `index.json` records a `last_scanned_sha`, When Ren runs after one commit that changes one file, Then the run reads only that file and the candidates that list it, and the report names the commit range it scanned. (REQ-4)
  - Evidence (human): commit a change to one fixture file, rerun → the report's scanned range starts at the recorded sha and names only the changed file and its candidates · UNMET looks like: a full-tree scan with a reachable sha, or no range in the report.
- [ ] **AC-5** Given no `index.json`, or one whose `last_scanned_sha` is not in the history, When Ren runs, Then it scans the whole tree and the report says why. (REQ-4)
  - Evidence (human): delete `index.json` and rerun, then set the sha to an unknown value and rerun → both reports say full scan and give the reason · UNMET looks like: a run that errors or silently scans nothing.
- [ ] **AC-6** Each run writes `.prism/refactor/reports/<YYYY-MM-DD>.md`, and the review never raises a finding on a file there. (REQ-5)
  - Evidence (machine): `review-ignore.test.ts` asserts `.prism/refactor/reports/x.md` is ignored and `.prism/refactor/candidates/x.md` is not · UNMET looks like: the report path reviewable, or the candidates path ignored.
- [ ] **AC-7** A Ren run changes no file outside `.prism/refactor/`, files no ticket, and makes no commit. (REQ-6)
  - Evidence (human): run Ren on the fixture and compare `git status` and `git log -1` before and after → only `.prism/refactor/**` paths are new or changed and HEAD is unchanged · UNMET looks like: any other path changed, or a new commit.
- [ ] **AC-8** When the person picks a candidate, Ren's closing names `prism-architect` for a fit verdict and then `prism-intent`, and a candidate an intent names is marked `promoted`. (REQ-6)
  - Evidence (human): read the skill's closing and status rules → both steps and the `promoted` rule are present · UNMET looks like: a handoff straight to `prism-implement`, or no way to reach `promoted`.
- [ ] **AC-9** Ren routes only on its name or its trigger phrases, and appears in the cadence-persona roster, the named-invocation list, the closing-messages table, and the personas doc. (REQ-7)
  - Evidence (machine): `roles.json` gives `prism-refactor-scout` persona Ren with `routing: named-only`, and a grep of `.prism/rules/skill-routing.md`, `.prism/architect/_toolkit/skills-ecosystem.md`, `.prism/architect/_toolkit/closing-messages.md`, and `docs/personas.md` finds Ren in each · UNMET looks like: `routing: auto`, or any of the four missing Ren.
- [ ] **AC-10** `pnpm prism:check` passes on the branch head, the new skill sits within the line cap or has an allowlist entry with its reason, and the generated host copies are committed. (REQ-8)
  - Evidence (machine): `pnpm prism:check` → exit 0 · UNMET looks like: a non-zero exit, a line-cap failure, or generated-file drift.

## Open questions

1. **Who rebuilds `index.json`: the skill or a script?** Recommend the skill, at the end of each run, treating the file as a cache that the candidate files override when they disagree. A runtime script would need delivery through `HOOK_RUNTIME_FILES` and its own tests for one file only Ren reads, and the candidate files already hold everything the index derives.
2. **Which commit does a run scan and record?** Recommend the default branch's tip (`origin/<default>`), not the current branch's HEAD, because PRISM squash-merges and a feature-branch sha disappears from the history after merge, which would force a full rescan on the next run.
3. **Should Ren's state follow the `.prism/<persona>-state.json` convention?** Recommend no: keep `index.json` inside `.prism/refactor/` and amend the convention sentence in `skills-ecosystem.md` to allow a persona-owned folder, because the index only makes sense beside the candidates it is rebuilt from, and one folder keeps the ledger, its index, and its reports together.
