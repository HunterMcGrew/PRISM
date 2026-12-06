/**
 * Coverage for `detectGitHooks` and `buildConfigDefaults`: which declared
 * formatter fills `gitHooks.preCommit`, which declared linter fills
 * `gitHooks.prePush`, the package runner each command uses, and the fixed
 * excludes every detected entry ends with.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import { buildConfigDefaults, detectGitHooks } from "./lib/detect-git-hooks";

async function withRepo<T>(
	files: Record<string, string>,
	fn: (dir: string) => Promise<T>
): Promise<T> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-detect-git-hooks-"));
	try {
		for (const [name, content] of Object.entries(files)) {
			await fs.writeFile(path.join(dir, name), content, "utf8");
		}
		return await fn(dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

function packageJson(
	devDependencies: Record<string, string> = {},
	dependencies: Record<string, string> = {}
): string {
	return JSON.stringify({ name: "fixture", dependencies, devDependencies });
}

const JS_FAMILY = [
	"**/*.js",
	"**/*.jsx",
	"**/*.mjs",
	"**/*.cjs",
	"**/*.ts",
	"**/*.tsx",
	"**/*.mts",
	"**/*.cts",
];

const EXCLUDES = [
	"!.claude/**",
	"!.agents/**",
	"!.cursor/**",
	"!.codex/**",
	"!.prism/**",
	"!.ai-skills/**",
	"!REVIEW.md",
	"!AGENTS.md",
];

const LOCKFILE_EXCLUDES = ["!**/pnpm-lock.yaml", "!**/package-lock.json", "!**/npm-shrinkwrap.json"];

test("Prettier and ESLint fill both entries with the pnpm runner", async () => {
	await withRepo(
		{
			"package.json": packageJson({ prettier: "^3.0.0", eslint: "^9.0.0" }),
			"pnpm-lock.yaml": "",
		},
		async (dir) => {
			assert.deepEqual(await detectGitHooks(dir), {
				preCommit: {
					command: "pnpm exec prettier --stdin-filepath {path}",
					fix: "pnpm exec prettier --write {files}",
					globs: [
						...JS_FAMILY,
						"**/*.json",
						"**/*.css",
						"**/*.scss",
						"**/*.md",
						"**/*.yaml",
						"**/*.yml",
						...LOCKFILE_EXCLUDES,
						...EXCLUDES,
					],
				},
				prePush: {
					command: "pnpm exec eslint {files}",
					globs: [...JS_FAMILY, ...EXCLUDES],
				},
			});
		}
	);
});

test("Biome fills both entries when it is the only tool declared", async () => {
	await withRepo({ "package.json": packageJson({ "@biomejs/biome": "1.9.0" }) }, async (dir) => {
		assert.deepEqual(await detectGitHooks(dir), {
			preCommit: {
				command: "npx --no -- biome format --stdin-file-path={path}",
				fix: "npx --no -- biome format --write {files}",
				globs: [...JS_FAMILY, "**/*.json", "**/*.jsonc", ...EXCLUDES],
			},
			prePush: {
				command: "npx --no -- biome lint {files}",
				globs: [...JS_FAMILY, ...EXCLUDES],
			},
		});
	});
});

test("picks the runner by lockfile: yarn, bun, and npx that never downloads", async () => {
	const cases: Array<[Record<string, string>, string]> = [
		[{ "yarn.lock": "" }, "yarn eslint {files}"],
		[{ "bun.lockb": "" }, "bun run eslint {files}"],
		[{ "bun.lock": "" }, "bun run eslint {files}"],
		[{ "package-lock.json": "" }, "npx --no -- eslint {files}"],
		[{}, "npx --no -- eslint {files}"],
	];

	for (const [lockfiles, expected] of cases) {
		await withRepo({ "package.json": packageJson({ eslint: "9" }), ...lockfiles }, async (dir) => {
			const detected = await detectGitHooks(dir);
			assert.equal(
				detected.prePush?.command,
				expected,
				`lockfiles: ${Object.keys(lockfiles).join(", ") || "none"}`
			);
		});
	}
});

test("a tool in dependencies counts the same as one in devDependencies", async () => {
	await withRepo(
		{ "package.json": packageJson({}, { prettier: "3" }), "yarn.lock": "" },
		async (dir) => {
			const detected = await detectGitHooks(dir);
			assert.equal(detected.preCommit?.command, "yarn prettier --stdin-filepath {path}");
			assert.equal(detected.prePush, undefined);
		}
	);
});

