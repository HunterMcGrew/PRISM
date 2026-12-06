/**
 * Detects the `.ai-skills/config.json#gitHooks` entries a repo's declared
 * formatter and linter support, and pairs them with the `hooks` booleans as
 * the defaults the config merge fills.
 *
 * The git hooks run these strings in a shell, so every command and glob is a
 * fixed string from the tables below. Only the choice of tool and package
 * runner comes from the repo's files. A JavaScript tool counts as declared
 * only when `package.json` names its package, because the runner can only
 * run an installed local binary.
 */
import fs from "node:fs/promises";
import path from "node:path";

import type {
	ConfigDefaults,
	GitHooksConfig,
	GitHooksPreCommit,
	GitHooksPrePush,
} from "./config-defaults";
import { detectPackageManager, type PackageManager } from "./propose-commands";

/** Git `:(glob)` pathspecs don't expand braces, so each extension is its own entry. */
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

/**
 * Files PRISM writes, which a consumer's formatter or linter would otherwise
 * fail on. Fixed whatever `hosts` holds, because `hosts` can change after the
 * entry is written and an exclude for an absent directory matches nothing.
 */
const PRISM_EXCLUDES = [
	"!.claude/**",
	"!.agents/**",
	"!.cursor/**",
	"!.codex/**",
	"!.prism/**",
	"!.ai-skills/**",
	"!REVIEW.md",
	"!AGENTS.md",
];

/**
 * Lockfiles the package manager writes in its own style, which Prettier would
 * rewrite and so fail every commit that adds a dependency. Biome skips them on
 * its own, and no lint glob matches them.
 */
const LOCKFILE_EXCLUDES = ["!**/pnpm-lock.yaml", "!**/package-lock.json", "!**/npm-shrinkwrap.json"];

/** `npx --no` refuses to download a package that isn't installed, so a missing tool fails instead of fetching one. */
const RUNNERS: Record<PackageManager, string> = {
	pnpm: "pnpm exec",
	yarn: "yarn",
	bun: "bun run",
	npm: "npx --no --",
};

interface JsTool<Entry> {
	pkg: string;
	entry: (run: string) => Entry;
}

/** First declared tool wins the slot. */
const FORMATTERS: ReadonlyArray<JsTool<GitHooksPreCommit>> = [
	{
		pkg: "prettier",
		entry: (run) => ({
			command: `${run} prettier --stdin-filepath {path}`,
			fix: `${run} prettier --write {files}`,
			globs: [
				...JS_FAMILY,
				"**/*.json",
				"**/*.css",
				"**/*.scss",
				"**/*.md",
				"**/*.yaml",
				"**/*.yml",
				...LOCKFILE_EXCLUDES,
				...PRISM_EXCLUDES,
			],
		}),
	},
	{
		pkg: "@biomejs/biome",
		entry: (run) => ({
			command: `${run} biome format --stdin-file-path={path}`,
			fix: `${run} biome format --write {files}`,
			globs: [...JS_FAMILY, "**/*.json", "**/*.jsonc", ...PRISM_EXCLUDES],
		}),
	},
];

/** First declared tool wins the slot; Ruff is checked after these. */
const LINTERS: ReadonlyArray<JsTool<GitHooksPrePush>> = [
	{
		pkg: "eslint",
		entry: (run) => ({ command: `${run} eslint {files}`, globs: [...JS_FAMILY, ...PRISM_EXCLUDES] }),
	},
	{
		pkg: "@biomejs/biome",
		entry: (run) => ({ command: `${run} biome lint {files}`, globs: [...JS_FAMILY, ...PRISM_EXCLUDES] }),
	},
];

/** Reads `<repoRoot>` and returns an entry per slot a declared tool fills, `{}` when none is. */
export async function detectGitHooks(repoRoot: string): Promise<GitHooksConfig> {
	const declared = await readDeclaredPackages(repoRoot);
	const detected: GitHooksConfig = {};
	const run = RUNNERS[await detectPackageManager(repoRoot)];

	const formatter = FORMATTERS.find((tool) => declared.has(tool.pkg));
	if (formatter !== undefined) {
		detected.preCommit = formatter.entry(run);
	}

	const linter = LINTERS.find((tool) => declared.has(tool.pkg));
	if (linter !== undefined) {
		detected.prePush = linter.entry(run);
	} else if (await declaresRuff(repoRoot)) {
		detected.prePush = {
			command: `${await detectRuffRunner(repoRoot)} check {files}`,
			globs: ["**/*.py", "**/*.pyi", ...PRISM_EXCLUDES],
		};
	}

	return detected;
}

/** The defaults the config merge fills: both `hooks` booleans on, and the detected `gitHooks` entries. */
export async function buildConfigDefaults(repoRoot: string): Promise<ConfigDefaults> {
	return {
		hooks: { commitCleanupPass: true, pushVerification: true },
		gitHooks: await detectGitHooks(repoRoot),
	};
}

/** Package names in `dependencies` and `devDependencies`; empty for a missing or unparseable `package.json`. */
async function readDeclaredPackages(repoRoot: string): Promise<Set<string>> {
	let parsed: unknown;

	try {
		parsed = JSON.parse(await fs.readFile(path.join(repoRoot, "package.json"), "utf8"));
	} catch {
		return new Set();
	}

	if (!isPlainObject(parsed)) {
		return new Set();
	}

	const names = new Set<string>();
	for (const field of ["dependencies", "devDependencies"]) {
		const block = parsed[field];
		if (isPlainObject(block)) {
			for (const name of Object.keys(block)) {
				names.add(name);
			}
		}
	}

	return names;
}

async function declaresRuff(repoRoot: string): Promise<boolean> {
	if ((await fileExists(repoRoot, "ruff.toml")) || (await fileExists(repoRoot, ".ruff.toml"))) {
		return true;
	}

	let pyproject: string;
	try {
		pyproject = await fs.readFile(path.join(repoRoot, "pyproject.toml"), "utf8");
	} catch {
		return false;
	}

	return /^\s*\[tool\.ruff/m.test(pyproject);
}

async function detectRuffRunner(repoRoot: string): Promise<string> {
	if (await fileExists(repoRoot, "uv.lock")) {
		return "uv run ruff";
	}

	if (await fileExists(repoRoot, "poetry.lock")) {
		return "poetry run ruff";
	}

	return "ruff";
}

async function fileExists(repoRoot: string, name: string): Promise<boolean> {
	try {
		await fs.access(path.join(repoRoot, name));

		return true;
	} catch {
		return false;
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
