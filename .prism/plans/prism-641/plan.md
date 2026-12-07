---
title: Add Ren, a refactor scout that applies the Rule of Three across the codebase
ticket: PRISM-641
stage: plan
status: approved
approved_by: auto
approved_at: 2026-12-06
---

> Closed: 2026-12-06

<!--
Copy this file to .prism/plans/<ticket>/plan.md as is, then fill each section. Only a script changes status.

Leave status at draft. Only the auto-approval script, or the approval script after the person approves, changes it.
-->

## Tasks

<!--
One task per heading. Task IDs are appended and never renumbered, so a citation to T3 stays true.
Above the first task, record the parallel groups the bundle check (plan/bundles.mjs in the hook runtime) prints, one line per group, such as "Group 1: T1, T2". Rerun it after any task change.
On a ticket shipped as a stack of PRs, put one line per part above the groups, such as "Part 1 of 2: T1-T4", listing every task in exactly one part, so the build offers one part at a time.
-->

Group 1: T11

### T1: Ignore Ren's reports in the review and keep his candidates reviewable

- files: scripts/ai-skills/hooks/review/ignore.mjs, scripts/ai-skills/review-ignore.test.ts, .ai-skills/config.json, .prism/architect/_toolkit/review-runtime.md, .claude/architect/_toolkit/review-runtime.md, .codex/architect/_toolkit/review-runtime.md, .cursor/architect/_toolkit/review-runtime.md, templates/install/.prism/architect/_toolkit/review-runtime.md
- proof: pnpm exec tsx --test scripts/ai-skills/review-ignore.test.ts && grep -qF '.prism/refactor/reports/x.md' scripts/ai-skills/review-ignore.test.ts && grep -qF '.prism/refactor/candidates/x.md' scripts/ai-skills/review-ignore.test.ts && grep -qF '.prism/refactor/index.json' scripts/ai-skills/review-ignore.test.ts && grep -qF '".prism/refactor/reports/**"' .ai-skills/config.json && grep -qF '.prism/refactor/reports/**' .prism/architect/_toolkit/review-runtime.md && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

The pattern goes right after `.prism/audits/**` in `DEFAULT_REVIEW_IGNORE`, in `reviewIgnore`, and in `OPERATIONAL_PRISM_PATHS`, and every test change is an added line, because the commit gate denies a removed test line no task marks as a behavior change.

### T2: Treat `.prism/refactor/` as a lazy artifact in the cross-reference lint

- files: scripts/ai-skills/crossref-lint.ts, scripts/ai-skills/crossref-lint.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/crossref-lint.test.ts && grep -qF '.prism/refactor/index.json' scripts/ai-skills/crossref-lint.test.ts
- proof fails on main: yes
- depends on: none

Match the prefix with its trailing slash, and give the test a negative case such as `.prism/refactorings/x.md`, so the new arm can't skip a sibling path that should still resolve.

### T3: Plant the near-twin fixture, its expected ledger and recipe, and the test that holds it

- files: scripts/ai-skills/__fixtures__/refactor-scout/src/links/nav-link.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/cards/card-link.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/footer/footer-links.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/charts/scale.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/forms/slider.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/cart/totals.mjs, scripts/ai-skills/__fixtures__/refactor-scout/src/checkout/summary.mjs, scripts/ai-skills/__fixtures__/refactor-scout/expected.md, scripts/ai-skills/refactor-scout-fixture.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/refactor-scout-fixture.test.ts && pnpm run prism:check-types && test "$(grep -c '^### Step' scripts/ai-skills/__fixtures__/refactor-scout/expected.md)" -ge 7
- proof fails on main: yes
- depends on: none

Load the `.mjs` files with a dynamic `import()` of a `pathToFileURL` URL, because a literal import of a `.mjs` with no `.d.mts` fails `prism:check-types`, and walk `src/` alone for the planted-path check, so T10's `run-record.md` never reads as planted.
The recipe gives each run its own `### Step <n>:` heading (each half of AC-5 counts), precise enough for T10 to grade without judgment, and the repeat step deletes `.prism/refactor/candidates/` and `index.json` and runs a fresh full scan of the unchanged tree for T10 to compare with step 1's candidate set, because an incremental run at an unchanged tip reads nothing and so can't measure the intent's Unknown.

### T4: Write `refactor-workflow.md` and route `.prism/refactor/**` and Ren's source to it

