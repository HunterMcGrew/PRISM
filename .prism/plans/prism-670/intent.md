---
title: Remove features.mainSessionMayMerge
ticket: PRISM-670
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: small
---

## Problem

`features.mainSessionMayMerge` decides whether the main session may flip a PR ready and squash-merge it. In PRISM's own repo it is set to `true` and never turned off. Hunter is PRISM's only user, and the trust model he set on 2026-12-06 already says agents merge when CI is green and the review bar holds. So the flag is a switch nobody turns off, and every merge decision still has to check a config key before it checks the bar that does the real work.

The flag lives in `.ai-skills/config.json`, its schema entry, the "Who merges" section of `git-conventions.md` (source, install template, and generated copies), `AGENTS.md`, ADR-0078 and ADR-0087, `docs/parameterization.md`, `docs/workflow.md`, and comments and a test in the onboarding config code that use it as the example of a field a reconfigure preserves.

## Proposed outcome

The main session may flip a PR ready and squash-merge it whenever the existing bar holds and CI is green on the PR head, with no config check. On a folder plan the bar is `merge-bar.mjs` exiting 0 at the head, and on a flat plan it is the last `## Review Issues` entry reading `No issues found — <date>`.

The bar's own failure cases are unchanged: a source commit after the last recorded review round, or a Critical or Major still open after review round 2, still hands the merge to a person. A reviewer or subagent still never merges, and approving a PR stays a human act.

The key is gone from the config, the schema, the rules, the docs, and the generated copies. It survives only in historical records (plans, retros, past CHANGELOG entries) and in ADRs, which keep their reasoning. A CHANGELOG entry tells consumers the key is removed and what their main session now does.

## Approach

Chosen: Delete the key and the then-empty `features` object from `.ai-skills/config.json` and `config.schema.json`, since nothing else reads `features`. Rewrite "Who merges" in `.prism/rules/git-conventions.md` and `templates/install/.prism/rules/git-conventions.md` to state the bar with no config condition, and apply the same rule to consumers, because PRISM has one user. Remove the "Feature flags" section of `docs/parameterization.md` and the flag sentence in `docs/workflow.md`. Swap the example key in the onboarding skill, the `onboarding-config.ts` comments, and `onboarding-config.test.ts` for a neutral unknown field, so the preserve-unknown-fields test keeps its coverage. Record the removal in a new ADR that ADR-0078 and ADR-0087 point to from their flag clause. Run `pnpm prism:build` for the generated copies and `AGENTS.md`.
Rejected: Keeping a human-merge default in the consumer install template while PRISM's own rule drops the flag. With no flag, nothing tells the two apart except a second wording of "Who merges" kept in sync by hand, and Hunter's reason (one user, merge on the bar) covers his consumer repos too.
Unknown: none — `git grep mainSessionMayMerge` on origin/main lists every file, and no script reads the key or the `features` object (`grep -w features` over `scripts/` hits only the onboarding test and a Cargo fixture).

## Regression surface

- **Consumer merges.** A consumer whose config never set the flag gets a main session that merges once the bar holds and CI is green, where today a person merges. The CHANGELOG entry names this, because it changes behavior on `prism update`.
- **Leftover key.** A consumer config that still holds `features.mainSessionMayMerge` keeps validating, because the config validator does not enforce `additionalProperties`, and nothing reads the key.
- **Onboarding reconfigure.** The test that a reconfigure preserves a field it does not know switches to another key, and it still has to fail when preservation breaks.
- **Generated copies and lints.** `prism:build --check`, `crossref-lint`, and `spec-scope-lint` catch a copy or reference the sweep missed. The spec-scope lint needs a `## Decisions` entry in the small `plan.md` naming the rule, ADR, and skill paths before verify runs.

## Security surface

The change removes an opt-in that stood between an agent and a squash-merge to the default branch in consumer repos. After it, a consumer's main session merges on the bar and green CI without a person choosing that. The controls that remain are the merge bar, required CI, and whatever branch protection the consumer sets on GitHub, which this change does not touch. No input handling, endpoint, or secret changes.

