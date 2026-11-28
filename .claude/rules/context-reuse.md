---
load: always
---

# Context Reuse Within a Session

Read each file once, at the point it first matters, and refer back to that content for the rest of the session. Re-read only when the user says it changed or a tool you ran rewrote it.

**Why:** a re-read between two steps of one session learns nothing new and pushes the plan and architect docs closer to compaction.

## Architect-context routing is diff-blind

`prism-architect`'s startup routing keys on the working diff, so the architect doc for a path you are about to edit never loads through it. Before editing any path, match it against `.prism/architect/manifest.json` and read every doc its routes name, including for a target the task names outside the diff.

In Claude Code and Codex, a hook names each unread routed doc when you read a matching path, and a write gate denies a write, edit, or shell command on a routed path until those docs are read, except a shell command that provably reads only its operands (see [`hook-runtime.md` § Write gate](../architect/_toolkit/hook-runtime.md)). Cursor has no hook, so this rule is the fallback there.
