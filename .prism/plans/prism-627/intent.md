---
title: Make adopt documentation and consumer skill headers precise
ticket: PRISM-627
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-05
size: small
---

## Problem

Consumer-facing text tells a team what `prism adopt` changes and what it leaves alone, and several of those sentences don't match the code. A team that trusts them is surprised when adopt edits a file they were told it never touches. Hunter's ruling: "adopt and eject documentation should be precise". A later ruling moved the eject half out (see Out of scope).

Root cause: verified. The docs describe adopt's seed step (`seedConsumerContentRoot` in `scripts/ai-skills/adopt.ts`, which only writes absent paths) as if it were the whole command, but adopt then runs `runUpdate`, which merges and overwrites existing files. Evidence, each checked against the code at `a82d85ec`:

- **Adopt edits existing files.** `docs/adopting-into-existing-repos.md` says adopt "never overwrites a file that's already there" and that both passes leave an existing file untouched. The sync step backs up and overwrites diverged PRISM-owned `.prism/` files, overwrites the platform mirrors (including `.cursor/rules/*.mdc`, which the same doc says adopt never creates), merges `.claude/settings.json` and `.codex/hooks.json`, refills the `AGENTS.md` marker block, appends `.gitignore` and `.gitattributes` lines, sets `project_doc_max_bytes` in `.codex/config.toml`, and overwrites `SKILL.md` in every roster-ID skill directory whether or not it carries the marker (the per-host `writeFileIfChanged` calls in `generatePlatformSkills`, `generate-skills.ts`).
- **Smaller drift about what adopt writes:** `docs/adopting-into-existing-repos.md` says `.bak` files appear only under `.prism/` (adopt's hook pass writes them under `.claude/hooks/` too), leaves PRISM-owned `review/**` and consumer-owned `review/stack/**` out of its ownership lists, and says every generated skill has the `prism-` prefix (`tdd` doesn't). `docs/what-prism-writes.md` calls itself a complete inventory but has no rows for `.codex/hooks.json`, `.codex/config.toml`, `.agents/skills`, the agent definition roots, or `codex-config.toml`, lists `settings.json` as seed-once though every update re-merges it, and gives the Codex skill path as `.codex/skills`. `README.md` describes `templates/install/.claude` contents that adopt doesn't write. `docs/distribution.md`'s seed table describes opt-in rules and shipped ADRs the seed step doesn't have. `docs/adopt-prism.md`, `docs/getting-started.md`, and `README.md` leave `.agents/skills` out of the directories adopt writes.

A related gap: every rendered skill, agent, and Codex config header says `Regenerate with: pnpm prism:build` (four sites in `scripts/ai-skills/generate-skills.ts`). That script exists only in PRISM's own checkout, so a consumer reading the header in their repo is pointed at a command they can't run. Their command is `prism update`.

## Proposed outcome

- **REQ-1.** Every consumer-facing sentence about what `prism adopt` writes, overwrites, merges, skips, or backs up matches what the code does. "Consumer-facing" covers `docs/**`, `README.md`, and the shipped `templates/install/**` text.
- Adopt's two steps are described separately: the seed step writes only absent paths, and the sync step that follows updates, merges, and backs up as `prism update` does.
- **REQ-2.** A skill, agent, or Codex config header rendered by `prism adopt` or `prism update` names `prism update` as the regenerate command. PRISM's own build output keeps `pnpm prism:build`, which is the right command in this repo.
- Adopt's behavior doesn't change. Where a doc and the code disagree, the doc moves.

Defaults taken while Hunter was unavailable for questions, each open to his veto at approval:

- An overclaim such as "complete inventory" is fixed by adding the missing rows rather than by dropping the word, because the ruling asks for precision.
- PRISM's own build keeps `pnpm prism:build` in its headers. Only consumer renders change.
- A sentence that describes adopt and eject together is fixed for its adopt half only, and its eject half is left for the eject-fix ticket.

## Approach

Chosen: rewrite each diverged adopt sentence against the adopt and update code paths, and pass the header's regenerate command into `generatePlatformSkills` as an option that `update.ts` sets to `prism update` and `build.ts` leaves at `pnpm prism:build`, with `migrate-skill.ts`'s header pattern accepting both.
Rejected: fixing the eject docs in the same ticket. Eject's behavior is being fixed in a separate ticket, so eject docs written now would describe code that is about to change, and Hunter ruled to fix eject first and then write its docs.
Unknown: five adopt claims the sweep didn't settle: the `core.hooksPath` conditions and "an unmarked `.githooks` file is never touched" in `docs/what-prism-writes.md`, "settings ownership is keyed on the command path" and the `.codex/config.toml` top-level warning in `docs/adopting-into-existing-repos.md`, and "mirrors are overwritten with no `.bak`" in `docs/what-prism-writes.md`. They need a read of `installGitHooks`, `PRISM_HOOK_COMMAND_PATTERN`, and the mirror copy in `update.ts` during the build.

