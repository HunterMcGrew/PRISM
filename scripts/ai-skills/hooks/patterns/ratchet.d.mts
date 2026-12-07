/** One registry entry in `.prism/patterns.json`. `lintRule` is recorded and never run. */
export interface PatternEntry {
	id: string;
	regex: string;
	/** Any of `i`, `m`, `s`, and `u`, each once. The engine adds `g` itself. */
	flags?: string;
	/** Globs in the `compileMatcher` dialect, so `src/**\/*.ts` does not match `src/a.ts`. */
	globs: string[];
	lintRule?: string;
	replacement: string;
	exemplar: string;
	reason: string;
}

export interface Registry {
	schemaVersion: 1;
	entries: PatternEntry[];
}

export interface Baseline {
	schemaVersion: 1;
	counts: Record<string, number>;
}

/**
 * One validation fault. `entry` is the entry's id, or its position such as
 * `entries[2]` when the id is bad, and for a baseline count the count's id.
 * Both `entry` and `field` are null for a fault in the whole file.
 */
export interface Problem {
	entry: string | null;
	field: string | null;
	message: string;
}

/**
 * A file to count. With `text`, the text is counted as given, so the caller
 * drops symlinks and submodules first; the NUL-byte skip still applies.
 * Without it, the file is read from the working tree under `root` and skipped
 * when missing, not a regular file, reached through a symlink, or binary.
 */
export interface CountFile {
	path: string;
	text?: string;
}

/**
 * Per-entry, per-file match counts. A file with no match is absent from its
 * entry's map, and a timed-out entry has no map at all.
 */
export interface CountResult {
	counts: Record<string, Record<string, number>>;
	timedOut: string[];
}

export const REGISTRY_PATH: ".prism/patterns.json";
export const BASELINE_PATH: ".prism/patterns-baseline.json";
/** The full scan's per-entry budget when `--timeout-ms` is not given. */
export const DEFAULT_TIMEOUT_MS: number;

/** Validates registry text with no disk or git access. `registry` is null whenever `problems` is not empty. */
export function parseRegistry(text: string): { registry: Registry | null; problems: Problem[] };

/** Validates baseline text. `baseline` is null whenever `problems` is not empty. */
export function parseBaseline(text: string): { baseline: Baseline | null; problems: Problem[] };

/** True when a glob matches the path and the path is not the registry or the baseline. */
export function entryCoversPath(entry: PatternEntry, filePath: string): boolean;

/**
 * Counts each entry over the files its globs cover, in one child process per
 * entry killed at `timeoutMs`. The budget is per entry, with no total
 * deadline, so a caller bounding the whole call divides its time itself.
 * Throws a RangeError when `timeoutMs` is not a positive integer.
 */
export function countFiles(
	entries: PatternEntry[],
	files: CountFile[],
	options: { root: string; timeoutMs: number }
): CountResult;
