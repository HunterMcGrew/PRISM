// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
//
// The worktree union. A session working in a git worktree runs the hook copy
// its registration names, which resolves through the directory the session
// started in, usually the main checkout. This module lets that copy, called
// main's copy here, also run the worktree's own copy of the same entry point,
// so a branch sees its own stricter gate live, while a branch that loosens or
// removes a gate still gets main's verdict.
//
// Main's copy judges the call first, and a deny from it is final. Only when
// it does not deny does it ask `judgeWorktreeCopy`, which runs the worktree's
// copy as a child and returns the child's deny reason or null. Nothing else a
// child prints reaches the host: an allow would skip the person's permission
// prompt and `updatedInput` would rewrite a call main already judged.
//
// The checkout test first compares the realpaths of the nearest `.git` entry
// above the session's directory and above main's own file, so a session in
// the main checkout, or outside any checkout, spawns no `git` process. Only
// when they differ does it ask git for each side's toplevel and common dir,
// and a copy counts only in another worktree of the same repository.
//
// A child runs with `PRISM_HOOK_UNION_PARENT` set to the realpath of main's
// entry file. A copy that sees the flag is a child: it starts no copy of its
// own, and the approve guard and the secrets gate read the scripts beside the
// parent's file through `unionParentScript`. The commit gate denies a command that sets
// the flag, because a nested agent session would inherit it.
//
// A child runs only until a deadline measured from the parent's process start,
// and is then killed with SIGKILL, because a child that ignores SIGTERM keeps
// `spawnSync` from returning at all. A host that kills the whole hook at its
// registration timeout drops the child's deny that main would pass on, and on
// `PostToolUse` main's own credit save, so the child's time comes out of a
// budget inside that timeout. `PRISM_HOOK_UNION_DEADLINE_MS` lowers
// every deadline and never raises one.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";

export const UNION_PARENT_ENV = "PRISM_HOOK_UNION_PARENT";
export const UNION_DEADLINE_ENV = "PRISM_HOOK_UNION_DEADLINE_MS";
/** Deadline for an entry point registered with a 21-second timeout, leaving 3 s to kill the child, write, and exit. */
export const TIMED_GATE_DEADLINE_MS = 18_000;
/** Deadline for an entry point registered with no timeout, inside the 60 s Claude Code used before 2.1.3. */
export const UNTIMED_GATE_DEADLINE_MS = 50_000;

// The checkout test's `git rev-parse` measures about 1 ms, so a call still
// running after this long is a hung git. Giving up means no child runs, which
// drops only a branch's added denies, and it keeps a hung git from adding much
// to the time the gate already lost waiting on it. It stays above 1 s so a
// slow Windows runner doesn't give up on a healthy git. The call is killed
// with SIGKILL, because a git that ignores SIGTERM would hold the call open.
const CHECKOUT_GIT_TIMEOUT_MS = 1500;
const LABEL = "worktree union";

/**
 * Returns the worktree copy's deny reason for this call, or null.
 *
 * Call it only after main's own arms allowed the call. It returns null without
 * running anything when this process is itself a child, or when the checkout
 * test finds no copy. A child that cannot start, runs past the deadline, exits
 * non-zero without a deny, or prints anything but a deny writes one stderr
 * line naming its path. Empty stdout with exit 0 is a silent pass.
 *
 * @param {{ self: string, cwd: unknown, argv: string[], stdin: string, deadlineMs: number, excludedMs?: number }} options
 * @returns {string | null}
 */
export function judgeWorktreeCopy({
	self,
	cwd,
	argv,
	stdin,
	deadlineMs,
	excludedMs = 0,
}) {
	if (isUnionChild()) return null;

	const copy = findWorktreeCopy(self, cwd);
	if (!copy) return null;

	const result = runWorktreeCopy(copy, {
		self,
		argv,
		stdin,
		deadlineMs,
		excludedMs,
	});
	if (!result.ok) return null;

	const reason = readChildDeny(result.stdout);
	if (reason === null && (result.stdout.trim() !== "" || result.status !== 0)) {
		reportChild(
			copy,
			result.status === 0
				? "printed output that is not a deny, so it was dropped"
				: `exited ${result.status} without a deny`
		);
	}

	return reason;
}

