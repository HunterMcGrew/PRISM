import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { type HostName } from "./lib/hosts";
import {
	codexRuleDialect,
	cursorRuleDialect,
	type RuleDialect,
	verbatimRuleDialect,
} from "./rule-dialect";

export const MANAGED_MARKER = ".ai-skill-generated";

/**
 * Matches the basenames `backupConsumerFile` produces — `<file>.bak`,
 * `<file>.bak.1`, `<file>.bak.2`, … — so a pass can recognize a recovery copy
 * without reading it.
 */
export const BACKUP_BASENAME_PATTERN = /\.bak(\.\d+)?$/;

/**
 * Codex skill discovery silently drops skills whose frontmatter description
 * exceeds this length. Enforced at build time and verified by the discovery
 * metadata regression test.
 */
export const MAX_FRONTMATTER_DESCRIPTION_LENGTH = 1000;

/**
 * Anthropic skill discovery degrades when a SKILL.md body grows past this many
 * lines. Enforced at build time against the generated Claude skill bodies and
 * verified by the discovery metadata regression test.
 */
export const MAX_SKILL_BODY_LINES = 500;

/**
 * First-line header emitted on every generated TOML / Codex config file and
 * matched by the prune and overwrite guards. Keep the generator, prune check,
 * and install-time overwrite guard in sync by importing this constant instead
 * of repeating the literal.
 */
export const GENERATED_HEADER_LINE =
	"# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.";

export interface PathDefinitions {
	canonical: {
		skillsRoot: string;
		contentRoot: string;
		templatesContentRoot: string;
	};
	generated: {
		claudeSkillsRoot: string;
		claudeAgentsRoot: string;
		codexSkillsRoot: string;
		codexAgentsRoot: string;
		codexConfigFile: string;
		cursorSkillsRoot: string;
		platformContentCopies: {
			claude: string;
			codex: string;
			cursor: string;
		};
	};
}

export async function readFileIfExists(
	filePath: string
): Promise<string | null> {
	try {
		return await fs.readFile(filePath, "utf8");
	} catch (error) {
		if (
			error &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return null;
		}
		throw error;
	}
}

export async function pathExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath);
		return true;
	} catch {
		return false;
	}
}

export async function listDirectories(rootPath: string): Promise<string[]> {
	const entries = await fs.readdir(rootPath, { withFileTypes: true });

	return entries
		.filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
		.map((entry) => entry.name)
		.sort((a, b) => a.localeCompare(b));
}

export interface RelativeDirectoryEntry {
	kind: "directory" | "file";
	relativePath: string;
}

export async function listRelativeDirectoryEntries(
	rootPath: string,
	currentPath: string = rootPath
): Promise<RelativeDirectoryEntry[]> {
	const entries = await fs.readdir(currentPath, { withFileTypes: true });
	const relativeEntries: RelativeDirectoryEntry[] = [];

	for (const entry of entries) {
		if (entry.name.startsWith(".")) {
			continue;
		}

		const entryPath = path.join(currentPath, entry.name);
		const relativePath = path.relative(rootPath, entryPath);

		if (entry.isDirectory()) {
			relativeEntries.push({ kind: "directory", relativePath });
			relativeEntries.push(
				...(await listRelativeDirectoryEntries(rootPath, entryPath))
			);
			continue;
		}

		if (entry.isFile()) {
			relativeEntries.push({ kind: "file", relativePath });
		}
	}

	return relativeEntries.sort((a, b) =>
		a.relativePath.localeCompare(b.relativePath)
	);
}

export async function filesAreEqual(
	sourcePath: string,
	targetPath: string
): Promise<boolean> {
	const sourceContent = await fs.readFile(sourcePath);
	const targetContent = await fs.readFile(targetPath);

	return sourceContent.equals(targetContent);
}

export async function ensureDirectory(filePath: string): Promise<void> {
	await fs.mkdir(filePath, { recursive: true });
}

export async function normalizeFrontmatter(
	frontmatterPath: string
): Promise<string> {
	const rawFrontmatter = await fs.readFile(frontmatterPath, "utf8");
	const trimmed = rawFrontmatter.trim();

	if (trimmed.startsWith("---")) {
		const match = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\s*$/);
		if (!match) {
			throw new Error(`Invalid frontmatter at ${frontmatterPath}`);
		}
		return match[1].trim();
	}

	return trimmed;
}

export function stripSurroundingQuotes(value: string): string {
	if (
		(value.startsWith('"') && value.endsWith('"')) ||
		(value.startsWith("'") && value.endsWith("'"))
	) {
		return value.slice(1, -1);
	}

	return value;
}