- files: .prism/architect/_toolkit/refactor-workflow.md, .claude/architect/_toolkit/refactor-workflow.md, .codex/architect/_toolkit/refactor-workflow.md, .cursor/architect/_toolkit/refactor-workflow.md, templates/install/.prism/architect/_toolkit/refactor-workflow.md, .prism/architect/manifest.json, .claude/architect/manifest.json, .codex/architect/manifest.json, .cursor/architect/manifest.json, .prism/architect/_toolkit/manifest.base.json, .claude/architect/_toolkit/manifest.base.json, .codex/architect/_toolkit/manifest.base.json, .cursor/architect/_toolkit/manifest.base.json, templates/install/.prism/architect/_toolkit/manifest.base.json, templates/install/.prism/architect/manifest.stub.json
- proof: node -e 'const fs=require("fs");const read=(f)=>JSON.parse(fs.readFileSync(f,"utf8"));const doc="_toolkit/refactor-workflow.md";const has=(m,k)=>[].concat(m[k]||[]).includes(doc);const live=read(".prism/architect/manifest.json"),base=read(".prism/architect/_toolkit/manifest.base.json"),stub=read("templates/install/.prism/architect/manifest.stub.json");process.exit([live,base,stub].every((m)=>has(m,".prism/refactor/**"))&&[live,base].every((m)=>has(m,".ai-skills/skills/prism-refactor-scout/**"))?0:1)' && grep -qF '"schemaVersion": 1' .prism/architect/_toolkit/refactor-workflow.md && grep -q last_scanned_sha .prism/architect/_toolkit/refactor-workflow.md && grep -q declined_copies .prism/architect/_toolkit/refactor-workflow.md && grep -q promoted_to .prism/architect/_toolkit/refactor-workflow.md && grep -q '## Why one shared piece' .prism/architect/_toolkit/refactor-workflow.md && grep -qF audit-workflow.md .prism/architect/_toolkit/refactor-workflow.md && pnpm run prism:verify-manifest && pnpm run prism:crossref-lint && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T2

The doc holds the shapes and their reasons and leaves the run procedure to T5's skill body, because `measureSkillLoad` charges the whole doc to Ren's 120-line aim, and it cites the skill by its directory `.ai-skills/skills/prism-refactor-scout/`, not `shared.md`, because T5 writes the body later and crossref-lint checks `.md` citations but not directories.
The stub gets only the `.prism/refactor/**` route, because a consumer has no `.ai-skills/skills/` tree, and the doc ships to consumers, so it cites neither ADR-0090 nor a `scripts/ai-skills/**` path and gives those reasons in prose, because numbered ADRs and scripts never ship and no lint catches the dangling citation.

### T5: Add the `prism-refactor-scout` skill, route it by name, and add Ren to the cadence roster

