/**
 * Coverage for the `prism init` core (non-interactive path).
 *
 * Tests target `runInit` directly — no readline, no process.argv. The CLI
 * wrapper (`runInitCli`) and the adopt-guard integration are covered in
 * adopt.test.ts and cli.test.ts.
 *
 * Three contracts tested:
 * - A Linear answer set writes a config with kind "linear" and the team key.
 * - A github-issues answer set writes kind "github-issues" with no team key.
 * - Calling runInit when config.json already exists throws the guard error.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { runInit, type InitAnswers } from "./init";
import type { PrismOnDiskConfig } from "./lib/onboarding-config";
import { runInitCli } from "./init";

/**
 * Creates a temp directory seeded with a minimal package.json so detectStack
 * finds a real stack (typescript via tsconfig.json presence in the parent
 * repo is enough; a bare package.json without typescript dep gives javascript).
 * Cleaned up in `finally` regardless of test outcome.
 */
async function withTempConsumerRepo<T>(
	build: (repoRoot: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-init-"));
	try {
		await fs.writeFile(
			path.join(tempRoot, "package.json"),
			JSON.stringify({ name: "test-consumer", version: "0.1.0" }, null, "\t") + "\n",
			"utf8"
		);
		return await build(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

const LINEAR_ANSWERS: InitAnswers = {
	project: "ACME",
	ticketPrefix: "ACME",
	ticketSystemKind: "linear",
	linearTeam: "ACME",
	githubOwner: "acmecorp",
	githubRepo: "acme-app",
};

const GITHUB_ISSUES_ANSWERS: InitAnswers = {
	project: "ACME",
	ticketPrefix: "ACME",
	ticketSystemKind: "github-issues",
	githubOwner: "acmecorp",
	githubRepo: "acme-app",
};

test("runInit writes a Linear config when ticketSystemKind is linear", async () => {
	await withTempConsumerRepo(async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: LINEAR_ANSWERS });

		assert.equal(result.schemaValidated, true);

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as PrismOnDiskConfig;

		assert.equal(parsed.ticketSystem.kind, "linear");
		assert.equal(parsed.ticketSystem.teamKey, "ACME");
		assert.equal(parsed.project, "ACME");
		assert.equal(parsed.ticketPrefix, "ACME");
		assert.deepEqual(parsed.github, { owner: "acmecorp", repo: "acme-app" });
	});
});

test("runInit writes a github-issues config when ticketSystemKind is github-issues", async () => {
	await withTempConsumerRepo(async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as PrismOnDiskConfig;

		assert.equal(parsed.ticketSystem.kind, "github-issues");
		assert.equal(
			"teamKey" in parsed.ticketSystem,
			false,
			"github-issues config must not include teamKey"
		);
		assert.equal(
			"workspace" in parsed.ticketSystem,
			false,
			"github-issues config must not include workspace"
		);
	});
});

test("runInit omits slackChannel from config when answers.slackChannel is absent", async () => {
	await withTempConsumerRepo(async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as Record<string, unknown>;

		assert.equal(
			"slackChannel" in parsed,
			false,
			"config must not include slackChannel when the field is absent from answers"
		);
	});
});

test("runInit writes slackChannel to config when answers.slackChannel is provided", async () => {
	await withTempConsumerRepo(async (root) => {
		const answersWithSlack: InitAnswers = {
			...GITHUB_ISSUES_ANSWERS,
			slackChannel: "#standups",
		};
		const result = await runInit({ consumerRepoRoot: root, answers: answersWithSlack });

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as Record<string, unknown>;

		assert.equal(
			parsed.slackChannel,
			"#standups",
			"config must carry slackChannel when provided in answers"
		);
	});
});

test("runInit throws the guard error when config.json already exists", async () => {
	await withTempConsumerRepo(async (root) => {
		const aiSkillsDir = path.join(root, ".ai-skills");
		await fs.mkdir(aiSkillsDir, { recursive: true });
		await fs.writeFile(
			path.join(aiSkillsDir, "config.json"),
			JSON.stringify({ existing: true }, null, "\t") + "\n",
			"utf8"
		);

		await assert.rejects(
			() => runInit({ consumerRepoRoot: root, answers: LINEAR_ANSWERS }),
			(err: unknown) => {
				assert.ok(err instanceof Error);
				assert.ok(
					err.message.includes("already exists"),
					`expected "already exists" in message, got: ${err.message}`
				);
				assert.ok(
					err.message.includes("edit it directly or remove it to re-init"),
					`expected removal guidance in message, got: ${err.message}`
				);
				return true;
			}
		);
	});
});

// --- commands and stack names ---

