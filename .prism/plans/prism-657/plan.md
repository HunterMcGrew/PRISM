---
title: Ren feeds the registry and burns down the baseline
ticket: https://github.com/HunterMcGrew/PRISM/issues/657
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-07
---

> Closed: 2026-12-07

## Tasks

Part 1 of 3: T1-T7
Part 2 of 3: T8-T12
Part 3 of 3: T13-T16

Group 1: T1
Group 2: T2
Group 3: T4

### T1: Plant the registry-proposal and burn-down trees in the refactor-scout fixture, test-first

- files: scripts/ai-skills/refactor-scout-fixture.test.ts, scripts/ai-skills/__fixtures__/refactor-scout/expected.md, scripts/ai-skills/__fixtures__/refactor-scout/registry/src/money/format-price.mjs, scripts/ai-skills/__fixtures__/refactor-scout/registry/src/orders/order-total.mjs, scripts/ai-skills/__fixtures__/refactor-scout/registry/src/receipts/receipt-line.mjs, scripts/ai-skills/__fixtures__/refactor-scout/registry/src/emails/order-email.mjs, scripts/ai-skills/__fixtures__/refactor-scout/registry/src/invoices/invoice-row.mjs, scripts/ai-skills/__fixtures__/refactor-scout/registry/patterns.json, scripts/ai-skills/__fixtures__/refactor-scout/registry/patterns-baseline.json
- proof: write the new tests first and watch `pnpm exec tsx --test scripts/ai-skills/refactor-scout-fixture.test.ts` fail, then plant the files and see it exit 0; the new tests assert that the three copies (receipt-line, order-email, invoice-row) and the exemplar `format-price.mjs` agree on a table of cent amounts, that the registry entry in `registry/patterns.json` (parsed with `parseRegistry` from `scripts/ai-skills/hooks/patterns/ratchet.mjs`) matches each of the three copies at least once and no other file under `src/` or `registry/src/`, nor the text of `registry/patterns.json` itself, that the exemplar holds zero matches, that `order-total.mjs` imports `formatPrice` from the exemplar, and that `registry/patterns-baseline.json` records the copies' total; `grep -c '^### Step' scripts/ai-skills/__fixtures__/refactor-scout/expected.md` prints 11, each new step names `registry/src`, `pattern-ratchet.md`, `ratchet.mjs`, `commit-gate/tree.mjs`, and `lib/match.mjs` where it plants them, and `git diff -U0 origin/main -- scripts/ai-skills/__fixtures__/refactor-scout/expected.md | grep -cE '^-(### Step|test |grep |! |L=|P=|candidate_set)'` prints 0, so steps 1-7 keep every heading and check
- proof fails on main: yes
- depends on: none
- behavior change: the test file's header comment widens to describe the planted `registry/` tree; no existing assertion changes

New steps: 8 copies `$PRISM/.prism/architect/_toolkit/pattern-ratchet.md` untracked beside `refactor-workflow.md` (the entry format T2 links to), removes `index.json` so the run is full, commits `registry/src/` into the scratch repo's `src/`, pushes, and scans, then sets `ID` from the `concept:` line of the candidate holding `src/receipts/receipt-line.mjs`; under T3's rule its `## Registry proposals` holds one proposal holding `"id": "$ID"` whose copies are the three price paths and whose exemplar is `src/money/format-price.mjs`, a line holding step 3's `$CONCEPT` and `declined`, and a line holding the shipping candidate's `concept:` value. 9 copies `ratchet.mjs` into the scratch repo's `scripts/ai-skills/hooks/patterns/` with `../commit-gate/tree.mjs` and `../lib/match.mjs` at their relative paths (untracked, like the skill), writes `.prism/patterns.json` (the planted entry with `id` set to step 8's `$ID`) and the baseline under that id, and commits and pushes both with a one-line comment added to `src/receipts/receipt-line.mjs`, so the incremental run reads the price candidate, registry at S; its section holds a line naming `$ID` and `registered` and no `"id": "$ID"` proposal, and the close offers `burn-down`. 10 runs `burn-down` on the engine step 9 copied. 11 pushes a branch whose `.prism/plans/<x>/intent.md` holds `burn-down: $ID` and no `plan.md`, and the burn-down run skips the entry as in flight. Steps 9 to 11 capture step 7's before-files after their other commands and repeat its checks.
Steps 10 and 11 need a different prompt, such as "Ren, run the refactor scout: burn-down", so the "exactly this prompt" sentence becomes a per-step rule; reread the engine's import list after merging `origin/main` before writing step 9's copy commands.

### T2: Document the registry-proposal and burn-down shapes in refactor-workflow.md

- files: .prism/architect/_toolkit/refactor-workflow.md, .claude/architect/_toolkit/refactor-workflow.md, .codex/architect/_toolkit/refactor-workflow.md, .cursor/architect/_toolkit/refactor-workflow.md, templates/install/.prism/architect/_toolkit/refactor-workflow.md
- proof: in .prism/architect/_toolkit/refactor-workflow.md and its seed copy, grep -c prints at least 1 for each of `Registry proposals`, `Burn-down`, `burn-down: `, `refs/remotes/origin`, `git grep -o -P`, `zero-width`, `compileMatcher`, `pattern-ratchet.md`, `HEAD`, and `--update`, and each existing heading (`## Layout`, `## Candidate file`, `## Status`, `## index.json`, `## Report`, `## Sharing the ledger`) and report section (`Scanned`, `Searched`, `New`, `Grown`, `Declined and grown`, `Below threshold`, `Promoted`, `Unknown status`) still prints at least 1; `git diff --numstat origin/main -- .prism/architect/_toolkit/refactor-workflow.md | awk '{ exit !($1 - $2 <= 20) }'` exits 0; then `pnpm exec tsx scripts/ai-skills/build.ts` writes the copies and `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

The per-file mismatch note names four causes beside the engine's count winning: the `m`, `s`, and `u` flags, a zero-width match that `git grep -o` prints nothing for, and a pathspec `**/` that matches zero directories where `compileMatcher` needs one.
Every line here, blank lines included, is charged in full to Ren's loaded lines (142 now, ceiling 175), so T2 adds at most 20 net lines and T3 at most 13; link `pattern-ratchet.md` for the entry format instead of restating it.

### T3: Add the registry-proposal step and the burn-down pass to prism-refactor-scout

- files: .ai-skills/skills/prism-refactor-scout/shared.md, .ai-skills/skills/prism-refactor-scout/frontmatter.yml, .claude/skills/prism-refactor-scout/SKILL.md, .cursor/skills/prism-refactor-scout/SKILL.md, .claude/agents/prism-refactor-scout.md, .codex/agents/prism-refactor-scout.toml
- proof: in .ai-skills/skills/prism-refactor-scout/shared.md, grep -c prints at least 1 for each of `## Registry proposals`, `## Burn-down`, `.claude/hooks/patterns/ratchet.mjs`, `scripts/ai-skills/hooks/patterns/ratchet.mjs`, `--report --json`, `S:.prism/patterns.json`, `declined`, `registered`, and `burn-down: `, prints 0 for `pattern-ratchet.md`, and ``grep '`id`' <file> | grep -c '`concept`'`` prints at least 1 (0 on main), so the rule that a proposal's `id` is the candidate's `concept` is written on one line, and still prints at least 1 for each existing heading (`## Startup`, `## Which commit a run scans`, `## What a run reads`, `## Grouping and thresholds`, `## Status`, `## Writing`, `## Boundaries`, `## Close`) and for `no commit` and `prism-architect`; `grep -c '^argument-hint:.*burn-down' .ai-skills/skills/prism-refactor-scout/frontmatter.yml` prints 1 and `tr -s '\n ' '  ' < .ai-skills/skills/prism-refactor-scout/frontmatter.yml | grep -ci 'burn-down'` prints at least 1; `git diff --numstat origin/main -- .ai-skills/skills/prism-refactor-scout/shared.md | awk '{ exit !($1 - $2 <= 13) }'` exits 0; then `pnpm exec tsx scripts/ai-skills/build.ts` and `pnpm exec tsx scripts/ai-skills/build.ts --check` exit 0
- proof fails on main: yes
- depends on: T2

