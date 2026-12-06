/**
 * Coverage for `proposeCommands`: which `package.json` scripts fill each
 * `commands` slot, which package manager runs them, and the scripts it never
 * proposes because the push gate and the verify stage run them as checks.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { proposeCommands } from "./lib/propose-commands";
import { detectPackageManager } from "./lib/propose-commands";

async function withRepo<T>(
	files: Record<string, string>,
	fn: (dir: string) => Promise<T>
): Promise<T> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-propose-commands-"));
	try {
		for (const [name, content] of Object.entries(files)) {
			await fs.writeFile(path.join(dir, name), content, "utf8");
		}
		return await fn(dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

function packageJson(scripts: Record<string, unknown>): string {
	return JSON.stringify({ name: "fixture", scripts });
}

const FIVE_SCRIPTS = {
	typecheck: "tsc --noEmit",
	test: "vitest run",
	lint: "eslint .",
	"format:check": "prettier --check .",
	build: "next build",
};

test("proposes all five slots with pnpm when pnpm-lock.yaml is present", async () => {
	await withRepo(
		{ "package.json": packageJson(FIVE_SCRIPTS), "pnpm-lock.yaml": "" },
		async (dir) => {
			assert.deepEqual(await proposeCommands(dir), {
				typecheck: "pnpm run typecheck",
				test: "pnpm run test",
				lint: "pnpm run lint",
				format: "pnpm run format:check",
				build: "pnpm run build",
			});
		}
	);
});

test("picks the package manager by lockfile, pnpm first, npm when none", async () => {
	const scripts = packageJson({ test: "jest" });
	const cases: Array<[Record<string, string>, string]> = [
		[{ "yarn.lock": "" }, "yarn run test"],
		[{ "bun.lockb": "" }, "bun run test"],
		[{ "bun.lock": "" }, "bun run test"],
		[{ "pnpm-lock.yaml": "", "yarn.lock": "", "bun.lock": "" }, "pnpm run test"],
		[{ "yarn.lock": "", "bun.lockb": "" }, "yarn run test"],
		[{ "package-lock.json": "" }, "npm run test"],
		[{}, "npm run test"],
	];

	for (const [lockfiles, expected] of cases) {
		await withRepo({ "package.json": scripts, ...lockfiles }, async (dir) => {
			assert.deepEqual(
				await proposeCommands(dir),
				{ test: expected },
				`lockfiles: ${Object.keys(lockfiles).join(", ") || "none"}`
			);
		});
	}
});

test("detectPackageManager reads the lockfiles in order, with no package.json needed", async () => {
	const cases: Array<[Record<string, string>, string]> = [
		[{ "pnpm-lock.yaml": "", "yarn.lock": "" }, "pnpm"],
		[{ "yarn.lock": "", "bun.lock": "" }, "yarn"],
		[{ "bun.lockb": "" }, "bun"],
		[{ "bun.lock": "" }, "bun"],
		[{}, "npm"],
	];

	for (const [lockfiles, expected] of cases) {
		await withRepo(lockfiles, async (dir) => {
			assert.equal(await detectPackageManager(dir), expected);
		});
	}
});

test("fills each slot from the first of its names that holds a script", async () => {
	await withRepo(
		{
			"package.json": packageJson({
				"check-types": "tsc --noEmit",
				"type-check": "tsc -p .",
				"prettier:check": "prettier -c .",
				"format-check": "prettier --check src",
			}),
		},
		async (dir) => {
			assert.deepEqual(await proposeCommands(dir), {
				typecheck: "npm run type-check",
				format: "npm run format-check",
			});
		}
	);
});

test("skips a script that writes files, and npm's default test placeholder", async () => {
	const scripts = {
		format: "prettier --write .",
		lint: "eslint . --fix",
		test: 'echo "Error: no test specified" && exit 1',
	};

	await withRepo({ "package.json": packageJson(scripts) }, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});

	await withRepo(
		{
			"package.json": packageJson({
				...scripts,
				"format:check": "prettier --check .",
				lint: "eslint .",
			}),
		},
		async (dir) => {
			assert.deepEqual(await proposeCommands(dir), {
				format: "npm run format:check",
				lint: "npm run lint",
			});
		}
	);
});

test("skips a lint or format script that passes --write or --fix without falling through to a later name", async () => {
	await withRepo(
		{
			"package.json": packageJson({
				lint: "biome check --write .",
				"format:check": "prettier --check . && eslint --fix .",
				"format-check": "prettier --check .",
			}),
		},
		async (dir) => {
			assert.deepEqual(await proposeCommands(dir), {});
		}
	);
});

test("never puts an unknown script name in a command", async () => {
	await withRepo(
		{
			"package.json": packageJson({
				"lint; touch pwned": "eslint .",
				"test && rm -rf ~": "jest",
				test: "jest",
				lint: "eslint .",
			}),
		},
		async (dir) => {
			const proposed = await proposeCommands(dir);
			assert.deepEqual(proposed, { test: "npm run test", lint: "npm run lint" });
			for (const value of Object.values(proposed)) {
				assert.match(value, /^(npm|pnpm|yarn|bun) run [a-z:-]+$/);
				assert.ok(!value.includes(";"));
				assert.ok(!value.includes("touch pwned"));
			}
		}
	);
});

test("ignores an empty or non-string script", async () => {
	await withRepo(
		{ "package.json": packageJson({ typecheck: "", "type-check": "tsc", test: 3, build: "   " }) },
		async (dir) => {
			assert.deepEqual(await proposeCommands(dir), { typecheck: "npm run type-check" });
		}
	);
});

test("returns an empty map for a missing, unparseable, or script-less package.json", async () => {
	await withRepo({}, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});
	await withRepo({ "package.json": "{ not json" }, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});
	await withRepo({ "package.json": JSON.stringify({ name: "x" }) }, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});
	await withRepo({ "package.json": JSON.stringify({ scripts: ["test"] }) }, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});
	await withRepo({ "package.json": "null" }, async (dir) => {
		assert.deepEqual(await proposeCommands(dir), {});
	});
});

test("never proposes format from a plain format script, even one that writes nothing", async () => {
	await withRepo({ "package.json": packageJson({ format: "biome format ." }) }, async (dir) => {
		assert.equal("format" in (await proposeCommands(dir)), false);
	});
});