- files: .ai-skills/skills/prism-refactor-scout/frontmatter.yml, .ai-skills/skills/prism-refactor-scout/shared.md, .ai-skills/skills/prism-refactor-scout/claude.md, .ai-skills/skills/prism-refactor-scout/codex.md, .ai-skills/skills/prism-refactor-scout/cursor.md, .ai-skills/definitions/roles.json, .claude/skills/prism-refactor-scout/SKILL.md, .claude/skills/prism-refactor-scout/.ai-skill-generated, .cursor/skills/prism-refactor-scout/SKILL.md, .cursor/skills/prism-refactor-scout/.ai-skill-generated, .claude/agents/prism-refactor-scout.md, .codex/agents/prism-refactor-scout.toml, .prism/rules/skill-routing.md, .claude/rules/skill-routing.md, .codex/rules/skill-routing.md, .cursor/rules/skill-routing.mdc, templates/install/.prism/rules/skill-routing.md, AGENTS.md, .prism/architect/_toolkit/skills-ecosystem.md, .claude/architect/_toolkit/skills-ecosystem.md, .codex/architect/_toolkit/skills-ecosystem.md, .cursor/architect/_toolkit/skills-ecosystem.md, templates/install/.prism/architect/_toolkit/skills-ecosystem.md
- proof: pnpm exec tsx --test scripts/ai-skills/routing-coverage.test.ts scripts/ai-skills/discovery-metadata.test.ts scripts/ai-skills/persona-voice.test.ts scripts/ai-skills/agents-md-budget.test.ts scripts/ai-skills/rule-budget.test.ts && node -e 'const s=require("./.ai-skills/definitions/roles.json").skills.find((x)=>x.id==="prism-refactor-scout");process.exit(s&&s.persona==="Ren"&&s.routing==="named-only"?0:1)' && grep -qF -- '- **Ren** (`prism-refactor-scout`): "refactor scout".' .prism/rules/skill-routing.md && grep -qF -- '- **Ren** (`prism-refactor-scout`): "refactor scout".' templates/install/.prism/rules/skill-routing.md && grep -q prism-refactor-scout AGENTS.md && pnpm exec tsx -e 'import {measureAlwaysOnRules} from "./scripts/ai-skills/rule-budget.ts"; measureAlwaysOnRules(".prism/rules").then((b) => process.exit(b.total === 4998 ? 0 : 1))' && grep -qF .prism/refactor/ .prism/architect/_toolkit/skills-ecosystem.md && grep -qF .prism/refactor/ templates/install/.prism/architect/_toolkit/skills-ecosystem.md && ( for e in .prism/architect/_toolkit/skills-ecosystem.md templates/install/.prism/architect/_toolkit/skills-ecosystem.md; do grep -qF 'folder of its own' "$e" && grep -qF '.prism/<persona>-state.json' "$e" && ! grep -qF 'operate over the whole `.prism/` surface' "$e" && ! grep -qF '.prism/architect/<workflow>-workflow.md' "$e" || exit 1; done ) && ( for t in .prism/architect/_toolkit/refactor-workflow.md .prism/review/architecture.md prism-architect prism-intent promoted declined last_scanned_sha; do grep -qF -- "$t" .ai-skills/skills/prism-refactor-scout/shared.md || exit 1; done ) && pnpm exec tsx scripts/ai-skills/build.ts --check && pnpm exec tsx -e 'import {measureSkillLoad} from "./scripts/ai-skills/lib/skill-loaded-lines.ts"; console.log(measureSkillLoad(".", "prism-refactor-scout").totalLines)'
- proof fails on main: yes
- depends on: T4

The description's triggers are "Ren", "refactor scout", "find duplicated logic", and "rule of three", never bare "refactor", and the routing line is exactly the proof's line with no other always-on word changed, because the rules then sit at 4,998 of 5,000.
The body cites the doc for shapes and the Duplication bullet for thresholds and restates neither, since any cited `.prism/references/` file is charged to the cap; `skills-ecosystem.md` gains a roster row and changed sentences but no heading, because it is an umbrella; the body and both `skills-ecosystem.md` twins hold no `${UPPER}` literal (write `<S>`-style placeholders), because `substituteTokens` throws on one, and the curated twin's Ren row cites no ADR-0090, because numbered ADRs never ship.

### T6: Record Ren's measured load as a reasoned overage in the cap test

- files: scripts/ai-skills/skill-loaded-lines.test.ts
- proof: pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && grep -q prism-refactor-scout scripts/ai-skills/skill-loaded-lines.test.ts && grep -qF 'thinnedBy: "reasoned overage:' scripts/ai-skills/skill-loaded-lines.test.ts
- depends on: T5
- behavior change: `OVER_CAP_ALLOWLIST` goes from the one line `= {};` to an object holding the `prism-refactor-scout` entry, so that existing line is rewritten

`max` is the `totalLines` T5's proof printed, and `thinnedBy` reads `reasoned overage:` plus the one-line reason (the shapes live in the cited doc rather than being cut).
If T5 measured 120 or fewer, report `needs-replan` instead of adding an entry, because the ratchet fails an entry for a skill under the cap.

### T7: Add Ren's row to the closing-messages table

- files: .prism/architect/_toolkit/closing-messages.md, .claude/architect/_toolkit/closing-messages.md, .codex/architect/_toolkit/closing-messages.md, .cursor/architect/_toolkit/closing-messages.md, templates/install/.prism/architect/_toolkit/closing-messages.md
- proof: grep -qE '^\| \*\*Ren\*\* \|.*prism-architect.*prism-intent' .prism/architect/_toolkit/closing-messages.md && ( for p in Nora Winston Briar Zoe Iris Atlas; do grep -qE "^\| \*\*$p\*\* " .prism/architect/_toolkit/closing-messages.md || exit 1; done ) && grep -E '^- \*\*Cadence personas' .prism/architect/_toolkit/closing-messages.md | grep -q Ren && grep -E '^- \*\*Cadence personas' .prism/architect/_toolkit/closing-messages.md | grep -q Iris && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: none

