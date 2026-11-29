# Cross-Reference Checks

How canonical content cites other canonical files, so the citation resolves on every platform. Where canonical content and its platform copies live is [`install-layout.md`](./install-layout.md).

---

## Cross-reference convention

When canonical content cites another canonical file, use `.prism/<area>/<file>`. The citation resolves wherever an agent meets it, because every install keeps the canonical files at `.prism/`. Claude reads the citation in its auto-loaded `.claude/rules/<rule>.md` copy and Cursor in `.cursor/rules/<rule>.mdc`, and each resolves `.prism/<area>/<file>` against the canonical location. Codex's always-on instructions come only from `AGENTS.md`, so it meets an always-on rule's citation in the generated rule block there, and resolves it the same way.

Citing `.claude/rules/<file>.md` inside content that gets copied to all three platforms is incorrect — Codex and Cursor consumers don't have a `.claude/` dir.

The convention does not apply to:

- Skill bodies under `.claude/skills/<id>/SKILL.md` — these are platform-specific outputs and may legitimately reference platform-specific paths.
- Agent-written content (plans, lessons) — these aren't copied, so platform-specific path mentions in tickets about platform layout don't propagate anywhere.
