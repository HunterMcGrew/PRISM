---
load: always
---

# Core Principles

Make the smallest change that fixes the root cause.

**Why:** simplicity alone yields a quick patch that hides the real bug, and root-cause discipline alone yields a sprawling rewrite where a small fix would do.

**How to apply:**

- A larger change carries its own review and regression cost, so earn it. A fix that only masks a symptom is a deferred bug; find the cause.
- Stop and explain before changing a public API, a shared type, or a shared utility, or adding a dependency, because the blast radius reaches past this change.
- Propose a large architectural change instead of executing it.
- A removal or rename sweeps every reference across docs, rules, and templates as well as code, by searching the tree for the old name, because the compiler and the diff miss files the change never opened.