/**
 * Returns the copy of `self` at the same repo-relative path in the checkout
 * holding `cwd`, when that is another worktree of the same repository and
 * the copy exists as a different file, or null.
 *
 * @param {string} self
 * @param {unknown} cwd
 * @returns {string | null}
 */
export function findWorktreeCopy(self, cwd) {
	if (typeof cwd !== "string" || cwd === "") return null;

	const ownEntry = findGitEntry(path.dirname(self));
	const sessionEntry = findGitEntry(cwd);
	if (!ownEntry || !sessionEntry || ownEntry === sessionEntry) return null;

	// One `git` process per checkout, and none for the session's when main's
	// own failed, so a hung git costs a single timeout.
	const own = findCheckout(path.dirname(self));
	if (!own) return null;

	const session = findCheckout(cwd);
	if (!session || own.root === session.root) return null;
	if (own.common !== session.common) return null;

	try {
		const selfPath = realpathSync.native(self);
		const relative = path.relative(own.root, selfPath);
		if (relative.startsWith("..") || path.isAbsolute(relative)) return null;

		const copy = path.join(session.root, relative);
		if (!existsSync(copy)) return null;

		return realpathSync.native(copy) === selfPath ? null : copy;
	} catch {
		return null;
	}
}

/**
 * Runs `copy` on main's argv and stdin with the child flag set, until the
 * deadline, and forwards its stderr.
 *
 * `ok` is false when the child was skipped for want of time, could not start,
 * or was killed, and each of those writes one stderr line. `excludedMs` is
 * time main spent that the deadline does not count, such as the push gate's
 * own commands.
 *
 * @param {string} copy
 * @param {{ self: string, argv: string[], stdin: string, deadlineMs: number, excludedMs?: number }} options
 * @returns {{ ok: boolean, stdout: string, status: number | null }}
 */
export function runWorktreeCopy(
	copy,
	{ self, argv, stdin, deadlineMs, excludedMs = 0 }
) {
	const deadline = resolveUnionDeadline(deadlineMs);
	const remaining = Math.floor(deadline - (performance.now() - excludedMs));
	if (remaining <= 0) {
		reportChild(copy, `skipped, no time left before the ${deadline} ms deadline`);
		return { ok: false, stdout: "", status: null };
	}

	let parent = self;
	try {
		parent = realpathSync.native(self);
	} catch {
		// an entry file that can't be resolved is named as written
	}

	const child = spawnSync(process.execPath, [copy, ...argv], {
		input: stdin,
		encoding: "utf8",
		env: { ...process.env, [UNION_PARENT_ENV]: parent },
		timeout: remaining,
		killSignal: "SIGKILL",
	});
	if (child.stderr) process.stderr.write(child.stderr);

	if (child.error) {
		const timedOut = /** @type {NodeJS.ErrnoException} */ (child.error).code === "ETIMEDOUT";
		reportChild(
			copy,
			timedOut
				? `killed at the ${deadline} ms deadline`
				: `could not run: ${child.error.message}`
		);
		return { ok: false, stdout: "", status: null };
	}
	if (child.signal) {
		reportChild(copy, `ended by ${child.signal}`);
		return { ok: false, stdout: "", status: null };
	}

	return { ok: true, stdout: child.stdout ?? "", status: child.status };
}

/**
 * Returns `deadlineMs`, or the `PRISM_HOOK_UNION_DEADLINE_MS` value when that
 * parses as a non-negative number below it.
 *
 * @param {number} deadlineMs
 * @returns {number}
 */
export function resolveUnionDeadline(deadlineMs) {
	const raw = process.env[UNION_DEADLINE_ENV];
	if (raw === undefined || raw.trim() === "") return deadlineMs;

	const lowered = Number(raw);
	if (!Number.isFinite(lowered) || lowered < 0) return deadlineMs;

	return Math.min(deadlineMs, lowered);
}

