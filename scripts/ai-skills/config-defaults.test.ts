/**
 * Contract for the absent-key merge: each default key is added only when it is
 * absent, a present value is kept whatever it holds, and the file is written
 * only when a key was added, keeping its indent and final newline.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
	applyAbsentDefaults,
	fillConfigDefaults,
	formatConfigFillLines,
	PATTERNS_COMMAND,
	type ConfigDefaults,
} from "./lib/config-defaults";

const PRE_COMMIT = {
	command: "pnpm exec prettier --stdin-filepath {path}",
	globs: ["**/*.ts", "!.claude/**"],
	fix: "pnpm exec prettier --write {files}",
};

const PRE_PUSH = { command: "pnpm exec eslint {files}", globs: ["**/*.ts", "!.claude/**"] };

const FULL_DEFAULTS: ConfigDefaults = {
	hooks: { commitCleanupPass: true, pushVerification: true },
	gitHooks: { preCommit: PRE_COMMIT, prePush: PRE_PUSH },
};

const BARE_DEFAULTS: ConfigDefaults = {
	hooks: { commitCleanupPass: true, pushVerification: true },
	gitHooks: {},
};

async function withConfig<T>(
	raw: string | null,
	body: (repoRoot: string, configPath: string) => Promise<T>
): Promise<T> {
	const repoRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-config-defaults-"));
	const configPath = path.join(repoRoot, ".ai-skills", "config.json");
	try {
		if (raw !== null) {
			await fs.mkdir(path.dirname(configPath), { recursive: true });
			await fs.writeFile(configPath, raw, "utf8");
		}

		return await body(repoRoot, configPath);
	} finally {
		await fs.rm(repoRoot, { recursive: true, force: true });
	}
}

test("an empty config gets every default key, in a fixed order", () => {
	const config: Record<string, unknown> = { project: "acme" };

	const added = applyAbsentDefaults(config, FULL_DEFAULTS);

	assert.deepEqual(added, [
		"hooks.commitCleanupPass",
		"hooks.pushVerification",
		"gitHooks.preCommit",
		"gitHooks.prePush",
		"commands.patterns",
	]);
	assert.deepEqual(config, {
		project: "acme",
		hooks: { commitCleanupPass: true, pushVerification: true },
		gitHooks: { preCommit: PRE_COMMIT, prePush: PRE_PUSH },
		commands: { patterns: "node .claude/hooks/patterns/ratchet.mjs" },
	});
});

test("an absent commands.patterns is added to a present commands block, listed last", () => {
	const config: Record<string, unknown> = {
		hooks: { commitCleanupPass: true, pushVerification: true },
		commands: { test: "pnpm test" },
	};

	const added = applyAbsentDefaults(config, BARE_DEFAULTS);

	assert.deepEqual(added, ["commands.patterns"]);
	assert.deepEqual(config.commands, {
		test: "pnpm test",
		patterns: "node .claude/hooks/patterns/ratchet.mjs",
	});
	assert.equal(PATTERNS_COMMAND, "node .claude/hooks/patterns/ratchet.mjs");
});

test("a present commands.patterns is kept, an empty off switch included", () => {
	for (const present of ["", "make ratchet"]) {
		const config: Record<string, unknown> = {
			hooks: { commitCleanupPass: true, pushVerification: true },
			commands: { patterns: present },
		};

		const added = applyAbsentDefaults(config, BARE_DEFAULTS);

		assert.deepEqual(added, [], `value ${JSON.stringify(present)}`);
		assert.deepEqual(config.commands, { patterns: present });
	}
});

test("a present false keeps its value and the sibling key is still added", () => {
	const config: Record<string, unknown> = { hooks: { pushVerification: false } };

	const added = applyAbsentDefaults(config, BARE_DEFAULTS);

	assert.deepEqual(added, ["hooks.commitCleanupPass", "commands.patterns"]);
	assert.deepEqual(config.hooks, { pushVerification: false, commitCleanupPass: true });
});

test("an entry with an empty command is kept, and the other entry is still added", () => {
	const customPrePush = { command: "make lint FILES='{files}'", globs: ["src/**"] };
	const config: Record<string, unknown> = {
		gitHooks: { preCommit: { command: "" }, prePush: customPrePush },
	};

	const added = applyAbsentDefaults(config, FULL_DEFAULTS);

	assert.deepEqual(added, ["hooks.commitCleanupPass", "hooks.pushVerification", "commands.patterns"]);
	assert.deepEqual(config.gitHooks, { preCommit: { command: "" }, prePush: customPrePush });
});

test("an absent gitHooks entry is added beside a present one", () => {
	const config: Record<string, unknown> = { gitHooks: { preCommit: { command: "" } } };

	const added = applyAbsentDefaults(config, FULL_DEFAULTS);

	assert.ok(added.includes("gitHooks.prePush"));
	assert.ok(!added.includes("gitHooks.preCommit"));
	assert.deepEqual(config.gitHooks, { preCommit: { command: "" }, prePush: PRE_PUSH });
});

test("a hooks, gitHooks, or commands value that is not a plain object is left alone", () => {
	for (const odd of [true, "on", [], null, 3]) {
		const config: Record<string, unknown> = { hooks: odd, gitHooks: odd, commands: odd };

		const added = applyAbsentDefaults(config, FULL_DEFAULTS);

		assert.deepEqual(added, [], `value ${JSON.stringify(odd)}`);
		assert.deepEqual(config, { hooks: odd, gitHooks: odd, commands: odd });
	}
});

test("no detected entry writes no empty gitHooks object", () => {
	const config: Record<string, unknown> = {};

	const added = applyAbsentDefaults(config, BARE_DEFAULTS);

	assert.deepEqual(added, ["hooks.commitCleanupPass", "hooks.pushVerification", "commands.patterns"]);
	assert.equal("gitHooks" in config, false);
});

test("an added entry does not share its object with the defaults", () => {
	const config: Record<string, unknown> = {};
	applyAbsentDefaults(config, FULL_DEFAULTS);

	const written = (config.gitHooks as { preCommit: { globs: string[] } }).preCommit;
	written.globs.push("**/*.md");

	assert.deepEqual(FULL_DEFAULTS.gitHooks.preCommit, PRE_COMMIT);
	assert.equal(PRE_COMMIT.globs.length, 2);
});