test("Prettier wins the formatter slot and ESLint the linter slot over Biome", async () => {
	await withRepo(
		{ "package.json": packageJson({ "@biomejs/biome": "1", prettier: "3", eslint: "9" }) },
		async (dir) => {
			const detected = await detectGitHooks(dir);
			assert.equal(detected.preCommit?.command, "npx --no -- prettier --stdin-filepath {path}");
			assert.equal(detected.prePush?.command, "npx --no -- eslint {files}");
		}
	);
});

test("formatter-only and linter-only repos get only that entry", async () => {
	await withRepo({ "package.json": packageJson({ prettier: "3" }) }, async (dir) => {
		const detected = await detectGitHooks(dir);
		assert.deepEqual(Object.keys(detected), ["preCommit"]);
	});
	await withRepo({ "package.json": packageJson({ eslint: "9" }) }, async (dir) => {
		const detected = await detectGitHooks(dir);
		assert.deepEqual(Object.keys(detected), ["prePush"]);
	});
});

test("Ruff fills prePush from its config file, with uv, poetry, or a bare ruff", async () => {
	const cases: Array<[Record<string, string>, string]> = [
		[{ "ruff.toml": "" }, "ruff check {files}"],
		[{ ".ruff.toml": "", "uv.lock": "" }, "uv run ruff check {files}"],
		[
			{ "pyproject.toml": '[project]\nname = "x"\n\n[tool.ruff]\nline-length = 100\n', "poetry.lock": "" },
			"poetry run ruff check {files}",
		],
		[{ "pyproject.toml": "[tool.ruff.lint]\nselect = []\n" }, "ruff check {files}"],
	];

	for (const [files, expected] of cases) {
		await withRepo(files, async (dir) => {
			assert.deepEqual(
				await detectGitHooks(dir),
				{ prePush: { command: expected, globs: ["**/*.py", "**/*.pyi", ...EXCLUDES] } },
				`files: ${Object.keys(files).join(", ")}`
			);
		});
	}
});

test("ESLint wins the linter slot over Ruff in a repo that declares both", async () => {
	await withRepo(
		{ "package.json": packageJson({ eslint: "9" }), "ruff.toml": "" },
		async (dir) => {
			assert.equal((await detectGitHooks(dir)).prePush?.command, "npx --no -- eslint {files}");
		}
	);
});

test("a pyproject.toml without a [tool.ruff table declares no Ruff", async () => {
	await withRepo(
		{ "pyproject.toml": '[project]\nname = "x"\ndependencies = ["ruff"]\n# [tool.ruff] later\n' },
		async (dir) => {
			assert.deepEqual(await detectGitHooks(dir), {});
		}
	);
});

test("detects nothing from a bare repo, a config file alone, or an unparseable package.json", async () => {
	await withRepo({}, async (dir) => {
		assert.deepEqual(await detectGitHooks(dir), {});
	});
	await withRepo(
		{ "package.json": packageJson(), ".prettierrc": "{}", "eslint.config.js": "" },
		async (dir) => {
			assert.deepEqual(await detectGitHooks(dir), {});
		}
	);
	await withRepo({ "package.json": "{ not json" }, async (dir) => {
		assert.deepEqual(await detectGitHooks(dir), {});
	});
	await withRepo({ "package.json": JSON.stringify({ devDependencies: ["prettier"] }) }, async (dir) => {
		assert.deepEqual(await detectGitHooks(dir), {});
	});
});

test("every detected entry ends with the fixed excludes", async () => {
	const repos: Array<Record<string, string>> = [
		{ "package.json": packageJson({ prettier: "3", eslint: "9" }) },
		{ "package.json": packageJson({ "@biomejs/biome": "1" }) },
		{ "ruff.toml": "" },
	];

	for (const files of repos) {
		await withRepo(files, async (dir) => {
			const detected = await detectGitHooks(dir);
			for (const entry of [detected.preCommit, detected.prePush]) {
				if (entry === undefined) {
					continue;
				}
				assert.ok("globs" in entry);
				assert.deepEqual(entry.globs.slice(-EXCLUDES.length), EXCLUDES);
			}
		});
	}
});

test("buildConfigDefaults pairs both hooks booleans with the detected entries", async () => {
	await withRepo({ "package.json": packageJson({ eslint: "9" }) }, async (dir) => {
		assert.deepEqual(await buildConfigDefaults(dir), {
			hooks: { commitCleanupPass: true, pushVerification: true },
			gitHooks: {
				prePush: { command: "npx --no -- eslint {files}", globs: [...JS_FAMILY, ...EXCLUDES] },
			},
		});
	});
	await withRepo({}, async (dir) => {
		assert.deepEqual(await buildConfigDefaults(dir), {
			hooks: { commitCleanupPass: true, pushVerification: true },
			gitHooks: {},
		});
	});
});
