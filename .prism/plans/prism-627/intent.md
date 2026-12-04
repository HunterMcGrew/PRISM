---
title: Make adopt and eject documentation precise
ticket: PRISM-627
stage: intent
status: draft
size: small
---

## Problem

Consumer-facing text tells a team what `prism adopt` and `prism eject` change and what they leave alone, and several of those sentences don't match the code. A team that trusts them can be surprised twice: by adopt editing a file they were told it never touches, and by eject leaving PRISM content behind that they were told it removed. Hunter's ruling: "adopt and eject documentation should be precise".

Root cause: verified. The docs describe adopt's seed step (`seedConsumerContentRoot` in `scripts/ai-skills/adopt.ts`, which only writes absent paths) as if it were the whole command, but adopt then runs `runUpdate`, which merges and overwrites existing files. The eject docs list only part of what `scripts/ai-skills/eject.ts` leaves behind, and one sentence contradicts its `AGENTS.md` handling. Evidence, each checked against the code at `a82d85ec`:

- **Adopt edits existing files.** `docs/adopting-into-existing-repos.md` says adopt "never overwrites a file that's already there" and that both passes leave an existing file untouched. The sync step backs up and overwrites diverged PRISM-owned `.prism/` files, overwrites the platform mirrors (including `.cursor/rules/*.mdc`, which the same doc says adopt never creates), merges `.claude/settings.json` and `.codex/hooks.json`, refills the `AGENTS.md` marker block, appends `.gitignore` and `.gitattributes` lines, sets `project_doc_max_bytes` in `.codex/config.toml`, and overwrites `SKILL.md` in every roster-ID skill directory whether or not it carries the marker (`generate-skills.ts`, the per-host `writeFileIfChanged` calls in `generatePlatformSkills`).
- **Eject removes a seeded `AGENTS.md`.** `docs/adopt-prism.md` says eject leaves `AGENTS.md` and `CLAUDE.md` in place and that `CLAUDE.md` was seeded by PRISM. `removeSeededAgentsMd` in `eject.ts` deletes an `AGENTS.md` carrying the seed provenance comment, and nothing in PRISM creates `CLAUDE.md`.
- **Eject's "leaves behind" lists are incomplete.** `docs/adopt-prism.md` and `docs/what-prism-writes.md` name only the hook runtime, the `.githooks` shims, and `core.hooksPath`. Eject also leaves the platform mirrors, the `settings.json` and `hooks.json` registrations, the `.gitignore` and `.gitattributes` lines, the `.codex/config.toml` key, `paths.json`, and `config.json`. `cli.ts` USAGE, the eject completion message, and `docs/troubleshooting.md` say eject removes PRISM outright.
- **Smaller drift in the same docs**, found in the same sweep: `.bak` files "only under `.prism/`" (hooks get them too); eject "never destroys your edits" (a marked `REVIEW.md`, a seeded `AGENTS.md`, and marked skill directories go without a backup); eject "removes `.sync-manifest.json` last" (`AGENTS.md` and `REVIEW.md` go after it); `what-prism-writes.md` calls itself a complete inventory but has no rows for `.codex/hooks.json`, `.codex/config.toml`, `.agents/skills`, the agent definition roots, or `codex-config.toml`, lists `settings.json` as seed-once, and gives the Codex skill path as `.codex/skills`; `README.md` describes `templates/install/.claude` contents that adopt doesn't write; `docs/distribution.md`'s seed table describes opt-in rules and shipped ADRs the seed step doesn't have.

A third, related gap: every rendered skill, agent, and Codex config header says `Regenerate with: pnpm prism:build` (four sites in `scripts/ai-skills/generate-skills.ts`). That script exists only in PRISM's own checkout, so a consumer reading the header in their repo is pointed at a command they can't run. Their command is `prism update`.

## Proposed outcome

- **REQ-1 and REQ-2.** Every consumer-facing sentence about what `prism adopt` or `prism eject` writes, overwrites, merges, removes, backs up, or leaves alone matches what the code does. "Consumer-facing" covers `docs/**`, `README.md`, the shipped `templates/install/**` text, and the text the CLI prints for adopt and eject (the USAGE lines in `cli.ts` and the eject completion and notice messages).
- Adopt's two steps are described separately: the seed step writes only absent paths, and the sync step that follows updates, merges, and backs up as `prism update` does.
- Eject's docs list what it removes and what it leaves, each list complete against `eject.ts`, and say how to remove each leftover by hand where the hook runtime section already does.
- **REQ-3.** A skill, agent, or Codex config header rendered by `prism adopt` or `prism update` names `prism update` as the regenerate command. PRISM's own build output keeps `pnpm prism:build`, which is the right command in this repo.
- Adopt and eject behavior doesn't change. Where a doc and the code disagree, the doc moves.

Defaults taken while Hunter was unavailable for questions, each open to his veto at approval:

- CLI-printed eject text counts as consumer-facing, so it is in scope with the docs.
- An overclaim such as "complete inventory" is fixed by adding the missing rows rather than by dropping the word, because the ruling asks for precision.
- PRISM's own build keeps `pnpm prism:build` in its headers. Only consumer renders change.
- Consumer-doc drift that isn't about adopt or eject stays out, such as `docs/distribution.md` suggesting a consumer run `pnpm prism:check`. It goes to a follow-up issue.

## Approach

