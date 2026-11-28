---
load: always
---

# Cross-Agent Handoff Accountability

When you apply a fix or act on a diagnosis from another agent, you own its correctness, not only its application. Verify the upstream work before proceeding.

**Why:** a handoff carries the upstream agent's confidence but not its verification, and a confidently applied wrong fix ships looking deliberate.

**How to apply:** confirm the fix addresses the root cause rather than just changing something, and flag it before applying when the math or the symptoms don't match. If a diagnosis prescribes pixel values, check that they produce the intended layout. This holds for every handoff, not just suspicious ones.
