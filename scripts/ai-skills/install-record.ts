/**
 * Owns `.prism/.install-record.json`: what `prism adopt` created, replaced,
 * and edited in a consumer repo, so `prism eject` can reverse exactly that.
 *
 * The record sits beside the sync manifest and stays separate from it. The
 * manifest hashes the content root for update, doctor, and eject, while the
 * record covers paths outside it and lives from adopt to eject. Every path in
 * the record is data a person or another tool can edit, so eject runs each one
 * through `resolveRecordedPath` before any `fs` call on it.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { readFileIfExists, type PathDefinitions } from "./utils";

export const INSTALL_RECORD_FILENAME = ".install-record.json";

export const INSTALL_RECORD_SCHEMA_VERSION = 1;

/**
 * One reversible edit adopt made to a file the host shares with PRISM.
 *
 * `prior` holds the file's bytes before adopt for the JSON files adopt
 * rewrites, and the block's inner text for `AGENTS.md`, so eject can restore
 * formatting once the de-PRISMed content parses equal to it. `created` marks a
 * shared file adopt brought into being, which eject deletes once only PRISM's
 * content is left in it.
 */
export type InstallRecordEdit =
	| { kind: "json-keys"; added: Record<string, string>; prior: string }
	| { kind: "hook-registration"; prior: string | null }
	| { kind: "lines"; added: string[]; addedSeparator: boolean; created: boolean }
	| { kind: "toml-key"; key: string; value: number; prior: number | null; created: boolean }
	| { kind: "agents-md-block"; prior: string };

/** The on-disk install record. Every path is repo-relative with forward slashes. */
export interface InstallRecord {
	schemaVersion: typeof INSTALL_RECORD_SCHEMA_VERSION;
	created: Record<string, string>;
	createdDirs: string[];
	replaced: Record<string, { backup: string; hash: string }>;
	edits: Record<string, InstallRecordEdit>;
	gitHooksPath: { local: string | null; worktree: string | null };
}

/**
 * Where a recorded path may point: the directories adopt writes under, and
 * the single files it creates or edits outside them. `excluded` lists the
 * directories under a root that belong to neither, which the scope walk never
 * enters and path validation refuses.
 */
export interface InstallRecordScope {
	roots: string[];
	files: string[];
	excluded: string[];
}

export type RecordedPathResult =
	| { ok: true; absolutePath: string }
	| { ok: false; reason: string };

/**
 * Files adopt writes or edits outside every root. `.git/info/exclude` is here
 * because update adds a line to it that keeps a git-ignored backup out of
 * `git status`, and nothing else under `.git/` is ever in scope.
 */
const SHARED_FILES = [
	"AGENTS.md",
	"REVIEW.md",
	".gitignore",
	".gitattributes",
	".ai-skills/definitions/paths.json",
	".claude/settings.json",
	".codex/hooks.json",
	".codex/config.toml",
	".git/info/exclude",
];

const FIXED_ROOTS = [".prism", ".claude/hooks", ".githooks"];

/**
 * Builds the scope from the consumer's merged `paths.json`, since a host may
 * point its skill roots somewhere other than PRISM's defaults.
 *
 * A configured root that is the repo root, leaves it, or sits under `.git/` is
 * dropped, because a record naming paths there could delete the host's own
 * source or git state. Each platform dir's `worktrees/` is excluded, because a
 * host tool keeps whole nested checkouts there, and listing one would record
 * the host's own files as created by PRISM.
 */
export function buildInstallRecordScope(pathDefinitions: PathDefinitions): InstallRecordScope {
	const { generated } = pathDefinitions;
	const platformDirs = [
		generated.platformContentCopies.claude,
		generated.platformContentCopies.codex,
		generated.platformContentCopies.cursor,
	];
	const configuredRoots = [
		generated.claudeSkillsRoot,
		generated.claudeAgentsRoot,
		generated.codexSkillsRoot,
		generated.codexAgentsRoot,
		generated.cursorSkillsRoot,
		...platformDirs,
	];
	const roots = [...FIXED_ROOTS, ...configuredRoots]
		.map(normalizeConfiguredPath)
		.filter((root): root is string => root !== null);
	const codexConfigFile = normalizeConfiguredPath(generated.codexConfigFile);
	const files = codexConfigFile === null ? SHARED_FILES : [...SHARED_FILES, codexConfigFile];
	const excluded = platformDirs
		.map(normalizeConfiguredPath)
		.filter((dir): dir is string => dir !== null)
		.map((dir) => `${dir}/worktrees`);

	return { roots: [...new Set(roots)], files: [...new Set(files)], excluded: [...new Set(excluded)] };
}

