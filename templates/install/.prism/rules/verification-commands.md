---
load: paths
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
  - "**/*.php"
  - "**/*.py"
  - "**/*.go"
---

# Verification Commands

> **Note for new teams:** this file is a stub. Winston generates the team's actual `verification-commands.md` during onboarding (Phase 3) by scanning your codebase for the build, test, lint, and format tooling you actually use. Until then, the entries below are placeholders — replace them with your team's commands.

Canonical commands for building, testing, formatting, and linting. All agents that verify code reference this file — do not embed commands in individual skill files.

---

## Type-check

```bash
# Replace with your team's type-check command
# Example (TypeScript): pnpm run check-types
# Example (no type system): skip this section
```

---

## Tests

```bash
# Replace with your team's test commands
# Example (Jest): pnpm run test
# Example (Vitest): pnpm run test
# Example (PHPUnit/Pest): composer test
# Example (Go): go test ./...
# Example (pytest): pytest
```

---

## Formatting

```bash
# Replace with your team's formatter
# Example (Prettier): npx prettier --write <files>
# Example (Black): black <files>
# Example (gofmt): gofmt -w <files>
```

---

## Linting

```bash
# Replace with your team's linter
# Example (ESLint): npx eslint --fix <files>
# Example (Ruff): ruff check --fix <files>
# Example (golangci-lint): golangci-lint run --fix
```

---

## Full build

```bash
# Replace with your team's build command
# Example: pnpm run build
# Example: cargo build
# Example: make
```

---

## Verification order

When verifying a complete change set:

1. **Format** — auto-fixes, so run first
2. **Lint** — may catch issues format doesn't
3. **Type-check** — catches type errors after formatting is stable
4. **Test** — catches behavioral regressions
5. **Build** — catches anything the above missed

Steps 1–2 run in sequence. Steps 3–4 can run in parallel. Step 5 runs last.

The verify stage (`prism-verify`) runs every check `.ai-skills/config.json#commands` configures, the build included when it is set, once per head after the build stage. CI, where the team runs it, is the enforcement layer on the PR.

---

## Git gates (`.ai-skills/config.json#hooks`)

Two opt-in gates ride the hook runtime. `hooks.commitCleanupPass` holds the first `git commit` on each HEAD until `.prism/references/cleanup-pass.md` has been read; `hooks.pushVerification` runs `{{commands.lint}}` and `{{commands.format}}` before every `git push` and denies on a non-zero exit. `format` is the check-mode command for exactly this reason — the gate must never rewrite files. Both are off until set. `PRISM_HOOK_DISABLE=1` turns off every agent hook for a session except the secrets gate and the approval guard, which ignore it. The git pre-commit and pre-push hooks are not agent hooks, and they read neither switch.

---

## Operational gotchas

When Winston populates this file during onboarding, he records the team's environmental gotchas inline (e.g. plugin resolution paths, monorepo flag placement, cache locations). Until then, see `.prism/references/operational-gotchas.md` if it exists.

---

## Retro evidence sources (`.ai-skills/config.json#retroEvidence`)

A sibling block to the commands above — Iris's retro charter (the retro skill) reads it to know which execution-record sources exist for this team, so the retro's charter-coverage table degrades honestly instead of assuming GitHub + CI everywhere.

| Key | Meaning |
| --- | --- |
| `ci.present` / `ci.system` | Whether this team runs CI and which system. Absent or `false` renders charter item 6 (test-passing / CI record) as `not configured for this team`. |
| `prPlatform` | Platform hosting PRs/reviews (`github`, `gitlab`, `bitbucket`, ...). Drives how the retro skill fetches PR review threads. |
| `testCommand` | The team's test command, referenced when reading CI conclusions. |
| `dodGates` | The gates that define "done" for this team (types, lint, tests, build, coverage, ...). |

Atlas populates this block during onboarding (the retro-evidence question set) and proposes defaults from stack detection. Until onboarded, Iris treats every execution-record source as not configured and leans on plan evidence plus git (which is always available).
