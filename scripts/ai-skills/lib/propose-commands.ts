/**
 * Proposes `.ai-skills/config.json#commands` from a repo's `package.json`
 * scripts and lockfiles.
 *
 * The verify stage and the push gate run these strings in a shell, so every
 * value is built from the literal script names in `SLOT_SCRIPT_NAMES` and
 * never from a key read out of the file. A script named `lint; touch pwned`
 * therefore can't reach a command. The push gate runs `lint` and `format`
 * before a push and must never rewrite files, so a script for either slot
 * that passes `--fix` or `--write` is not proposed.
 */
import fs from "node:fs/promises";
import path from "node:path";

export type CommandSlot = "typecheck" | "test" | "lint" | "format" | "build";

export type ProposedCommands = Partial<Record<CommandSlot, string>>;

export type PackageManager = "pnpm" | "yarn" | "bun" | "npm";

/** Script names per slot, first match wins. A plain `format` script is left out because it usually writes files. */
const SLOT_SCRIPT_NAMES: ReadonlyArray<[CommandSlot, readonly string[]]> = [
	["typecheck", ["typecheck", "type-check", "check-types"]],
	["test", ["test"]],
	["lint", ["lint"]],
	["format", ["format:check", "format-check", "prettier:check"]],
	["build", ["build"]],
];

/** Lockfile to package manager, checked in order, so a repo holding several lockfiles gets the first. */
const LOCKFILE_MANAGERS: ReadonlyArray<[string, PackageManager]> = [
	["pnpm-lock.yaml", "pnpm"],
	["yarn.lock", "yarn"],
	["bun.lockb", "bun"],
	["bun.lock", "bun"],
];

const WRITES_FILES = /--fix\b|--write\b/;

/** Reads `<repoRoot>/package.json` and proposes a command per slot it has a usable script for. */
export async function proposeCommands(repoRoot: string): Promise<ProposedCommands> {
	const scripts = await readScripts(repoRoot);
	if (scripts === null) {
		return {};
	}

	const packageManager = await detectPackageManager(repoRoot);
	const proposed: ProposedCommands = {};

	for (const [slot, names] of SLOT_SCRIPT_NAMES) {
		const name = names.find((candidate) => isNonEmptyString(scripts[candidate]));
		if (name === undefined) {
			continue;
		}

		const body = scripts[name] as string;
		if (isUnusable(slot, body)) {
			continue;
		}

		proposed[slot] = `${packageManager} run ${name}`;
	}

	return proposed;
}

async function readScripts(repoRoot: string): Promise<Record<string, unknown> | null> {
	let parsed: unknown;

	try {
		parsed = JSON.parse(await fs.readFile(path.join(repoRoot, "package.json"), "utf8"));
	} catch {
		return null;
	}

	const scripts = isPlainObject(parsed) ? parsed.scripts : undefined;

	return isPlainObject(scripts) ? scripts : null;
}

/**
 * The package manager a repo's lockfile names, checked in `LOCKFILE_MANAGERS`
 * order, and `npm` when none is present.
 *
 * `detect-git-hooks.ts` picks its package runner from this too, so the
 * lockfile order lives in one place.
 */
export async function detectPackageManager(repoRoot: string): Promise<PackageManager> {
	for (const [lockfile, manager] of LOCKFILE_MANAGERS) {
		try {
			await fs.access(path.join(repoRoot, lockfile));

			return manager;
		} catch {
			// Absent lockfile: try the next one.
		}
	}

	return "npm";
}

/** npm's `init` writes a `test` script that always fails, and a writing `lint` or `format` would let the push gate change files. */
function isUnusable(slot: CommandSlot, body: string): boolean {
	if (slot === "test") {
		return body.includes("no test specified");
	}

	if (slot === "lint" || slot === "format") {
		return WRITES_FILES.test(body);
	}

	return false;
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
