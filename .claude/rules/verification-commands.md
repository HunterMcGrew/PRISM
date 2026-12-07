---
load: paths
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.mjs"
---

# Verification Commands

Canonical commands for building, testing, formatting, and linting. Commands live in `.ai-skills/config.json#commands`, and skill prose names them by config key, such as `commands.test`. This file is the human-readable rendering of that data. Do not embed command strings in individual skill files; update config.json instead, so a command changes in one place.

---

## Command map (`.ai-skills/config.json#commands`)

| Slot | Config key | Command |
| --- | --- | --- |
| typecheck | `commands.typecheck` | `pnpm run prism:check-types` |
| test | `commands.test` | `pnpm run prism:test` |
| lint | `commands.lint` | `pnpm run prism:crossref-lint` |
| format | `commands.format` | _(none — PRISM has no standalone formatter step)_ |
| build | `commands.build` | `pnpm run prism:build` |
| patterns | `commands.patterns` | `pnpm run prism:patterns` |

**In a new install**, `prism init` proposes the other slots from the repo's `package.json` scripts and prints each one it writes, the config fill writes `commands.patterns` as `node .claude/hooks/patterns/ratchet.mjs` when the key is absent, Atlas asks the team to confirm or correct each slot during onboarding, and the team edits them in `.ai-skills/config.json`. Nothing rewrites this file from the config, so when a slot here changes, update the table by hand. The config-key column is the stable reference skill prose uses; the command column is what executes at runtime.

---

## Type-Check

```bash
pnpm run prism:check-types
```

Runs `tsc --noEmit` against `scripts/ai-skills/tsconfig.json`. Covers the build scripts only — the `.prism/` markdown surface has no TypeScript.

---

## Tests

```bash
pnpm run prism:test
```

Runs `tsx --test scripts/ai-skills/*.test.ts`. Covers build-pipeline unit tests (token substitution, seed-mirror, drift detection, manifest coverage).

Run a single test file directly when iterating:

```bash
node --test scripts/ai-skills/build.test.ts
```

---

## Lint

```bash
pnpm run prism:crossref-lint
```

Prose cross-reference linter — checks ADR refs, install surface links, and skill cross-references. Exit 0 means all references resolve.

---

## Format

No standalone formatter step for PRISM. The TypeScript build scripts follow the repo's editor config; Prettier is not installed as a project dependency. In a team's repo, `prism init` proposes `commands.format` only from a check-mode script such as `format:check`, because the push gate runs it and must never rewrite files.

---

## Build

```bash
pnpm run prism:build
```

Runs `build.ts` (syncs seed mirror, validates manifest) then the test suite. Use for final verification before PR. Equivalent to `pnpm run prism:check` minus the explicit type-check and crossref-lint (those run as part of `prism:check`).

For full validation (all gates in sequence):

```bash
pnpm run prism:check
```

---

## Verification Order

When verifying a complete change set:

1. **Type-check** — `commands.typecheck` (catches type errors first)
2. **Lint** — `commands.lint` (catches prose reference errors)
3. **Test** — `commands.test` (catches behavioral regressions)
4. **Build** — `commands.build` (catches anything the above missed)

Steps 1–3 can run in parallel (independent). Step 4 runs last.

The verify stage (`prism-verify`) runs every check `commands` configures, the build included, once per head after the build stage, and CI runs `pnpm prism:check` on every PR.

---

## Git gates (`.ai-skills/config.json#hooks`)

Two gates ride the hook runtime. `hooks.commitCleanupPass` holds the first `git commit` on each HEAD until `.prism/references/cleanup-pass.md` has been read; `hooks.pushVerification` runs `commands.lint` and `commands.format` before every `git push` and denies on a non-zero exit. `format` is the check-mode command for exactly this reason — the gate must never rewrite files. `prism init` writes both as `true`, and onboarding, `prism adopt`, and `prism update` add either one that is absent, so both are on in a new install and in an existing one after its next update. Set one to `false` to turn that gate off. No PRISM command overwrites a key that is present, and a deleted key comes back at the next update. The runtime itself reads an absent key as off. `PRISM_HOOK_DISABLE=1` turns off every agent hook for a session except the secrets gate and the approval guard, which ignore it. The git pre-commit and pre-push hooks are not agent hooks, and they read neither switch.

---

## Retro evidence sources (`.ai-skills/config.json#retroEvidence`)

A sibling block to `commands.*` — Iris's retro charter (the retro skill) reads it to know which execution-record sources exist for this team, so the retro's charter-coverage table degrades honestly instead of assuming GitHub + CI everywhere.

| Key | Meaning |
| --- | --- |
| `ci.present` / `ci.system` | Whether this team runs CI and which system. Absent or `false` renders charter item 6 as `not configured for this team`. |
| `prPlatform` | Platform hosting PRs/reviews (`github`, `gitlab`, `bitbucket`, ...). Drives how the retro skill fetches PR review threads for charter items 4/5. |
| `testCommand` | The team's test command, referenced when reading CI conclusions. |
| `dodGates` | The gates that define "done" for this team (types, lint, tests, build, coverage, ...) — informs which charter items the retro skill expects evidence for. |

Atlas populates this block during onboarding (the retro-evidence question set) and proposes defaults from stack detection (`.github/workflows/` → `ci.present: true, system: "github-actions"`; a GitHub remote → `prPlatform: "github"`; `commands.test` → `testCommand`). The `prism-onboard` skill carries the interactive flow.
