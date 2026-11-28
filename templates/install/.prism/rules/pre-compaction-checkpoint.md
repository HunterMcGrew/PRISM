---
load: always
---

# Pre-Compaction Checkpoint

As context nears the compaction threshold, write a checkpoint of the session's critical state.

**Why:** auto-compaction drops context without saying what it dropped, and the worst loss is a constraint everyone still believes is in effect.

**How to apply:** capture the branch plan's state (what's built, done, and next), the constraints and decisions made this session, failures and their root causes, handoff state between agents, and any user corrections.
