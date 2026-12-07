// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Says whether each new or changed test file fails on the base commit and
 * passes at head: `node catching.mjs <plan.md> [--base <ref>]`.
 *
 * It lists the `.test` and `.spec` files `testGlobs` matches that were added,
 * changed, or renamed between the merge base of `--base` (default
 * `origin/<defaultBranch>`) and HEAD, and runs
 * each one through `testFileCommand` with the file's path appended, once in a
 * base worktree and once in the working tree. Every changed `testGlobs` match,
 * helpers and fixtures included, is checked out into the base worktree at its
 * head version first, so a new test that imports one finds it there. A file that
 * fails at head is `fails-at-head` whatever base did. Otherwise a side with no
 * exit code, or one past the per-run timeout, makes the file `blocked`, a file
 * that fails on base `catches`, and one that passes there `passes-on-base`.
 *
 * A task marked `proof fails on main: yes` enforces `catch` on the test files
 * it lists, and one marked `preserves behavior: yes` enforces `preserve`. A
 * plan with no tasks enforces every listed file through either line on its
 * own, outside HTML comments. Every other file is reported, never enforced.
 *
 * A risk-path file matches `resolveRiskPaths`'s set and no `testGlobs`
 * pattern. An unmarked task that lists one enforces `catch` as if it were
 * marked, and on a plan with no tasks a diff that changes one enforces `catch`
 * unless the `preserves behavior: yes` line is there. Every JSON result lists
 * the risk-path files the diff adds, changes, renames, or deletes as `risk`,
 * which alone never fails the check.
 *
 * Before any listed file runs on base, the first unchanged test file the merge
 * base holds runs there as a control, so a base checkout that can't run tests
 * at all never reads as catching.
 *
 * It prints one JSON object and exits 0 when every enforced file meets its
 * mode or none is enforced, 1 when an enforced file misses it, and 2 on a
 * usage or config error or a git error reading HEAD, the diff, or the control,
 * none of which prints JSON, or on a blocked run with a file enforced. A base
 * worktree that can't be set up prints JSON, reading `blocked` with a file
 * enforced and `pass` without.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveTestGlobs } from "../commit-gate/test-guard.mjs";
import { runGit } from "../commit-gate/tree.mjs";
import { quoteForShell } from "../lib/command.mjs";
import { compileMatcher } from "../lib/match.mjs";
import { readChangedFiles } from "../plan/size.mjs";
import { matchRiskPath, resolveRiskPaths } from "../plan/stop-paths.mjs";
import { parseTasks, readPlanConfig } from "../plan/tasks.mjs";

/** Long enough for a slow suite, short enough that one hung file can't hold verify. */
export const RUN_TIMEOUT_MS = 10 * 60 * 1000;

const FALLBACK_BRANCH = "main";
const RUNS_DIR = ".prism-catching";
const EXCLUDE_LINE = `/${RUNS_DIR}/`;
/**
 * The default `testGlobs` also match helpers and fixtures under `__tests__/`
 * and `test/`, which would be enforced to fail or picked as a control.
 */
const TEST_FILE_NAME = /\.(test|spec)\.[^./]+$/;
const SMALL_CATCH_LINE = /^(?:- )?proof fails on main:[ \t]*yes[ \t]*$/m;
const SMALL_PRESERVE_LINE = /^(?:- )?preserves behavior:[ \t]*yes[ \t]*$/m;
const UNSET_COMMAND_WHY =
	"testFileCommand is not set in .ai-skills/config.json, so no test file can run";
/** @type {Record<"catch" | "preserve", "catches" | "passes-on-base">} */
const WANTED_OUTCOME = { catch: "catches", preserve: "passes-on-base" };

/**
 * @typedef {"catch" | "preserve"} Enforce
 * @typedef {"catches" | "passes-on-base" | "fails-at-head" | "blocked"} Outcome
 * @typedef {{ file: string, enforce: Enforce | null, outcome: Outcome | null }} CatchingFile
 * @typedef {{
 *   base: string,
 *   head: string,
 *   result: string,
 *   why: string | null,
 *   control: string | null,
 *   files: CatchingFile[],
 *   risk: string[],
 * }} CatchingOutput
 * @typedef {{ status: number | null, why: string | null }} SideRun
 */

