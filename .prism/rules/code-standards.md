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

# Code Standards

Universal standards for all code in this repository. Language-specific rules live in the per-team files listed at the bottom.

## General

- Do not introduce formatting-only changes.
- Do not remove pre-existing comments in code you are not otherwise modifying.
- Propose large architectural changes instead of executing them.
- Stop and explain before changing public APIs, shared types, or shared utilities.
- Follow existing repository patterns, and read before writing.
- Do not introduce new dependencies without approval.
- Avoid premature abstraction: three similar lines beat one speculative helper.
- Two adapters serving the same port earn the abstraction; one does not. Until a second implementation forces the interface, inlining it reads clearer.

### Refactor scope

When the shape of code you're already modifying makes the right answer harder than it needs to be, refactor it, including a small local reshape such as initializing a variable to its default, extracting a helper, or collapsing redundant branches. That makes the fix compose; it is not a drive-by refactor. Code outside the local frame is not refactored, and drive-by cleanup goes in a follow-up ticket.

**Why:** terse "don't refactor unrelated code" wording primes minimum-diff fixation, bolting fallback after fallback onto an awkward shape. Defining the local frame keeps scope discipline without that.

- **In scope:** the lines you're modifying, the function containing them, helpers extracted from that code, and files already in the ticket's diff.
- **Out of scope:** unmodified code elsewhere in the same file, sibling files, and "while I'm here" cleanup.

`prism-implement` builds inside the same local frame.

### Removal and rename completeness

When removing or renaming a concept (a function, type, config key, rule section), search the whole tree for the old name. The compiler and the diff are not the sweep: the compiler sees only code it type-checks, and the diff only files you touched, while the missed reference sits in docs, templates, string literals, generated mirrors, or sibling configs.

**Why:** a dangling reference ships a claim that the concept still exists, and a diff-bounded review can't see the file that was never opened, so the author's tree-wide search is the only gate.

A changed *behavior* has the same reach with no token to grep. When a fix changes a documented predicate, such as a safety condition, a validation rule, or a state-transition guard, reconcile every prose description of it in the same pass, especially in always-on docs, whose readers could reintroduce by hand the bug the code just closed. `pnpm prism:build` keeps mirrors byte-identical but cannot see that a source's meaning drifted from its code.

## Whitespace

Use blank lines to separate logical units, and remove double blank lines and trailing whitespace.

- A blank line goes between functions, classes, types, and groups of related declarations.
- A blank line goes around a control structure, except as a block's first statement or between related guard clauses.
- A blank line goes before a `return`, unless it is the block's only statement.

## Naming

- Functions start with a verb: `checkPermission`, `filterItems`, `validateInput`.
- Regular functions don't use `is`- or `has`- prefixes, which read as booleans. TypeScript type guards (`x is SomeType`) are the exception.
- Each language keeps its own casing convention; don't normalize across the boundary.

## Handlers

- Event handlers use the `handle` prefix (`handleLinkChange`). `onChange` and `onSelect` are for prop names and API callbacks.
- A named handler holds all its logic, and callers pass it directly (`onChange={handleLinkChange}`). A handler that transforms its input widens its parameter type and transforms inside its body.

## File Organization

Order within a module: imports, constants, exported types, exported functions, private utilities.

## Tests

- Do not break existing tests, and do not delete tests to make changes pass.
- Add tests when changes introduce meaningful risk, and explain verification steps when behavior changes.
- Test descriptions state the contract under test in the present tense, per `writing-voice.md` § Anti-pattern: Session-context leakage.
- Visual regressions are caught at the visual layer (Storybook, screenshot diffing), not in unit tests.

## Comments

Follow `.prism/rules/code-comments.md`.

## Dedicated Standards

Atlas generates language- and framework-specific rules into `.prism/rules/` during onboarding, from the team's own code. Build and test commands live in `.ai-skills/config.json#commands`, which `verification-commands.md` describes.
