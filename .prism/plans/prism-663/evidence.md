<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: 87278f3fa8761c985747cfa13a91d53f114de7cf

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/plan-stop-paths.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-2 | test | scripts/ai-skills/verify-catching.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-3 | test | scripts/ai-skills/verify-catching.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-4 | test | scripts/ai-skills/verify-catching.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-5 | test | scripts/ai-skills/verify-record.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-6 | test | scripts/ai-skills/verify-record.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-7 | test | scripts/ai-skills/verify-record.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-8 | test | scripts/ai-skills/config-risk-paths-key.test.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | catches |
| AC-9 | log | docs/parameterization.md | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | riskPaths row names src/hooks/; testFileCommand row names risk; review-runtime and plan-chain-scripts items found; 4 mirrors each cmp equal; crossref-lint exit 0 |
| AC-10 | log | .ai-skills/skills/prism-verify/shared.md | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | T5 greps pass, old sentence gone, frontmatter names evidence.md; build.ts --check exit 0; skill-loaded-lines 9 pass 0 fail |
| AC-11 | log | .prism/rules/core-principles.md | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | removed sentences: 0 matches at head, 18 on base; dependency and destructive-git lines kept at base counts; build.ts --check exit 0 |
| AC-12 | measurement | scripts/ai-skills/rule-budget.ts | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | measureAlwaysOnRules total 4948 at head, below 4991 |
| AC-13 | log | CHANGELOG.md | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | Unreleased names catching.mjs, evidence.md, Evidence (, PR body, preserves behavior, riskPaths; all 7 links absolute blob/main URLs |
| AC-14 | log | scripts/ai-skills/hooks/patterns/ratchet.mjs | 87278f3fa8761c985747cfa13a91d53f114de7cf | pass | no package.json or lockfile in diff vs merge base; prism:patterns exit 0, 1 pattern matches its baseline |