Add the row and change the one "Cadence personas" bullet with no new heading, because the file is an umbrella and a new heading there loads into every session it reaches.

### T8: Add Ren to the personas and workflow docs

- files: docs/personas.md, docs/workflow.md
- proof: grep -qF '### Ren — refactor scout (`prism-refactor-scout`)' docs/personas.md && grep -qF '### Zoe — cadence audit (`prism-audit`)' docs/personas.md && grep -qE '^\| \*\*Ren\*\* \(`prism-refactor-scout`\)' docs/workflow.md && grep -qE '^\| \*\*Zoe\*\* \(`prism-audit`\)' docs/workflow.md && grep -qF .prism/refactor/ docs/personas.md
- proof fails on main: yes
- depends on: none

Ren's entry follows Zoe's shape and names the `.prism/refactor/` ledger and the handoff through `prism-architect` to `prism-intent`; set `last_updated` in both files to the build date.

### T9: Record Ren's return in ADR-0090 and note it on ADR-0079 and ADR-0037

- files: .prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md, .claude/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md, .codex/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md, .cursor/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md, .prism/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md, .claude/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md, .codex/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md, .cursor/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md, .prism/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .claude/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .codex/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .cursor/spec/adrs/_toolkit/0037-cadence-driven-personas.md, .prism/spec/adrs/_toolkit/README.md, .claude/spec/adrs/_toolkit/README.md, .codex/spec/adrs/_toolkit/README.md, .cursor/spec/adrs/_toolkit/README.md, .ai-skills/definitions/seed-curation.json
- proof: test -f .prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md && grep -q '^## Context' .prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md && grep -q '^## Decision' .prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md && grep -q '^## Consequences' .prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md && grep -E '^\| 0079 ' .prism/spec/adrs/_toolkit/README.md | grep -q 0090 && grep -E '^\| 0037 ' .prism/spec/adrs/_toolkit/README.md | grep -q 0090 && grep -E '^\| 0085 ' .prism/spec/adrs/_toolkit/README.md | grep -q 0090 && grep -q ADR-0090 .prism/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md && grep -q 'Theo stays retired' .prism/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md && grep -q ADR-0090 .prism/spec/adrs/_toolkit/0037-cadence-driven-personas.md && grep -q '^| 0090' .prism/spec/adrs/_toolkit/README.md && grep -qF spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md .ai-skills/definitions/seed-curation.json && test ! -e templates/install/.prism/spec/adrs/_toolkit/0090-the-refactor-scout-returns-as-prism-refactor-scout.md && pnpm run prism:crossref-lint && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T2, T5

The ADR-0079 note keeps the ADR-0085 note's shape and names both successors, the README amends the 0079, 0037, and 0085 rows (the 0085 row's "Theo and Ren stay retired" now says Ren returns in ADR-0090) and adds 0090, and ADR-0042 and ADR-0085 stay as written.
ADR-0090's Consequences carry the spec's four negatives: concept grouping sampled but not measured, a full first scan, "changes no source" as prose with no hook, and an uncommitted ledger a teammate's clone can't see.

### T10: Run the fixture recipe against the built skill and record each step

- files: scripts/ai-skills/__fixtures__/refactor-scout/run-record.md
- proof: test "$(grep -c '| pass |' scripts/ai-skills/__fixtures__/refactor-scout/run-record.md)" -eq "$(grep -c '^### Step' scripts/ai-skills/__fixtures__/refactor-scout/expected.md)" && ! grep -q '| fail |' scripts/ai-skills/__fixtures__/refactor-scout/run-record.md && ! grep -qE '\| pass \|[[:space:]]*\|[[:space:]]*$' scripts/ai-skills/__fixtures__/refactor-scout/run-record.md && sha=$(sed -n 's/^Skill sha: *\([0-9a-f]\{7,40\}\).*/\1/p' scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | head -1) && test -n "$sha" && git cat-file -e "$sha^{commit}" && git merge-base --is-ancestor "$(git log -1 --format=%H -- .prism/architect/_toolkit/refactor-workflow.md)" "$sha"
- depends on: T3, T5, T11
- amended: scripts/ai-skills/__fixtures__/refactor-scout/run-record.md: the first run (skill c811fdd7) failed Steps 1, 2, 5, and 6 because every full-scan report wrote ``full at `<S8>` `` with the sha in backticks, so the recipe's literal grep missed it; the record is rewritten after T11 with a new `Skill sha:`