/**
 * Returns the reason of a `PreToolUse` deny envelope in a child's stdout,
 * whatever its exit code, or null for any other output.
 *
 * @param {string} stdout
 * @returns {string | null}
 */
export function readChildDeny(stdout) {
	const output = parseOutput(stdout)?.hookSpecificOutput;
	if (output?.permissionDecision !== "deny") return null;

	return typeof output.permissionDecisionReason === "string"
		? output.permissionDecisionReason
		: null;
}

/**
 * Returns the `additionalContext` text of a child's `PostToolUse` output, or
 * null. Main re-wraps it in its own envelope, so no other field crosses.
 *
 * @param {string} stdout
 * @returns {string | null}
 */
export function readChildAnnouncement(stdout) {
	const text = parseOutput(stdout)?.hookSpecificOutput?.additionalContext;

	return typeof text === "string" ? text : null;
}

/**
 * True when this process runs as a union child, which is whenever the child
 * flag is set to anything.
 *
 * @returns {boolean}
 */
export function isUnionChild() {
	return Boolean(process.env[UNION_PARENT_ENV]);
}

/**
 * Returns the file at `relative` beside the entry file the child flag names,
 * when the flag holds an absolute path whose checkout shares a git common dir
 * with the checkout holding `self`, or null.
 *
 * A flag naming any other path still makes this copy a child. It only stops
 * this copy from trusting a script outside its own repository.
 *
 * @param {string} self
 * @param {string} relative
 * @returns {string | null}
 */
export function unionParentScript(self, relative) {
	const parent = process.env[UNION_PARENT_ENV];
	if (!parent || !path.isAbsolute(parent)) return null;

	const own = findCheckout(path.dirname(self));
	const theirs = findCheckout(path.dirname(parent));
	if (!own || !theirs || own.common !== theirs.common) return null;

	return path.join(path.dirname(parent), relative);
}

// --- Private ---

/**
 * Returns the realpath of the nearest `.git` entry, file or directory, at or
 * above `start`, or null.
 *
 * @param {string} start
 * @returns {string | null}
 */
function findGitEntry(start) {
	let dir = path.resolve(start);
	for (;;) {
		const entry = path.join(dir, ".git");
		if (existsSync(entry)) {
			try {
				return realpathSync.native(entry);
			} catch {
				return null;
			}
		}

		const parent = path.dirname(dir);
		if (parent === dir) return null;
		dir = parent;
	}
}

/**
 * Returns the real paths of the checkout holding `dir` and of the git
 * directory its worktrees share, or null outside a checkout. The native
 * realpath expands a Windows 8.3 short name, so two spellings of one folder
 * compare equal.
 *
 * @param {string} dir
 * @returns {{ root: string, common: string } | null}
 */
function findCheckout(dir) {
	try {
		const [top, common] = execFileSync(
			"git",
			[
				"rev-parse",
				"--path-format=absolute",
				"--show-toplevel",
				"--git-common-dir",
			],
			{
				cwd: dir,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
				timeout: CHECKOUT_GIT_TIMEOUT_MS,
				killSignal: "SIGKILL",
			}
		)
			.trim()
			.split("\n");
		if (!top || !common) return null;

		return {
			root: realpathSync.native(top.trim()),
			common: realpathSync.native(common.trim()),
		};
	} catch {
		return null;
	}
}

/**
 * @param {string} stdout
 * @returns {Record<string, any> | null}
 */
function parseOutput(stdout) {
	const text = stdout.trim();
	if (text === "") return null;

	try {
		const value = JSON.parse(text);

		return value !== null && typeof value === "object" && !Array.isArray(value)
			? value
			: null;
	} catch {
		return null;
	}
}

/**
 * @param {string} copy
 * @param {string} what
 */
function reportChild(copy, what) {
	process.stderr.write(`${LABEL}: ${copy}: ${what}\n`);
}
