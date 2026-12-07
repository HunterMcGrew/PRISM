<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: be1c32c0da4a1686f5af57aafbb8fc2014e76db0

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | Step 8 row reads pass, all 19 checks |
| AC-2 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | Step 9 row reads pass, all 9 checks |
| AC-3 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | Step 10 row reads pass, all 15 checks |
| AC-4 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | Step 11 row reads pass, all 8 checks |
| AC-5 | none | scripts/ai-skills/__fixtures__/refactor-scout/run-record.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | Steps 7 and 9 to 11 read pass; 11 step rows, 11 pass |
| AC-6 | none | .prism/architect/_toolkit/refactor-workflow.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | T2 tokens each found; Ren rows hold burn-down in closing-messages, skills-ecosystem, personas; argument-hint names burn-down |
| AC-7 | none | scripts/ai-skills/skill-loaded-lines.test.ts | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | allowlist max 174 of 175; loaded-lines test passes in the suite; skill names pattern-ratchet.md 0 times |
| AC-8 | none | scripts/ai-skills/refactor-scout-fixture.test.ts | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | fixture test passes at head; fails-on-main half not rerun because origin/main already holds part 1 |
| AC-9 | none | docs/pattern-ratchet.md | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | docs/pattern-ratchet.md burn-down 5, Ren 7, Registry proposals 3, prism-intent 1; CHANGELOG.md added burn-down 1 |
| AC-10 | none | none | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | missing |  |
| AC-11 | none | .prism/patterns.json | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | part 2 sources: copy counter 0, added equals deleted over 18 files, 0 synonym words, 0 quoted copies, no load-bearing alternative |
| AC-12 | none | none | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | missing |  |
| AC-13 | none | scripts/ai-skills/rule-budget.ts | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | measureAlwaysOnRules total 4948 at head and 4948 at origin/main ea5d9103; changed rules load paths, paths, skill; numstat equal |
| AC-14 | none | package.json | be1c32c0da4a1686f5af57aafbb8fc2014e76db0 | pass | pnpm prism:check exits 0 at head: 4084 pass, 0 fail; ratchet count 39 matches baseline 39, below main 62 |
