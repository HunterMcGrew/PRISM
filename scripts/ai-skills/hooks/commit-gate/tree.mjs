// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Builds the tree a commit would produce, in a temporary index of its own,
 * and holds `runGit`, the one git runner every commit-gate module calls.
 *
 * The shared index holds whatever sibling sessions have staged, so the commit
 * gate never builds from it or writes it. The temporary index
 * starts from HEAD and takes only the named paths from the working tree,
 * which is what `plan/commit.mjs` and `git add <path> && git commit --
 * <path>` commit.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const GIT_TIMEOUT_MS = 5_000;

/**
 * The `git add` step of `buildWouldBeIndex` failed. `stderr` is git's own
 * message, which the gate quotes when it denies.
 */
export class GitAddError extends Error {
	/** @param {unknown} cause */
	constructor(cause) {
		const stderr =
			cause && typeof cause === "object" && "stderr" in cause
				? String(cause.stderr).trim()
				: "";
		super(stderr || (cause instanceof Error ? cause.message : String(cause)));
		this.name = "GitAddError";
		this.stderr = stderr;
	}
}

/**
 * Returns `{ indexFile, treeHash, cleanup }` for HEAD plus `paths`, which are
 * relative to `repoRoot`.
 *
 * With `literal`, every git call that builds the index passes
 * `--literal-pathspecs`, so a path holding a glob character or a leading `:`
 * names itself. `plan/commit.mjs` commits that way, and the tree the gate
 * judges has to be the one it commits.
 *
 * `git add -A` runs under `GIT_INDEX_FILE`, so a named path deleted from the
 * working tree leaves the index and a `git mv` pair named on both sides
 * commits as a rename. Throws when git can't build the index, after removing
 * the temporary index, and throws a `GitAddError` carrying git's stderr when
 * `git add` exits non-zero. The caller runs `cleanup()` once it is done
 * with the index.
 *
 * @param {string} repoRoot
 * @param {string[]} paths
 * @param {{ literal?: boolean }} [options]
 */
export function buildWouldBeIndex(repoRoot, paths, { literal = false } = {}) {
	const dir = mkdtempSync(path.join(os.tmpdir(), "commit-gate-"));
	const indexFile = path.join(dir, "index");
	const cleanup = () => rmSync(dir, { recursive: true, force: true });
	const env = { GIT_INDEX_FILE: indexFile };
	const literalFlag = literal ? ["--literal-pathspecs"] : [];

	try {
		runGit(repoRoot, [...literalFlag, "read-tree", "HEAD"], { env });
		if (paths.length > 0) {
			try {
				runGit(repoRoot, [...literalFlag, "add", "-A", "--", ...paths], {
					env,
				});
			} catch (error) {
				// Only a git that ran and exited non-zero refused the paths. A timeout or
				// a git that never started stays a hook error, which fails open.
				const exited =
					error instanceof Error &&
					"status" in error &&
					typeof error.status === "number" &&
					!("signal" in error && error.signal);
				throw exited ? new GitAddError(error) : error;
			}
		}

		const treeHash = runGit(repoRoot, [...literalFlag, "write-tree"], { env });

		return { indexFile, treeHash, cleanup };
	} catch (error) {
		cleanup();
		throw error;
	}
}

/**
 * Runs git in `cwd` with an argument array and returns its stdout, trimmed
 * unless `trim` is false. `env` adds to the process environment. A call that
 * fails or runs past `timeoutMs` (5 s by default) throws, or returns
 * `fallback` when one is given, so a hung git can't hold a commit past the
 * hook's own timeout.
 *
 * `input` is written to git's stdin, which is otherwise closed. `encoding`
 * defaults to `utf8`; `latin1` keeps one character per byte, so a caller can
 * slice `cat-file --batch` output by the byte sizes its headers give.
 *
 * @param {string} cwd
 * @param {string[]} args
 * @param {{ env?: Record<string, string>, trim?: boolean, input?: string, timeoutMs?: number, encoding?: BufferEncoding, fallback?: unknown }} [options]
 */
export function runGit(cwd, args, options = {}) {
	const {
		env = {},
		trim = true,
		input,
		timeoutMs = GIT_TIMEOUT_MS,
		encoding = "utf8",
	} = options;
	try {
		const stdout = execFileSync("git", args, {
			cwd,
			env: { ...process.env, ...env },
			encoding,
			// Node drops `input` when stdin is "ignore", so a batch read would get
			// no names and print nothing.
			stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
			input,
			timeout: timeoutMs,
			maxBuffer: 256 * 1024 * 1024,
		});

		return trim ? stdout.trim() : stdout;
	} catch (error) {
		if (Object.hasOwn(options, "fallback")) return options.fallback;

		throw error;
	}
}