Build the scratch repo outside this worktree per `expected.md` and run each step in a fresh Ren session whose cwd is the scratch repo (headless `claude -p` or a subagent), declining for AC-3 by editing the candidate file as a person would; record a `Skill sha: <sha>` line for the commit the copied skill came from and one `| <step> | <AC> | pass | <evidence> |` row per step.
A failing step is recorded as `fail` with what Ren did, and its fix goes to a new task through `needs-replan`, never into this record or the expected ledger.

### T11: Write the report's range as plain text in `refactor-workflow.md`

- files: .prism/architect/_toolkit/refactor-workflow.md, .claude/architect/_toolkit/refactor-workflow.md, .codex/architect/_toolkit/refactor-workflow.md, .cursor/architect/_toolkit/refactor-workflow.md, templates/install/.prism/architect/_toolkit/refactor-workflow.md
- proof: ! grep -qF '`full at <S 8>`' .prism/architect/_toolkit/refactor-workflow.md && ! grep -qF '`<last 8>..<S 8>`' .prism/architect/_toolkit/refactor-workflow.md && ! grep -qE '`<S 8>`|`<last 8>`' .prism/architect/_toolkit/refactor-workflow.md && grep -F 'full at <S 8>' .prism/architect/_toolkit/refactor-workflow.md | grep -F '<last 8>..<S 8>' | grep -qiF 'no backticks' && grep -qF '"schemaVersion": 1' .prism/architect/_toolkit/refactor-workflow.md && grep -q '## Why one shared piece' .prism/architect/_toolkit/refactor-workflow.md && pnpm exec tsx --test scripts/ai-skills/skill-loaded-lines.test.ts && pnpm exec tsx scripts/ai-skills/build.ts --check
- proof fails on main: yes
- depends on: T6

Reword the one Report sentence in place, adding no line, because T6's `OVER_CAP_ALLOWLIST` entry holds Ren at exactly 144 loaded lines and the ratchet fails a change either way.
The reworded line keeps both range forms and says in the words "no backticks" that they are written as plain text, because the proof matches that one line.

## Challenge

<!-- One line per challenge round: "round <n>: clean", "round <n>: resolved <count>", "round <n>: blocking <count>", or, from a confirm round only, "round <n>: carried <count>". -->

round 1: blocking 1
  - T5 (blocking): the proof cannot fail if the `skills-ecosystem.md` sentence amendments are skipped
  - T3 (non-blocking): the second-run step reads no file, so it never measures the intent's Unknown
  - T9 (non-blocking): the proof passes with no ADR-0090 file written
  - T4 (non-blocking): the shipped doc will cite ADR-0090, an unshipped target no lint catches
  - T10 (non-blocking): the record is self-attested, so its proof cannot catch a made-up row

round 2: resolved 1
  - T9 (non-blocking): the proof runs `prism:crossref-lint` but the task depends only on T2, while ADR-0090 will likely cite the skill's `shared.md` and `.prism/architect/_toolkit/refactor-workflow.md` as ADR-0085 does, so add T5 to its `depends on`
  - T5 (non-blocking): the axis sentence in `skills-ecosystem.md` is proven only by the old phrase being gone, so dropping its replacement or the `.prism/<persona>-state.json` half of the convention sentence still passes
  - T5 (non-blocking): a `${UPPER}` literal in the skill body or either `skills-ecosystem.md` twin throws in `substituteTokens`, and the curated twin must drop any ADR-0090 citation
  - T9 (non-blocking): the ADR-0085 row in `.prism/spec/adrs/_toolkit/README.md` still says Ren stays retired, so give it a pointer to ADR-0090
  - T10 (non-blocking): the record is still self-attested, carried from round 1

