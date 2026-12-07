# Onboarding Architecture (Atlas)

Architect context for how Atlas (`prism-onboard`) decides what flow to run when a consumer invokes onboarding. The piece everything else depends on is the **mode taxonomy** — the small set of states a repo can be in, the file fingerprints that distinguish them, and the rule that routes each fingerprint to the right flow. Future work that touches detection, adds a cold-bootstrap path, or changes config seeding needs to start here, because getting the routing wrong silently runs the wrong flow (re-prompting a team that already answered, or skipping setup a fresh repo still needs).

Canonical source for the behavior is `.ai-skills/skills/prism-onboard/shared.md` (mirrored to `.claude/`, `.codex/`, `.cursor/` by `pnpm prism:build`). This doc records the *why* behind that prose so it survives edits to it.

## The mode taxonomy

Atlas runs in one of these modes. Mode selection happens once at session start, after the config and state files and the asset signals have been read. Mode determines both the opening message and the flow shape.

| Mode | `config.json` | `onboarding-state.json` | What runs |
| --- | --- | --- | --- |
| **first-install** | absent | absent | Full guided flow, end to end. |
| **init-bootstrapped** | present | absent | First-install step set, with `init`-collected fields pre-seeded and skipped. |
| **reconfigure** | present | present | Surface prior values; change only the fields the user names. |
| **dogfood-self** | (flag) | — | Same flow as first-install; no interactive STOP. Exists so the smoke-test harness can run end to end. |
| **first-contact** | absent | absent + established-asset signals, no `.sync-manifest.json` | Superset of first-install: adds an asset-path survey, a discovery sweep, and a seed-and-sync handoff. |

## Install context

