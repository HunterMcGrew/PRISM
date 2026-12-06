# Onboarding

The architect-level record of how Atlas onboards a consuming team into PRISM. This doc captures the lasting decisions from the Phase 2 epic so future contributors don't have to reconstruct them from the plan file.

See [ADR-0040](../spec/adrs/_toolkit/0040-atlas-as-onboarding-persona.md) for the persona-level decision and [`prism-onboard/shared.md`](../../.ai-skills/skills/prism-onboard/shared.md) for the workflow.

## Atlas is a dedicated persona

Atlas is its own skill, not a Winston sub-mode. Winston is reactive (he evaluates an approach the user brings him); onboarding is proactive (Atlas drives the conversation and asks the user questions). The cadence and invocation surface are fundamentally different.

Atlas joins Zoe as the second cadence-driven persona per ADR-0037 — distinct from each other in cadence and surface (Atlas writes durable config; Zoe writes audit reports), but sharing the proactive shape that ticket-flow personas don't have.

## Security guidance is Atlas-generated per stack

Stack-specific security concerns (Django CSRF middleware, WordPress nonce verification, Rust `unsafe` discipline) don't compose into a single universal rule without becoming either too generic to act on or too long to load on every chat. PRISM ships no universal `security.md` — Atlas generates `.prism/rules/security.md` per detected stack during onboarding, with the applicability declaration each generated rule carries per ADR-0029. Multi-language repos get composite sections from a single generator run.

See [`rule-generation.md`](./rule-generation.md) for the generator matrix.

## Stub-anchor pattern uses HTML comments

Canonical persona sources need to stay readable as markdown. A templating language (Mustache, Handlebars, etc.) would introduce another syntax for contributors to learn and another build-time dependency. PRISM uses `<!-- atlas:<name> -->` open / `<!-- atlas:end -->` close markers — invisible in markdown previews, parseable with simple string operations, and namespaced so they can't accidentally match unrelated content.

See [`anchor-substitution.md`](./anchor-substitution.md) for the schema and idempotency contract.

## Skip-if-exists is Atlas's update posture

Teams hand-edit generated rules to encode patterns Atlas can't infer. Overwriting silently destroys that work. Every Atlas generator follows skip-if-exists: when a target file already exists, the generator returns `{ written: false, reason: 'exists — preserve team hand-edits; pass --force to regenerate' }`. The `--force` flag is the explicit escape hatch when the team wants the refresh — opt-in, not opt-out.

## Unknown-stack sentinel for empty repos

An empty repo is a valid input — someone might run Atlas before adding any code. `detectStack` returns `{ languages: [{ name: 'unknown', confidence: 'high', evidence: [] }], frameworks: [] }` for empty or unrecognized repos rather than throwing. Atlas's flow checks for the unknown sentinel and asks the user "I didn't find any package files — what stack will this repo use?" The flow continues normally with user-supplied stack.

## PRISM-first dogfood

Atlas's first dogfood target was PRISM itself, not a consumer team. The dogfood pattern is already load-bearing across many of PRISM's design decisions (the install runs against itself, the rules apply to PRISM's own development, the personas are tested in PRISM's own ticket flow) — PRISM-first Atlas dogfood is the natural extension. Real-consumer dogfood remains valuable as a follow-up validation after the PRISM-first dogfood lands clean.

The smoke-test harness at `scripts/ai-skills/atlas-dogfood.test.ts` carries the regression catch for both PRISM-self and future consumer-team onboardings.

## Workflow order

Atlas runs each step in fixed order so reconfigure and resume behave predictably. Detection, the config write, rule generation, and resume state go through the `prism` CLI (`prism detect` and `prism onboard`), so a toolkit checkout and an npm consumer run the same commands for them, and only the invocation prefix differs. Config validation, output regeneration, and seed-and-sync name a different command in each install context, per the install-context table in the skill:

1. Read existing config (`.ai-skills/config.json`) if present, and `prism onboard state` — drives resume and reconfigure vs. first-install mode selection.
2. Detect stack (`prism detect`) before any user prompts. Its JSON also carries the `commands` that `prism init` would propose from `package.json` scripts, and the `gitHooks` entries `init` would write from the formatter and linter the repo declares.
3. Ask the user the questions detection can't answer (project name, ticket prefix, GitHub org/repo, ticket-system workspace, product domain), and have them confirm or correct each `commands` slot and each `gitHooks` entry.
4. Confirm the assembled config and each rule's `load:` value with the user. Nothing is written before an explicit yes.
5. Write config (`prism onboard write-config --answers <file>`, which calls `writeOnboardingConfig`), then hand-merge `retroEvidence`, which the answers file doesn't carry. `hooks` and `gitHooks` travel in the answers file, and the write lays the answers' keys over the config on disk, then fills a key neither holds from the same defaults `init` writes, so a key the answers leave out keeps its value on disk, so a declined hook is written as `{ "command": "" }` rather than left out. The write comes first because `review-stack` reads `commands` from the config on disk.
6. Run rule generators (`prism onboard generate-rules --answers <file>`) in declaration order (`code-standards` → `security` → `framework-guidelines` → `review-stack`). The last one writes the review stack checks into `.prism/review/stack/`.
7. Anchor content renders at output regeneration time, not as a step Atlas runs — see ADR-0075. Atlas performs no anchor-substitution step of its own.
8. After regeneration, draft architect docs for the detected source trees on a yes, one per tree, and add each route to the live `manifest.json` only once its doc holds content. A declined or empty doc writes neither file, and `prism doctor` warns on a route to a doc with no content.
9. Emit closing summary listing every file's `written` / `skipped` status.

Step completion is tracked in `.ai-skills/registry/onboarding-state.json` for resume-from-interruption, written by `prism onboard state mark <step>` after each answer.

## Forward-looking: configurable checkpoint density

The Atlas STOP marker landed in wave 2 PR 5 (post-detection survey, before question flow). It's currently fixed — every first-install invocation hits the STOP unless `dogfood-self` mode applies. A future evolution: surface checkpoint density as a config field — `atlas.checkpoints: minimal | standard | aggressive`.

- **minimal:** no STOPs; mirrors today's `dogfood-self` behavior at the user's discretion.
- **standard (default):** today's behavior — STOP after detection.
- **aggressive:** add STOPs after the config write and after rule generation, so the user can sanity-check each intermediate artifact before the next one lands. Anchor content is not a checkpoint candidate — it renders during output regeneration, not as a step Atlas runs (ADR-0075).

This is documentation only — no code change. The shape lets future contributors propose the feature without re-deriving the rationale.