/**
 * Resolves a recorded path to an absolute one eject may act on, or says why
 * it is refused.
 *
 * Refused: an empty, absolute, or backslashed path, a `..` segment, a path
 * outside the scope, a path with a symlinked directory between the repo root
 * and the target, and a symlink at the target itself, so eject never follows
 * one. A symlinked ancestor is refused even when it points inside the repo,
 * because it can lead to the host's source or `.git/`, which the scope check
 * alone would pass. An absent target is accepted, since acting on it is a
 * no-op.
 */
export async function resolveRecordedPath(
	repoRoot: string,
	recordedPath: string,
	scope: InstallRecordScope
): Promise<RecordedPathResult> {
	const segments = recordedPath.split("/");

	if (recordedPath === "" || recordedPath.includes("\\")) {
		return { ok: false, reason: "is empty or holds a backslash" };
	}

	if (path.posix.isAbsolute(recordedPath) || path.win32.isAbsolute(recordedPath)) {
		return { ok: false, reason: "is an absolute path" };
	}

	if (segments.some((segment) => segment === ".." || segment === "." || segment === "")) {
		return { ok: false, reason: "holds a `..`, `.`, or empty segment" };
	}

	if (!checkIsInScope(recordedPath, scope)) {
		return { ok: false, reason: "is outside the paths adopt writes" };
	}

	if (await checkHasSymlinkedAncestor(repoRoot, segments)) {
		return {
			ok: false,
			reason: "passes through a symlinked directory, which can lead outside the repo or the paths adopt writes",
		};
	}

	const absolutePath = path.join(repoRoot, ...segments);
	const targetStat = await fs.lstat(absolutePath).catch(() => null);
	if (targetStat?.isSymbolicLink()) {
		return { ok: false, reason: "is a symlink" };
	}

	return { ok: true, absolutePath };
}

/**
 * Reads the record, or returns `null` when the repo has none, as on an
 * install that predates it. A record that does not parse or has the wrong
 * shape throws, so eject never reverses a guess.
 */
