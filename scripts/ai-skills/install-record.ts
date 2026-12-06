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
 * the single files it creates or edits outside them.
 */
export interface InstallRecordScope {
	roots: string[];
	files: string[];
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

const EDIT_KINDS: readonly InstallRecordEdit["kind"][] = [
	"json-keys",
	"hook-registration",
	"lines",
	"toml-key",
	"agents-md-block",
];

/**
 * Builds the scope from the consumer's merged `paths.json`, since a host may
 * point its skill roots somewhere other than PRISM's defaults.
 *
 * A configured root that is the repo root, leaves it, or sits under `.git/` is
 * dropped, because a record naming paths there could delete the host's own
 * source or git state.
 */
export function buildInstallRecordScope(pathDefinitions: PathDefinitions): InstallRecordScope {
	const { generated } = pathDefinitions;
	const configuredRoots = [
		generated.claudeSkillsRoot,
		generated.claudeAgentsRoot,
		generated.codexSkillsRoot,
		generated.codexAgentsRoot,
		generated.cursorSkillsRoot,
		generated.platformContentCopies.claude,
		generated.platformContentCopies.codex,
		generated.platformContentCopies.cursor,
	];
	const roots = [...FIXED_ROOTS, ...configuredRoots]
		.map(normalizeConfiguredPath)
		.filter((root): root is string => root !== null);
	const codexConfigFile = normalizeConfiguredPath(generated.codexConfigFile);
	const files = codexConfigFile === null ? SHARED_FILES : [...SHARED_FILES, codexConfigFile];

	return { roots: [...new Set(roots)], files: [...new Set(files)] };
}

/**
 * Resolves a recorded path to an absolute one eject may act on, or says why
 * it is refused.
 *
 * Refused: an empty, absolute, or backslashed path, a `..` segment, a path
 * outside the scope, a path whose nearest existing ancestor resolves outside
 * the repo through a symlink, and a symlink at the target itself, so eject
 * never follows one. An absent target is accepted, since acting on it is a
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

	const realRepoRoot = await fs.realpath(repoRoot);
	const absolutePath = path.join(repoRoot, ...segments);
	const realAncestor = await resolveNearestExistingAncestor(path.dirname(absolutePath));
	const relativeToRepo = path.relative(realRepoRoot, realAncestor);

	if (relativeToRepo.startsWith("..") || path.isAbsolute(relativeToRepo)) {
		return { ok: false, reason: "resolves outside the repo through a symlink" };
	}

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
	if (scope.files.includes(recordedPath)) {
		return true;
	}

	return scope.roots.some((root) => recordedPath === root || recordedPath.startsWith(`${root}/`));
}

async function resolveNearestExistingAncestor(directory: string): Promise<string> {
	let current = directory;
	for (;;) {
		try {
			return await fs.realpath(current);
		} catch {
			const parent = path.dirname(current);
			if (parent === current) {
				return current;
			}
			current = parent;
		}
	}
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

	for (const edit of Object.values(value.edits as Record<string, unknown>)) {
		if (!isPlainObject(edit) || !EDIT_KINDS.includes(edit.kind as InstallRecordEdit["kind"])) {
			fail("edit");
		}
	}

	const hooksPath = value.gitHooksPath;
	const isNullableString = (candidate: unknown): boolean => candidate === null || typeof candidate === "string";
	if (!isPlainObject(hooksPath) || !isNullableString(hooksPath.local) || !isNullableString(hooksPath.worktree)) {
		fail("gitHooksPath");
	}
}