/**
 * Adds a detached worktree at `ref` in a directory unique to this run under
 * `<repoRoot>/.prism-catching/`, with git hooks off, calls `run` with its
 * path and the empty hooks directory, and removes it again whether `run`
 * returned or threw.
 *
 * The directory sits inside the checkout, not under `.git/`, because
 * jest-haste-map ignores every path containing `/.git/` and would find no
 * test there. `info/exclude` keeps it out of `git status`, leaving the
 * committed `.gitignore` alone.
 *
 * A failed cleanup prints one stderr line naming the leftover directory and
 * never replaces `run`'s result or error, because the caller's report is
 * still true. `git worktree prune` runs only after a failed remove, since it
 * clears every stale registration in the repo, not only this run's.
 *
 * @template T
 * @param {string} repoRoot
 * @param {string} ref
 * @param {(treeDir: string, noHooks: string) => T} run
 * @returns {T}
 */
export function withBaseWorktree(repoRoot, ref, run) {
	excludeRunsDir(repoRoot);
	const runsDir = path.join(repoRoot, RUNS_DIR);
	mkdirSync(runsDir, { recursive: true });
	const runDir = mkdtempSync(path.join(runsDir, "run-"));
	const noHooks = path.join(runDir, "no-hooks");
	const treeDir = path.join(runDir, "tree");

	try {
		mkdirSync(noHooks);
		execFileSync(
			"git",
			["-c", `core.hooksPath=${noHooks}`, "worktree", "add", "--quiet", "--detach", treeDir, ref],
			{ cwd: repoRoot, stdio: ["ignore", "ignore", "pipe"] }
		);

		return run(treeDir, noHooks);
	} finally {
		removeRun(repoRoot, runDir, treeDir);
	}
}

/**
 * Runs the whole check for a plan and returns the report with its exit code,
 * or a message with exit 2 on a usage or config error. `command` replaces the
 * config's `testFileCommand` when given, and `timeoutMs` the fixed per-run
 * timeout, so tests can pass their own.
 *
 * @param {string} planPath
 * @param {{ base?: string, command?: string, timeoutMs?: number }} [options]
 * @returns {{ code: 0 | 1 | 2, output: CatchingOutput } | { code: 2, message: string }}
 */