test("a tab-indented file is rewritten with tabs and keeps its final newline", async () => {
	await withConfig('{\n\t"project": "acme",\n\t"commands": {\n\t\t"lint": "x"\n\t}\n}\n', async (repoRoot, configPath) => {
		const result = await fillConfigDefaults(repoRoot, BARE_DEFAULTS, { dryRun: false });

		assert.deepEqual(result.added, ["hooks.commitCleanupPass", "hooks.pushVerification", "commands.patterns"]);
		assert.equal(
			await fs.readFile(configPath, "utf8"),
			'{\n\t"project": "acme",\n\t"commands": {\n\t\t"lint": "x",\n\t\t"patterns": "node .claude/hooks/patterns/ratchet.mjs"\n\t},\n\t"hooks": {\n\t\t"commitCleanupPass": true,\n\t\t"pushVerification": true\n\t}\n}\n'
		);
	});
});

test("a two-space file is rewritten with two spaces and no final newline when it had none", async () => {
	await withConfig('{\n  "project": "acme"\n}', async (repoRoot, configPath) => {
		await fillConfigDefaults(repoRoot, BARE_DEFAULTS, { dryRun: false });

		assert.equal(
			await fs.readFile(configPath, "utf8"),
			'{\n  "project": "acme",\n  "hooks": {\n    "commitCleanupPass": true,\n    "pushVerification": true\n  },\n  "commands": {\n    "patterns": "node .claude/hooks/patterns/ratchet.mjs"\n  }\n}'
		);
	});
});