## Regression surface

- **Generated headers.** Ownership checks key on the first header line (`GENERATED_MARKDOWN_HEADER_LINE`, `GENERATED_HEADER_LINE`), not the `Target:` line, so changing the regenerate command can't make orphan cleanup or eject miss a generated file. The one parser of the full header is `migrate-skill.ts`, whose pattern pins `pnpm prism:build`: if it isn't widened, migrate mode stops stripping the header from a consumer-rendered skill. `migrate-skill.test.ts` and new cases in `generate-skills.test.ts` catch both.
- **PRISM's own output.** If the default changes for the PRISM build too, every committed file under `.claude/`, `.codex/`, `.cursor/`, and `.agents/` churns, and `pnpm prism:check` reports drift. Keeping the build's default unchanged means `pnpm prism:check` stays clean.
- **Consumer first update.** A consumer's next `prism update` rewrites every rendered skill once, because the header line changes. That's an expected one-time diff, not a regression.
- **Curated seed twins.** If a `templates/install/**` twin is edited, `pnpm prism:check` catches seed drift for mirrored files, and the crossref lint catches a broken link.

## Security surface

none — the change edits prose and one string in generated file headers. It adds no input, endpoint, secret, or permission, and adopt keeps the same file operations.

## Design

not needed — no UI. The change is docs and a generated header line.

## Acceptance criteria

The citations point at the Proposed outcome: REQ-1 is the adopt claims and REQ-2 the rendered header.

- [ ] **AC-1** Verify that every sentence in PRISM's consumer docs, README, and shipped install text that says what `prism adopt` writes, overwrites, merges, skips, or backs up matches what adopt does, including the existing files its sync step edits. (REQ-1)
  - Evidence (human): list each adopt claim in `docs/**`, `README.md`, and `templates/install/**` with its path and line and the code line it rests on (`adopt.ts`, the `runUpdate` steps in `update.ts`, the render in `generate-skills.ts`), and mark each Verified, Diverged, or Missing after the change → every claim Verified, including the five under Unknown, and each item under Problem appears as a fixed claim · UNMET looks like: any claim marked Diverged or Missing, or a claim with no code cite.
- [ ] **AC-2** Given a consumer repo, When `prism update` renders the persona roster, Then every skill, Claude agent, Codex agent, and Codex config header it writes names `prism update` as the regenerate command, and none names `pnpm prism:build`. (REQ-2)
  - Evidence (machine): a `generate-skills.test.ts` case calls `generatePlatformSkills` the way `update.ts` does and asserts all four header kinds contain `Regenerate with: prism update`; a second case uses the build's default and asserts `Regenerate with: pnpm prism:build` → both pass, and the consumer case fails against `main`'s code · UNMET looks like: either case fails, or the consumer case passes on `main`.
- [ ] **AC-3** Verify that PRISM's own committed skill and agent output is unchanged, so its headers still name `pnpm prism:build`. (REQ-2)
  - Evidence (machine): `pnpm prism:check` → exit 0 with no drift reported under `.claude/`, `.codex/`, `.cursor/`, or `.agents/` · UNMET looks like: drift reported in a generated skill or agent file.
- [ ] **AC-4** Given a skill file rendered in a consumer repo, When the skill-migrate tool decomposes it back into source, Then it strips the generated header just as it does for a file from PRISM's own build. (REQ-2)
  - Evidence (machine): a `migrate-skill.test.ts` case feeds a body whose header reads `Regenerate with: prism update` → the returned body starts with the skill text, not the header comment; the existing `pnpm prism:build` cases still pass as the control · UNMET looks like: the header comment survives in the migrated body.

## Out of scope

Moved to the eject-fix ticket, which fixes eject's behavior first and then owns its docs, per Hunter's ruling "we should fix the eject and then write the docs yeah?":

- `docs/adopt-prism.md`'s eject section: that eject leaves `AGENTS.md` and `CLAUDE.md` in place and that `CLAUDE.md` was seeded by PRISM (`removeSeededAgentsMd` in `eject.ts` deletes a seeded `AGENTS.md`, and PRISM never creates `CLAUDE.md`), the "leaves behind" list, "never destroys your edits", and "removes `.sync-manifest.json` last".
- `docs/what-prism-writes.md` § What `prism eject` removes, including its leftover list and the `AGENTS.md` note.
- `README.md`'s eject lines ("never destroys unrecoverable edits") and `docs/troubleshooting.md`'s "fully removes".
- The eject text the CLI prints: the eject line in `cli.ts` USAGE ("Remove PRISM from this repo") and the eject completion and notice messages in `eject.ts`.

Also out: consumer-doc drift that isn't about adopt, such as `docs/distribution.md` suggesting a consumer run `pnpm prism:check`. It goes to a follow-up issue.

## Open questions

none
