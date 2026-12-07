<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: 85a912dfca7b8d96d32022d836bd67b4eb0b96c3

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/plan-stop-paths.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-2 | test | scripts/ai-skills/verify-catching.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-3 | test | scripts/ai-skills/verify-catching.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-4 | test | scripts/ai-skills/verify-catching.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-5 | test | scripts/ai-skills/verify-record.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-6 | test | scripts/ai-skills/verify-record.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-7 | test | scripts/ai-skills/verify-record.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-8 | test | scripts/ai-skills/config-risk-paths-key.test.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | catches |
| AC-9 | log | docs/parameterization.md | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | riskPaths row names src/hooks/ and [] off; review-runtime and plan-chain-scripts items found; 4 mirrors each cmp equal; crossref-lint exit 0 |
| AC-10 | log | .ai-skills/skills/prism-verify/shared.md | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | T5 greps pass, old sentence gone, frontmatter names evidence.md; build.ts --check exit 0; skill-loaded-lines 9 pass 0 fail |
| AC-11 | log | .prism/rules/core-principles.md | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | removed sentences: 0 matches at head, 22 on base; dependency and destructive-git lines kept; no One exception line; build.ts --check exit 0 |
| AC-12 | measurement | scripts/ai-skills/rule-budget.ts | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | measureAlwaysOnRules total 4948 at head, below 4991 |
| AC-13 | log | CHANGELOG.md | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | Unreleased names catching.mjs, evidence.md, Evidence (, PR body, preserves behavior, riskPaths; no docs/, .prism/ or ../ links |
| AC-14 | log | scripts/ai-skills/hooks/patterns/ratchet.mjs | 85a912dfca7b8d96d32022d836bd67b4eb0b96c3 | pass | no package.json or lockfile in diff vs merge base; prism:patterns exit 0, 1 pattern matches its baseline |