/**
 * Escapes a string for embedding inside a TOML basic string (delimited by `"`).
 *
 * Backslashes and quotes get backslash-escaped. Raw newlines and carriage
 * returns become `\n` and `\r` escape sequences — TOML basic strings forbid
 * raw newline characters but interpret these escapes. Tabs are allowed
 * unescaped per the TOML 1.0 spec.
 */
export function escapeToml(value: string): string {
	return value
		.replaceAll("\\", "\\\\")
		.replaceAll('"', '\\"')
		.replaceAll("\n", "\\n")
		.replaceAll("\r", "\\r");
}

/**
 * Escapes a string for embedding inside a TOML multiline basic string
 * (delimited by `"""`).
 *
 * Backslashes and triple-quote sequences get backslash-escaped. Raw newlines
 * pass through — multiline basic strings allow them by design.
 */
export function escapeTomlMultiline(value: string): string {
	return value.replaceAll("\\", "\\\\").replaceAll('"""', '\\"\\"\\"');
}

/**
 * Parses a supported subset of YAML frontmatter into a key/value map.
 *
 * Supports flat `key: value` pairs and folded scalars (`key: >` followed by
 * indented continuation lines). Arrays (`key: [a, b]`), nested objects, and
 * pipe-literal blocks (`key: |`) are not supported — array syntax is captured
 * verbatim as a string. Keep frontmatter within this subset or extend the
 * parser before introducing new shapes.
 */
export function parseFrontmatter(frontmatterText: string): Map<string, string> {
	const entries = new Map<string, string>();
	const lines = frontmatterText.split(/\r?\n/);

	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
		if (!match) {
			continue;
		}

		const key = match[1];
		const rawValue = match[2].trim();
		if (rawValue === ">") {
			const foldedLines: string[] = [];
			while (index + 1 < lines.length && /^\s{2,}/.test(lines[index + 1])) {
				index += 1;
				foldedLines.push(lines[index].trim());
			}
			entries.set(key, foldedLines.join(" ").trim());
			continue;
		}

		entries.set(key, stripSurroundingQuotes(rawValue));
	}

	return entries;
}

export async function writeFileIfChanged(
	filePath: string,
	content: string,
	checkMode: boolean,
	changedPaths: string[]
): Promise<void> {
	const previousContent = await readFileIfExists(filePath);
	if (previousContent === content) {
		return;
	}

	changedPaths.push(filePath);
	if (checkMode) {
		return;
	}

	await ensureDirectory(path.dirname(filePath));
	await fs.writeFile(filePath, content, "utf8");
}

/**
 * Removes marker-bearing skill dirs under `outputRoot` whose ID is not in
 * `validSkillIds`.
 *
 * `isOwnedId` narrows the candidates further: a consumer run passes
 * `checkIsPrismSkillId`, because a host's own generator can write the same
 * marker, and only PRISM's IDs are PRISM's to prune there.
 */
export async function removeDeletedManagedSkills(
	outputRoot: string,
	validSkillIds: Set<string>,
	checkMode: boolean,
	changedPaths: string[],
	isOwnedId?: (skillId: string) => boolean
): Promise<void> {
	if (!(await pathExists(outputRoot))) {
		return;
	}

	const entries = await fs.readdir(outputRoot, { withFileTypes: true });
	for (const entry of entries) {
		if (!entry.isDirectory() || entry.name.startsWith(".")) {
			continue;
		}

		if (validSkillIds.has(entry.name) || (isOwnedId && !isOwnedId(entry.name))) {
			continue;
		}

		const skillPath = path.join(outputRoot, entry.name);
		const markerPath = path.join(skillPath, MANAGED_MARKER);
		if (!(await pathExists(markerPath))) {
			continue;
		}

		changedPaths.push(skillPath);
		if (checkMode) {
			continue;
		}

		await fs.rm(skillPath, { force: true, recursive: true });
	}
}

/**
 * Hashes raw bytes with SHA-256 and returns a `sha256:<hex>` digest.
 *
 * Hashes bytes, not decoded text, so the digest matches `filesAreEqual`'s
 * `Buffer.equals` byte comparison — a file that compares equal hashes equal.
 */
export function hashContent(content: string | Buffer): string {
	const digest = createHash("sha256").update(content).digest("hex");
	return `sha256:${digest}`;
}

/**
 * Reads a file as raw bytes and returns its `sha256:<hex>` digest.
 */