export async function readInstallRecord(repoRoot: string): Promise<InstallRecord | null> {
	const recordPath = resolveInstallRecordPath(repoRoot);
	const raw = await readFileIfExists(recordPath);
	if (raw === null) {
		return null;
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch (error) {
		throw new Error(
			`The install record at ${recordPath} does not parse: ${error instanceof Error ? error.message : String(error)}`
		);
	}

	assertInstallRecordShape(parsed, recordPath);

	return parsed;
}

/**
 * Writes the record through a temporary file and a rename, so a reader never
 * sees half a record.
 */
export async function writeInstallRecord(repoRoot: string, record: InstallRecord): Promise<void> {
	const recordPath = resolveInstallRecordPath(repoRoot);
	const tempPath = `${recordPath}.${process.pid}.tmp`;
	await fs.mkdir(path.dirname(recordPath), { recursive: true });
	await fs.writeFile(tempPath, `${JSON.stringify(record, null, "\t")}\n`, "utf8");
	await fs.rename(tempPath, recordPath);
}

export function resolveInstallRecordPath(repoRoot: string): string {
	return path.join(repoRoot, ".prism", INSTALL_RECORD_FILENAME);
}

// --- Private helpers ---

function normalizeConfiguredPath(configured: string): string | null {
	const trimmed = configured.replace(/^\.\//, "").replace(/\/+$/, "");
	const segments = trimmed.split("/");
	const isUnsafe =
		trimmed === "" ||
		trimmed.includes("\\") ||
		path.posix.isAbsolute(trimmed) ||
		path.win32.isAbsolute(trimmed) ||
		segments.some((segment) => segment === ".." || segment === "." || segment === "") ||
		segments[0] === ".git";

	return isUnsafe ? null : trimmed;
}

function checkIsInScope(recordedPath: string, scope: InstallRecordScope): boolean {
	const isUnder = (dir: string): boolean => recordedPath === dir || recordedPath.startsWith(`${dir}/`);

	if (scope.files.includes(recordedPath)) {
		return true;
	}

	return scope.roots.some(isUnder) && !scope.excluded.some(isUnder);
}

/**
 * Walks the recorded path's parent directories below the repo root. The walk
 * stops at the first one that does not exist, since nothing below it can be a
 * symlink.
 */
async function checkHasSymlinkedAncestor(repoRoot: string, segments: string[]): Promise<boolean> {
	let current = repoRoot;
	for (const segment of segments.slice(0, -1)) {
		current = path.join(current, segment);
		const stat = await fs.lstat(current).catch(() => null);
		if (stat === null) {
			return false;
		}
		if (stat.isSymbolicLink()) {
			return true;
		}
	}

	return false;
}

function assertInstallRecordShape(value: unknown, recordPath: string): asserts value is InstallRecord {
	const fail = (field: string): never => {
		throw new Error(`The install record at ${recordPath} has an invalid ${field}.`);
	};
	const isPlainObject = (candidate: unknown): candidate is Record<string, unknown> =>
		typeof candidate === "object" && candidate !== null && !Array.isArray(candidate);

	if (!isPlainObject(value)) {
		fail("top level");
		return;
	}

	if (value.schemaVersion !== INSTALL_RECORD_SCHEMA_VERSION) {
		fail(`schemaVersion (expected ${INSTALL_RECORD_SCHEMA_VERSION})`);
	}

	if (!isPlainObject(value.created) || Object.values(value.created).some((hash) => typeof hash !== "string")) {
		fail("created");
	}

	if (!Array.isArray(value.createdDirs) || value.createdDirs.some((dir) => typeof dir !== "string")) {
		fail("createdDirs");
	}

	if (!isPlainObject(value.replaced)) {
		fail("replaced");
	}

	for (const entry of Object.values(value.replaced as Record<string, unknown>)) {
		if (!isPlainObject(entry) || typeof entry.backup !== "string" || typeof entry.hash !== "string") {
			fail("replaced entry");
		}
	}

	if (!isPlainObject(value.edits)) {
		fail("edits");
	}

	const isNullableString = (candidate: unknown): boolean => candidate === null || typeof candidate === "string";
	const isStringRecord = (candidate: unknown): boolean =>
		isPlainObject(candidate) && Object.values(candidate).every((entry) => typeof entry === "string");

	// Every field eject reads is checked here, so a hand-edited edit fails the
	// read before eject has removed anything, not partway through the reversal.
	for (const edit of Object.values(value.edits as Record<string, unknown>)) {
		const isValid =
			isPlainObject(edit) &&
			((edit.kind === "json-keys" && isStringRecord(edit.added) && typeof edit.prior === "string") ||
				(edit.kind === "hook-registration" && isNullableString(edit.prior)) ||
				(edit.kind === "lines" &&
					Array.isArray(edit.added) &&
					edit.added.every((line) => typeof line === "string") &&
					typeof edit.addedSeparator === "boolean" &&
					typeof edit.created === "boolean") ||
				(edit.kind === "toml-key" &&
					typeof edit.key === "string" &&
					typeof edit.value === "number" &&
					(edit.prior === null || typeof edit.prior === "number") &&
					typeof edit.created === "boolean") ||
				(edit.kind === "agents-md-block" && typeof edit.prior === "string"));
		if (!isValid) {
			fail("edit");
		}
	}

	const hooksPath = value.gitHooksPath;
	if (!isPlainObject(hooksPath) || !isNullableString(hooksPath.local) || !isNullableString(hooksPath.worktree)) {
		fail("gitHooksPath");
	}
}
