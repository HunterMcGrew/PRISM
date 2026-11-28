---
load: always
---

# Plan Before Building

For a non-trivial task, meaning 3 or more steps or a real architectural decision, plan first and write the spec before any code, including how you will verify it.

**Why:** an unclear requirement is cheapest to resolve before code exists, and re-planning a broken approach costs a paragraph where pushing through it costs the branch.

**How to apply:** the spec names file paths, exact changes, and verification, and lives in the branch plan. When the approach breaks mid-build, stop and re-plan rather than bolting fallbacks onto a shape that fights you.
