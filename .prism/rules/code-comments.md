---
load: paths
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
  - "**/*.mjs"
  - "**/*.cjs"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.php"
  - "**/*.py"
  - "**/*.rb"
  - "**/*.go"
  - "**/*.rs"
  - "**/*.java"
  - "**/*.kt"
  - "**/*.cs"
  - "**/*.swift"
  - "**/*.sh"
---

# Code Comments

## JSDoc

Lead with a short summary line of purpose. Context, caveats, or design decisions go in a separate paragraph after a blank line.

```ts
/**
 * Extracts serializable props from inner block children.
 *
 * Required because Next.js strips non-serializable properties during
 * server-to-client handoff, including the `type` the type guard needs.
 */
```

Put JSDoc on every exported function or component that isn't self-evident from its name and signature, on an interface or type whose name doesn't convey its purpose or constraints, and at file level (above the imports) when the module has a non-obvious responsibility or side-effect imports. Not on constants or variables, where the name and type suffice.

---

## Inline Comments

### Prefer self-documenting code

Before writing a comment, ask whether a rename, extraction, or reorganization would remove the need for it. A comment explaining what a variable holds wants a better name (`data` → `activeEmployees`). A comment explaining a block wants an extracted, well-named function. A comment acting as a section header may mean the concerns belong apart.

**Apply the Delete Test as you write each comment.** Mentally delete it; if the code is equally clear, don't write it. Catching noise at write time is free, and the review backstop below should rarely fire.

### When to comment — the Reader Question Test

Comment only when a competent developer reading the code for the first time would have a question the code, types, and names cannot answer. Most code needs no inline comment.

```ts
// populateDynamicFormFields mutates the form object in place
const clonedForm = structuredClone(form);
```

`// Append the new scripts to the container` above `container.appendChild(script)` is noise. If a comment needs a paragraph to explain what code does, revisit the section above.

### How to write — "what" + "why", never "what" alone

Pair a brief "what" with the "why": the reasoning, constraint, or non-obvious consequence. A "what" alone is narration.

```ts
// Disable Splide's built-in pagination and arrows — Splide creates its own DOM
// elements on each re-initialization, duplicating the custom React elements below
const splideOptions = { ...optionsToUse, pagination: false, arrows: false };
```

The "why" is the invariant that makes the current code correct, not the migration that produced it. "Moved here from X" describes the commit; rewrite it as "X must happen here because Y" and let git history carry the story.

### Placement

Always on the line **above** the code it explains, never trailing on the same line, and never in the import section, because import sorting plugins may reorder or detach it. An import that needs explaining gets a file-level JSDoc or the JSDoc of the function that depends on it.

### No tags or prefixes

Write a plain sentence, with no `// Why:` or `// NOTE:` prefix. A comment that passed the Reader Question Test already has a clear purpose.

### Section markers

Use `// --- Label ---` (or `{/* --- Label --- */}` in JSX) to separate regions in files over about 150 lines. Needing many means the file should split.

---

## Not Allowed

| Pattern | Do instead |
|---|---|
| ALL CAPS comments | Rewrite in sentence case with a reason, or delete |
| `// TODO` / `// FIXME` | Create a follow-up ticket, because the tag becomes invisible debt |
| `// NOTE:` / `// HACK:` / `// XXX:` | Write a plain sentence explaining the constraint, or delete |
| `// START` / `// END` block markers | Extract a named function |
| Comments in the import section | Use a file-level JSDoc or the dependent function's JSDoc |
| Changelog voice (`// Moved here from X`, `// Added to fix Z`) | State the current invariant and let git history carry the migration |

---

## Scope

These rules apply to **new and modified code**. Comments on lines you aren't otherwise changing stay as they are, because cleaning them up is its own task.

---

## Review Rules

### The Delete Test

When reviewing a comment on new or modified code, mentally delete it. If the code is equally clear without it, request removal. This catches narration, redundancy, and verbosity at once.

### Always flag in review (new or modified code only)

- ALL CAPS comments
- Keyword tags (`TODO`, `FIXME`, `HACK`, `NOTE`, `XXX`)
- A "what" with no "why" ("X is disabled", "filter the list")
- Changelog-voice comments
- Multi-line comments that could be one line
- Comments restating what the types already say (optionality, nullability, parameter names)
- `// START` / `// END` region markers