round 3: blocking 1
  - T11 (blocking): the task text states a measured result, Ren held at exactly 144 loaded lines by the cap-test entry T6 records from T5's measurement, but `depends on` is none; add `depends on: T6`, which is already built so it changes no bundle
  - T10 (non-blocking): the proof's sha check only needs a commit that exists, so the stale `c811fdd7` sha, or the old record with its fail rows flipped to pass, still passes; also require the sha to descend from the last commit touching `.prism/architect/_toolkit/refactor-workflow.md` with `git merge-base --is-ancestor`
  - T11 (non-blocking): the proof's two negative greps forbid only a whole-span backtick, so a reword that leaves the sha alone in backticks, the shape T10's first run produced, still passes; add a check that the doc holds no backticked sha placeholder

round 4: resolved 1
  - T11 (non-blocking): the proof's last grep needs the words "no backticks" on the one Report line that holds both range forms, but the task text never says so; the builder would learn it only from a failing proof, so name it in the gotcha

## Decisions

<!--
One entry per scope change or open question. Lead each entry with a bold title, then the reason.
A routine implementation choice goes in the commit message, not here.
At close, add a verdict line under each entry: "→ promoted to <path>" or "→ no promotion needed (<reason>)".
-->

- **`index.json` is rebuilt by the skill.** Its file map is rebuilt from the candidate files each run. `last_scanned_sha` is the commit the run scanned, written only when the run finishes, and a lost index means a full scan. `prism-architect` adopted open question 1 with this change, because a sha written early would skip files a failed run never read; a runtime script was rejected because it needs `HOOK_RUNTIME_FILES` delivery, a sidecar, and tests for a file only Ren reads.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **A run scans the `origin/<defaultBranch>` tip.** It fetches, resolves the tip to S, lists changes with `git diff --name-only <last>..S`, reads with `git show S:<path>`, and tests reachability with `git merge-base --is-ancestor`. `prism-architect` adopted open question 2 with this change, because a squash-merged branch's sha leaves the history and the working tree isn't the commit being recorded.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **Ren's state lives in `.prism/refactor/`.** The convention sentence in `skills-ecosystem.md` is amended, `refactor-workflow.md` is the paired doc in the shape of `audit-workflow.md`, and a manifest route sends `.prism/refactor/**` to it. `prism-architect` adopted open question 3; `.prism/ren-state.json` lost because the index only makes sense beside the candidates it is rebuilt from.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **ADR-0090 records the return.** It partly supersedes ADR-0079, with a note on ADR-0079 in the ADR-0085 style, and amends ADR-0037, whose "operates over `.prism/`" and "dedicated state file" would otherwise contradict Ren; superseding ADR-0037 lost because its axis still stands.
  - → promoted to ADR-0090
- **`OPERATIONAL_PRISM_PATHS` gains `.prism/refactor/reports/**`.** The intent says the new path won't disturb the ownership-glob comparison, but that test filters every `.prism/` entry, so it does.
  - → promoted to .prism/architect/_toolkit/review-runtime.md
- **Candidate files and `index.json` stay reviewable**, as approved in the intent, because they make claims about the code that can be wrong.
  - → promoted to ADR-0090
- **The `skill-routing.md` addition is one 5-word line**, at 4,993 of 5,000 always-on words, which leaves 2 words of slack. No other line changes. A main merge that grows the always-on rules before this one lands is a new scope question for `prism-architect`.
  - → no promotion needed (the rule-budget test holds the word count and the routing line sits in skill-routing.md; the 4,993 figure was wrong, the head measures 4,998)
- **The skill cites `refactor-workflow.md`, so the shapes live in one place, and the two together aim for 120 loaded lines.** An overage gets an `OVER_CAP_ALLOWLIST` entry with its reason rather than a cut that moves the shapes back into the skill. Zoe's body alone loads 61 lines, and Ren's skill plus the doc carry more procedure than that.
  - → no promotion needed (the allowlist entry in skill-loaded-lines.test.ts holds the reason, and skill-authoring.md already allows a reasoned overage)
- **`crossref-lint.ts` treats `.prism/refactor/` as a lazy artifact.** The new paths are cited before any run creates them, and the state-file pattern there only matches `.prism/<name>-state.json`, the convention Ren leaves.
  - → no promotion needed (crossref-lint.ts and its negative test hold it)
- **An incremental run searches S for a new concept's copies in unchanged files**, and reports those reads under Searched. Reading only changed files and their candidates can't find a twin whose other copy sits in an untouched file no candidate lists. `prism-architect` confirmed this in the fit review, and the PR body lists it as a scope change.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **A full scan fans out to read-only subagents by top-level directory**, because the first run reads the whole tree.
  - → promoted to ADR-0090
