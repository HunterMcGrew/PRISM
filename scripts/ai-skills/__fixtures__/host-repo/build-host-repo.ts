/**
 * Builds a repo that already has its own AI tooling, the shape `prism adopt`
 * and `prism eject` have to leave intact.
 *
 * The repo runs its own skill generator, a fork of PRISM's: its skill dirs
 * carry PRISM's `.ai-skill-generated` marker and its agent files carry PRISM's
 * generated header line, in gitignored roots. It also has a tracked Cursor
 * rule, its own hook entry in `.claude/settings.json`, its own `.githooks/`
 * with `core.hooksPath` pointing at it, a `.gitattributes` with no trailing
 * newline, and a `paths.json` with keys PRISM never reads. Everything is
 * committed, so `git status` after an adopt and eject shows exactly what they
 * left behind.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export interface HostRepoOptions {
	/** Leaves `core.hooksPath` unset, with `.githooks/` still present. */
	hooksPathUnset?: boolean;
	/** Omits `.gitignore`, `.gitattributes`, and `.codex/config.toml`. */
	withoutSharedFiles?: boolean;
}

/** The host's `paths.json`: PRISM's default values for the keys it has, plus two of its own. */
export const HOST_PATHS_JSON = {
	canonical: {
		skillsRoot: ".ai-skills/skills",
		partialsRoot: ".ai-skills/partials",
	},
	generated: {
		claudeSkillsRoot: ".claude/skills",
		codexSkillsRoot: ".agents/skills",
		pluginRoot: "plugins/acme",
	},
};

const HOST_CONFIG_JSON = {
	org: "Acme",
	project: "Acme",
	ticketPrefix: "ACME",
	ticketSystem: { kind: "github-issues" },
	github: { owner: "acme", repo: "acme-app" },
};

const GENERATED_HEADER = "# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.";
const GENERATED_MARKDOWN_HEADER = "<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->";

function json(value: unknown): string {
	return `${JSON.stringify(value, null, "\t")}\n`;
}

function git(repoRoot: string, args: string[]): void {
	execFileSync("git", args, { cwd: repoRoot, stdio: "ignore" });
}

/**
 * Creates the repo at `<parentDir>/host-repo`, commits it, and returns its path.
 */
export async function buildHostRepo(
	parentDir: string,
	options: HostRepoOptions = {}
): Promise<string> {
	const repoRoot = path.join(parentDir, "host-repo");
	const files: Record<string, string> = {
		".ai-skills/config.json": json(HOST_CONFIG_JSON),
		".ai-skills/definitions/paths.json": json(HOST_PATHS_JSON),
		".ai-skills/skills/acme-build/shared.md": "You build Acme.\n",
		".claude/skills/acme-build/SKILL.md": "# Acme build\n",
		".claude/skills/acme-build/.ai-skill-generated": "acme generator\n",
		".agents/skills/acme-build/SKILL.md": "# Acme build\n",
		".agents/skills/acme-build/.ai-skill-generated": "acme generator\n",
		".claude/agents/acme-build.md": `${GENERATED_MARKDOWN_HEADER}\n# Acme build agent\n`,
		".codex/agents/acme-build.toml": `${GENERATED_HEADER}\nname = "acme-build"\n`,
		".codex/codex-config.toml": `${GENERATED_HEADER}\n[agents]\nmax_threads = 2\n`,
		".cursor/rules/next-image.mdc": "---\nalwaysApply: true\n---\n# Use next/image\n",
		".claude/settings.json": json({
			hooks: {
				PreToolUse: [
					{
						matcher: "Bash",
						hooks: [{ type: "command", command: "node scripts/acme-guard.mjs" }],
					},
				],
			},
		}),
		".githooks/post-checkout": "#!/bin/sh\n./scripts/skills-sync.sh\n",
		"scripts/skills-sync.sh": "#!/bin/sh\necho syncing acme skills\n",
	};

	if (!options.withoutSharedFiles) {
		files[".gitignore"] =
			".claude/skills/\n.claude/agents/\n.agents/\n.codex/agents/\n.codex/codex-config.toml\n";
		files[".gitattributes"] = "*.md text eol=lf";
		files[".codex/config.toml"] = 'model = "gpt-5"\n';
	}

	for (const [relativePath, content] of Object.entries(files)) {
		const absolutePath = path.join(repoRoot, relativePath);
		await fs.mkdir(path.dirname(absolutePath), { recursive: true });
		await fs.writeFile(absolutePath, content, "utf8");
	}
	await fs.chmod(path.join(repoRoot, ".githooks", "post-checkout"), 0o755);
	await fs.chmod(path.join(repoRoot, "scripts", "skills-sync.sh"), 0o755);

	git(repoRoot, ["init", "-q"]);
	git(repoRoot, ["config", "user.email", "test@prism.local"]);
	git(repoRoot, ["config", "user.name", "PRISM Test"]);
	if (!options.hooksPathUnset) {
		git(repoRoot, ["config", "core.hooksPath", ".githooks"]);
	}
	git(repoRoot, ["add", "-A"]);
	git(repoRoot, ["commit", "-q", "--no-verify", "-m", "Host repo before adopt"]);

	return repoRoot;
}