/** A temp consumer repo holding exactly `files`, for fixtures `withTempConsumerRepo`'s script-less package.json can't express. */
async function withConsumerFiles<T>(
	files: Record<string, string>,
	build: (repoRoot: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-init-"));
	try {
		for (const [name, content] of Object.entries(files)) {
			await fs.writeFile(path.join(tempRoot, name), content, "utf8");
		}
		return await build(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

const FIVE_SCRIPT_REPO: Record<string, string> = {
	"package.json": JSON.stringify({
		name: "five-scripts",
		scripts: {
			typecheck: "tsc --noEmit",
			test: "vitest run",
			lint: "eslint .",
			"format:check": "prettier --check .",
			build: "tsc -p .",
		},
	}),
	"pnpm-lock.yaml": "",
};

const FIVE_SCRIPT_COMMANDS = {
	typecheck: "pnpm run typecheck",
	test: "pnpm run test",
	lint: "pnpm run lint",
	format: "pnpm run format:check",
	build: "pnpm run build",
};

const PATTERNS_LINE = "prism init: commands.patterns = node .claude/hooks/patterns/ratchet.mjs";

test("runInit writes the proposed commands from package.json scripts and returns them", async () => {
	await withConsumerFiles(FIVE_SCRIPT_REPO, async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const parsed = JSON.parse(await fs.readFile(result.path, "utf8")) as PrismOnDiskConfig;
		assert.deepEqual(parsed.commands, {
			...FIVE_SCRIPT_COMMANDS,
			patterns: "node .claude/hooks/patterns/ratchet.mjs",
		});
		assert.deepEqual(result.commands, FIVE_SCRIPT_COMMANDS);
	});
});

test("runInit writes a commands block holding only patterns when nothing is proposed", async () => {
	await withTempConsumerRepo(async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const parsed = JSON.parse(await fs.readFile(result.path, "utf8")) as Record<string, unknown>;
		assert.deepEqual(parsed.commands, { patterns: "node .claude/hooks/patterns/ratchet.mjs" });
		assert.deepEqual(result.commands, {});
	});
});

test("runInit succeeds on a Next.js repo and writes nextjs and react in techStack", async () => {
	await withConsumerFiles(
		{
			"package.json": JSON.stringify({
				name: "next-app",
				dependencies: { next: "^14.0.0", react: "^18.0.0" },
			}),
		},
		async (root) => {
			const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

			const parsed = JSON.parse(await fs.readFile(result.path, "utf8")) as PrismOnDiskConfig;
			assert.ok(parsed.techStack?.includes("nextjs"), JSON.stringify(parsed.techStack));
			assert.ok(parsed.techStack?.includes("react"), JSON.stringify(parsed.techStack));
			assert.equal(parsed.techStack?.includes("next"), false);
		}
	);
});

// --- hooks and gitHooks defaults ---

/** A pnpm repo declaring the given dev dependencies, so detection reads them under `pnpm exec`. */
function repoDeclaring(devDependencies: Record<string, string>): Record<string, string> {
	return {
		"package.json": JSON.stringify({ name: "acme", devDependencies }),
		"pnpm-lock.yaml": "",
	};
}

interface WrittenHooks {
	hooks?: Record<string, unknown>;
	gitHooks?: {
		preCommit?: { command: string; fix?: string; globs: string[] };
		prePush?: { command: string; globs: string[] };
	};
}

async function readWrittenHooks(configPath: string): Promise<WrittenHooks> {
	return JSON.parse(await fs.readFile(configPath, "utf8")) as WrittenHooks;
}

test("runInit writes both hooks booleans and a gitHooks entry per slot for a repo declaring Prettier and ESLint", async () => {
	await withConsumerFiles(repoDeclaring({ prettier: "^3.0.0", eslint: "^9.0.0" }), async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const written = await readWrittenHooks(result.path);
		assert.deepEqual(written.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.equal(written.gitHooks?.preCommit?.command, "pnpm exec prettier --stdin-filepath {path}");
		assert.equal(written.gitHooks?.preCommit?.fix, "pnpm exec prettier --write {files}");
		assert.ok(written.gitHooks?.preCommit?.globs.includes("**/*.ts"));
		assert.equal(written.gitHooks?.prePush?.command, "pnpm exec eslint {files}");
		assert.ok(written.gitHooks?.prePush?.globs.includes("**/*.ts"));
		assert.deepEqual(result.defaults.gitHooks, written.gitHooks);
	});
});

test("runInit writes both hooks booleans and no gitHooks block for a repo declaring no formatter or linter", async () => {
	await withTempConsumerRepo(async (root) => {
		const result = await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS });

		const written = await readWrittenHooks(result.path);
		assert.deepEqual(written.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.equal("gitHooks" in written, false);
		assert.deepEqual(result.defaults.gitHooks, {});
	});
});

test("runInit writes only the matching gitHooks entry when the repo declares one of the two tools", async () => {
	await withConsumerFiles(repoDeclaring({ prettier: "^3.0.0" }), async (root) => {
		const written = await readWrittenHooks((await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS })).path);

		assert.deepEqual(Object.keys(written.gitHooks ?? {}), ["preCommit"]);
	});

	await withConsumerFiles(repoDeclaring({ eslint: "^9.0.0" }), async (root) => {
		const written = await readWrittenHooks((await runInit({ consumerRepoRoot: root, answers: GITHUB_ISSUES_ANSWERS })).path);

		assert.deepEqual(Object.keys(written.gitHooks ?? {}), ["prePush"]);
	});
});