Write the copies with `pnpm exec tsx scripts/ai-skills/build.ts`, not `pnpm prism:build`, which fails on the loaded-line allowlist until T5 lands; a scan's close finds entries above 0 from the engine's `--report --json`, and Requirement 4 reads the registry at S (`git show S:.prism/patterns.json`), the tree the scan reads.
`## Registry proposals` covers every candidate the run read that meets its threshold, whatever its status, with a proposal or one line naming why not (`declined`, no regex, no exemplar, or `registered`, the fixed word for an id already in the registry at S), so an incremental run lists only what it read; a proposal's `id` is always the candidate's `concept`, which is what Requirement 4 compares; the close offers `prism-intent` for a burn-down pick and `prism-architect` then `prism-intent` for an entry-proposal pick, and an exemplar is never a copy.

### T4: Add the burn-down route to Ren's rows in closing-messages.md, skills-ecosystem.md, and docs/personas.md

- files: .prism/architect/_toolkit/closing-messages.md, .claude/architect/_toolkit/closing-messages.md, .codex/architect/_toolkit/closing-messages.md, .cursor/architect/_toolkit/closing-messages.md, templates/install/.prism/architect/_toolkit/closing-messages.md, .prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md, docs/personas.md
- proof: in .prism/architect/_toolkit/closing-messages.md and its seed copy, the `| **Ren** |` row holds `burn-down` and still holds `prism-architect`, `prism-intent`, and `No pick`, and the "Ren hands a candidate" line holds `burn-down`; in .prism/architect/_toolkit/skills-ecosystem.md and its seed twin, the `prism-refactor-scout` row holds `burn-down` and still holds `.prism/refactor/`, `Changes no source`, and `Explicit invocation`; the Ren entry in docs/personas.md holds `burn-down`; for each of the two architect docs, `git diff -U0 origin/main -- <file> | grep '^[-+][^-+]' | grep -vc 'Ren\|prism-refactor-scout'` prints 0, so no other persona's row changed; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

The `skills-ecosystem.md` seed twin is curated, so its row gets the same words by hand; `closing-messages.md`'s seed copy is written by the build.

### T5: Record Ren's measured loaded lines in the over-cap allowlist

- files: scripts/ai-skills/skill-loaded-lines.test.ts
- proof: `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` exits 0; `grep -A3 '"prism-refactor-scout"' scripts/ai-skills/skill-loaded-lines.test.ts | grep -oE 'max: [0-9]+' | awk '{ exit !($2 <= 175) }'` exits 0; the same entry's `thinnedBy` holds `registry` and `burn-down` and still holds `ledger`
- depends on: T2, T3
- behavior change: the `prism-refactor-scout` allowlist entry's `max` moves from 142 to the measured total, and its `thinnedBy` reason widens to name the registry-proposal and burn-down shapes, because Ren's skill and its fully charged `refactor-workflow.md` grow

Set `max` to the total the test reports after T2 and T3 land, not an estimate; over 175 is `needs-replan` on T2 or T3, never a higher ceiling.

### T6: Add Ren's part to docs/pattern-ratchet.md and the epic's CHANGELOG.md section