- **The scan skips PRISM and host directories, tests, fixtures, docs, config, lockfiles, and binaries.** Copies there are usually deliberate or not logic.
  - → promoted to .ai-skills/skills/prism-refactor-scout/shared.md
- **Promotion is found by the candidate's path in an intent.** Ren's handoff passes the path, so `prism-intent` is unchanged; sending a pick to Nora's backlog lost because a tracker ticket would hold the ledger's `open` state in a second place that drifts.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **A repeat report on the same date gets a numeric suffix**, so each run keeps its record.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **The fixture lives at `scripts/ai-skills/__fixtures__/refactor-scout/`** with `expected.md`, a run recipe, and a test, after the challenge fixture.
  - → no promotion needed (expected.md and the fixture test carry the location)
- **`docs/workflow.md` gains a Ren row** beside Zoe's, which follows from adding Ren to the roster docs.
  - → no promotion needed (the Ren row in docs/workflow.md is the change itself)
- **One PR, no stack.** No part has value alone: the ignore default without Ren ignores a folder nothing writes.
  - `prism-architect` approved one PR after the retro: every task's value depends on T5's skill, and the generated host and seed copies are held byte-for-byte by `build.ts --check`, so the set a person reviews is about 40 of the 88 files; the only split that compiles, plumbing then skill then fixture, would put a stub PR first and save the reviewer nothing.
  - → no promotion needed (a delivery call for this ticket; the PR body lists it)
- **The human criteria's evidence is committed as `run-record.md` beside the fixture.** T10 records each recipe step's result in `scripts/ai-skills/__fixtures__/refactor-scout/run-record.md`, inside the spec's fixture glob, so the review grades AC-1 to AC-5 and AC-7 against a committed record and the task's commit marks it done. Reporting only in the PR body lost because a run with nothing to commit can never complete its task.
  - → no promotion needed (a fixture convention for this ticket, held by run-record.md and expected.md)
- **The cap entry is planned before the measurement.** T6 adds the `OVER_CAP_ALLOWLIST` entry because Ren's body plus `refactor-workflow.md` is expected to pass 120 lines. If T5 measures 120 or fewer, T6 returns `needs-replan` instead, because the ratchet fails an entry for a skill under the cap; leaving T6 out lost because an overage would then fail the build with no task to absorb it.
  - → no promotion needed (the entry in skill-loaded-lines.test.ts is the outcome; T5 measured over 120, so T6 ran as planned)
- **The report's range is plain text, with no backticks.** T10's first run found Ren copying the doc's code span around the sha, so the recipe's literal `full at <S8>` grep missed every full scan; fixing the doc won over loosening the recipe, because any reader or check that matches the phrase hits the same miss, and the skill stays unchanged because it reads the shapes from the doc.
  - → promoted to .prism/architect/_toolkit/refactor-workflow.md
- **`CONTEXT.md`'s cadence-persona definition matches the amended axis.** Review round 1 found its glossary line still says cadence personas work over the whole `.prism/` surface with a dedicated state file, which ADR-0090's amendment of ADR-0037 made stale; `prism-architect` gave `proceed` and the spec's Affected systems gained `CONTEXT.md`, because the branch that caused the drift should fix it rather than leave it for a follow-up.
  - → promoted to CONTEXT.md
- **T10's run record is self-attested.** The proof checks its shape, non-empty evidence and a `Skill sha:` that resolves, not that a run happened, and the review grades the evidence against `expected.md`. A mechanical check lost because it would need a recorded transcript format nothing else uses.
  - → no promotion needed (a limit of this ticket's proof; the record's Skill sha is the last skill commit, so it still describes the shipped skill)

## Verification

verdict: done
base: 4fb9a824
head: c2f98e19

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/v4/typecheck.log |
| test | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/v4/test.log |
| lint | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/v4/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/v4/build.log |
| spec | pass | /tmp/claude-1000/-home-zibbix-Projects-PRISM/4e02aa7d-61a6-4b89-9dd8-eb685dcf88d9/scratchpad/v4/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at af6e38e4: 0 critical, 2 major, 4 minor, 2 nit
- review round 2 at cecb0cac: 0 critical, 1 major, 3 minor, 1 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro: .prism/retros/per-pr/prism-641.md