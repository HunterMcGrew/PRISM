# Rule Generation

The agent-facing reference for Atlas's per-team rule generators. Lives at `scripts/ai-skills/lib/rule-generators/` with the orchestrator at `scripts/ai-skills/lib/onboarding-run.ts`. Invoked from Atlas's interactive onboarding flow after stack detection, the user prompts, and the config write — the generators read `OnboardingConfig` (which carries the `DetectedStack` from PR-2.2) and emit one or more files into `.prism/rules/`. The last generator, `review-stack`, instead emits the review stack checks into `.prism/review/stack/`.

Every generated rule opens with an applicability declaration — see § Applicability declaration below. The stack checks `review-stack` writes are the exception: each opens with a `# Stack checks: <pass>` title and one sentence saying onboarding wrote it and the team owns it.

## Public surface

`RULE_GENERATORS` in `onboarding-run.ts` is the ordered list of generators, each a `{ name, run }` pair. Onboarding runs it through `prism onboard generate-rules --answers <file>` (`scripts/ai-skills/onboard.ts`), in both install contexts. The subcommand loops over `RULE_GENERATORS` and runs each generator in its own try/catch. A generator that throws is reported as one entry with `path: null`, `written: false`, and an `error: <message>` reason, the rest still write, and the command exits 1. The subcommand takes the stack from the answers file and never re-detects, so a stack the person corrected reaches the generators. Reading the answers rejects a language name outside `DetectedLanguage["name"]`, because `code-standards` has no template for it and would throw.

Every generator is exported as `generate` from its `rule-generators/<name>.ts` file, so tests can target one in isolation, and returns `Array<{ path: string; written: boolean; reason: string }>`. The subcommand prints each entry with the generator name attached, so the closing summary can attribute every file to the generator that produced it.

`runRuleGenerators(config, repoRoot, options?)` in the same file runs the list in order and returns the entries split into `written` and `skipped`. One generator that throws stops it, so onboarding doesn't call it, and only tests do. A consumer can't import either export, because `scripts/ai-skills/lib/` reaches a consumer only bundled into `dist/cli.js`, which leaves the subcommand as the consumer's way in.

## Generator matrix

The generators run in this fixed order. Each row describes the gate that decides whether the generator emits a file at all, and what gets emitted when the gate fires.

| Generator | Gate | Emitted files |
| --- | --- | --- |
| `code-standards` | One file per detected language other than the `unknown` sentinel | `.prism/rules/code-standards-<lang>.md` for typescript, javascript, php, python, go, rust, ruby, elixir, java |
| `security` | Always emits the file with the universal section; per-stack sections gate on detected languages and frameworks | `.prism/rules/security.md` — universal + (typescript/javascript) + (php, with WordPress sub-section when wordpress is detected) + (django) + (go) + (rust) + (rails) |
| `framework-guidelines` | One file per detected framework that has a template | `.prism/rules/react-guidelines.md`, `next-guidelines.md`, `vue-guidelines.md`, `wordpress-guidelines.md`, `django-guidelines.md`, `rails-guidelines.md` |
| `review-stack` | Per file. `architecture.md` needs at least one `.prism/rules/code-standards-*.md` or `*-guidelines.md` file on disk. `security.md` needs `.prism/rules/security.md`. `correctness.md` needs a detected language other than `unknown` and a non-empty `commands.typecheck` or `commands.test` in `.ai-skills/config.json` | `.prism/review/stack/architecture.md`, `security.md`, `correctness.md` |

Frameworks Atlas's stack detection can surface but that the framework-guidelines generator does not have a template for (Phoenix, Express, Fastify, NestJS, Spring, Actix-web, Axum, Rocket, Warp, Sinatra, Laravel, Symfony, Flask, FastAPI) are silently skipped. Adding a template extends the supported set without changing the generator contract.

