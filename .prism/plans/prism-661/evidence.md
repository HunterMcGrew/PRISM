<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->
head: 3c451d56e9cee63e8e20ae27693a220b5543fa22

| criterion | kind | artifact | head | result | note |
| --- | --- | --- | --- | --- | --- |
| AC-1 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-2 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-3 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-4 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-5 | test | scripts/ai-skills/verify-catching.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-6 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-7 | test | scripts/ai-skills/verify-record.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-8 | test | scripts/ai-skills/update.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-9 | test | scripts/ai-skills/verify-evidence.test.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | catches |
| AC-10 | log | .ai-skills/skills/prism-verify/shared.md | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | grep finds verify/catching.mjs, records, catching, evidence.md in commit line and DoD, marker re-run line; old only-plan.md line absent; skill-loaded-lines 9/9 pass |
| AC-11 | log | .prism/architect/_toolkit/review-runtime.md | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | tree-only phrase count 0 at head, 2 at base; heading verify/evidence.mjs present; no restated column list; all four mirrors byte-identical |
| AC-12 | log | .ai-skills/config.json | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | numstat vs merge base prints 1 0 .ai-skills/config.json; testFileCommand parses to node --import tsx --test |
| AC-13 | log | docs/what-prism-writes.md | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | every named item found there; parameterization.md testFileCommand line names weak and blocked; crossref-lint exits 0 |
| AC-14 | log | .ai-skills/skills/prism-onboard/shared.md | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | testFileCommand in the Commands question (with the unmet warning) and in the Write step beside retroEvidence |
| AC-15 | measurement | scripts/ai-skills/lib/skill-loaded-lines.ts | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | prism-plan loads 118 at head and base; shared.md 60 and plan.md 57 lines, equal to base; plan-small markers only in comment; plan-templates 26/26 pass |
| AC-16 | log | package.json | 3c451d56e9cee63e8e20ae27693a220b5543fa22 | pass | diff vs merge base names no package.json, lockfile, or .prism/rules file; prism:patterns exits 0, 1 pattern at baseline |