test("a symlink at the temp path is replaced, never written through", async () => {
	await withConfig('{\n\t"project": "acme"\n}\n', async (repoRoot, configPath) => {
		const outside = path.join(repoRoot, "outside.txt");
		await fs.writeFile(outside, "untouched\n", "utf8");
		await fs.symlink(outside, `${configPath}.tmp`);

		const result = await fillConfigDefaults(repoRoot, BARE_DEFAULTS, { dryRun: false });

		assert.deepEqual(result.added, ["hooks.commitCleanupPass", "hooks.pushVerification", "commands.patterns"]);
		assert.equal(await fs.readFile(outside, "utf8"), "untouched\n");
		assert.equal((await fs.lstat(configPath)).isSymbolicLink(), false);
		assert.deepEqual(JSON.parse(await fs.readFile(configPath, "utf8")), {
			project: "acme",
			hooks: { commitCleanupPass: true, pushVerification: true },
			commands: { patterns: "node .claude/hooks/patterns/ratchet.mjs" },
		});
	});
});

test("a config that already holds every key is not written", async () => {
	const handFormatted =
		'{ "project": "acme", "list": [1, 2],\n  "hooks": { "commitCleanupPass": false, "pushVerification": true },\n  "gitHooks": { "preCommit": { "command": "" }, "prePush": { "command": "" } },\n  "commands": { "patterns": "" } }\n';
	await withConfig(handFormatted, async (repoRoot, configPath) => {
		const result = await fillConfigDefaults(repoRoot, FULL_DEFAULTS, { dryRun: false });

		assert.deepEqual(result.added, []);
		assert.equal(await fs.readFile(configPath, "utf8"), handFormatted);
	});
});

test("a dry run reports the keys it would add and writes nothing", async () => {
	const raw = '{\n\t"project": "acme"\n}\n';
	await withConfig(raw, async (repoRoot, configPath) => {
		const result = await fillConfigDefaults(repoRoot, FULL_DEFAULTS, { dryRun: true });

		assert.deepEqual(result.added, [
			"hooks.commitCleanupPass",
			"hooks.pushVerification",
			"gitHooks.preCommit",
			"gitHooks.prePush",
			"commands.patterns",
		]);
		assert.equal(await fs.readFile(configPath, "utf8"), raw);
		assert.deepEqual(await fs.readdir(path.dirname(configPath)), ["config.json"]);
	});
});

test("a missing or unparseable config is left alone and adds nothing", async () => {
	await withConfig(null, async (repoRoot, configPath) => {
		assert.deepEqual(await fillConfigDefaults(repoRoot, FULL_DEFAULTS, { dryRun: false }), {
			added: [],
		});
		await assert.rejects(fs.access(configPath));
	});

	for (const raw of ["{ not json", "[1, 2]\n"]) {
		await withConfig(raw, async (repoRoot, configPath) => {
			assert.deepEqual(await fillConfigDefaults(repoRoot, FULL_DEFAULTS, { dryRun: false }), {
				added: [],
			});
			assert.equal(await fs.readFile(configPath, "utf8"), raw);
		});
	}
});

test("fill lines name one added key each, under the caller's prefix", () => {
	assert.deepEqual(formatConfigFillLines(["hooks.commitCleanupPass", "gitHooks.prePush"], "prism:update", false), [
		"prism:update: added hooks.commitCleanupPass to .ai-skills/config.json",
		"prism:update: added gitHooks.prePush to .ai-skills/config.json",
	]);
	assert.deepEqual(formatConfigFillLines(["hooks.pushVerification"], "prism:adopt", true), [
		"prism:adopt: would add hooks.pushVerification to .ai-skills/config.json",
	]);
	assert.deepEqual(formatConfigFillLines([], "prism:update", false), []);
});