`review-stack` reads the rule files the three generators before it wrote, from disk, so it has to stay last in `RULE_GENERATORS`. Each bullet it writes points a review pass at an existing rule file instead of restating the rule, so the rule stays the one home for the convention. It names a rule file found on disk whether or not this run wrote it, which keeps a hand-added `code-standards-*.md` in the architecture check. `.prism/review/stack/` is team-owned and `prism update` never writes there, so the same skip-if-exists posture applies. It reads `.ai-skills/config.json` as it stands when the generators run, so onboarding runs `prism onboard write-config` before `prism onboard generate-rules`, and the commands the person confirmed are on disk when `review-stack` looks. `prism init` writes `commands` from the repo's `package.json` scripts (`scripts/ai-skills/lib/propose-commands.ts`), and the onboarding skill asks the person to confirm or correct each slot before that write. `writeOnboardingConfig` keeps the block on disk when its input carries none. A repo whose config sets neither `commands.typecheck` nor `commands.test` gets no correctness check. Once one is set, the next onboarding run that reaches the generators writes the file with no `--force`, because the skip applies only to a file that already exists.

## Skip-if-exists posture

Every generator checks for the target file before writing. When the file already exists, the generator returns `{ written: false, reason: 'exists — preserve team hand-edits; pass --force to regenerate' }` without touching disk. The reason string is stable — tests assert against it and the closing summary surfaces it verbatim.

**Why:** A team's first onboarding session emits the default rule content. From that moment on, the rule file is the team's surface — they hand-edit, they add team-specific anti-patterns, they prune sections that don't fit. A second onboarding run (reconfigure mode, stack change, dogfood re-test) must not silently overwrite that work. Skip-if-exists makes the safe default explicit; `--force` is the documented escape hatch for the rare case where the user genuinely wants the generator's content back.

The `force: true` option, which `prism onboard generate-rules --force` passes, propagates to every generator uniformly — there is no per-generator force override today, because the reconfigure flow (the only documented caller for force) wants all-or-nothing semantics.

## Applicability declaration

Every generated rule opens with an applicability declaration. The shape is:

```markdown
# <Subject> <Rule Type>

These rules apply when <writing or reviewing what> in this repository.

<body>
```

Skills do not reference generated rule files by name. The agent loads every `.prism/rules/*.md` as Tier 2 context per `.prism/SPEC.md` and the applicability declaration tells the agent when each rule scopes in. This is the same convention the universal rules (`code-standards.md`, `accessibility.md`, `code-comments.md`) already follow.

The security generator's per-stack sections each open with their own sub-applicability declaration so an agent reading the composed file scopes correctly even when multiple language sections coexist.

## Adding a new generator

When a new rule class needs generator support:

1. Create `scripts/ai-skills/lib/rule-generators/<name>.ts`. Export a `generate` function matching the `RuleGenerator` type from `./types`.
2. Implement the gate — what makes this generator emit a file? Language match, framework match, always-emit, or some combination. The gate logic lives in the generator, not in the orchestrator.
3. Inline the templates. Template content is hand-authored markdown opened by an applicability declaration. Per-language or per-framework variation lives in a `Record<key, Template>` keyed by `DetectedLanguage["name"]` or `DetectedFramework["name"]`.
4. Implement the skip-if-exists check at the same shape as the existing generators — read the target path's existence, return `{ written: false, reason: REASONS.exists }` when found unless `options.force` is set.
5. Register the generator in `RULE_GENERATORS` in `onboarding-run.ts` with a stable name, and widen the name union in that file and in `RuleGenerationEntry`. Append it after the existing entries unless it must come earlier, because `review-stack` has to stay last to read the others' output. The name appears in the closing summary so users can trace files back to generators.
6. Add tests in `scripts/ai-skills/rule-generators.test.ts` covering the four contract guarantees: happy path with applicability declaration check, skip-if-exists with byte-identical preservation, multi-input composition, and force-flag override.
7. Document the new generator in the matrix above.

The inline-template pattern keeps each generator self-contained — no separate template files to maintain, no template-loading layer to debug.
