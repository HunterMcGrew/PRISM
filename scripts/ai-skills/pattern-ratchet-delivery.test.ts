/**
 * Contract for delivering the pattern ratchet through `runUpdate`: the engine
 * reaches `.claude/hooks/patterns/` carrying the runtime marker and without its
 * declaration sidecar, a second update leaves it alone, and the delivered copy
 * runs in the consumer layout.
 *
 * The fixture follows `plan-runtime-delivery.test.ts`'s `runUpdate` shape,
 * copied here so that file stays unchanged by this feature.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { HOOK_RUNTIME_MARKER, runUpdate } from "./update";

const prismRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const RATCHET = ".claude/hooks/patterns/ratchet.mjs";

const CONSUMER_PATHS_JSON = {
	canonical: {
		skillsRoot: ".ai-skills/skills",
		contentRoot: ".prism",
		templatesContentRoot: "templates/install/.prism",
	},
	generated: {
		claudeSkillsRoot: ".claude/skills",
		claudeAgentsRoot: ".claude/agents",
		codexSkillsRoot: ".agents/skills",
		codexAgentsRoot: ".codex/agents",
		codexConfigFile: ".codex/codex-config.toml",
		cursorSkillsRoot: ".cursor/skills",
		platformContentCopies: { claude: ".claude", codex: ".codex", cursor: ".cursor" },
	},
};

const CONSUMER_CONFIG_JSON = {
	org: "Acme",
	project: "AcmeApp",
	ticketPrefix: "ACME",
	ticketSystem: { kind: "github-issues" },
};

interface Roots {
	prismRepoRoot: string;
	consumerRepoRoot: string;
}

async function writeAt(root: string, relativePath: string, content: string): Promise<void> {
	const target = path.join(root, relativePath);
	await fs.mkdir(path.dirname(target), { recursive: true });
	await fs.writeFile(target, content, "utf8");
}

async function existsAt(root: string, relativePath: string): Promise<boolean> {
	try {
		await fs.access(path.join(root, relativePath));

		return true;
	} catch {
		return false;
	}
}

/**
 * A PRISM source tree holding the real hook runtime, beside a git-initialized
 * consumer with one commit. `runUpdate` reads `process.env` for git config,
 * so isolation is applied there for the duration of the body.
 */