export function runCatching(planPath, options = {}) {
	const timeoutMs = options.timeoutMs ?? RUN_TIMEOUT_MS;

	let planText;
	try {
		planText = readFileSync(planPath, "utf8");
	} catch (error) {
		return usage(`cannot read ${planPath}: ${messageOf(error)}`);
	}

	const root = runGit(path.dirname(realpathSync(planPath)), ["rev-parse", "--show-toplevel"], {
		fallback: null,
	});
	if (root === null) return usage(`${planPath} is not inside a git repo.`);

	/** @type {Record<string, unknown> | null} */
	let config;
	/** @type {string[]} */
	let testGlobs;
	/** @type {string[]} */
	let riskSet;
	/** @type {string[]} */
	let markers;
	/** @type {boolean} */
	let hasTasks;
	try {
		config = readPlanConfig(root);
		testGlobs = resolveTestGlobs(config);
		riskSet = resolveRiskPaths(config);
		markers = readMarkers(planText, riskSet, testGlobs);
		hasTasks = parseTasks(planText).length > 0;
	} catch (error) {
		return usage(messageOf(error));
	}

	const configured = config?.["testFileCommand"];
	if (configured !== undefined && typeof configured !== "string") {
		return usage(`testFileCommand is ${JSON.stringify(configured)}, which is not a string.`);
	}
	const command = options.command ?? (configured || null);

	const defaultBranch = config?.["defaultBranch"];
	const base =
		options.base ??
		`origin/${typeof defaultBranch === "string" && defaultBranch ? defaultBranch : FALLBACK_BRANCH}`;
	const mergeBase = runGit(root, ["merge-base", base, "HEAD"], { fallback: null });
	if (mergeBase === null) return usage(`no merge base between "${base}" and HEAD.`);

	const matchers = testGlobs.map(compileMatcher);
	const matchesGlobs = (/** @type {string} */ file) => matchers.some((matches) => matches(file));
	const isTest = (/** @type {string} */ file) =>
		TEST_FILE_NAME.test(path.posix.basename(file)) && matchesGlobs(file);
	/** @type {string} */
	let head;
	/** @type {string[]} */
	let copied;
	/** @type {string[]} */
	let listed;
	/** @type {Set<string>} */
	let touched;
	try {
		head = runGit(root, ["rev-parse", "HEAD"]);
		copied = readChangedFiles(root, mergeBase, "HEAD")
			.filter((change) => change.status !== "D" && matchesGlobs(change.path))
			.map((change) => change.path)
			.sort();
		listed = copied.filter(isTest);
		touched = readTouchedFiles(root, mergeBase);
	} catch (error) {
		return usage(`git failed reading the diff: ${firstLine(messageOf(error))}`);
	}

	const risk = [...touched].filter((file) => isRiskPathFile(file, riskSet, testGlobs)).sort();
	if (!hasTasks && risk.length > 0 && !markers.includes("preserve *")) markers.push("catch *");

	const enforcement = readEnforcement(markers, listed);
	if (typeof enforcement === "string") return usage(enforcement);

	/** @type {CatchingFile[]} */
	const files = listed.map((file) => ({
		file,
		enforce: enforcement.get(file) ?? null,
		outcome: null,
	}));
	const anyEnforced = files.some((entry) => entry.enforce !== null);
	/** @type {Omit<CatchingOutput, "result" | "why">} */
	const frame = { base: mergeBase, head, control: null, files, risk };

	if (files.length === 0) {
		return finish(frame, "n/a: no new or changed test files", null);
	}

	if (command === null) {
		return anyEnforced
			? finish(frame, "blocked", UNSET_COMMAND_WHY)
			: finish(frame, "n/a: not configured", null);
	}

	try {
		frame.control = pickControl(root, mergeBase, isTest, touched);
	} catch (error) {
		return usage(`git failed picking the control: ${firstLine(messageOf(error))}`);
	}

	const control = frame.control;
	const childEnv = { ...process.env };
	// An inherited `NODE_TEST_CONTEXT` makes a nested `node --test` exit 0 on a failing file.
	delete childEnv["NODE_TEST_CONTEXT"];
	const runSide = (/** @type {string} */ cwd, /** @type {string} */ file) =>
		runTestFile(command, cwd, file, timeoutMs, childEnv);

	/** @type {Map<string, SideRun> | string} */
	let baseRuns;
	try {
		baseRuns = withBaseWorktree(root, mergeBase, (treeDir, noHooks) => {
			if (control === null) return "no unchanged test file on base to run as a control";

			const controlRun = runSide(treeDir, control);
			if (controlRun.status !== 0) {
				return `control ${control} ${controlRun.why ?? `exited ${controlRun.status}`} on base`;
			}

			// Every changed glob match, helpers and fixtures included, is checked out
			// before any file runs, so a listed file finds what it imports as head has
			// it, file mode, symlink, and checkout filters included.
			execFileSync(
				"git",
				[
					"--literal-pathspecs",
					"-c",
					`core.hooksPath=${noHooks}`,
					"checkout",
					head,
					"--pathspec-from-file=-",
					"--pathspec-file-nul",
				],
				{ cwd: treeDir, input: copied.join("\0"), stdio: ["pipe", "ignore", "pipe"] }
			);

			return new Map(files.map(({ file }) => [file, runSide(treeDir, file)]));
		});
	} catch (error) {
		baseRuns = `the base worktree failed: ${firstLine(messageOf(error))}`;
	}

	if (typeof baseRuns === "string") {
		return anyEnforced ? finish(frame, "blocked", baseRuns) : finish(frame, "pass", baseRuns);
	}

	/** @type {string[]} */
	const blockedWhy = [];
	for (const entry of files) {
		const baseRun = /** @type {SideRun} */ (baseRuns.get(entry.file));
		const headRun = runSide(root, entry.file);
		entry.outcome = judge(baseRun, headRun);
		if (entry.outcome === "blocked") {
			blockedWhy.push(`${entry.file} ${headRun.why ?? baseRun.why}`);
		}
	}

	/** @type {string[]} */
	const misses = [];
	for (const { file, enforce, outcome } of files) {
		if (enforce !== null && outcome !== "blocked" && outcome !== WANTED_OUTCOME[enforce]) {
			misses.push(`${file} is ${outcome}, not ${WANTED_OUTCOME[enforce]}`);
		}
	}
	if (misses.length > 0) return finish(frame, "fail", misses.join("; "));

	const enforcedBlocked = files.some((entry) => entry.enforce !== null && entry.outcome === "blocked");

	return finish(
		frame,
		enforcedBlocked ? "blocked" : "pass",
		blockedWhy.length > 0 ? blockedWhy.join("; ") : null
	);
}

/**
 * Returns a plan's enforcement inputs as a sorted list of `catch <file>` and
 * `preserve <file>` entries: each marked task's `files` and amended paths, or
 * on a plan with no tasks, `catch *` and `preserve *` for each marker line
 * outside HTML comments. Every marked path is listed, whether or not the diff
 * touches it, so a caller comparing two plans sees any change to what this
 * check enforces. It throws when `parseTasks` does.
 *
 * With a `riskSet`, an unmarked task that lists a risk-path file adds `catch`
 * for each of its paths, so moving such a file into or out of a task changes
 * the list. A file `testGlobs` matches is never a risk-path file; leaving it
 * out reads the default globs, which a repo's set `testGlobs` replaces.
 *
 * @param {string} planText
 * @param {string[]} [riskSet]
 * @param {string[]} [testGlobs]
 * @returns {string[]}
 */
