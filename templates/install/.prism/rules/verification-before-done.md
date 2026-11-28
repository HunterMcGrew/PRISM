---
load: always
---

# Verification Before Done

A completion claim names its evidence: a passing test, a clean log, or a behavior diff. The bar is whether a staff engineer would approve it.

**Why:** a false "done" costs whoever discovers it, almost always later and more than catching it at the source.

**How to apply:** when claiming a task complete, name what the claim rests on; a claim with no evidence to name isn't ready. For a behavioral change, the behavior diff between `main` and the change is the proof to cite. If you're not sure it would pass review, it isn't done.