export async function hashFile(filePath: string): Promise<string> {
	const content = await fs.readFile(filePath);
	return hashContent(content);
}

/**
 * Reads and parses `.ai-skills/definitions/paths.json` from the given repo
 * root. Centralized so the read/parse/throw shape stays in one place.
 */
export async function loadPathDefinitions(
	repoRoot: string
): Promise<PathDefinitions> {
	const pathDefinitionsPath = path.join(
		repoRoot,
		".ai-skills",
		"definitions",
		"paths.json"
	);
	if (!(await pathExists(pathDefinitionsPath))) {
		throw new Error(`Missing path definitions: ${pathDefinitionsPath}`);
	}

	try {
		return JSON.parse(
			await fs.readFile(pathDefinitionsPath, "utf8")
		) as PathDefinitions;
	} catch (error) {
		throw new Error(
			`Invalid path definitions JSON at ${pathDefinitionsPath}: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

/**
 * Dotted keys of every `paths.json` value that `buildPlatformDirs` and
 * `resolveConsumerSkillTargetRoots` dereference. Completeness and the adopt
 * merge read this one list, so the merge adds exactly what the check requires.
 */
const REQUIRED_PATH_DEFINITION_KEYS = [
	"generated.claudeSkillsRoot",
	"generated.claudeAgentsRoot",
	"generated.codexSkillsRoot",
	"generated.codexAgentsRoot",
	"generated.codexConfigFile",
	"generated.cursorSkillsRoot",
	"generated.platformContentCopies.claude",
	"generated.platformContentCopies.codex",
	"generated.platformContentCopies.cursor",
] as const;

function readDottedKey(value: unknown, dottedKey: string): unknown {
	let current = value;
	for (const segment of dottedKey.split(".")) {
		if (typeof current !== "object" || current === null) {
			return undefined;
		}

		current = (current as Record<string, unknown>)[segment];
	}

	return current;
}

/**
 * Returns true when a consumer's parsed paths.json is structurally complete —
 * meaning it has every key that buildPlatformDirs and resolveConsumerSkillTargetRoots
 * will dereference. A file that parses but lacks generated.platformContentCopies
 * crashes the platform refresh; this predicate lets prism:adopt repair it instead
 * of crashing.
 */
export function isPathDefinitionsComplete(value: unknown): value is PathDefinitions {
	return REQUIRED_PATH_DEFINITION_KEYS.every(
		(key) => typeof readDottedKey(value, key) === "string"
	);
}

/**
 * Reads a `paths.json` file if it exists, returning the parsed value only when
 * it is structurally complete. Returns null when the file is absent,
 * unparseable, or incomplete — every caller treats those three cases
 * identically (fall through to whatever the caller's next source is), so the
 * read-parse-validate sequence lives here once instead of being duplicated at
 * each call site with inconsistent error handling.
 */
async function readCompletePathDefinitionsIfPresent(
	filePath: string
): Promise<PathDefinitions | null> {
	const raw = await readFileIfExists(filePath);
	if (raw === null) {
		return null;
	}

	try {
		const parsed = JSON.parse(raw);
		if (isPathDefinitionsComplete(parsed)) {
			return parsed;
		}
	} catch {
		// Unparseable — treat the same as absent.
	}

	return null;
}

/**
 * A key PRISM requires that the host's `paths.json` already holds with another
 * value.
 *
 * `kept` is true when the host's string stays and PRISM uses it. It is false
 * when the host's value, or a value on the key's path, is not the string or
 * object PRISM can read: PRISM's value replaced it after the file was backed
 * up, and `hostValue` is the replaced value as JSON.
 */
export interface PathDefinitionsConflict {
	key: string;
	hostValue: string;
	prismValue: string;
	kept: boolean;
}

/**
 * What `ensureConsumerPathDefinitions` did, or would do on a dry run.
 *
 * `added` maps each dotted key written into an existing host file to its value.
 * `created` is true when no host file existed and the package copy was
 * provisioned. `backupPath` is the free `.bak` name the host file was copied to
 * before PRISM replaced it whole (unparseable) or replaced one of its values (a
 * conflict with `kept: false`).
 */
export interface PathDefinitionsMergeResult {
	outcome: "written" | "ok";
	created: boolean;
	added: Record<string, string>;
	conflicts: PathDefinitionsConflict[];
	backupPath: string | null;
}

function parseJsonOrUndefined(raw: string): unknown {
	try {
		return JSON.parse(raw);
	} catch {
		return undefined;
	}
}

interface PathDefinitionsMerge {
	/** Bytes to write, or null when the host file stays as it is. */
	content: string | null;
	value: unknown;
	created: boolean;
	/** True when PRISM replaces bytes or a value of the host's, so the file is backed up first. */
	needsBackup: boolean;
	added: Record<string, string>;
	conflicts: PathDefinitionsConflict[];
}

/**
 * Merges the package `paths.json` into the host's, in memory.
 *
 * Adds only the required keys the host lacks and keeps every key and value the
 * host has, so a host whose generator reads its own `paths.json` keeps working.
 * A required key whose value, or a value on whose path, PRISM cannot read (a
 * number where a string goes, a string where an object goes) is replaced and
 * reported as a conflict, and the file is backed up first. A host file that is
 * absent, unparseable, or not a JSON object takes the package copy whole.
 */
function mergePathDefinitions(
	hostRaw: string | null,
	packageRaw: string,
	packagePathsFile: string
): PathDefinitionsMerge {
	// The package copy is parsed only when a host file is merged with it. Taken
	// whole, it is written as is, and a corrupt copy reaches the strict loader's
	// error rather than a parse error here.
	const takePackage = (created: boolean): PathDefinitionsMerge => ({
		content: packageRaw,
		value: parseJsonOrUndefined(packageRaw),
		created,
		needsBackup: !created,
		added: {},
		conflicts: [],
	});

	if (hostRaw === null) {
		return takePackage(true);
	}

	let hostValue: unknown;
	try {
		hostValue = JSON.parse(hostRaw);
	} catch {
		return takePackage(false);
	}

	if (typeof hostValue !== "object" || hostValue === null || Array.isArray(hostValue)) {
		return takePackage(false);
	}

	const packageValue = parseJsonOrUndefined(packageRaw);
	const added: Record<string, string> = {};
	const conflicts: PathDefinitionsConflict[] = [];
	for (const key of REQUIRED_PATH_DEFINITION_KEYS) {
		const prismValue = readDottedKey(packageValue, key);
		if (typeof prismValue !== "string") {
			throw new Error(
				`Path definitions at ${packagePathsFile} are not valid JSON or lack the required key ${key}.`
			);
		}

		const segments = key.split(".");
		let parent = hostValue as Record<string, unknown>;
		let unreadable: unknown;
		for (const segment of segments.slice(0, -1)) {
			const child = parent[segment];
			if (typeof child !== "object" || child === null || Array.isArray(child)) {
				if (child !== undefined && unreadable === undefined) {
					unreadable = child;
				}
				parent[segment] = {};
			}
			parent = parent[segment] as Record<string, unknown>;
		}

		const leaf = segments[segments.length - 1];
		const existing = parent[leaf];
		if (unreadable === undefined && typeof existing === "string") {
			if (existing !== prismValue) {
				conflicts.push({ key, hostValue: existing, prismValue, kept: true });
			}
			continue;
		}

		if (unreadable === undefined && existing !== undefined) {
			unreadable = existing;
		}
		parent[leaf] = prismValue;
		if (unreadable === undefined) {
			added[key] = prismValue;
		} else {
			conflicts.push({ key, hostValue: JSON.stringify(unreadable), prismValue, kept: false });
		}
	}

	const needsBackup = conflicts.some((conflict) => !conflict.kept);
	if (Object.keys(added).length === 0 && !needsBackup) {
		return {
			content: null,
			value: hostValue,
			created: false,
			needsBackup: false,
			added,
			conflicts,
		};
	}

	// Re-serializing keeps the host's indentation and final newline, but not other
	// formatting such as an inline array, so the diff can show more than the added keys.
	const indent = /^([ \t]+)"/m.exec(hostRaw)?.[1] ?? "\t";
	const finalNewline = hostRaw.endsWith("\n") ? "\n" : "";
	const content = `${JSON.stringify(hostValue, null, indent)}${finalNewline}`;

	return {
		content,
		value: hostValue,
		created: false,
		needsBackup,
		added,
		conflicts,
	};
}

/**
 * Ensures the consumer has a structurally complete
 * `.ai-skills/definitions/paths.json` before prism:update reads it.
 *
 * An absent file is provisioned from the PRISM package copy. An existing file
 * is merged: PRISM adds only the required keys it lacks, and a required key the
 * host holds with another value keeps the host's value and is returned as a
 * conflict for the caller to report. A host may run its own generator off the
 * same file, so replacing it would break that generator. A file that does not
 * parse as a JSON object, or holds a required key PRISM cannot read, is copied
 * to a free `.bak` name (`.bak`, then `.bak.1`, and so on, so an earlier backup
 * is never overwritten) before PRISM replaces it or that value, so the host's
 * bytes survive.
 *
 * `dryRun` computes the same result and writes nothing.
 */
export async function ensureConsumerPathDefinitions(
	prismSourceRoot: string,
	consumerRepoRoot: string,
	dryRun = false
): Promise<PathDefinitionsMergeResult> {
	const consumerPathsFile = path.join(
		consumerRepoRoot,
		".ai-skills",
		"definitions",
		"paths.json"
	);
	const packagePathsFile = path.join(
		prismSourceRoot,
		".ai-skills",
		"definitions",
		"paths.json"
	);
	const packageRaw = await readFileIfExists(packagePathsFile);

	if (packageRaw === null) {
		throw new Error(
			`prism:adopt: PRISM source has no paths.json at ${packagePathsFile} — cannot provision consumer path definitions.`
		);
	}

	const merge = mergePathDefinitions(
		await readFileIfExists(consumerPathsFile),
		packageRaw,
		packagePathsFile
	);
	let backupPath: string | null = null;
	if (merge.needsBackup) {
		backupPath = `${consumerPathsFile}.bak`;
		for (let suffix = 1; await pathExists(backupPath); suffix += 1) {
			backupPath = `${consumerPathsFile}.bak.${suffix}`;
		}
	}

	if (!dryRun && merge.content !== null) {
		if (backupPath !== null) {
			await fs.copyFile(consumerPathsFile, backupPath);
		}

		await ensureDirectory(path.dirname(consumerPathsFile));
		await fs.writeFile(consumerPathsFile, merge.content, "utf8");
	}

	return {
		outcome: merge.content === null ? "ok" : "written",
		created: merge.created,
		added: merge.added,
		conflicts: merge.conflicts,
		backupPath,
	};
}

/**
 * Resolves the path definitions a run builds platform dirs from, tolerating a
 * fresh consumer under `--dry-run`.
 *
 * A real run always has a complete consumer `paths.json`, because
 * `ensureConsumerPathDefinitions` merged it. `--dry-run` skips that write, so
 * when the consumer file is absent or incomplete this computes the same merge
 * in memory, giving the exact definitions a real run would use, host values
 * included, instead of crashing. A real run with a missing or incomplete file
 * still defers to the strict loader so its throw semantics are unchanged.
 */
export async function resolveRunPathDefinitions(
	prismSourceRoot: string,
	consumerRepoRoot: string,
	dryRun: boolean
): Promise<PathDefinitions> {
	const consumerPathsFile = path.join(
		consumerRepoRoot,
		".ai-skills",
		"definitions",
		"paths.json"
	);
	const consumerComplete = await readCompletePathDefinitionsIfPresent(consumerPathsFile);
	if (consumerComplete !== null) {
		return consumerComplete;
	}

	if (dryRun) {
		const packagePathsFile = path.join(
			prismSourceRoot,
			".ai-skills",
			"definitions",
			"paths.json"
		);
		const packageRaw = await readFileIfExists(packagePathsFile);
		if (packageRaw !== null) {
			try {
				const merged = mergePathDefinitions(
					await readFileIfExists(consumerPathsFile),
					packageRaw,
					packagePathsFile
				).value;
				if (isPathDefinitionsComplete(merged)) {
					return merged;
				}
			} catch {
				// An unusable package copy falls through to the strict loader below.
			}
		}
	}

	return loadPathDefinitions(consumerRepoRoot);
}

/**
 * Builds the platform-dir list from a repo root and its path definitions.
 *
 * Both `prism:build` and `prism:update` need the same three platform dirs
 * (Claude verbatim, Codex stripped, Cursor `.mdc`). Centralizing here keeps the
 * two entry points from drifting on which dirs they write to.
 */
export function buildPlatformDirs(
	repoRoot: string,
	pathDefinitions: PathDefinitions
): { dir: string; dialect: RuleDialect; host: HostName }[] {
	const platformCopies = pathDefinitions.generated.platformContentCopies;

	return [
		{
			dir: path.join(repoRoot, platformCopies.claude),
			dialect: verbatimRuleDialect,
			host: "claude",
		},
		{
			dir: path.join(repoRoot, platformCopies.codex),
			dialect: codexRuleDialect,
			host: "codex",
		},
		{
			dir: path.join(repoRoot, platformCopies.cursor),
			dialect: cursorRuleDialect,
			host: "cursor",
		},
	];
}