Install context is a second axis, not a sixth mode. The discriminator is whether `<repo-root>/scripts/ai-skills/` exists — present means toolkit context (a PRISM clone or vendored checkout), absent means consumer context (PRISM installed from npm, reachable only through the `prism` CLI). It multiplies against every mode in the taxonomy above rather than joining it: a `first-install` run in consumer context asks the same questions and writes the same config as one in toolkit context. Detection, the config write, rule generation, and resume state run the same `prism detect` and `prism onboard` subcommands in both, so only the invocation prefix differs there (`npx @huntermcgrew/prism` in a consumer, the checkout's `scripts/ai-skills/cli.ts` with `--consumer .` in the toolkit). Config validation, output regeneration, and seed-and-sync still name different commands per context. The ordered mode walk below is unaffected — install context decides *how* a step runs, never *which* mode Atlas is in.

Two alternatives were considered and rejected: a root `package.json` carrying a `prism:build` script (a consumer's own `package.json` is a false positive, and confirming the script needs a second read), and the sync manifest's `prismVersion` field (a vendored toolkit checkout has one too). The `scripts/ai-skills/` probe is one read and is the literal cause of every failure the npm-consumer bug report described. A vendored PRISM checkout inside a consumer repo classifies as consumer context, which is correct — `npx @huntermcgrew/prism <cmd>` works there, and consumer-context instructions are safe to run in a toolkit checkout while the reverse is not.

## Detection fingerprints — the routing walk

The mode walk is an **ordered** list, and the order is the contract. Each branch claims its case before the next can, so a higher branch shadows a lower one when both would match. The walk, in order:

1. **Resume check (precedes everything).** If `onboarding-state.json` exists *with incomplete steps*, Atlas resumes at the `next` step `prism onboard state` prints instead of selecting a mode fresh. The state file is the resume marker — a guided run always writes it via `prism onboard state mark <step>` after each answer, so a partially-completed session is recoverable. This check sits ahead of the mode walk on purpose: a half-finished guided run must not be re-classified as `reconfigure` just because a config now exists.
2. **init-bootstrapped** — config present **and** state file absent.
3. **reconfigure** — config present **and** state file present.
4. **first-contact** — established-asset signals present **and** no `.sync-manifest.json`.
5. **first-install** — none of the above (no config, no state, no established assets).

**Why the state file is the discriminator between init-bootstrapped and reconfigure.** Both have a `config.json` on disk. What separates them is who wrote it. A guided Atlas run always writes `onboarding-state.json`; the `prism init` cold-bootstrap CLI (`scripts/ai-skills/init.ts`) writes a skeletal `config.json` and *never* touches state. So config-present + state-absent is the unambiguous signature of an `init` bootstrap — no marker field is needed, because `init` is the only writer that produces config without state. This is also why init-bootstrapped is a distinct mode rather than a sub-path inside reconfigure: `reconfigure`'s contract is "surface current values, change only named fields," which gates *off* exactly the first-install-only work (asset survey, generators, anchor population) that a freshly-bootstrapped repo still needs.

## The init-bootstrapped seeding rule

When `prism init` has bootstrapped a config, Atlas runs the **first-install step set** — survey → remaining questions → config write → rule generation → output regeneration (anchor content renders as part of this step, per ADR-0075) — with a seed-and-skip overlay on the question order. The config write comes before rule generation because the `review-stack` generator reads `commands` from the config on disk:

- **Seed `init`-collected fields; skip the prompt when present and non-empty.** `init` writes `project`, `ticketPrefix`, `ticketSystem.kind` (plus `teamKey`/`workspace` when present), `github.owner`, `github.repo`, and `slackChannel` when provided. For each of these, treat the on-disk value as the answer and do not re-prompt. Surface the seeded values in the survey so the user can correct one before continuing — seeding is not silent.
- **Show `init`'s `commands` and `gitHooks` for confirmation; never skip them.** `init` also writes each `commands` slot the repo's `package.json` scripts fill, the `commands.patterns` slot the config fill adds to every config, and a `gitHooks` entry for each formatter and linter the repo declares. Atlas shows each slot and entry beside `prism detect`'s `commands` and `gitHooks` and asks the user to confirm or correct it, rather than treating the on-disk value as the answer, because each command runs in the verify stage, the push gate, or a git hook. Both travel in the answers file. A hook the user declines is written as `{ "command": "" }`, because an absent entry is refilled by the next `prism update`. `init` writes both `hooks` booleans as `true`, and the answers file carries them through unchanged like any other seeded field. Atlas doesn't ask about `commands.patterns`. When the answers leave it out, `prism onboard write-config` keeps the value on disk, a `""` or custom command included, and the fill writes the default only when neither side holds it.
- **Re-detect `techStack`; never seed it from config.** `init` writes `techStack` from `detectStack`, but Atlas always re-runs `prism detect` rather than carrying the stored value — consistent with first-install, and correct if the repo's stack changed between `init` and onboarding.
- **Collect only what `init` leaves empty.** `init` writes `productDomain: ""`, `existingStandards: []`, and no `documentation` block. Atlas still prompts for product domain, existing engineering standards, and documentation setup, then writes the config (`prism onboard write-config`) and runs the generators (`prism onboard generate-rules`). Anchor content renders from the written config at output regeneration — Atlas runs no separate anchor step.
- **Respect the ticket-system gate on the team key.** The Linear team-key prompt only fires for Linear users. A `github-issues` repo has an empty `linearTeam` and skips it entirely — the seeding overlay does not change this gate; it inherits first-install's behavior.
- **Pass seeded fields through unchanged on write.** `prism onboard write-config` writes the assembled config (seeded + newly collected) through `writeOnboardingConfig`; a seeded field is never reset to a default, so the answers file carries the existing config's fields that step 2 of the skill's "Confirm, write, generate" names, because a write without them resets or drops them. Skip-if-exists still governs generated rule files.

init-bootstrapped does not force first-contact behavior and does not suppress it. If a repo was `init`-bootstrapped *and* carries established assets, both the seed-from-config overlay and the first-contact additions apply.

## Implementation note

Mode detection is instruction-driven prose in `shared.md`, not a `detectMode()` function — there is no code seam to unit-test. The one typed surface is `OnboardingState["mode"]` in `scripts/ai-skills/lib/onboarding-types.ts`, which enumerates the mode values so `initialState(mode)` accepts each one; adding a mode means widening that union. Anything reading mode off `OnboardingState` is type-checked by `pnpm prism:check-types`.

---

_Atlas detecting an `init`-written config — rather than requiring an explicit bootstrap marker — was a deliberate design choice, weighed against alternatives before settling on the config-present/state-absent file signature described above._