export function readMarkers(planText, riskSet = [], testGlobs = resolveTestGlobs(null)) {
	const tasks = parseTasks(planText);
	/** @type {Set<string>} */
	const entries = new Set();

	if (tasks.length === 0) {
		const text = planText.replace(/<!--[\s\S]*?-->/g, "");
		if (SMALL_CATCH_LINE.test(text)) entries.add("catch *");
		if (SMALL_PRESERVE_LINE.test(text)) entries.add("preserve *");
	}

	for (const task of tasks) {
		const paths = [...task.files, ...task.amended.map((entry) => entry.path)];
		const riskTask =
			!task.proofFailsOnMain &&
			!task.preservesBehavior &&
			paths.some((file) => isRiskPathFile(file, riskSet, testGlobs));

		for (const file of paths) {
			if (task.proofFailsOnMain || riskTask) entries.add(`catch ${file}`);
			if (task.preservesBehavior) entries.add(`preserve ${file}`);
		}
	}

	return [...entries].sort();
}

// --- Private utilities ---

/**
 * True when `file` matches the risk set and no `testGlobs` pattern, because a
 * task that only adds tests under a risky directory changes no risky code.
 *
 * @param {string} file
 * @param {string[]} riskSet
 * @param {string[]} testGlobs
 * @returns {boolean}
 */
function isRiskPathFile(file, riskSet, testGlobs) {
	return (
		matchRiskPath(file, riskSet) !== null && !testGlobs.some((glob) => compileMatcher(glob)(file))
	);
}

/**
 * Every path the diff from the merge base to HEAD touches, with a rename read
 * as its old path deleted and its new path added, so a file moved off a risk
 * path still counts.
 *
 * @param {string} root
 * @param {string} mergeBase
 * @returns {Set<string>}
 */
function readTouchedFiles(root, mergeBase) {
	return new Set(
		runGit(root, ["diff", "--name-only", "--no-renames", "-z", mergeBase, "HEAD"], {
			trim: false,
		})
			.split("\0")
			.filter(Boolean)
	);
}

/**
 * Maps each listed test file to the mode a plan enforces on it, or returns a
 * usage message for a file both modes reach. Entries are filtered to listed
 * files before that check, so a file marked both ways that the diff doesn't
 * touch is no error.
 *
 * @param {string[]} markers
 * @param {string[]} listed
 * @returns {Map<string, Enforce> | string}
 */
function readEnforcement(markers, listed) {
	/** @type {Map<string, Set<Enforce>>} */
	const modes = new Map();

	for (const marker of markers) {
		const separator = marker.indexOf(" ");
		const mode = /** @type {Enforce} */ (marker.slice(0, separator));
		const target = marker.slice(separator + 1);

		for (const file of target === "*" ? listed : listed.filter((entry) => entry === target)) {
			if (!modes.has(file)) modes.set(file, new Set());
			modes.get(file)?.add(mode);
		}
	}

	/** @type {Map<string, Enforce>} */
	const enforcement = new Map();
	for (const [file, set] of modes) {
		if (set.size > 1) {
			return `${file} is marked both to catch and to preserve behavior, and one file can't fail and pass on base.`;
		}
		enforcement.set(file, /** @type {Enforce} */ ([...set][0]));
	}

	return enforcement;
}

/**
 * The first test file, in sorted path order, that the merge base's tree holds
 * and the diff to HEAD doesn't touch, renames' old paths included.
 *
 * @param {string} root
 * @param {string} mergeBase
 * @param {(file: string) => boolean} isTest
 * @param {Set<string>} touched
 * @returns {string | null}
 */
function pickControl(root, mergeBase, isTest, touched) {
	const candidates = runGit(root, ["ls-tree", "-r", "--name-only", "-z", mergeBase], {
		trim: false,
	})
		.split("\0")
		.filter((file) => file && isTest(file) && !touched.has(file))
		.sort();

	return candidates[0] ?? null;
}

/**
 * Runs one test file with its output dropped, so only the JSON reaches stdout,
 * and with no pipe a chatty suite could overflow.
 *
 * @param {string} command
 * @param {string} cwd
 * @param {string} file
 * @param {number} timeoutMs
 * @param {NodeJS.ProcessEnv} env
 * @returns {SideRun}
 */
