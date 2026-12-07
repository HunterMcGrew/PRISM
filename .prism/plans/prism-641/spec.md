---
title: Add Ren, a refactor scout that applies the Rule of Three across the codebase
ticket: PRISM-641
stage: spec
status: draft
---

## Requirements

Each requirement names the intent's REQ it serves (REQ-1 to REQ-7 are the Proposed outcome bullets in order, REQ-8 the checks) and the acceptance criteria it carries.

1. **REQ-1 Rule of Three** (AC-1, AC-2). A run opens a candidate for one concept at 3 or more copies, or at 2 copies when the copies are identical logic over shared state: the same constants, or the same business rule reading the same storage. Ren reads both thresholds from the Duplication bullet in `.prism/review/architecture.md` at run time, so the review and Ren can't disagree. Two copies of a plain pattern open nothing.
2. **REQ-2 Concept-keyed ledger** (AC-1). Each candidate is `.prism/refactor/candidates/<concept>.md`, where `<concept>` is a kebab-case name for what the code decides, such as `is-external-link`. Copies written differently group under one file. The file records the concept in one sentence, each copy's path and symbol, the copy count, `status` (`open`, `declined`, or `promoted`), the first-seen date, and, once declined, the reason, the date, and the copy count at decline.
3. **REQ-3 Declined stays declined** (AC-3). A run never changes a `declined` status or its reason. It lists a declined candidate in the report only when its copy count is now above the count recorded at decline, under its own heading with both counts.
4. **REQ-4 Incremental runs** (AC-4, AC-5). `.prism/refactor/index.json` holds `last_scanned_sha` and a map from each file to the candidates that list it. A run resolves the default branch's tip, reads the files changed between `last_scanned_sha` and that tip plus every file the candidates touching those files list, and writes the tip as `last_scanned_sha` only after its candidate files and report are written. A missing `index.json`, a missing `last_scanned_sha`, a sha that names no commit, or one that is not an ancestor of the tip makes the run scan the whole tree, and the report says which.
5. **REQ-5 Dated report** (AC-6). Each run writes `.prism/refactor/reports/<YYYY-MM-DD>.md`, naming the scan mode and its reason, the commit range, the files read, and what is new, grown, declined and grown, below threshold, or promoted since the last run. `.prism/refactor/reports/**` joins `DEFAULT_REVIEW_IGNORE` in `scripts/ai-skills/hooks/review/ignore.mjs` and `reviewIgnore` in `.ai-skills/config.json`. Candidate files and `index.json` stay reviewable.
6. **REQ-6 Hands off, never acts** (AC-7, AC-8). A run writes only under `.prism/refactor/`, files no ticket, makes no commit, and appends no lesson. When the person picks a candidate, the closing names `prism-architect` for a fit verdict and then `prism-intent`, passing the candidate's path. A later run marks a candidate `promoted`, with the intent's path, once an intent under `.prism/plans/` cites the candidate's path.
7. **REQ-7 Explicit invocation** (AC-9). `prism-refactor-scout` is a persona skill named Ren, with `routing: named-only` in `.ai-skills/definitions/roles.json`. It appears in the named-invocation list of `.prism/rules/skill-routing.md`, the cadence-persona roster of `.prism/architect/_toolkit/skills-ecosystem.md`, the routing table of `.prism/architect/_toolkit/closing-messages.md`, and `docs/personas.md`. Its triggers share no phrase with a routing-table row.
8. **REQ-7, REQ-8 Records and checks** (AC-9, AC-10). A new ADR records Ren's return. ADR-0079 carries a partly-superseded note for Ren, and ADR-0037 an amended note for the state folder. `.prism/architect/_toolkit/refactor-workflow.md` holds the candidate and index shapes, and a manifest route sends `.prism/refactor/**` to it. `pnpm prism:check` passes with every generated host copy committed. The skill aims for 120 loaded lines. If it goes over, it gets an `OVER_CAP_ALLOWLIST` entry in `scripts/ai-skills/skill-loaded-lines.test.ts` that states its reason, per `.prism/rules/skill-authoring.md`.
9. **REQ-1 to REQ-6 Fixture evidence** (AC-1 to AC-5, AC-7, and the intent's Unknown). A committed fixture tree with planted near-twins, a recipe for running Ren on it that includes a second run over an unchanged tree, and a test that keeps the planted tree behaving as planted.

## Options considered

- **Chosen: a named-only cadence persona skill modeled on `prism-audit`.** The intent's `Chosen:` line. `.ai-skills/skills/prism-audit/shared.md` already has the shape Ren needs, a state read with a `schemaVersion` halt, a report directory made on first write, no source edits, and no handoff chain, and it loads 61 lines (`measureSkillLoad`), so the shape fits the cap.
- **Rejected: porting `p-ren` as written.** The intent's `Rejected:` line. Its "three-similar-lines tax" row in the user-level `ren` skill (read the copies in full and ask whether they converge on one logic or diverge to handle different cases) is kept as a judgment the skill states, not its ranking or grilling loop.
- **Rejected: a duplication lane in `prism-audit`.** Zoe's modes walk `.prism/` only (her Startup in `.ai-skills/skills/prism-audit/shared.md`), and ADR-0037 defines her surface as `.prism/`. A source lane would need the same bare-invocation exclusion her worktrees lane has, and the intent names a separate persona.
- **Rejected: a copy-paste detector package such as jscpd.** It adds a dependency, a stop path the intent never calls for, and it matches text, so near-twins written differently (the thrive external-link case) don't group. That is the intent's reason for concept keys.
- **Rejected: widening the review's reuse check to the whole repo.** `.prism/review/architecture.md` searches only for a helper the diff adds. Searching the whole repo on every review repeats the cost on every PR and still keeps no memory of a decline.
- **Rejected: sending a picked candidate to Nora's backlog.** Issue #641 names this second route for "once #635 lands", and `prism-product` has since shipped. The ledger already holds an unpicked candidate as `open`, so a tracker ticket would keep the same state in a second place, and the two would drift. Promotion keys on an intent citing the candidate's path, and the approved intent routes a pick through `prism-architect` to `prism-intent`.
- **Rejected: a runtime script that rebuilds `index.json`.** The intent's open question 1, which `prism-architect` adopted with a change (Decisions below). A script needs delivery through `HOOK_RUNTIME_FILES`, a `.d.mts` sidecar, and tests, for a file only Ren reads, and the candidate files hold everything the map derives.
- **Rejected: recording the current branch's HEAD, or reading the working tree.** The intent's open question 2. PRISM squash-merges, so a feature-branch sha leaves the history at merge and the next run would scan in full. Reading the working tree would put uncommitted edits into a ledger keyed to a commit that doesn't hold them.
- **Rejected: `.prism/ren-state.json`.** The intent's open question 3. The index is derived from the candidates and makes sense only beside them.
- **Existing code reused.** The thresholds in `.prism/review/architecture.md`, the lists in `scripts/ai-skills/hooks/review/ignore.mjs`, the lazy-artifact predicate in `scripts/ai-skills/crossref-lint.ts`, and the fixture pattern of `scripts/ai-skills/__fixtures__/challenge/proof-checks/` with its `expected.md` and `scripts/ai-skills/challenge-fixture.test.ts`.

## Design

### The skill

`.ai-skills/skills/prism-refactor-scout/` holds `frontmatter.yml`, `shared.md`, and empty `claude.md`, `codex.md`, and `cursor.md`, as `prism-audit` does. The description names the job and its triggers ("Ren", "refactor scout", "find duplicated logic", "rule of three") and says "Explicit invocation only". It avoids bare "refactor", which sits near `prism-implement`'s phrases. `shared.md` follows the layout in `.prism/architect/guides/writing-a-skill.md`: one opening line, a `## Voice` block per ADR-0084 (Ren is he/him, as ADR-0042 had him), Startup, the run, the ledger rules, the report, and the handoff.

The skill cites `.prism/architect/_toolkit/refactor-workflow.md` for the file shapes and `.prism/review/architecture.md` for the thresholds. `measureSkillLoad` charges an architect doc a skill cites, so the body and that doc together stay within 120 lines. The write gate also makes a Claude or Codex run read the doc before its first write under `.prism/refactor/`, and the citation covers Cursor, which has no gate.

### Which commit a run scans

1. Read `defaultBranch` from `.ai-skills/config.json`, or use `main` when it is unset.
2. Run `git fetch -q origin <defaultBranch>`. When the fetch fails, use the existing `origin/<defaultBranch>` ref and say in the report that it wasn't refreshed. With no such ref, use the local `<defaultBranch>` and say so. With neither, stop and write nothing.
3. Resolve that ref to sha S with `git rev-parse`. Every source read is `git show S:<path>`, never the working tree.
4. With an index, check `git cat-file -e <last>^{commit}`, then `git merge-base --is-ancestor <last> S`. A missing commit and a commit outside the history are separate reasons in the report. When `<last>` equals S, the report says no commits landed since it.

### The scan set

- **Full scan.** `git ls-tree -r --name-only S`, minus the exclusions below. The files are split by top-level directory, and each part goes to a read-only subagent, at most 20 at once per the workflow rule. Each subagent returns its findings as concept, one-sentence meaning, and copies (path and symbol). Ren merges findings whose meanings match into one concept. On a host that can't dispatch, Ren reads the parts himself in turn.
- **Incremental scan.** The changed files are `git diff --name-only --no-renames <last> S`, so a rename shows its old path for removal and its new path for reading. Ren reads them, plus every file listed by a candidate that lists a changed file. For a concept found in a changed file that no candidate holds yet, he runs `git grep` at S for its distinctive identifiers, literals, or storage keys and reads the hits to confirm copies. The report lists those hits under "Searched", apart from the files under "Scanned".
- **Exclusions.** `.prism/`, `.claude/`, `.codex/`, `.cursor/`, `.agents/`, `.ai-skills/`, `.githooks/`, files matching `testGlobs` (its default set when unset), any path with a `__fixtures__` or `fixtures` segment, docs (`.md`, `.mdx`, and anything under `documentation.location`), lockfiles, `.json`, `.yaml`, `.yml`, and `.toml` files, and binaries. Test and fixture copies are often deliberate, and the rest are not logic.

### The ledger

At startup Ren reads every candidate file, whatever its status, which is how the index is rebuilt and how a new finding is matched to an existing concept. A finding joins an existing candidate when it decides the same thing. Otherwise it is new, and it opens a candidate only at the REQ-1 threshold. Every candidate's copy list and count are updated to what S holds. A copy whose file or symbol is gone is dropped. An `open` candidate that falls below its threshold keeps its status and is reported as below threshold.

A person declines a candidate by editing its file or by asking Ren in the run. Ren then writes the date and the current count as the decline count, and when the person edited `status` by hand, he fills in whichever of those is missing. Reopening is the person setting `status: open`.

When an intent under `.prism/plans/` cites `.prism/refactor/candidates/<concept>.md`, the run sets `status: promoted` with that intent's path. Ren's handoff passes that path to Winston and Mira, so it lands in the intent's Problem with no change to `prism-intent`.

### Shapes

These live in `.prism/architect/_toolkit/refactor-workflow.md`, beside the reasons for the concept key, the default-branch tip, and the index as a cache.

A candidate file opens with `key: value` frontmatter: `concept`, `status`, `copies`, `first_seen`, and, when set, `declined_at`, `declined_copies`, `decline_reason`, and `promoted_to`. Its body has `## Meaning` (one sentence), `## Copies` (one line per copy, giving the path, the symbol, and how this copy differs), and `## Why one shared piece` (the shared state or drift risk, and which threshold opened it).

`index.json`:

```json
{
  "schemaVersion": 1,
  "last_scanned_sha": "<40-character sha>",
  "last_scanned_at": "<ISO 8601>",
  "files": { "src/links/nav-link.mjs": ["is-external-link"] }
}
```

`files` covers every candidate in every status. When the candidates and the index disagree, the candidates win. A `schemaVersion` above 1 stops the run, as Zoe's state file does.

The report header gives the mode and its reason, the range `<last 8>..<S 8>` (or `full at <S 8>`), and the ref used. Its sections are Scanned, Searched, New, Grown, Declined and grown, Below threshold, Promoted, and a one-line count of unchanged candidates. A later run on the same date writes `<YYYY-MM-DD>-2.md`, then `-3`, so each run keeps its record.

### Review ignore

`.prism/refactor/reports/**` goes after `.prism/audits/**` in `DEFAULT_REVIEW_IGNORE` and in `.ai-skills/config.json`'s `reviewIgnore`. `scripts/ai-skills/review-ignore.test.ts` adds it to `OPERATIONAL_PRISM_PATHS`, because the test that compares the default's `.prism/` entries filters every `.prism/` pattern. It adds `.prism/refactor/reports/x.md` to the never-reviewed paths and `.prism/refactor/candidates/x.md` and `.prism/refactor/index.json` to the reviewable ones. Every test change is an added line. `.prism/architect/_toolkit/review-runtime.md` adds the path to the operational records it lists. A consumer gets the new default through the hook runtime on `prism update`, and a consumer's own `reviewIgnore` is not rewritten.

### Routing, roster, and docs

- `.ai-skills/definitions/roles.json` adds `{ "id": "prism-refactor-scout", "persona": "Ren", "routing": "named-only" }`.
- `.prism/rules/skill-routing.md` adds one bullet under Named-invocation personas, holding the backticked id that `scripts/ai-skills/routing-coverage.test.ts` looks for. The always-on rules measure 4,993 of the 5,000 words `scripts/ai-skills/rule-budget.ts` allows at this branch's head (`measureAlwaysOnRules`, whitespace-split), so the added line holds at most 7 words and no other line changes. The line is ``- **Ren** (`prism-refactor-scout`): "refactor scout".``, which is 5 words and leaves 2 spare. "duplicated logic" stays in the skill's description, which carries the rest of the triggers. The curated seed twin `templates/install/.prism/rules/skill-routing.md` gets the same line, because the routing-coverage test reads both.
- `.prism/architect/_toolkit/skills-ecosystem.md` adds a Ren row to the cadence roster. It amends the convention sentence: a cadence persona keeps operational state in `.prism/<persona>-state.json`, or in a folder of its own, such as `.prism/refactor/`, when that state is rebuilt from records kept beside it. The same sentence corrects the paired-doc path to `.prism/architect/_toolkit/<workflow>-workflow.md`, where those docs live. The axis sentence changes from "operate over the whole `.prism/` surface" to say a cadence persona works over a whole surface, such as `.prism/` or the codebase. The curated twin `templates/install/.prism/architect/_toolkit/skills-ecosystem.md` gets the same edits.
- `.prism/architect/_toolkit/closing-messages.md` adds a Ren row: default next `prism-architect` for a fit verdict on the picked candidate, then `prism-intent`. With no pick, the run is done with the report saved. Its "Cadence personas" bullet names Ren as the one cadence persona that hands off.
- `docs/personas.md` adds ``### Ren — refactor scout (`prism-refactor-scout`)`` under Maintain & onboard, in Zoe's entry shape. `docs/workflow.md` adds a Ren row beside Zoe's in its table of personas outside the chain.
- `.prism/architect/manifest.json`, `.prism/architect/_toolkit/manifest.base.json`, and `templates/install/.prism/architect/manifest.stub.json` each add `".prism/refactor/**": "_toolkit/refactor-workflow.md"`. The first two also add `".ai-skills/skills/prism-refactor-scout/**": "_toolkit/refactor-workflow.md"`, as they route `prism-audit`'s source. `scripts/ai-skills/verify-manifest-coverage.ts` fails a shipped doc that the stub or PRISM's own tables don't route, and the new doc ships, because the build mirrors every unclassified canonical file into the seed.
- `.prism/architect/_toolkit/refactor-workflow.md` opens with a scope statement that points to `audit-workflow.md` for Zoe, and each claim is checked against the skill per `.prism/rules/architect-doc-verification.md`.

### Records

- `.prism/spec/adrs/_toolkit/0090-<slug>.md` (0089 is the highest number on this branch and on `origin/main`): Ren returns as `prism-refactor-scout`. Context: ADR-0079's "no refactor ranking" negative, the review seeing one diff, and the thrive external-link bugs. Decision: the shape above. Alternatives: ADR-0042's ranking, grilling, and plan writing; a Zoe lane; a detector package; `.prism/ren-state.json`. Consequences, negatives included: concept grouping is model judgment whose stability the fixture samples but doesn't measure; the first run reads the whole tree; "changes no source" is prose with no hook behind it; and a ledger the person hasn't committed is invisible to a teammate's clone, which then scans in full. It partly supersedes ADR-0079 for Ren and amends ADR-0037.
- ADR-0079's top note, following the ADR-0085 precedent, now names both successors and ends "Theo stays retired, and the rest of this decision stands". ADR-0037 gains an `> Amended by` note: a cadence persona may keep its state in a folder and may scan the codebase. `.prism/spec/adrs/_toolkit/README.md` adds the 0090 row and amends the 0079 and 0037 rows. ADR-0042 and ADR-0085 stay as written, as historical ADRs do.
- `.ai-skills/definitions/seed-curation.json` adds the new ADR to `excluded`, as every numbered ADR is.

### Cross-reference lint

`isLazyOrHistoricalTarget` in `scripts/ai-skills/crossref-lint.ts` treats any target starting `.prism/refactor/` as a lazy artifact, with a test case in `scripts/ai-skills/crossref-lint.test.ts`. Without it, `skills-ecosystem.md` and `refactor-workflow.md` citing `.prism/refactor/` and `.prism/refactor/index.json` fail the lint, since neither exists until a run writes it. The state-file pattern there only matches `.prism/<name>-state.json`, the convention Ren leaves.

### Fixture

`scripts/ai-skills/__fixtures__/refactor-scout/` holds:

- `src/links/nav-link.mjs`, `src/cards/card-link.mjs`, and `src/footer/footer-links.mjs`: three "is this link external?" functions, written differently (an origin comparison, a protocol regex with a host check, and a `startsWith` with a hostname check).
- `src/charts/scale.mjs` and `src/forms/slider.mjs`: one plain clamp each, which is two copies over no shared state.
- `src/cart/totals.mjs` and `src/checkout/summary.mjs`: free-shipping eligibility, each reading the `cart` key of an injected store and comparing it with its own copy of the threshold, which is one business rule over the same storage.
- `expected.md`: the expected ledger and a shell recipe. Copy `src/` into a scratch directory, commit it on `main`, push to a bare `origin`, and copy in `.claude/skills/prism-refactor-scout/`, `refactor-workflow.md`, and `.prism/review/architecture.md` as untracked files. Then invoke Ren in that directory once per step: AC-1 and AC-2, a second run with no commit (the candidate set stays the same and nothing is new), AC-3, AC-4 (commit and push a change to `src/cards/card-link.mjs`), AC-5, and AC-7 (`git status` and `git log -1` before and after). There's no `package.json`, which is a default stop path, and `.mjs` runs as ESM without one.

`scripts/ai-skills/refactor-scout-fixture.test.ts` keeps the tree honest. The three link functions agree on a fixed table of URLs, and no two have the same body once whitespace is collapsed. The two shipping copies read the same store key and agree on a table of carts. There are exactly two clamp copies. Every planted path appears in `expected.md`. The fixture's `.mjs` files sit outside the `./**/*.ts` include in `scripts/ai-skills/tsconfig.json`, and Ren's own exclusions keep a run on PRISM from flagging them.

The human criteria are run by the person or the session from `expected.md`, and the PR body reports each step against it.

### Shipping

One PR. `.prism/architect/_toolkit/skills-ecosystem.md` and `closing-messages.md` are umbrellas, and the edits there add rows and change sentences, with no new heading.

### Decisions

The plan stage carries these into `plan.md`'s `## Decisions`.

- **`index.json` is rebuilt by the skill.** Its file map is rebuilt from the candidate files each run. `last_scanned_sha` is the commit the run scanned, written only when the run finishes, and a lost index means a full scan. `prism-architect` adopted open question 1 with this change, because a sha written early would skip files a failed run never read.
- **A run scans the `origin/<defaultBranch>` tip.** It fetches, resolves the tip to S, lists changes with `git diff --name-only <last>..S`, reads with `git show S:<path>`, and tests reachability with `git merge-base --is-ancestor`. `prism-architect` adopted open question 2 with this change, because a squash-merged branch's sha leaves the history and the working tree isn't the commit being recorded.
- **Ren's state lives in `.prism/refactor/`.** The convention sentence in `skills-ecosystem.md` is amended, `refactor-workflow.md` is the paired doc in the shape of `audit-workflow.md`, and a manifest route sends `.prism/refactor/**` to it. `prism-architect` adopted open question 3.
- **ADR-0090 records the return.** It partly supersedes ADR-0079, with a note on ADR-0079 in the ADR-0085 style, and amends ADR-0037. ADR-0037's "operates over `.prism/`" and "dedicated state file" would otherwise contradict Ren.
- **`OPERATIONAL_PRISM_PATHS` gains `.prism/refactor/reports/**`.** The intent says the new path won't disturb the ownership-glob comparison, but that test filters every `.prism/` entry, so it does.
- **Candidate files and `index.json` stay reviewable**, as approved in the intent, because they make claims about the code that can be wrong.
- **The `skill-routing.md` addition is one 5-word line**, at 4,993 of 5,000 always-on words, which leaves 2 words of slack. No other line changes. A main merge that grows the always-on rules before this one lands is a new scope question for `prism-architect`.
- **The skill cites `refactor-workflow.md`, so the shapes live in one place, and the two together aim for 120 loaded lines.** An overage gets an `OVER_CAP_ALLOWLIST` entry with its reason rather than a cut that moves the shapes back into the skill. Zoe's body alone loads 61 lines, and Ren's skill plus the doc carry more procedure than that.
- **`crossref-lint.ts` treats `.prism/refactor/` as a lazy artifact.** The new paths are cited before any run creates them.
- **An incremental run searches S for a new concept's copies in unchanged files**, and reports those reads under Searched. Reading only changed files and their candidates can't find a twin whose other copy sits in an untouched file no candidate lists. `prism-architect` confirmed this in the fit review, and the PR body lists it as a scope change.
- **A full scan fans out to read-only subagents by top-level directory**, because the first run reads the whole tree.
- **The scan skips PRISM and host directories, tests, fixtures, docs, config, lockfiles, and binaries.** Copies there are usually deliberate or not logic.
- **Promotion is found by the candidate's path in an intent.** Ren's handoff passes the path, so `prism-intent` is unchanged.
- **A repeat report on the same date gets a numeric suffix**, so each run keeps its record.
- **The fixture lives at `scripts/ai-skills/__fixtures__/refactor-scout/`** with `expected.md`, a run recipe, and a test, after the challenge fixture.
- **`docs/workflow.md` gains a Ren row** beside Zoe's, which follows from adding Ren to the roster docs.
- **One PR, no stack.** No part has value alone. The ignore default without Ren ignores a folder nothing writes.

## Affected systems

```text
.ai-skills/skills/prism-refactor-scout/**
.ai-skills/definitions/roles.json
.ai-skills/definitions/seed-curation.json
.ai-skills/config.json
.claude/skills/prism-refactor-scout/**
.cursor/skills/prism-refactor-scout/**
.claude/agents/prism-refactor-scout.md
.codex/agents/prism-refactor-scout.toml
.prism/rules/skill-routing.md
.claude/rules/skill-routing.md
.codex/rules/skill-routing.md
.cursor/rules/skill-routing.mdc
templates/install/.prism/rules/skill-routing.md
AGENTS.md
CONTEXT.md
.prism/architect/_toolkit/skills-ecosystem.md
.claude/architect/_toolkit/skills-ecosystem.md
.codex/architect/_toolkit/skills-ecosystem.md
.cursor/architect/_toolkit/skills-ecosystem.md
templates/install/.prism/architect/_toolkit/skills-ecosystem.md
.prism/architect/_toolkit/closing-messages.md
.claude/architect/_toolkit/closing-messages.md
.codex/architect/_toolkit/closing-messages.md
.cursor/architect/_toolkit/closing-messages.md
templates/install/.prism/architect/_toolkit/closing-messages.md
.prism/architect/_toolkit/review-runtime.md
.claude/architect/_toolkit/review-runtime.md
.codex/architect/_toolkit/review-runtime.md
.cursor/architect/_toolkit/review-runtime.md
templates/install/.prism/architect/_toolkit/review-runtime.md
.prism/architect/_toolkit/refactor-workflow.md
.claude/architect/_toolkit/refactor-workflow.md
.codex/architect/_toolkit/refactor-workflow.md
.cursor/architect/_toolkit/refactor-workflow.md
templates/install/.prism/architect/_toolkit/refactor-workflow.md
.prism/architect/_toolkit/manifest.base.json
.claude/architect/_toolkit/manifest.base.json
.codex/architect/_toolkit/manifest.base.json
.cursor/architect/_toolkit/manifest.base.json
templates/install/.prism/architect/_toolkit/manifest.base.json
.prism/architect/manifest.json
.claude/architect/manifest.json
.codex/architect/manifest.json
.cursor/architect/manifest.json
templates/install/.prism/architect/manifest.stub.json
.prism/spec/adrs/_toolkit/0090-*.md
.claude/spec/adrs/_toolkit/0090-*.md
.codex/spec/adrs/_toolkit/0090-*.md
.cursor/spec/adrs/_toolkit/0090-*.md
.prism/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md
.claude/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md
.codex/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md
.cursor/spec/adrs/_toolkit/0079-debugger-refactor-scout-and-doc-walker-are-retired.md
.prism/spec/adrs/_toolkit/0037-cadence-driven-personas.md
.claude/spec/adrs/_toolkit/0037-cadence-driven-personas.md
.codex/spec/adrs/_toolkit/0037-cadence-driven-personas.md
.cursor/spec/adrs/_toolkit/0037-cadence-driven-personas.md
.prism/spec/adrs/_toolkit/README.md
.claude/spec/adrs/_toolkit/README.md
.codex/spec/adrs/_toolkit/README.md
.cursor/spec/adrs/_toolkit/README.md
scripts/ai-skills/hooks/review/ignore.mjs
scripts/ai-skills/review-ignore.test.ts
scripts/ai-skills/crossref-lint.ts
scripts/ai-skills/crossref-lint.test.ts
scripts/ai-skills/__fixtures__/refactor-scout/**
scripts/ai-skills/refactor-scout-fixture.test.ts
scripts/ai-skills/skill-loaded-lines.test.ts
docs/personas.md
docs/workflow.md
```

## Fit review

round 1: proceed with changes
  - Q1: the ticket names a second route for a picked candidate, "Nora's backlog once #635 lands", and #635 is closed with `prism-product` shipped, but `## Options considered` never weighs it; add a Rejected bullet with its evidence: the ledger already holds an unpicked candidate as `open`, so a tracker ticket would keep the same state in a second place that drifts, promotion keys on an intent citing the candidate's path, and the approved intent routes a pick through `prism-architect` to `prism-intent`
  - REQ-8 and the loaded-lines Decision forbid an allowlist entry, which is narrower than AC-10 and `.prism/rules/skill-authoring.md`'s soft cap; Zoe's body alone loads 61 lines (`measureSkillLoad`), and Ren's body plus `refactor-workflow.md` carries more procedure, so an overage would come back as `needs-replan`; keep 120 as the aim and allow an `OVER_CAP_ALLOWLIST` entry with its reason
  - Decision 10 (search S in an incremental run) stands, and it is not intent-level: candidates open only at threshold, so two below-threshold copies in untouched files are listed nowhere, and without the search an incremental run misses the third copy the Problem names; the searches start from changed files, so cost still follows what changed, and AC-4's step changes a file a candidate already lists, so no search fires there; list it as a scope change in the PR body per the workflow rule
  - Decision 4 (ADR-0090 also amends ADR-0037) stands: ADR-0037's Decision says a cadence persona "operates over the entire `.prism/` surface" and writes a dedicated state file, and Ren breaks both; amend rather than supersede, because the axis itself stands, and an `> Amended by` note matches the ADRs that already carry one
  - Decision 7 (a 7-word routing line) stands: `measureAlwaysOnRules` gives 4,993 at this head, the example line splits into 7 words for 5,000, `assertRuleBudget` passes at equal, and `origin/main` had no commits ahead of the branch at review; a 5-word line without "duplicated logic" would leave slack, since the description carries that trigger

round 2: proceed
  - Plan-stage note, not a spec change: `OVER_CAP_ALLOWLIST` in `scripts/ai-skills/skill-loaded-lines.test.ts` is one line, `= {};`, so an entry rewrites it, and the commit gate counts that as a removed test line; a task that adds the entry carries `behavior change:`, and the entry needs a `max` and a `thinnedBy` starting `reasoned overage:`
