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

The commands that build, test, format, and lint this repo live in `.ai-skills/config.json#commands`, one per slot. Every agent that verifies code reads them from there, so a command changes in one place and no skill file embeds its own copy.

`prism init` proposes the slots from the repo's `package.json` scripts and prints each one it writes, and Atlas asks the team to confirm or correct each slot during onboarding. A repo with no `package.json`, or no matching script, gets no proposal for that slot. The `patterns` slot is the exception: the config fill that `prism init`, onboarding, `prism adopt`, and `prism update` run writes it whenever the key is absent. Set or correct a slot by editing `commands` in `.ai-skills/config.json`. `prism doctor` warns while no slot other than `patterns` is set, because the filled `patterns` slot checks nothing until the team writes a registry, so the verify stage would still check nothing. This file describes the slots. `prism update` replaces it, so keep the team's commands in the config rather than here.

---

## Slots

| Slot | Runs | `prism init` proposes it from |
| --- | --- | --- |
| `typecheck` | The type checker. Exit 0 means types pass. | a `typecheck`, `type-check`, or `check-types` script |
| `test` | The full test suite. | a `test` script, unless it is npm's default placeholder |
| `lint` | The linter, without fixing anything. | a `lint` script that passes no fix or write flag |
| `format` | The formatter in check mode, which reports and changes nothing. | a `format:check`, `format-check`, or `prettier:check` script that passes no fix or write flag |
| `build` | The full build. | a `build` script |
| `patterns` | The pattern ratchet's full scan, which checks each entry in the team's pattern registry against its recorded baseline and passes when the repo has no registry. | nothing: the config fill writes `node .claude/hooks/patterns/ratchet.mjs` when the key is absent, and `""` keeps it off |

Each value is the full shell command, run from the repo root. A team may add its own slots, such as `e2e`. The package manager comes from the lockfile: `pnpm-lock.yaml` gives `pnpm run <script>`, `yarn.lock` gives `yarn run`, `bun.lockb` or `bun.lock` gives `bun run`, and anything else gives `npm run`.

`format` and `lint` run before every push when the push gate is on, so each must leave files as they are. A formatter or linter that rewrites files would change the tree the push is about to send.

---

## Examples by stack

| Stack | `typecheck` | `test` | `lint` | `format` | `build` |
| --- | --- | --- | --- | --- | --- |
| TypeScript (pnpm) | `pnpm run check-types` | `pnpm run test` | `pnpm run lint` | `pnpm run format:check` | `pnpm run build` |
| PHP | — | `composer test` | `vendor/bin/phpcs` | `vendor/bin/php-cs-fixer fix --dry-run` | — |
| Python | `mypy .` | `pytest` | `ruff check .` | `black --check .` | — |
| Go | `go vet ./...` | `go test ./...` | `golangci-lint run` | `test -z "$(gofmt -l .)"` | `go build ./...` |
| Rust | `cargo check` | `cargo test` | `cargo clippy` | `cargo fmt --check` | `cargo build` |

Leave a slot empty, or out, when the team has no such step. `prism init` proposes only from `package.json`, so every other stack sets its slots by hand.

---

## Verification order

When verifying a complete change set:

1. **Format** — a check that changes nothing, so its result holds for the steps after it
2. **Lint** — may catch issues format doesn't
3. **Type-check** — catches type errors
4. **Test** — catches behavioral regressions
5. **Build** — catches anything the above missed

Steps 1–2 run in sequence. Steps 3–4 can run in parallel. Step 5 runs last.

The verify stage (`prism-verify`) runs every check `.ai-skills/config.json#commands` configures, the build included when it is set, once per head after the build stage. CI, where the team runs it, is the enforcement layer on the PR.

---

## Git gates (`.ai-skills/config.json#hooks`)

Two gates ride the hook runtime. `hooks.commitCleanupPass` holds the first `git commit` on each HEAD until `.prism/references/cleanup-pass.md` has been read; `hooks.pushVerification` runs `commands.lint` and `commands.format` before every `git push` and denies on a non-zero exit. `format` is the check-mode command for exactly this reason — the gate must never rewrite files. `prism init` writes both as `true`, and onboarding, `prism adopt`, and `prism update` add either one that is absent, so both are on in a new install and in an existing one after its next update. Set one to `false` to turn that gate off. No PRISM command overwrites a key that is present, and a deleted key comes back at the next update. The runtime itself reads an absent key as off. `PRISM_HOOK_DISABLE=1` turns off every agent hook for a session except the secrets gate and the approval guard, which ignore it. The git pre-commit and pre-push hooks are not agent hooks, and they read neither switch.

---

## Operational gotchas

Environmental gotchas that bite a verification run, such as plugin resolution paths, monorepo flag placement, and cache locations, go in `.prism/references/operational-gotchas.md` when the repo has one.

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
