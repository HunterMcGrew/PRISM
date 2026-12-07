/**
 * The `hooks`, `gitHooks`, and `commands.patterns` defaults a PRISM install
 * switches on, and the one merge that adds them to `.ai-skills/config.json`
 * only where a key is absent.
 *
 * `init`, `onboard write-config`, `adopt`, and `update` all fill through this
 * merge, so a value a person set, `false` and an empty `command` included, is
 * never overwritten. It imports no detection code, so every caller can build
 * on it.
 */
import fs from "node:fs/promises";
import path from "node:path";

export interface GitHooksPreCommit {
	command: string;
	globs: string[];
	fix?: string;
}

export interface GitHooksPrePush {
	command: string;
	globs: string[];
}

/**
 * A git hook's off switch. It carries no `globs`, and because the entry is
 * present, the merge never refills it.
 */
export interface GitHookOffSwitch {
	command: "";
}

export interface GitHooksConfig {
	preCommit?: GitHooksPreCommit | GitHookOffSwitch;
	prePush?: GitHooksPrePush | GitHookOffSwitch;
}

export interface HooksConfig {
	commitCleanupPass?: boolean;
	pushVerification?: boolean;
	pushVerificationTimeoutMs?: number;
}

export interface ConfigDefaults {
	hooks: { commitCleanupPass: true; pushVerification: true };
	gitHooks: GitHooksConfig;
}

/** The config keys the merge reads; each may hold any JSON value a person wrote. */
export interface FillableConfig {
	hooks?: unknown;
	gitHooks?: unknown;
	commands?: unknown;
}

/**
 * The `commands.patterns` default: the delivered ratchet's full scan. It is
 * the same in every repo, so nothing detects it, and the runtime files reach
 * `.claude/hooks/` whatever `hosts` holds.
 */
export const PATTERNS_COMMAND = "node .claude/hooks/patterns/ratchet.mjs";

const CONFIG_RELATIVE_PATH = path.join(".ai-skills", "config.json");

/**
 * Adds each absent default key to `config` in place and returns the dotted
 * keys it added, in a fixed order.
 *
 * Each key is judged on its own. A `hooks`, `gitHooks`, or `commands` value
 * that is not a plain object is left alone, and `gitHooks` is created only
 * when there is an entry to put in it, so a repo with nothing detected never
 * gets an empty block. `commands.patterns` is listed last.
 */
export function applyAbsentDefaults(config: FillableConfig, defaults: ConfigDefaults): string[] {
	const added: string[] = [];

	const hooks = readOrCreateBlock(config, "hooks");
	if (hooks !== null) {
		for (const key of ["commitCleanupPass", "pushVerification"] as const) {
			if (hooks[key] === undefined) {
				hooks[key] = defaults.hooks[key];
				added.push(`hooks.${key}`);
			}
		}
	}

	const entries = (["preCommit", "prePush"] as const).filter(
		(key) => defaults.gitHooks[key] !== undefined
	);
	const gitHooks = entries.length > 0 ? readOrCreateBlock(config, "gitHooks") : null;
	if (gitHooks !== null) {
		for (const key of entries) {
			if (gitHooks[key] === undefined) {
				gitHooks[key] = structuredClone(defaults.gitHooks[key]);
				added.push(`gitHooks.${key}`);
			}
		}
	}

	const commands = readOrCreateBlock(config, "commands");
	if (commands !== null && commands.patterns === undefined) {
		commands.patterns = PATTERNS_COMMAND;
		added.push("commands.patterns");
	}

	return added;
}

/**
 * Reads `.ai-skills/config.json`, applies the merge, and writes the file only
 * when a key was added and `dryRun` is false.
 *
 * The write re-serializes with the file's own indent and final newline, so a
 * hand-formatted file loses inline arrays and objects on the one run that adds
 * keys. A missing file, or one that is not a JSON object, adds nothing and is
 * left as it is, because the merge has no config of the person's to add to.
 */
export async function fillConfigDefaults(
	repoRoot: string,
	defaults: ConfigDefaults,
	options: { dryRun: boolean }
): Promise<{ added: string[] }> {
	const configPath = path.join(repoRoot, CONFIG_RELATIVE_PATH);
	let raw: string;
	try {
		raw = await fs.readFile(configPath, "utf8");
	} catch {
		return { added: [] };
	}

	let config: unknown;
	try {
		config = JSON.parse(raw);
	} catch {
		return { added: [] };
	}

	if (!isPlainObject(config)) {
		return { added: [] };
	}

	const added = applyAbsentDefaults(config, defaults);
	if (added.length === 0 || options.dryRun) {
		return { added };
	}

	const indent = /^([ \t]+)"/m.exec(raw)?.[1] ?? "\t";
	const finalNewline = raw.endsWith("\n") ? "\n" : "";
	const tmpPath = `${configPath}.tmp`;
	// A symlink a repo commits at the temp path is removed, not written
	// through, and `wx` refuses anything that reappears there before the write.
	await fs.rm(tmpPath, { force: true });
	await fs.writeFile(tmpPath, `${JSON.stringify(config, null, indent)}${finalNewline}`, {
		encoding: "utf8",
		flag: "wx",
	});
	try {
		await fs.rename(tmpPath, configPath);
	} catch (error) {
		await fs.rm(tmpPath, { force: true });
		throw error;
	}

	return { added };
}

/**
 * One report line per key the fill added, or would add on a dry run, under
 * the calling command's prefix.
 */
export function formatConfigFillLines(added: string[], prefix: string, dryRun: boolean): string[] {
	const verb = dryRun ? "would add" : "added";

	return added.map((key) => `${prefix}: ${verb} ${key} to .ai-skills/config.json`);
}

/**
 * The block at `config[key]`, created empty when absent. `null` when the key
 * holds anything other than a plain object, which the merge leaves alone.
 */
function readOrCreateBlock(
	config: FillableConfig,
	key: keyof FillableConfig
): Record<string, unknown> | null {
	if (config[key] === undefined) {
		config[key] = {};
	}

	const block = config[key];

	return isPlainObject(block) ? block : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