- files: docs/pattern-ratchet.md, CHANGELOG.md
- proof: `test -f docs/pattern-ratchet.md` exits 0 (A3 #656 has merged into the branch); in docs/pattern-ratchet.md grep -c prints at least 1 for each of `burn-down`, `Ren`, `Registry proposals`, and `prism-intent`, and every heading A3 wrote still prints at least 1; `git diff -U0 origin/main -- CHANGELOG.md | grep '^+[^+]' | grep -c 'burn-down'` prints at least 1, inside the epic's section; then `pnpm run prism:crossref-lint` exits 0
- proof fails on main: yes
- depends on: T2

A missing `docs/pattern-ratchet.md` after merging `origin/main` means A3 (#656) hasn't merged: stop with `blocked` naming it, and never create the file here.
The cadence text matches T2's: explicit invocation, a scan's close offers `burn-down`, and a zero-count entry stays until Zoe's keep-or-retire call.

### T7: Run the fixture's steps against the built skill and record the results

- files: scripts/ai-skills/__fixtures__/refactor-scout/run-record.md
- proof: `grep -c '^| Step [0-9]*:' scripts/ai-skills/__fixtures__/refactor-scout/run-record.md` prints 11, `grep -c '| pass |'` on it prints 11, and its `Skill sha:` line names a commit that `git merge-base --is-ancestor <sha> HEAD` accepts and whose tree holds T3's `## Burn-down` heading in `.ai-skills/skills/prism-refactor-scout/shared.md`
- depends on: T1, T2, T3

Run all 11 steps, one fresh headless session each, copying `$WORK` before each step so a failing step gets one rerun in a fresh session from the same state, restoring the copy back into `$WORK` itself because the scratch repo's `origin` is the absolute path `$WORK/origin.git`; record both runs (the rerun on a `Rerun:` line under the table) and return `needs-replan` on T2 or T3 only when the rerun fails too, never loosening a step's checks.

### T8: Rewrite the bare copies in the prism-architect and prism-handoff skills

- files: .ai-skills/skills/prism-architect/shared.md, .claude/skills/prism-architect/SKILL.md, .cursor/skills/prism-architect/SKILL.md, .claude/agents/prism-architect.md, .codex/agents/prism-architect.toml, .ai-skills/skills/prism-handoff/shared.md, .claude/skills/prism-handoff/SKILL.md, .cursor/skills/prism-handoff/SKILL.md
- proof: `node -e 'const fs=require("fs");const e=require("./.prism/patterns.json").entries.find(x=>x.id==="load-bearing-metaphor");const re=new RegExp(e.regex,(e.flags||"")+"g");let n=0;for(const f of process.argv.slice(1))n+=[...fs.readFileSync(f,"utf8").matchAll(re)].length;console.log(n)' .ai-skills/skills/prism-architect/shared.md .ai-skills/skills/prism-handoff/shared.md` prints 0; `git diff --numstat origin/main -- .ai-skills/skills/prism-architect/shared.md .ai-skills/skills/prism-handoff/shared.md | awk '$1 != $2 { exit 1 }'` exits 0; the added-word checks pass over the two sources: with `A` set to `git diff --word-diff=porcelain origin/main -- <sources> | grep '^+[^+]' | sed -E 's/partition[ -]key//gI'`, `grep -ciwE 'critical|crucial|essential|vital|key|core|central|pivotal|foundational|cornerstone|backbone|important|fundamental|linchpin'` on `A` prints 0 and `grep -oE "[\"'$(printf '\140')]load-bearing"` on `A` prints nothing, so no copy is only quoted or backticked; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts` exit 0
- proof fails on main: yes
- depends on: none

### T9: Rewrite the bare copies in SPEC.md, audit-workflow.md, and the two CONTEXT.md lines that restate them

- files: .prism/SPEC.md, .claude/SPEC.md, .codex/SPEC.md, .cursor/SPEC.md, templates/install/.prism/SPEC.md.tmpl, .prism/architect/_toolkit/audit-workflow.md, .claude/architect/_toolkit/audit-workflow.md, .codex/architect/_toolkit/audit-workflow.md, .cursor/architect/_toolkit/audit-workflow.md, templates/install/.prism/architect/_toolkit/audit-workflow.md, CONTEXT.md
- proof: the copy counter from T8's proof prints 0 for .prism/SPEC.md, templates/install/.prism/SPEC.md.tmpl, .prism/architect/_toolkit/audit-workflow.md, and CONTEXT.md; `git diff --numstat origin/main -- .prism/SPEC.md templates/install/.prism/SPEC.md.tmpl .prism/architect/_toolkit/audit-workflow.md CONTEXT.md | awk '$1 != $2 { exit 1 }'` exits 0; T8's added-word checks pass over those four; audit-workflow.md still prints at least 1 for each verdict (`live`, `archive-candidate`, `overdue-archive`, `open-stale`); then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

CONTEXT.md line 110 takes the same wording as SPEC.md's Tier 5 line, and line 180 the same wording as audit-workflow.md's `archive-candidate` line as A6 left it, so the glossary never disagrees with the doc it summarizes.
templates/install/.prism/SPEC.md.tmpl is a `renames` seed the build neither writes nor checks, so its 2 copies take .prism/SPEC.md's new wording by hand.

### T10: Rewrite the bare copies in the architect docs, with one plain name for "load-bearing alternatives"

- files: .prism/architect/_toolkit/architecture-doc-shape.md, .claude/architect/_toolkit/architecture-doc-shape.md, .codex/architect/_toolkit/architecture-doc-shape.md, .cursor/architect/_toolkit/architecture-doc-shape.md, templates/install/.prism/architect/_toolkit/architecture-doc-shape.md, .prism/architect/_toolkit/business-layer.md, .claude/architect/_toolkit/business-layer.md, .codex/architect/_toolkit/business-layer.md, .cursor/architect/_toolkit/business-layer.md, templates/install/.prism/architect/_toolkit/business-layer.md, .prism/architect/_toolkit/install-layout.md, .claude/architect/_toolkit/install-layout.md, .codex/architect/_toolkit/install-layout.md, .cursor/architect/_toolkit/install-layout.md, .prism/architect/_toolkit/onboarding.md, .claude/architect/_toolkit/onboarding.md, .codex/architect/_toolkit/onboarding.md, .cursor/architect/_toolkit/onboarding.md, .prism/architect/_toolkit/output-guards.md, .claude/architect/_toolkit/output-guards.md, .codex/architect/_toolkit/output-guards.md, .cursor/architect/_toolkit/output-guards.md, .prism/architect/_toolkit/spec-editing.md, .claude/architect/_toolkit/spec-editing.md, .codex/architect/_toolkit/spec-editing.md, .cursor/architect/_toolkit/spec-editing.md, templates/install/.prism/architect/_toolkit/spec-editing.md, .prism/architect/onboarding.md, .claude/architect/onboarding.md, .codex/architect/onboarding.md, .cursor/architect/onboarding.md
- proof: the copy counter from T8's proof prints 0 for the seven `.prism/architect/` sources; `git diff --numstat origin/main` over those seven shows equal added and deleted counts per file; T8's added-word checks pass over those seven; `git grep -il 'load-bearing alternative' -- .prism/architect .ai-skills docs` prints nothing; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

spec-editing.md's copy describes the "include, but aren't limited to" framing: say what breaks when the list is read as closed, which the next sentence already names.

### T11: Rewrite the bare copies in the reference, the three path- and skill-tier rules, and Parker's doc page

- files: .prism/references/triple-gated-adr-criterion.md, .claude/references/triple-gated-adr-criterion.md, .codex/references/triple-gated-adr-criterion.md, .cursor/references/triple-gated-adr-criterion.md, templates/install/.prism/references/triple-gated-adr-criterion.md, .prism/rules/accessibility.md, .claude/rules/accessibility.md, .codex/rules/accessibility.md, .cursor/rules/accessibility.mdc, templates/install/.prism/rules/accessibility.md, .prism/rules/design-governance.md, .claude/rules/design-governance.md, .codex/rules/design-governance.md, .cursor/rules/design-governance.mdc, templates/install/.prism/rules/design-governance.md, .prism/rules/pr-description.md, templates/install/.prism/rules/pr-description.md, docs/ai-skills/parker.md, CHANGELOG.md
- proof: the copy counter from T8's proof prints 0 for the five sources (the reference, the three `.prism/rules/` files, and docs/ai-skills/parker.md); `git diff --numstat origin/main` over those five shows equal added and deleted counts per file; T8's added-word checks pass over those five; `git diff --name-only origin/main -- .prism/rules` lists only the three rules, and `grep -m1 '^load:'` on each prints no `load: always`; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

### T12: Lower the baseline to the copies left in the ADRs

- files: .prism/patterns-baseline.json
- proof: after the branch's last `git merge origin/main`, `node scripts/ai-skills/hooks/patterns/ratchet.mjs --update` then `node scripts/ai-skills/hooks/patterns/ratchet.mjs` exit 0; the `load-bearing-metaphor` count in `--report --json` equals the baseline, is below `git show origin/main:.prism/patterns-baseline.json`'s value, and equals the copy counter from T8's proof run over `git ls-files '.prism/spec/adrs/_toolkit/*.md'`, so every copy left is part 3's; `measureAlwaysOnRules(".prism/rules")` from scripts/ai-skills/rule-budget.ts reports a `total` no higher than the same call in a `git worktree add --detach` of `origin/main`; `pnpm run prism:patterns` exits 0
- proof fails on main: yes
- depends on: T8, T9, T10, T11

Run `--update` only after the last merge of `origin/main` and commit nothing else with the baseline; record both always-on totals in the build report.

### T13: Rewrite the bare copies in ADRs 0016, 0020, 0037, 0041, 0042, and 0055

- files: .prism/spec/adrs/_toolkit/0016-explain-the-why.md, .claude/spec/adrs/_toolkit/0016-explain-the-why.md, .codex/spec/adrs/_toolkit/0016-explain-the-why.md, .cursor/spec/adrs/_toolkit/0016-explain-the-why.md, .prism/spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md, .claude/spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md, .codex/spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md, .cursor/spec/adrs/_toolkit/0020-pr-body-reflects-current-scope.md, .prism/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .claude/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .codex/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .cursor/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .prism/spec/adrs/_toolkit/0041-theo-architect-doc-walker.md, .claude/spec/adrs/_toolkit/0041-theo-architect-doc-walker.md, .codex/spec/adrs/_toolkit/0041-theo-architect-doc-walker.md, .cursor/spec/adrs/_toolkit/0041-theo-architect-doc-walker.md, .prism/spec/adrs/_toolkit/0042-ren-refactor-scout.md, .claude/spec/adrs/_toolkit/0042-ren-refactor-scout.md, .codex/spec/adrs/_toolkit/0042-ren-refactor-scout.md, .cursor/spec/adrs/_toolkit/0042-ren-refactor-scout.md, .prism/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md, .claude/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md, .codex/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md, .cursor/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md
- proof: the copy counter from T8's proof prints 0 for the six `.prism/spec/adrs/_toolkit/` sources; `grep -c '"load-bearing' .prism/spec/adrs/_toolkit/0055-conductor-partitions-run-control-by-epic-subtree.md` prints 2; `git diff --numstat origin/main` over the six sources shows equal added and deleted counts per file; T8's added-word checks pass over the six, except that the quoted-copy check prints exactly the two ADR-0055 quotations; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

ADR-0055's two quotations of the Phase D PRD keep only the PRD's word inside the quotes, with the straight double quote right before it; line 11's first copy is ordinary use and is rewritten.

### T14: Rewrite the bare copies in ADRs 0043, 0045, 0050, 0052, 0057, 0058, 0061, 0062, and 0063

- files: .prism/spec/adrs/_toolkit/0043-parker-prd-persona.md, .claude/spec/adrs/_toolkit/0043-parker-prd-persona.md, .codex/spec/adrs/_toolkit/0043-parker-prd-persona.md, .cursor/spec/adrs/_toolkit/0043-parker-prd-persona.md, .prism/spec/adrs/_toolkit/0045-skill-content-disclosure-model.md, .claude/spec/adrs/_toolkit/0045-skill-content-disclosure-model.md, .codex/spec/adrs/_toolkit/0045-skill-content-disclosure-model.md, .cursor/spec/adrs/_toolkit/0045-skill-content-disclosure-model.md, .prism/spec/adrs/_toolkit/0050-conductor-growth-loop-and-convergence-governor.md, .claude/spec/adrs/_toolkit/0050-conductor-growth-loop-and-convergence-governor.md, .codex/spec/adrs/_toolkit/0050-conductor-growth-loop-and-convergence-governor.md, .cursor/spec/adrs/_toolkit/0050-conductor-growth-loop-and-convergence-governor.md, .prism/spec/adrs/_toolkit/0052-conductor-greenfield-decompose-and-ratification-gate.md, .claude/spec/adrs/_toolkit/0052-conductor-greenfield-decompose-and-ratification-gate.md, .codex/spec/adrs/_toolkit/0052-conductor-greenfield-decompose-and-ratification-gate.md, .cursor/spec/adrs/_toolkit/0052-conductor-greenfield-decompose-and-ratification-gate.md, .prism/spec/adrs/_toolkit/0057-prism-update-merge-model.md, .claude/spec/adrs/_toolkit/0057-prism-update-merge-model.md, .codex/spec/adrs/_toolkit/0057-prism-update-merge-model.md, .cursor/spec/adrs/_toolkit/0057-prism-update-merge-model.md, .prism/spec/adrs/_toolkit/0058-single-audience-retires-paired-dev-docs.md, .claude/spec/adrs/_toolkit/0058-single-audience-retires-paired-dev-docs.md, .codex/spec/adrs/_toolkit/0058-single-audience-retires-paired-dev-docs.md, .cursor/spec/adrs/_toolkit/0058-single-audience-retires-paired-dev-docs.md, .prism/spec/adrs/_toolkit/0061-sol-merge-authority.md, .claude/spec/adrs/_toolkit/0061-sol-merge-authority.md, .codex/spec/adrs/_toolkit/0061-sol-merge-authority.md, .cursor/spec/adrs/_toolkit/0061-sol-merge-authority.md, .prism/spec/adrs/_toolkit/0062-consumer-skill-distribution-via-prism-update.md, .claude/spec/adrs/_toolkit/0062-consumer-skill-distribution-via-prism-update.md, .codex/spec/adrs/_toolkit/0062-consumer-skill-distribution-via-prism-update.md, .cursor/spec/adrs/_toolkit/0062-consumer-skill-distribution-via-prism-update.md, .prism/spec/adrs/_toolkit/0063-npm-publish-packaging-invariants.md, .claude/spec/adrs/_toolkit/0063-npm-publish-packaging-invariants.md, .codex/spec/adrs/_toolkit/0063-npm-publish-packaging-invariants.md, .cursor/spec/adrs/_toolkit/0063-npm-publish-packaging-invariants.md
- proof: the copy counter from T8's proof prints 0 for the nine `.prism/spec/adrs/_toolkit/` sources; `git diff --numstat origin/main` over the nine sources shows equal added and deleted counts per file; T8's added-word checks pass over the nine; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

### T15: Rewrite the bare copies in ADRs 0064, 0067, 0068, 0073, and the ADR README, with one plain name for each coined term

- files: .prism/spec/adrs/_toolkit/0064-consumer-internal-boundary.md, .claude/spec/adrs/_toolkit/0064-consumer-internal-boundary.md, .codex/spec/adrs/_toolkit/0064-consumer-internal-boundary.md, .cursor/spec/adrs/_toolkit/0064-consumer-internal-boundary.md, .prism/spec/adrs/_toolkit/0067-runtime-ratifies-verdicts.md, .claude/spec/adrs/_toolkit/0067-runtime-ratifies-verdicts.md, .codex/spec/adrs/_toolkit/0067-runtime-ratifies-verdicts.md, .cursor/spec/adrs/_toolkit/0067-runtime-ratifies-verdicts.md, .prism/spec/adrs/_toolkit/0068-retro-charter-and-two-grain-cadence.md, .claude/spec/adrs/_toolkit/0068-retro-charter-and-two-grain-cadence.md, .codex/spec/adrs/_toolkit/0068-retro-charter-and-two-grain-cadence.md, .cursor/spec/adrs/_toolkit/0068-retro-charter-and-two-grain-cadence.md, .prism/spec/adrs/_toolkit/0073-stakes-levels-name-their-behavior.md, .claude/spec/adrs/_toolkit/0073-stakes-levels-name-their-behavior.md, .codex/spec/adrs/_toolkit/0073-stakes-levels-name-their-behavior.md, .cursor/spec/adrs/_toolkit/0073-stakes-levels-name-their-behavior.md, .prism/spec/adrs/_toolkit/README.md, .claude/spec/adrs/_toolkit/README.md, .codex/spec/adrs/_toolkit/README.md, .cursor/spec/adrs/_toolkit/README.md
- proof: the copy counter from T8's proof prints 0 for the five `.prism/spec/adrs/_toolkit/` sources; `git grep -il 'load-bearing citation\|load-bearing-ambiguity' -- .prism .ai-skills docs templates ':!.prism/plans' ':!.prism/retros' ':!.prism/prds' ':!.prism/qa' ':!.prism/research'` prints nothing; `git diff --numstat origin/main` over the five sources shows equal added and deleted counts per file; T8's added-word checks pass over the five; then `pnpm exec tsx scripts/ai-skills/build.ts --check` and `pnpm run prism:crossref-lint` exit 0
- proof fails on main: yes
- depends on: none

The "citation" lane rename lands in ADR-0064 and the README together, beside "illustrative example", and ADR-0067's `load-bearing-ambiguity` detection gets its own plain name.

### T16: Lower the baseline to zero

- files: .prism/patterns-baseline.json
- proof: after the branch's last `git merge origin/main`, `node scripts/ai-skills/hooks/patterns/ratchet.mjs --update` then `node scripts/ai-skills/hooks/patterns/ratchet.mjs` exit 0; `--report --json` shows `load-bearing-metaphor` at count 0 and baseline 0; `measureAlwaysOnRules(".prism/rules")` reports a `total` no higher than the same call in a `git worktree add --detach` of `origin/main`; `pnpm run prism:patterns` exits 0
- proof fails on main: yes
- depends on: T12, T13, T14, T15

A count above 0 after the merge means a copy landed on main since part 2: rewrite it here if it sits in a file T13 to T15 list, else return `needs-replan` naming the file.

## Acceptance Criteria

Child A7 of the pattern ratchet epic (#649), from its `## Children` row A7 and `spec.md`. Each criterion cites the spec requirement it grades as `(REQ-n)`. Ren is prose an agent follows, so each behavioral criterion's run evidence is a fixture step graded by its shell checks, recorded in `run-record.md` (T7).

**Background:** the refactor-scout fixture's scratch repo after step 7, plus the `registry/` tree T1 plants: three copies of one price-formatting expression, a shared helper as exemplar, and a planted registry and baseline for steps 9 to 11.

- [ ] **AC-1** Given the price copies are committed, When Ren scans, Then the report's `## Registry proposals` section holds one entry proposal with `id`, `regex`, `globs`, `replacement`, `exemplar`, and `reason`, the per-file matches at S covering all three copies, and a line confirming the exemplar has zero matches, and each other candidate the full run read at its threshold gets one line naming why there is none: the declined link candidate says `declined`, and the shipping candidate names the test it failed. (REQ-1, REQ-2, REQ-3)
  - Evidence (machine): fixture step 8's checks pass in `run-record.md` · UNMET looks like: no section, a proposal for the link candidate, the exemplar listed as a copy, or a candidate with neither a proposal nor a line.
- [ ] **AC-2** Given the registry at S already holds that entry's id and a price copy changed since the last scan, When Ren scans again, Then the report proposes no entry for it, and the close names the entry and offers `burn-down`. (REQ-4)
  - Evidence (machine): fixture step 9's checks pass · UNMET looks like: a second proposal for the same id.
- [ ] **AC-3** When the person runs `burn-down`, Then the report's `## Burn-down` section names the entry, its count and baseline, each file with its count taken from the working tree, the entry's `replacement` and `reason`, the HEAD commit beside S, and the one-entry PR shape that runs `--update` after the last merge of the default branch. (REQ-5, REQ-6)
  - Evidence (machine): fixture step 10's checks pass · UNMET looks like: a missing file, counts that differ from the engine's, or no PR shape.
- [ ] **AC-4** Given a pushed branch holds an `intent.md` with `burn-down: <id>` and no `plan.md`, When the person runs `burn-down`, Then Ren skips that entry and names it as in flight. (REQ-7)
  - Evidence (machine): fixture step 11's checks pass · UNMET looks like: the entry proposed again.
- [ ] **AC-5** No step's run changes anything outside `.prism/refactor/`, makes a commit, or files a ticket. (REQ-8)
  - Evidence (machine): steps 7 and 9 to 11 repeat the HEAD, refs, status, and stash checks, and pass.
- [ ] **AC-6** `refactor-workflow.md` documents both report sections, the entry and burn-down proposal shapes, the in-flight test, the cadence, and the four causes of a per-file mismatch; the skill's description and argument hint name the burn-down pass; Ren's `closing-messages.md` row and prose line, `skills-ecosystem.md` row, and `docs/personas.md` entry name it, and no other persona's row changes. (REQ-9)
  - Evidence (machine): T2, T3, and T4's greps and row diffs · UNMET looks like: a missing token or a changed line in another persona's row.
- [ ] **AC-7** Ren loads at most 175 lines, the allowlist records the measured total and names the registry and burn-down shapes, and the skill never names `pattern-ratchet.md`. (REQ-10)
  - Evidence (machine): T5's proof and T3's zero count for `pattern-ratchet.md`.
- [ ] **AC-8** The fixture gains steps graded by exit codes, and its test keeps the planted registry tree behaving as planted. (REQ-11)
  - Evidence (machine): T1's test fails on main and passes at the head.
- [ ] **AC-9** `docs/pattern-ratchet.md` describes how Ren proposes entries, how a burn-down runs, and its cadence, and `CHANGELOG.md` holds A7's lines in the epic's section. (REQ-12)
  - Evidence (machine): T6's greps · Evidence (human): the review reads the cadence text against `refactor-workflow.md`.
- [ ] **AC-10** After part 3, every bare copy inside the entry's globs is rewritten, the full scan exits 0, the baseline records 0, and CI's ratchet passes on that PR's head. (REQ-13)
  - Evidence (machine): T12 and T16's proofs, and `node scripts/ai-skills/hooks/plan/watch-ci.mjs <part 3 PR>` exiting 0 on that PR's head, since CI's `prism:check` runs `prism:patterns` · UNMET looks like: a nonzero count, a baseline written before the last merge, or red CI.
- [ ] **AC-11** Each rewrite says what breaks or what depends on the thing, adds no synonym, keeps its line count, and each coined term gets one plain name used everywhere it appeared. (REQ-14)
  - Evidence (machine): T8's added-word checks, the numstat checks, and the old-term greps in T8 to T15 · Evidence (human): the review reads each rewrite for the consequence it states.
- [ ] **AC-12** ADR-0055's two quotations stay quotations the regex reads as one, and no ADR's decision changes meaning. (REQ-15)
  - Evidence (machine): T13's `"load-bearing` count of 2 · Evidence (human): part 3's review reads each ADR diff for meaning.
- [ ] **AC-13** No always-on rule grows, and no rewrite adds a line to a skill or a `load: skill` rule. (REQ-16)
  - Evidence (machine): T11's tier check, the numstat checks, and the `measureAlwaysOnRules` totals in T12 and T16.
- [ ] **AC-14** `pnpm prism:check` passes at each PR head, with the mirrors regenerated. (REQ-17)
  - Evidence (machine): the verify stage's record per part, and `watch-ci.mjs` exiting 0 on each PR's head.

## Challenge

round 1: blocking 5
  - T1 (blocking): step 9 scans before the scratch repo has any engine, because step 10 is the first to copy `ratchet.mjs`, so the close has no count to decide that an entry sits above 0 and AC-2's `burn-down` offer has no defined source. Copy the engine and its two imports in step 9, and have T3 say the scan's close reads `--report --json`
  - T1 (blocking): Requirement 4 matches a concept name against a registry `id`, but expected.md leaves concept names to Ren, so a fixed planted id fails step 9 at random. An unchanged step 9 tree also gives Ren no candidate to read, so the no-proposal check passes even with Requirement 4 unbuilt. Set the planted id from step 8's candidate `concept:` line, commit and push a one-line change to a price copy before the run, and say whether `.prism/patterns.json` is pushed to S or left in the working tree, with T3 naming the tree Requirement 4 reads
  - T3 (blocking): step 8 expects a no-proposal line for each first-run candidate, but step 8 is an incremental run, Requirement 1 covers only candidates "the run read", and the link candidate was declined in step 3. Decide whether every open candidate at threshold gets a line on an incremental run and whether a declined one does, then write the same rule in T1's checks and T3's text
  - T13 (blocking): the proof fails on any rewrite of ADR-0055 lines 11 and 46. Both lines already hold `key` as a whole word ("partition key", "partition-key"), and the Decision's own required text adds "partition key", while the check reads whole added lines. Compare added words only (`git diff --word-diff=porcelain origin/main -- <files> | grep '^+[^+]'`) and exempt `partition key`
  - T14 (blocking): ADR-0045 line 21 already holds `critical`, so the whole-line synonym check fails on any rewrite of that line. Use the same word-level diff as T13
  - T2 (non-blocking): Ren measures 142 lines now (50 body, 92 from refactor-workflow.md), and blank lines count, so T2 and T3 share 33 lines with no split, and T2 runs first. Add a gotcha with the split, such as T2 at most 20 lines and T3 at most 13
  - T8 (non-blocking): T8 to T15 still pass when a copy is only wrapped in backticks or a straight quote, which the regex exempts, or swapped for an unlisted twin such as "core", "central", "pivotal", "foundational", "cornerstone", or "backbone". Add a word-level check that added words hold no backticked or quoted `load-bearing` (2 allowed in T13), and widen the deny list there
  - T9 (non-blocking): templates/install/.prism/SPEC.md.tmpl is a `renames` seed with 2 copies that the build never writes or checks, so T9's proof passes with it untouched. Add it to the counter, with a gotcha to edit it by hand
  - T15 (non-blocking): templates/install/.prism/spec/adrs/_toolkit/README.md holds no copy and no 0064 row, and T10's templates/install/.prism/architect/_toolkit/install-layout.md holds no copy. Drop both from `files` and drop T15's gotcha about hand-copying the README's words, because naming an unchanged path makes `commit.mjs` exit 1
  - T12 (non-blocking): `pnpm prism:check` in T12 and T16 runs the whole suite, so it was not run here. Narrow it to `pnpm run prism:patterns` and leave the suite to verify. T16's "PR's CI ratchet job" can't run in the build stage, before the PR exists, and CI has no separate ratchet job, since prism-check.yml runs `prism:check`. Move that clause to AC-10's evidence through `watch-ci.mjs`
  - T7 (non-blocking): rerunning steps 1 to 7 is worth the cost, because T3 changes every scan. One flaky headless session, such as step 2's grouping-stability check, still forces `needs-replan` on T2 or T3. Allow one rerun of a failing step in a fresh session, record both runs, and return `needs-replan` only when the step fails again
round 2: blocking 2
  - T1 (blocking): the scratch repo never gets `pattern-ratchet.md`. Setup copies only `refactor-workflow.md`, and T2 links `pattern-ratchet.md` for the entry format instead of restating it, so step 8's run has no source for the fields AC-1 grades or for the validator's rules (kebab-case `id`, no `{` in a glob, `**/` needs a directory). A real install ships the doc (`templates/install/.prism/architect/_toolkit/pattern-ratchet.md`). Have step 8 copy `$PRISM/.prism/architect/_toolkit/pattern-ratchet.md` untracked beside `refactor-workflow.md`, so a fixture failure isn't charged to T2 or T3
  - T3 (blocking): nothing ties a proposal's `id` to the candidate's `concept:`, and step 9's check (a line naming `$ID`, no `"id": "$ID"` proposal) passes when Requirement 4 is unbuilt but Ren re-proposes under another id, or declines for another reason such as the regex matching the committed `.prism/patterns.json`. Requirement 4 only ever fires when the proposed `id` equals the concept. Add a T3 gotcha that the proposed `id` is the candidate's `concept`, check `"id": "<price concept>"` in step 8, and have step 9's line hold a registered-id reason word that T3 fixes
  - T8 (non-blocking): checked on a scratch copy of ADR-0055 and ADR-0045: a rewrite per the ADR-0055 Decision prints synonym count 0 and exactly 2 `"load-bearing` from the quoted check, and `core`, `Key`, and a backticked copy each fail. The deny list still misses common twins such as "important", "fundamental", and "linchpin"; add them or leave them to the review's human read
  - T1 (non-blocking): the T1 test checks the planted regex against `src/` and `registry/src/` only. Also assert it matches nothing in the planted `registry/patterns.json` text, because the step 9 registry is a tracked file at S that Requirement 3's "no file that is not a copy" test reads
  - T7 (non-blocking): the scratch repo's `origin` is the absolute path `$WORK/origin.git`, so a rerun restores the copy back to `$WORK` itself, never runs from the copy's own path. Say so in the rerun gotcha
round 3: resolved 2
  - T3 (non-blocking): the new `concept` grep already prints 5 in `.ai-skills/skills/prism-refactor-scout/shared.md` on main, so it can't fail when the rule that a proposal's `id` is the candidate's `concept` is left out. Step 8's `"id": "$ID"` check, which T7 runs, is what binds the rule, so drop the grep or replace it with a phrase only the new rule holds

## Decisions

- **Scope change: the first burn-down rides A7.** The A7 row names the skill, `refactor-workflow.md`, and the docs; the cleanup adds the source files in T8 to T15, their mirrors, `CONTEXT.md`, and the baseline. The person kept the cleanup in 1.0 and issue #657's done-when asks A7 for a cleanup PR, and `prism-architect` found it follows from the approved outcome at fit review round 1. A separate small ticket lost because the done-when asks this child to show it. Listed here and in the PR body so the person can still veto it.
  - → no promotion needed (one ticket's scope call, listed in the PR bodies)
- **Ship as a stack of three PRs, approved by `prism-architect` at fit review round 1.** Part 1 (T1 to T7) is the skill, `refactor-workflow.md`, Ren's rows, the fixture, the allowlist, and the docs; part 2 (T8 to T12) is the cleanup outside the ADRs plus `CONTEXT.md`; part 3 (T13 to T16) is the ADRs. Each part is past the 10-file mark once mirrors count and has value alone, and parts 2 and 3 each write the baseline, so they merge one after the other in that order. A two-part cut lost because part 3's review checks REQ-15 (quotations stay quotations, no ADR's meaning changes), a different lens from part 2's.
  - Winston's verdict: the cut is approved in the proposed order, each coined-term rename stays inside one part, and the two-part fallback is dropped. The PR body lists the cut and this verdict so the person can veto it.
  - → no promotion needed (this ticket's shipping cut, and all three parts are open or merged)
- **`CONTEXT.md`: rewrite both copies, don't grow the globs.** Agreed by `prism-architect` at fit review round 1. Line 110 restates `.prism/SPEC.md`'s Tier 5 line and line 180 restates `audit-workflow.md`'s `archive-candidate` line, both rewritten in T9, so leaving the glossary would make it disagree with the docs it summarizes. Adding `CONTEXT.md` to the globs lost because it changes the detector, which needs a person's approval and the loosening guard for one file nobody has added a copy to.
  - → no promotion needed (the rewrite landed and the entry's globs stayed as they were)
- **ADR-0055's quotations move the quote mark to the word.** The two quotations of the Phase D PRD's phrase become: the PRD calls the partition key its most "load-bearing" Phase D design decision, with the straight double quote right before the word, which the entry's lookbehind reads as a quotation. Rewording the quotation lost because it would misquote the source.
  - → no promotion needed (applied in ADR-0055's own text, and the lookbehind that reads it is the registry entry's)
- **The baseline is written once per cleanup PR, after its last merge of `origin/main`.** A PR merged in between that changes a copy would leave the baseline wrong for main. The builder runs `git merge origin/main`, then `ratchet.mjs --update`, then commits `.prism/patterns-baseline.json` alone (T12, T16). The plan stage does not merge `origin/main`; each part's build does, before its first task.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **No always-on rule holds a copy.** `accessibility.md` and `design-governance.md` load on paths and `pr-description.md` per skill, so the cleanup can't grow the always-on set; T12 and T16 still record the `measureAlwaysOnRules` totals as proof. Each rewrite keeps its sentence on its own line, so no skill's loaded-line count changes except Ren's in part 1.
  - → no promotion needed (a fact about this cleanup's files, proved by T12 and T16)
- **Build order: part 1 waits for A3 (#656); parts 2 and 3 wait for A3 (#656) and I2's B5 (#663).** A6 (PR #686) merged at 198398ee with the same 3 copies in `audit-workflow.md` and the baseline still 62, and A2 (#652, PR #689) merged at c20a8e80 with the gate that judges baseline edits and its edit to `commit-gate/tree.mjs`, so neither gates anything now; each part's first merge of `origin/main` picks A2 up. A3 creates `docs/pattern-ratchet.md` and the epic's `CHANGELOG.md` section, which T6 adds to; B5 edits the `prism-architect` skill (1 copy) and `CHANGELOG.md`. Starting part 1 before A3 lost because T6 would have no file to add to.
  - → no promotion needed (sequencing; A3 and B5 merged before the parts that needed them)
- **The inventory is a snapshot; recount after each merge of `origin/main`.** A sibling that fixes its own copies lowers the baseline in its own PR. Before the cleanup tasks, the builder runs the copy counter over each task's sources: a source with no copy left is left untouched and named in the build report, and a copy in a file no task lists is `needs-replan`. Re-listing files at plan time lost because B5 may land after this plan is approved.
  - → no promotion needed (a build tactic for this cleanup; a burn-down counts at run time)
- **The fixture plants its new tree under `registry/`, beside `src/`.** Steps 8 to 11 copy it into the scratch repo after step 1, as step 4 commits after step 1, so step 1's two-candidate check and the `src/` walk in the test stay as they are. Adding the copies to `src/` lost because step 1 would then find a third candidate.
  - → no promotion needed (the fixture's own layout, described in its test's header comment)
- **`## Registry proposals` covers every candidate the run read at its threshold, whatever its status, and a declined one gets a `declined` line and no proposal.** This is Requirement 1 as written ("the run read"), so an incremental run lists only the candidates it read; proposing an entry for a declined candidate would override the person's call, and Requirement 4's registered-id case is already a reason outside Requirement 3's two tests. Listing only `open` candidates lost because a declined one at threshold would then vanish from the section Requirement 1 says covers it.
  - → promoted to .ai-skills/skills/prism-refactor-scout/shared.md
- **Requirement 4 reads the registry at S (`git show S:.prism/patterns.json`), and the fixture commits and pushes it.** Ren scans S, so an entry only in a working tree is not yet on the default branch and should not stop a proposal there. Reading the working tree, the engine's tree, lost because an uncommitted local entry would hide a proposal main never gets; the burn-down pass still counts the working tree, as Requirement 5 says.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **Ren's engine path follows the spec: `.claude/hooks/patterns/ratchet.mjs`, else `scripts/ai-skills/hooks/patterns/ratchet.mjs`.** The `HOOK_RUNTIME_DIR` token renders one path per layout and would also work, but the spec's two-path fallback is approved and lets the fixture's scratch repo run the PRISM-layout copy.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md

- **Ren's per-file `git grep` writes each glob as `:(glob)<glob>`.** Found while building T2: with a plain pathspec git's `*` matches across `/`, so `src/*.ts` also hits `src/x/b.ts` and over-counts against the engine's `compileMatcher`; `:(glob)` keeps `*` inside one directory. It follows from the approved outcome (counts that agree with the engine) and adds no line; `:(glob)` still lets `src/**/*.ts` match `src/a.ts`, which `compileMatcher` does not, so that case stays a mismatch cause the doc names.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **A report section holds no heading of its own.** T7's step 10 failed twice because Ren nested a `### Proposal:` subheading under `## Burn-down`, and a check reads a section only up to the next heading (the recipe's `section` helper). The fix is to the doc, not the check, as in PRISM-641: the `none` line in `refactor-workflow.md`'s Report section is reworded in place to say so, adding no line (Ren stays at 174 of 175), as a `T2 fix` commit before T7 reruns all 11 steps.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **The burn-down section prints the entry's id, count, and baseline on one line, and HEAD and S as 8-character shas even when equal.** Review round 1 found step 10 could not catch wrong counts or a missing S, because HEAD equalled S. Its stronger checks need a defined shape, so the Burn-down wording in `refactor-workflow.md` and the skill says both, in place with no added line. This is AC-3 as written ("the HEAD commit beside S"), and a rerun showed Ren read "beside S" as context and printed only HEAD.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **A candidate's `## Copies` lists only files with a match at S, and the exemplar is the file that defines and exports the shared function.** T7's step 8 failed twice: once with the exemplar listed under Copies with a note, once with a caller of `formatPrice` picked as exemplar, both of which AC-1 lists as UNMET. `prism-architect` gave `proceed with changes`: the doc was underspecified for an outcome the intent already defines. The same two sentences go into `refactor-workflow.md` and the skill in place, Ren stays at or below 175 loaded lines, and T7 reruns in full; another twice-failing step for a reason this doesn't cover goes to the person.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **Scope change: part 2 corrects A7's CHANGELOG cadence line.** Part 1's review round 2 (#697) found `CHANGELOG.md`'s Ren line offers `burn-down` for every entry above 0, while `refactor-workflow.md`'s cadence text offers it only for entries with no burn-down in flight. The line is this ticket's own, and the edit changes no behavior and touches no spec content, so it rides part 2 (T11) rather than its own follow-up PR. `prism-architect` found it follows from the approved outcome. Listed in the PR body so the person can still veto it.
  - → no promotion needed (a one-line fix to this ticket's own CHANGELOG entry)
- **Part 3 takes `origin/main` with `-s ours` after part 2 squash-merged, under Hunter's ruling "Record and merge, and cover later hand-resolved main merges too (Recommended)".** Main's tree after PR 700 equals part 2's head b3761475, which part 3 already contains, so merge 866757eb keeps part 3's tree unchanged. A plain merge conflicts on the baseline, because part 2 wrote 39 and part 3 wrote 0 over the same line. A fresh review confirmed both trees match, the diff against main holds only part 3's changes, and the ratchet matches its baseline, so its round 2 line is written by hand.
  - → no promotion needed (a ruling on this PR; rebasing was rejected because it would orphan the reviewed shas the review lines name)

## Verification

verdict: done
base: b37614753de942a22c412be5c650bf50eb4e3356
head: 3d0ba39a06a7cf5d6bb9ba616cf5373642f55a85

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/verify-657p3.gY68/typecheck.log |
| lint | pass | /tmp/claude-1000/verify-657p3.gY68/lint.log |
| test | pass | /tmp/claude-1000/verify-657p3.gY68/test.log |
| build | pass | /tmp/claude-1000/verify-657p3.gY68/build.log |
| format | n/a: not configured | commands.format is empty in .ai-skills/config.json |
| patterns | pass | /tmp/claude-1000/verify-657p3.gY68/patterns.log |
| spec | pass | /tmp/claude-1000/verify-657p3.gY68/spec.log |
| catching | n/a: no new or changed test files | /tmp/claude-1000/verify-657p3.gY68/catching.json |

### Failures

- none

## Review

- review round 1 at b91f5780 (part 1 of 3): 0 critical, 1 major, 3 minor, 3 nit
- review round 2 at 182d9b3a (part 1 of 3): clean
- review round 1 at 920a161b (part 2 of 3): clean
- review round 2 at 00cb2737 (part 2 of 3): clean
- review round 1 at 1d4171a0 (part 3 of 3): clean
- review round 2 at 866757eb (part 3 of 3): clean

## PR Readiness

Retro: .prism/retros/prism-649/prism-657.md