/** Runs `runInitCli` non-interactively against `root` and returns what it printed. */
async function runInitCliCapturing(root: string): Promise<string[]> {
	const printed: string[] = [];
	const savedArgv = process.argv;
	const savedLog = console.log;
	process.argv = [
		"node",
		"prism",
		"init",
		"--consumer",
		root,
		"--project",
		"ACME",
		"--ticket-prefix",
		"ACME",
		"--ticket-system",
		"github-issues",
		"--github-owner",
		"acmecorp",
		"--github-repo",
		"acme-app",
	];
	console.log = (...args: unknown[]) => {
		printed.push(args.map(String).join(" "));
	};
	try {
		await runInitCli();
	} finally {
		process.argv = savedArgv;
		console.log = savedLog;
	}

	return printed;
}

test("runInitCli prints each written command, or where to set them when none was proposed", async () => {
	await withConsumerFiles(FIVE_SCRIPT_REPO, async (root) => {
		const printed = await runInitCliCapturing(root);

		for (const [slot, command] of Object.entries(FIVE_SCRIPT_COMMANDS)) {
			assert.equal(
				printed.filter((line) => line.includes(`commands.${slot}`) && line.includes(command)).length,
				1,
				`one line for ${slot}: ${printed.join(" | ")}`
			);
		}
	});

	await withTempConsumerRepo(async (root) => {
		const printed = await runInitCliCapturing(root);

		const noneLines = printed.filter((line) => /no commands/i.test(line));
		assert.equal(noneLines.length, 1, printed.join(" | "));
		assert.match(noneLines[0], /\.ai-skills\/config\.json/);
		assert.deepEqual(
			printed.filter((line) => /commands\.\w+ /.test(line)),
			[PATTERNS_LINE]
		);
	});
});

test("runInitCli prints the commands.patterns line once, right after the proposed slots or the none-proposed line", async () => {
	await withConsumerFiles(FIVE_SCRIPT_REPO, async (root) => {
		const printed = await runInitCliCapturing(root);

		assert.equal(printed.filter((line) => line === PATTERNS_LINE).length, 1, printed.join(" | "));
		const slotLine = /^prism init: commands\.(typecheck|test|lint|format|build) /;
		const patternsIndex = printed.indexOf(PATTERNS_LINE);
		assert.match(printed[patternsIndex - 1] ?? "", slotLine, printed.join(" | "));
		assert.equal(printed.slice(patternsIndex).some((line) => slotLine.test(line)), false, printed.join(" | "));
	});

	await withTempConsumerRepo(async (root) => {
		const printed = await runInitCliCapturing(root);

		assert.equal(printed.filter((line) => line === PATTERNS_LINE).length, 1, printed.join(" | "));
		const noneIndex = printed.findIndex((line) => /no commands proposed from package\.json/.test(line));
		assert.notEqual(noneIndex, -1, printed.join(" | "));
		assert.equal(printed.indexOf(PATTERNS_LINE), noneIndex + 1, printed.join(" | "));
	});
});

test("runInitCli prints each hooks key and gitHooks entry it wrote, or where to set gitHooks when none was detected", async () => {
	await withConsumerFiles(repoDeclaring({ prettier: "^3.0.0", eslint: "^9.0.0" }), async (root) => {
		const printed = await runInitCliCapturing(root);

		for (const expected of [
			"prism init: hooks.commitCleanupPass = true",
			"prism init: hooks.pushVerification = true",
			"prism init: gitHooks.preCommit = pnpm exec prettier --stdin-filepath {path}",
			"prism init: gitHooks.prePush = pnpm exec eslint {files}",
		]) {
			assert.equal(printed.filter((line) => line === expected).length, 1, `${expected}: ${printed.join(" | ")}`);
		}
		assert.equal(printed.some((line) => /no formatter or linter/i.test(line)), false);
	});

	await withTempConsumerRepo(async (root) => {
		const printed = await runInitCliCapturing(root);

		const noneLines = printed.filter((line) => /no formatter or linter/i.test(line));
		assert.equal(noneLines.length, 1, printed.join(" | "));
		assert.match(noneLines[0], /gitHooks/);
		assert.match(noneLines[0], /\.ai-skills\/config\.json/);
		assert.equal(printed.some((line) => line.includes("gitHooks.pre")), false);
		assert.equal(printed.filter((line) => line.startsWith("prism init: hooks.")).length, 2);
	});
});
