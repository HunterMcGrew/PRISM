export interface WouldBeIndex {
	indexFile: string;
	treeHash: string;
	cleanup: () => void;
}

export class GitAddError extends Error {
	constructor(cause: unknown);
	stderr: string;
}

export function buildWouldBeIndex(
	repoRoot: string,
	paths: string[],
	options?: { literal?: boolean }
): WouldBeIndex;

interface RunGitOptions {
	env?: Record<string, string>;
	trim?: boolean;
	/** Written to git's stdin, which is otherwise closed. */
	input?: string;
	/** Kills the call after this many milliseconds; 5000 by default. */
	timeoutMs?: number;
	/** `utf8` by default; `latin1` keeps one character per byte. */
	encoding?: BufferEncoding;
}

/** With a `fallback` option, a failed call returns it in place of throwing. */
export function runGit<T>(
	cwd: string,
	args: string[],
	options: RunGitOptions & { fallback: T }
): string | T;
export function runGit(
	cwd: string,
	args: string[],
	options?: RunGitOptions
): string;