Chosen: rewrite each diverged sentence against the adopt, update, and eject code paths, and pass the header's regenerate command into `generatePlatformSkills` as an option that `update.ts` sets to `prism update` and `build.ts` leaves at `pnpm prism:build`, with `migrate-skill.ts`'s header pattern accepting both.
Rejected: changing eject to remove everything the docs say it removes. That is a behavior change with its own risk to consumer files (registrations merged into a team's own `settings.json`, lines in their `.gitignore`), and the ruling asks for precise docs, not a new eject.
Unknown: five doc claims the sweep didn't settle (the `core.hooksPath` conditions and "an unmarked `.githooks` file is never touched" in `docs/what-prism-writes.md`, "settings ownership is keyed on the command path" and the `.codex/config.toml` top-level warning in `docs/adopting-into-existing-repos.md`, and "mirrors are overwritten with no `.bak`"). They need a read of `installGitHooks` and `PRISM_HOOK_COMMAND_PATTERN` in `update.ts` during the build.

## Regression surface

- **Generated headers.** Ownership checks key on the first header line (`GENERATED_MARKDOWN_HEADER_LINE`, `GENERATED_HEADER_LINE`), not the `Target:` line, so changing the regenerate command can't make orphan cleanup or eject miss a generated file. The one parser of the full header is `migrate-skill.ts`, whose pattern pins `pnpm prism:build`: if it isn't widened, migrate mode stops stripping the header from a consumer-rendered skill. `migrate-skill.test.ts` and new cases in `generate-skills.test.ts` catch both.
- **PRISM's own output.** If the default changes for the PRISM build too, every committed file under `.claude/`, `.codex/`, `.cursor/`, and `.agents/` churns, and `pnpm prism:check` reports drift. Keeping the build's default unchanged means `pnpm prism:check` stays clean.
- **Consumer first update.** A consumer's next `prism update` rewrites every rendered skill once, because the header line changes. That's an expected one-time diff, not a regression.
- **Curated seed twins.** If a `templates/install/**` twin is edited, `pnpm prism:check` catches seed drift for mirrored files, and the crossref lint catches a broken link.

## Security surface

none — the change edits prose and one string in generated file headers. It adds no input, endpoint, secret, or permission, and adopt and eject keep the same file operations.

## Design

not needed — no UI. The change is docs, CLI message text, and a generated header line.

## Acceptance criteria

The citations point at the items of issue #627 as the Proposed outcome restates them: REQ-1 is the adopt claims, REQ-2 the eject claims, and REQ-3 the rendered header.

- [ ] **AC-1** Verify that every sentence in PRISM's consumer docs, README, and shipped install text that says what `prism adopt` writes, overwrites, merges, skips, or backs up matches what adopt does, including the existing files its sync step edits. (REQ-1)
  - Evidence (human): list each adopt claim in `docs/**`, `README.md`, and `templates/install/**` with its path and line and the code line it rests on (`adopt.ts`, the `runUpdate` steps in `update.ts`, the render in `generate-skills.ts`), and mark each Verified, Diverged, or Missing after the change → every claim Verified, and each adopt item under Problem appears as a fixed claim · UNMET looks like: any claim marked Diverged or Missing, or a claim with no code cite.
- [ ] **AC-2** Verify that every sentence in the same text that says what `prism eject` removes, backs up, preserves, or leaves behind matches what eject does, and that the "leaves behind" lists name everything eject doesn't remove. (REQ-2)
  - Evidence (human): the same claim list for eject against `eject.ts` → every claim Verified; `docs/adopt-prism.md` no longer says eject keeps a seeded `AGENTS.md` or that PRISM seeded `CLAUDE.md`; the leftover lists name the mirrors, the hook registrations, the `.gitignore` and `.gitattributes` lines, the `.codex/config.toml` key, `paths.json`, and `config.json` · UNMET looks like: a leftover the code shows that no list names, or any Diverged claim.
- [ ] **AC-3** Given an adopted repo, When the consumer reads `prism --help` and runs `prism eject --dry-run`, Then neither the eject help line nor the eject messages says eject removes PRISM entirely. (REQ-2)
  - Evidence (machine): run the CLI help and an eject dry run in a temp adopted repo, and read the eject USAGE line in `cli.ts` and the completion message in `eject.ts` → both describe a removal that matches the leftover list in `docs/adopt-prism.md` · UNMET looks like: "Remove PRISM from this repo" or "fully removed" with nothing said about what stays.
- [ ] **AC-4** Given a consumer repo, When `prism update` renders the persona roster, Then every skill, Claude agent, Codex agent, and Codex config header it writes names `prism update` as the regenerate command, and none names `pnpm prism:build`. (REQ-3)
  - Evidence (machine): a `generate-skills.test.ts` case calls `generatePlatformSkills` the way `update.ts` does and asserts all four header kinds contain `Regenerate with: prism update`; a second case uses the build's default and asserts `Regenerate with: pnpm prism:build` → both pass, and the consumer case fails against `main`'s code · UNMET looks like: either case fails, or the consumer case passes on `main`.
- [ ] **AC-5** Verify that PRISM's own committed skill and agent output is unchanged, so its headers still name `pnpm prism:build`. (REQ-3)
  - Evidence (machine): `pnpm prism:check` → exit 0 with no drift reported under `.claude/`, `.codex/`, `.cursor/`, or `.agents/` · UNMET looks like: drift reported in a generated skill or agent file.
- [ ] **AC-6** Given a skill file rendered in a consumer repo, When the skill-migrate tool decomposes it back into source, Then it strips the generated header just as it does for a file from PRISM's own build. (REQ-3)
  - Evidence (machine): a `migrate-skill.test.ts` case feeds a body whose header reads `Regenerate with: prism update` → the returned body starts with the skill text, not the header comment; the existing `pnpm prism:build` cases still pass as the control · UNMET looks like: the header comment survives in the migrated body.

## Open questions

none
