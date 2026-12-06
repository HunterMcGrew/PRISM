---
title: Name a consumer's own command in rendered skill headers
ticket: PRISM-627
stage: intent
status: approved
approved_by: Hunter McGrew
approved_at: 2026-12-06
approved_via: chat
size: small
---

## Problem

Every skill, agent, and Codex config file PRISM renders opens with a header that says `Regenerate with: pnpm prism:build` (four sites in `scripts/ai-skills/generate-skills.ts`: `buildSkillMarkdown`, `buildCodexAgentToml`, `buildClaudeAgentMarkdown`, and the Codex config in `generatePlatformSkills`). `pnpm prism:build` exists only in PRISM's own checkout. A consumer's `prism adopt` and `prism update` render the same header, so a consumer reading a generated file in their repo is told to run a command they can't run. Their command is `prism update`. Found in the PRISM-606 review, issue #627 item 3.

## Proposed outcome

- **REQ-1.** A skill, Claude agent, Codex agent, or Codex config header rendered by `prism adopt` or `prism update` names `prism update` as the regenerate command.
- PRISM's own build keeps `pnpm prism:build` in its headers, which is the right command in this repo, so its committed platform output doesn't change.
- The skill-migrate tool strips the generated header from a consumer-rendered skill the same way it does from PRISM's own.

## Approach

Chosen: pick the regenerate command from the `consumerRun` option `generatePlatformSkills` already takes (added by PRISM-630 part 1, set by a consumer's adopt and update and unset by PRISM's build), thread it to the four header builders, and widen `migrate-skill.ts`'s header pattern to accept either command.
Rejected: switching every header to `prism update`, PRISM's own included. PRISM's maintainers regenerate with `pnpm prism:build`, and the change would rewrite every committed file under `.claude/`, `.codex/`, `.cursor/`, and `.agents/` for no reader's benefit.
Unknown: none — the header lines, the `consumerRun` option, and the one parser of the full header (`migrate-skill.ts`) were all read at `origin/main` 11368c60.

## Regression surface

- **Ownership checks.** Orphan cleanup and eject recognize a generated file by its first header line (`GENERATED_MARKDOWN_HEADER_LINE`, `GENERATED_HEADER_LINE`), not the `Target:` line, so changing the regenerate command can't make either miss a file.
- **Skill migrate.** `migrate-skill.ts` matches the full three-line header with `pnpm prism:build` pinned. If the pattern isn't widened, migrate mode leaves the header in a consumer-rendered skill's body. A new `migrate-skill.test.ts` case catches it, and the existing cases are the control.
- **PRISM's own output.** If the build's command changed by accident, `pnpm prism:check` reports drift across the committed platform output.
- **Consumer first update.** A consumer's next `prism update` rewrites every rendered skill once, because the header line changes. That's an expected one-time diff.

## Security surface

none — the change edits one string in generated file headers and a regex that strips it. It adds no input, endpoint, secret, or permission.

## Design

not needed — no UI. The change is a generated header line.

## Acceptance criteria

- [ ] **AC-1** Given a consumer repo, When `prism update` renders the persona roster, Then every skill, Claude agent, Codex agent, and Codex config header it writes names `prism update` as the regenerate command, and none names `pnpm prism:build`. (REQ-1)
  - Evidence (machine): a `generate-skills.test.ts` case calls `generatePlatformSkills` with `consumerRun: true` and asserts all four header kinds contain `Regenerate with: prism update` and not `pnpm prism:build` → passes, and fails against `main`'s code · UNMET looks like: any header kind still naming `pnpm prism:build`, or the case passing on `main`.
- [ ] **AC-2** Verify that PRISM's own build still names `pnpm prism:build` in every header and its committed output is unchanged. (REQ-1)
  - Evidence (machine): a `generate-skills.test.ts` case with `consumerRun` unset asserts all four header kinds contain `Regenerate with: pnpm prism:build`, and `pnpm prism:check` exits 0 with no drift under `.claude/`, `.codex/`, `.cursor/`, or `.agents/` · UNMET looks like: the case fails, or drift reported in a generated skill or agent file.
- [ ] **AC-3** Given a skill file rendered in a consumer repo, When the skill-migrate tool decomposes it back into source, Then it strips the generated header just as it does for a file from PRISM's own build. (REQ-1)
  - Evidence (machine): a `migrate-skill.test.ts` case feeds a body whose header reads `Regenerate with: prism update` → the returned body starts with the skill text, not the header comment; the existing `pnpm prism:build` cases still pass as the control · UNMET looks like: the header comment survives in the migrated body.

## Out of scope

Moved to PRISM-630 part 3 per Hunter's "Yes to D346.", because those docs share files with PRISM-630 and have to describe the install record its part 2 adds. Part 1 already fixed some of these lines on `main`, so part 3 re-checks each against the code as merged:

- **Adopt edits existing files.** `docs/adopting-into-existing-repos.md` described adopt as never overwriting an existing file. Its sync step backs up and overwrites diverged PRISM-owned `.prism/` files, overwrites the platform mirrors (including `.cursor/rules/*.mdc`), merges `.claude/settings.json` and `.codex/hooks.json`, refills the `AGENTS.md` marker block, appends `.gitignore` and `.gitattributes` lines, sets `project_doc_max_bytes` in `.codex/config.toml`, and writes `SKILL.md` into roster-ID skill directories.
- **`docs/adopting-into-existing-repos.md`, smaller lines:** `.bak` files said to appear only under `.prism/` (the hook pass writes them under `.claude/hooks/` too); `review/**` and `review/stack/**` missing from the ownership lists; every generated skill said to have the `prism-` prefix (`tdd` doesn't).
- **`docs/what-prism-writes.md`:** called a complete inventory but has no rows for `.codex/hooks.json`, `.codex/config.toml`, `.agents/skills`, the agent definition roots, or `codex-config.toml`; lists `settings.json` as seed-once though every update re-merges it; gives the Codex skill path as `.codex/skills`.
- **`README.md`** describes `templates/install/.claude` contents adopt doesn't write. **`docs/distribution.md`**'s seed table describes opt-in rules and shipped ADRs the seed step doesn't have. **`docs/adopt-prism.md`, `docs/getting-started.md`, and `README.md`** leave `.agents/skills` out of the directories adopt writes.
- **Five adopt claims no one has checked against the code yet:** the `core.hooksPath` conditions and "an unmarked `.githooks` file is never touched" in `docs/what-prism-writes.md`; "settings ownership is keyed on the command path" and the `.codex/config.toml` top-level warning in `docs/adopting-into-existing-repos.md`; "mirrors are overwritten with no `.bak`" in `docs/what-prism-writes.md`. Each needs a read of `installGitHooks`, `PRISM_HOOK_COMMAND_PATTERN`, and the mirror copy in `update.ts`.

Moved earlier to the eject-fix ticket, per Hunter's "we should fix the eject and then write the docs yeah?": every eject sentence in `docs/adopt-prism.md`, `docs/what-prism-writes.md`, `README.md`, and `docs/troubleshooting.md`, and the eject text the CLI prints (`cli.ts` USAGE, `eject.ts` messages).

Also out: consumer-doc drift that isn't about adopt, such as `docs/distribution.md` suggesting a consumer run `pnpm prism:check`. It goes to a follow-up issue.

## Open questions

none
