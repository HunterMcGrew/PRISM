<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: f89623f86b38519109e3135a91be4bcadc8b5cae

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | Step 8 row reads pass, all 19 checks |
| AC-2 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | Step 9 row reads pass, all 9 checks |
| AC-3 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | Step 10 row reads pass, all 15 checks |
| AC-4 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | Step 11 row reads pass, all 8 checks |
| AC-5 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | Steps 7 and 9 to 11 read pass with HEAD, refs, status, and stash unchanged |
| AC-6 | none | .prism/architect/_toolkit/refactor-workflow.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | burn-down or Registry proposals found in refactor-workflow 9, closing-messages 2, skills-ecosystem 1, personas 5, skill 5, frontmatter 3 |
| AC-7 | none | scripts/ai-skills/skill-loaded-lines.test.ts | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | loaded-lines test passes in the suite; skill names pattern-ratchet.md 0 times |
| AC-8 | none | scripts/ai-skills/refactor-scout-fixture.test.ts | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | fixture test passes at head; fails-on-main half not rerun because origin/main already holds part 1 |
| AC-9 | none | docs/pattern-ratchet.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | docs/pattern-ratchet.md holds the tokens 10 times; CHANGELOG.md 2 |
| AC-10 | none | none | f89623f86b38519109e3135a91be4bcadc8b5cae | missing |  |
| AC-11 | none | .prism/patterns.json | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | part 2 sources: added/deleted equal per file, 0 synonym words added, 0 quoted copies, 0 load-bearing in added words |
| AC-12 | none | none | f89623f86b38519109e3135a91be4bcadc8b5cae | missing |  |
| AC-13 | none | .prism/rules/pr-description.md | f89623f86b38519109e3135a91be4bcadc8b5cae | pass | changed rules are load paths, paths, skill; none always; pr-description numstat 1/1 adds no line |
| AC-14 | none | package.json | f89623f86b38519109e3135a91be4bcadc8b5cae | fail | pnpm prism:check exits 1: plan-folder-citations test finds a section citation at plan.md:241 |