function runTestFile(command, cwd, file, timeoutMs, env) {
	const result = spawnSync(`${command} ${quoteForShell(file)}`, {
		cwd,
		env,
		shell: true,
		stdio: "ignore",
		timeout: timeoutMs,
		killSignal: "SIGKILL",
	});

	if (result.error && /** @type {NodeJS.ErrnoException} */ (result.error).code === "ETIMEDOUT") {
		return { status: null, why: `ran past the ${timeoutMs} ms timeout and was killed` };
	}
	if (result.status === null) {
		return {
			status: null,
			why: result.error
				? `could not run: ${result.error.message}`
				: `produced no exit code (signal ${result.signal})`,
		};
	}

	return { status: result.status, why: null };
}

/**
 * @param {SideRun} baseRun
 * @param {SideRun} headRun
 * @returns {Outcome}
 */
function judge(baseRun, headRun) {
	if (headRun.status === null) return "blocked";
	if (headRun.status !== 0) return "fails-at-head";
	if (baseRun.status === null) return "blocked";

	return baseRun.status === 0 ? "passes-on-base" : "catches";
}

/**
 * @param {Omit<CatchingOutput, "result" | "why">} frame
 * @param {string} result
 * @param {string | null} why
 * @returns {{ code: 0 | 1 | 2, output: CatchingOutput }}
 */
function finish(frame, result, why) {
	const code = result === "fail" ? 1 : result === "blocked" ? 2 : 0;

	return {
		code,
		output: {
			base: frame.base,
			head: frame.head,
			result,
			why,
			control: frame.control,
			files: frame.files,
			risk: frame.risk,
		},
	};
}

/**
 * Removes the run's worktree, then its directory, pruning only when the
 * remove failed, and names a directory it could not clear on stderr.
 *
 * @param {string} repoRoot
 * @param {string} runDir
 * @param {string} treeDir
 */
function removeRun(repoRoot, runDir, treeDir) {
	const removed =
		spawnSync("git", ["worktree", "remove", "--force", treeDir], {
			cwd: repoRoot,
			stdio: "ignore",
		}).status === 0;

	try {
		rmSync(runDir, { recursive: true, force: true });
		if (!removed) execFileSync("git", ["worktree", "prune"], { cwd: repoRoot, stdio: "ignore" });
	} catch {
		process.stderr.write(
			`catching: could not clean up ${runDir}; run git worktree remove --force ${treeDir}, delete ${runDir}, and run git worktree prune only if the remove failed\n`
		);
	}
}

/**
 * Appends `/.prism-catching/` to the repo's `info/exclude` when no line holds
 * it, creating the file when absent, so a run's directory stays out of
 * `git status`.
 *
 * @param {string} repoRoot
 */
function excludeRunsDir(repoRoot) {
	const excludePath = path.resolve(
		repoRoot,
		runGit(repoRoot, ["rev-parse", "--git-path", "info/exclude"])
	);
	const text = existsSync(excludePath) ? readFileSync(excludePath, "utf8") : "";
	if (text.split(/\r?\n/).includes(EXCLUDE_LINE)) return;

	mkdirSync(path.dirname(excludePath), { recursive: true });
	const separator = text === "" || text.endsWith("\n") ? "" : "\n";
	appendFileSync(excludePath, `${separator}${EXCLUDE_LINE}\n`);
}

/** @param {string} message */
function usage(message) {
	return { code: /** @type {const} */ (2), message: `catching: ${message}` };
}

/** @param {unknown} error */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}

/** @param {string} text */
function firstLine(text) {
	return text.split("\n")[0] ?? text;
}

/** @param {string[]} argv */
function runCli(argv) {
	/** @type {string | undefined} */
	let planPath;
	/** @type {string | undefined} */
	let base;

	for (let index = 0; index < argv.length; index++) {
		const arg = argv[index];
		if (arg === "--base") {
			base = argv[++index];
			if (base === undefined) return reportUsageError("--base needs a ref.");
		} else if (arg?.startsWith("-") || planPath !== undefined) {
			return reportUsageError(`unexpected argument "${arg}".`);
		} else {
			planPath = arg;
		}
	}
	if (planPath === undefined) return reportUsageError("usage: catching.mjs <plan.md> [--base <ref>]");

	const result = runCatching(planPath, base === undefined ? {} : { base });
	if ("message" in result) return reportUsageError(result.message.replace(/^catching: /, ""));

	process.stdout.write(`${JSON.stringify(result.output, null, 2)}\n`);
	process.exitCode = result.code;
}

/** @param {string} message */
function reportUsageError(message) {
	process.stderr.write(`catching: ${message}\n`);
	process.exitCode = 2;
}

const isEntryModule =
	process.argv[1] !== undefined &&
	realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryModule) runCli(process.argv.slice(2));