async function withRoots(body: (roots: Roots) => Promise<void>): Promise<void> {
	const tempRoot = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "prism-ratchet-delivery-")));
	const savedEnv = { ...process.env };
	const originalWarn = console.warn;
	const originalLog = console.log;
	try {
		for (const key of Object.keys(process.env)) {
			if (key.startsWith("GIT_")) {
				delete process.env[key];
			}
		}
		await fs.writeFile(path.join(tempRoot, "gitconfig"), "");
		process.env.GIT_CONFIG_NOSYSTEM = "1";
		process.env.GIT_CONFIG_GLOBAL = path.join(tempRoot, "gitconfig");

		const prismRepoRoot = path.join(tempRoot, "prism");
		const consumerRepoRoot = path.join(tempRoot, "consumer");
		await fs.mkdir(path.join(prismRepoRoot, ".prism"), { recursive: true });
		await fs.mkdir(path.join(consumerRepoRoot, ".prism"), { recursive: true });

		await fs.cp(
			path.join(prismRoot, "scripts", "ai-skills", "hooks"),
			path.join(prismRepoRoot, "scripts", "ai-skills", "hooks"),
			{ recursive: true }
		);
		await fs.cp(path.join(prismRoot, ".githooks"), path.join(prismRepoRoot, ".githooks"), {
			recursive: true,
		});
		await fs.cp(
			path.join(prismRoot, "templates", "install", ".claude", "settings.json"),
			path.join(prismRepoRoot, "templates", "install", ".claude", "settings.json")
		);
		await fs.cp(
			path.join(prismRoot, "templates", "install", ".codex", "hooks.json"),
			path.join(prismRepoRoot, "templates", "install", ".codex", "hooks.json")
		);
		await fs.cp(
			path.join(prismRoot, ".ai-skills", "config.schema.json"),
			path.join(prismRepoRoot, ".ai-skills", "config.schema.json")
		);
		await writeAt(
			prismRepoRoot,
			".ai-skills/definitions/seed-curation.json",
			JSON.stringify({ excluded: [], curated: [], seedOnly: [], renames: {} })
		);
		await writeAt(
			prismRepoRoot,
			".ai-skills/definitions/roles.json",
			JSON.stringify({ skills: [{ id: "prism-sample", persona: "Sample", routing: "auto" }] })
		);
		await writeAt(
			prismRepoRoot,
			".ai-skills/skills/prism-sample/frontmatter.yml",
			"name: prism-sample\ndescription: Sample persona for tests.\n"
		);
		await writeAt(prismRepoRoot, ".ai-skills/skills/prism-sample/shared.md", "You build things.\n");
		await writeAt(prismRepoRoot, ".prism/rules/shipped.md", "# Shipped rule\n");

		await writeAt(consumerRepoRoot, ".ai-skills/config.json", JSON.stringify(CONSUMER_CONFIG_JSON));
		await writeAt(
			consumerRepoRoot,
			".ai-skills/definitions/paths.json",
			JSON.stringify(CONSUMER_PATHS_JSON)
		);
		await writeAt(consumerRepoRoot, "README.md", "# Consumer\n");
		execFileSync("git", ["init", "-q"], { cwd: consumerRepoRoot });
		execFileSync("git", ["add", "README.md"], { cwd: consumerRepoRoot });
		execFileSync(
			"git",
			["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-q", "-m", "ACME-1: Base"],
			{ cwd: consumerRepoRoot }
		);

		console.log = () => {};
		console.warn = () => {};
		await body({ prismRepoRoot, consumerRepoRoot });
	} finally {
		console.log = originalLog;
		console.warn = originalWarn;
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, savedEnv);
		await fs.rm(tempRoot, { force: true, recursive: true, maxRetries: 10, retryDelay: 200 });
	}
}

function update(roots: Roots) {
	return runUpdate({
		prismRepoRoot: roots.prismRepoRoot,
		consumerRepoRoot: roots.consumerRepoRoot,
		prismContentRoot: path.join(roots.prismRepoRoot, ".prism"),
		consumerContentRoot: path.join(roots.consumerRepoRoot, ".prism"),
		dryRun: false,
	});
}

test("an update delivers the ratchet with the runtime marker and without its sidecar", async () => {
	await withRoots(async (roots) => {
		await update(roots);

		assert.equal(await existsAt(roots.consumerRepoRoot, RATCHET), true, `${RATCHET} delivered`);
		const firstLine = (await fs.readFile(path.join(roots.consumerRepoRoot, RATCHET), "utf8")).split("\n")[0];
		assert.ok(firstLine.includes(HOOK_RUNTIME_MARKER), "marker on the first line");
		assert.equal(
			await existsAt(roots.consumerRepoRoot, ".claude/hooks/patterns/ratchet.d.mts"),
			false,
			"sidecar stays behind"
		);
	});
});

test("a second update leaves the delivered ratchet untouched", async () => {
	await withRoots(async (roots) => {
		await update(roots);
		const summary = await update(roots);

		const outcomes = summary.outcomes.filter((outcome) => outcome.relativePath === RATCHET);
		assert.equal(outcomes.length, 1);
		assert.equal(outcomes[0].action, "no-op");
	});
});

test("the delivered ratchet runs in the consumer layout and prints its no-registry line", async () => {
	await withRoots(async (roots) => {
		await update(roots);

		const result = spawnSync(process.execPath, [RATCHET], {
			cwd: roots.consumerRepoRoot,
			encoding: "utf8",
		});

		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stdout.trim(), "ratchet: no registry at .prism/patterns.json, so there is nothing to check.");
	});
});