## Design

not needed — no UI. The change is config, rule and doc text, and comments.

## Acceptance criteria

- [ ] **AC-1** The flag name appears only in historical records and ADRs (REQ-1)
  - Evidence (machine): `git grep -l mainSessionMayMerge -- ':!.prism/plans' ':!.prism/retros' ':!CHANGELOG.md' ':!*/spec/adrs/*'` prints nothing; positive control: `git grep -l mainSessionMayMerge -- .prism/plans/prism-499` lists files · UNMET looks like: any config, schema, rule, doc, skill, script, or test file listed.
- [ ] **AC-2** "Who merges" lets the main session flip ready and squash-merge when the bar holds and CI is green, names no config key, and still hands the merge to a person on the bar's failure cases (REQ-1, REQ-2)
  - Evidence (human): read the section in `.prism/rules/git-conventions.md`, its install template, and `AGENTS.md`: no `features.` or "Without the flag" text; the post-review-commit and open-Critical/Major failure cases still say a person merges; reviewers and subagents still never merge · UNMET looks like: a config condition remains, or either failure case is dropped.
- [ ] **AC-3** The config and schema hold no `features` object (REQ-1)
  - Evidence (machine): a `node -e` read of both JSON files reports `features` absent from `.ai-skills/config.json` and from the schema's `properties` · UNMET looks like: the key or an empty `features` object remains.
- [ ] **AC-4** Given a config with a field the onboarding code does not know, When a reconfigure writes the config, Then the field survives (REQ-3)
  - Evidence (machine): the renamed case in `scripts/ai-skills/onboarding-config.test.ts` passes under `pnpm prism:test`, and fails when the preserve step in `onboarding-config.ts` is skipped · UNMET looks like: the case was deleted rather than renamed, or it passes with preservation broken.
- [ ] **AC-5** The Unreleased CHANGELOG entry says the key is removed, a consumer's main session now merges when the bar holds and CI is green, and a leftover key is ignored (REQ-1)
  - Evidence (human): read the entry · UNMET looks like: no entry, or one that omits the consumer behavior change.
- [ ] **AC-6** A new ADR records the removal, and ADR-0078 and ADR-0087 point to it from their flag clause (REQ-1)
  - Evidence (machine): `grep -l` for the new ADR's number hits both older ADRs and the ADR README index · UNMET looks like: either older ADR still states the flag as current with no pointer.
- [ ] **AC-7** The build and checks pass (REQ-1)
  - Evidence (machine): after `pnpm prism:build`, `git status --porcelain` is empty, and `pnpm prism:check` exits 0 · UNMET looks like: a drift report or a nonzero exit.

## Open questions

none blocking. Defaults taken without a grilling, for the approver to confirm or override:

1. **Consumers get the same rule.** The install template drops the flag too, so a consumer's main session merges on the bar and green CI. The alternative is under Approach, Rejected.
2. **The `features` object goes**, not just the key, because it holds no other flag and nothing reads it. A later flag can add it back.
3. **ADRs get a pointer, not a rewrite.** ADR-0078 and ADR-0087 keep their text and gain a pointer to the new ADR, because a replaced clause keeps its reasoning.
4. **Out of scope:** the bar's own rules, including the cases where the main session has merged past a failing bar on Hunter's say-so. This ticket leaves "Who merges" strict on those cases, as asked.

<!--
Size: small, estimated. The only product file is `scripts/ai-skills/lib/onboarding-config.ts` (comment edits); everything else is markdown, JSON, TOML, a test, or under .prism/, and no file is on a stop path. Confirm with `size.mjs origin/main` once the diff exists.

REQ-1 is the ticket: remove the flag and sweep every reference. REQ-2 is Hunter's 2026-12-06 ruling that the bar's failure cases still hand the merge to a person, unchanged. REQ-3 is the existing preserve-unknown-fields behavior the sweep must not lose.
-->
